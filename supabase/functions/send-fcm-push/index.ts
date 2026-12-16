// supabase/functions/send-fcm-push/index.ts
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

interface NotificationRecord {
  id: string;
  title: string;
  body: string;
  category?: string;
  target_type?: string;
  target_value?: string | null;
  route_to?: string | null;
}

interface DeviceTokenRow {
  id: string;
  user_id: string;
  flat_no: string | null;
  fcm_token: string;
  device_type: string | null;
  is_active: boolean;
}

function base64UrlEncode(input: Uint8Array | string): string {
  const bytes =
    typeof input === 'string' ? new TextEncoder().encode(input) : input;
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function pemToArrayBuffer(pem: string): ArrayBuffer {
  const cleaned = pem
    .replace(/-----BEGIN PRIVATE KEY-----/g, '')
    .replace(/-----END PRIVATE KEY-----/g, '')
    .replace(/\\n/g, '')
    .replace(/\s+/g, '');
  const binary = atob(cleaned);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes.buffer;
}

async function getGoogleAccessToken(
  clientEmail: string,
  privateKeyPem: string
): Promise<string> {
  const now = Math.floor(Date.now() / 1000);
  const header = base64UrlEncode(JSON.stringify({ alg: 'RS256', typ: 'JWT' }));
  const payload = base64UrlEncode(
    JSON.stringify({
      iss: clientEmail,
      scope: 'https://www.googleapis.com/auth/firebase.messaging',
      aud: 'https://oauth2.googleapis.com/token',
      iat: now,
      exp: now + 3600,
    })
  );

  const signingInput = `${header}.${payload}`;
  const keyData = pemToArrayBuffer(privateKeyPem);

  const cryptoKey = await crypto.subtle.importKey(
    'pkcs8',
    keyData,
    { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' },
    false,
    ['sign']
  );

  const signature = await crypto.subtle.sign(
    'RSASSA-PKCS1-v1_5',
    cryptoKey,
    new TextEncoder().encode(signingInput)
  );

  const jwt = `${signingInput}.${base64UrlEncode(new Uint8Array(signature))}`;

  const tokenRes = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer',
      assertion: jwt,
    }),
  });

  if (!tokenRes.ok) {
    const errText = await tokenRes.text();
    throw new Error(`Google OAuth token failed: ${errText}`);
  }

  const tokenJson = await tokenRes.json();
  return tokenJson.access_token;
}

function buildFlatVariants(rawFlat: string): Set<string> {
  const clean = String(rawFlat || '').trim();
  const variants = new Set<string>();
  if (!clean) return variants;
  variants.add(clean.toLowerCase());
  const num = Number(clean);
  if (!Number.isNaN(num) && num > 0) {
    const asNum = String(num);
    variants.add(asNum.toLowerCase());
    variants.add(asNum.padStart(3, '0').toLowerCase());
  }
  return variants;
}

async function resolveTargetTokens(
  supabase: ReturnType<typeof createClient>,
  record: NotificationRecord
): Promise<DeviceTokenRow[]> {
  const targetType = String(record.target_type || 'ALL').toUpperCase();
  const targetValue = String(record.target_value || '').trim();

  const { data: activeTokens, error } = await supabase
    .from('user_device_tokens')
    .select('id, user_id, flat_no, fcm_token, device_type, is_active')
    .eq('is_active', true);

  if (error || !Array.isArray(activeTokens)) {
    return [];
  }

  if (targetType === 'ALL') {
    return activeTokens;
  }

  if (targetType === 'USER') {
    if (!targetValue) return [];
    return activeTokens.filter((t) => String(t.user_id) === targetValue);
  }

  if (targetType === 'FLAT') {
    if (!targetValue) return [];
    const targetVariants = buildFlatVariants(targetValue);

    // Match directly on token.flat_no or via user_flats mapping
    const { data: flatMappings } = await supabase
      .from('user_flats')
      .select('user_id, flat_no');

    const flatMatchedUserIds = new Set<string>();
    (flatMappings || []).forEach((fm) => {
      const fmVariants = buildFlatVariants(fm.flat_no);
      for (const v of fmVariants) {
        if (targetVariants.has(v)) {
          flatMatchedUserIds.add(String(fm.user_id));
          break;
        }
      }
    });

    return activeTokens.filter((tok) => {
      if (flatMatchedUserIds.has(String(tok.user_id))) return true;
      const tokVariants = buildFlatVariants(tok.flat_no || '');
      for (const v of tokVariants) {
        if (targetVariants.has(v)) return true;
      }
      return false;
    });
  }

  if (targetType === 'ROLE') {
    if (!targetValue) return [];
    const { data: roleProfiles } = await supabase
      .from('user_profiles')
      .select('id, role')
      .ilike('role', targetValue);

    const roleUserIds = new Set(
      (roleProfiles || []).map((p: { id: string }) => String(p.id))
    );
    return activeTokens.filter((tok) => roleUserIds.has(String(tok.user_id)));
  }

  return [];
}

