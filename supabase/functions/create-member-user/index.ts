// supabase/functions/create-member-user/index.ts
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

interface MemberInput {
  email?: string;
  password?: string;
  full_name?: string;
  mobile?: string | null;
  global_role?: string;
  member_type?: string;
  designation?: string;
  flat_no?: string;
  occupancy?: string;
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }

  try {
    if (req.method !== 'POST') {
      return new Response(JSON.stringify({ error: 'Method not allowed' }), {
        status: 405,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    const supabaseUrl = Deno.env.get('SUPABASE_URL') ?? '';
    const anonKey = Deno.env.get('SUPABASE_ANON_KEY') ?? '';
    const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '';

    if (!supabaseUrl || !serviceRoleKey) {
      return new Response(
        JSON.stringify({ error: 'Supabase environment secrets are not configured' }),
        { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    // Verify caller is authenticated and has admin/superadmin role
    const authHeader = req.headers.get('Authorization') || '';
    const token = authHeader.replace(/^Bearer\s+/i, '').trim();

    if (!token) {
      return new Response(JSON.stringify({ error: 'Missing authorization token' }), {
        status: 401,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    const callerClient = createClient(supabaseUrl, anonKey || serviceRoleKey, {
      auth: { autoRefreshToken: false, persistSession: false },
      global: { headers: { Authorization: `Bearer ${token}` } },
    });

    const { data: callerUserData, error: callerErr } = await callerClient.auth.getUser(token);
    const callerId = callerUserData?.user?.id;

    if (callerErr || !callerId) {
      return new Response(JSON.stringify({ error: 'Invalid or expired session' }), {
        status: 401,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    const adminClient = createClient(supabaseUrl, serviceRoleKey, {
      auth: { autoRefreshToken: false, persistSession: false },
    });

    const { data: callerProfile } = await adminClient
      .from('user_profiles')
      .select('global_role')
      .eq('id', callerId)
      .maybeSingle();

    const callerRole = String(callerProfile?.global_role || '').toLowerCase();
    if (callerRole !== 'admin' && callerRole !== 'superadmin') {
      return new Response(JSON.stringify({ error: 'Only Admin or Superadmin can create users' }), {
        status: 403,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    const body = await req.json();
    const members: MemberInput[] = Array.isArray(body?.members) ? body.members : [body];

    const results = [];

    for (const item of members) {
      const email = String(item?.email || '').trim().toLowerCase();
      const password = String(item?.password || '').trim();
      const fullName = String(item?.full_name || '').trim();
      const mobile = item?.mobile ? String(item.mobile).trim() : null;
      const globalRole = item?.global_role || 'member';
      const memberType = item?.member_type || 'Resident';
      const designation = item?.designation || 'Resident';
      const flatNo = item?.flat_no ? String(item.flat_no).trim() : '';
      const occupancy = item?.occupancy || 'Owner';

      if (!email || password.length < 6) {
        results.push({
          email,
          ok: false,
          error: 'Valid email and temporary password (min 6 chars) required',
        });
        continue;
      }

      let userId = '';

      const { data: created, error: createErr } = await adminClient.auth.admin.createUser({
        email,
        password,
        email_confirm: true,
        user_metadata: {
          full_name: fullName,
          flat_no: flatNo || null,
        },
      });

      if (createErr) {
        const msg = String(createErr.message || '').toLowerCase();
        const exists = msg.includes('already') || msg.includes('registered');

        if (exists) {
          let foundUser = null;
          let page = 1;
          while (!foundUser && page <= 15) {
            const { data: listData } = await adminClient.auth.admin.listUsers({
              page,
              perPage: 100,
            });
            const users = listData?.users || [];
            foundUser = users.find((u) => (u.email || '').toLowerCase() === email) || null;
            if (users.length < 100) break;
            page += 1;
          }

          if (foundUser?.id) {
            userId = foundUser.id;
            await adminClient.auth.admin.updateUserById(userId, {
              password,
              email_confirm: true,
              user_metadata: {
                full_name: fullName || foundUser.user_metadata?.full_name,
                flat_no: flatNo || null,
              },
            });
          } else {
            results.push({ email, ok: false, error: createErr.message });
            continue;
          }
        } else {
          results.push({ email, ok: false, error: createErr.message });
          continue;
        }
      } else {
        userId = created?.user?.id || '';
      }

      if (!userId) {
        results.push({ email, ok: false, error: 'Could not resolve Auth user id' });
        continue;
      }

      const { error: profErr } = await adminClient.from('user_profiles').upsert(
        {
          id: userId,
          email,
          full_name: fullName || email.split('@')[0],
          mobile,
          global_role: globalRole,
          member_type: memberType,
          designation,
          status: 'active',
        },
        { onConflict: 'id' }
      );

      if (profErr) {
        results.push({ email, ok: false, error: profErr.message });
        continue;
      }

      if (flatNo) {
        await adminClient.from('user_flats').upsert(
          {
            user_id: userId,
            flat_no: flatNo,
            flat_role: globalRole,
            occupancy,
            is_primary: true,
          },
          { onConflict: 'user_id,flat_no' }
        );
      }

      results.push({
        email,
        user_id: userId,
        password,
        ok: true,
      });
    }

    return new Response(JSON.stringify({ results }), {
      status: 200,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  } catch (err) {
    return new Response(
      JSON.stringify({ error: (err as Error)?.message || 'Unexpected error' }),
      { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    );
  }
});