Deno.serve(async (req) => {
  try {
    if (req.method !== 'POST') {
      return new Response(JSON.stringify({ error: 'Method not allowed' }), {
        status: 405,
        headers: { 'Content-Type': 'application/json' },
      });
    }

    const payload = await req.json();
    const record: NotificationRecord | undefined =
      payload?.record || payload?.notification || payload;

    if (!record?.title) {
      return new Response(JSON.stringify({ error: 'Missing notification record' }), {
        status: 400,
        headers: { 'Content-Type': 'application/json' },
      });
    }

    const supabaseUrl = Deno.env.get('SUPABASE_URL')!;
    const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
    const fcmProjectId = Deno.env.get('FCM_PROJECT_ID')!;
    const fcmClientEmail = Deno.env.get('FCM_CLIENT_EMAIL')!;
    const fcmPrivateKey = Deno.env.get('FCM_PRIVATE_KEY')!;

    if (!fcmProjectId || !fcmClientEmail || !fcmPrivateKey) {
      return new Response(
        JSON.stringify({ error: 'FCM secrets are not configured in Edge Function' }),
        { status: 500, headers: { 'Content-Type': 'application/json' } }
      );
    }

    const supabase = createClient(supabaseUrl, serviceRoleKey);
    const targets = await resolveTargetTokens(supabase, record);

    if (targets.length === 0) {
      return new Response(
        JSON.stringify({ ok: true, sent: 0, reason: 'No active target device tokens' }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      );
    }

    const accessToken = await getGoogleAccessToken(fcmClientEmail, fcmPrivateKey);
    const fcmUrl = `https://fcm.googleapis.com/v1/projects/${fcmProjectId}/messages:send`;

    const routeTo = record.route_to || '/';
    let sentCount = 0;
    const staleTokens: string[] = [];

    for (const target of targets) {
      const res = await fetch(fcmUrl, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${accessToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          message: {
            token: target.fcm_token,
            notification: {
              title: record.title,
              body: record.body || '',
            },
            data: {
              notification_id: String(record.id || ''),
              category: String(record.category || 'general'),
              route_to: String(routeTo),
              title: String(record.title),
              body: String(record.body || ''),
            },
            webpush: {
              fcm_options: {
                link: `./#${routeTo.startsWith('/') ? routeTo : `/${routeTo}`}`,
              },
            },
          },
        }),
      });

      if (res.ok) {
        sentCount += 1;
      } else {
        const errBody = await res.text();
        if (
          errBody.includes('UNREGISTERED') ||
          errBody.includes('registration-token-not-registered') ||
          errBody.includes('Requested entity was not found')
        ) {
          staleTokens.push(target.fcm_token);
        }
      }
    }

    if (staleTokens.length > 0) {
      await supabase
        .from('user_device_tokens')
        .update({ is_active: false, last_seen_at: new Date().toISOString() })
        .in('fcm_token', staleTokens);
    }

    return new Response(
      JSON.stringify({
        ok: true,
        totalTargets: targets.length,
        sent: sentCount,
        deactivatedStale: staleTokens.length,
      }),
      { status: 200, headers: { 'Content-Type': 'application/json' } }
    );
  } catch (err) {
    return new Response(
      JSON.stringify({ error: (err as Error)?.message || 'Unknown error' }),
      { status: 500, headers: { 'Content-Type': 'application/json' } }
    );
  }
});
