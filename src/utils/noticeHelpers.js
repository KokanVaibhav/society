// src/utils/noticeHelpers.js

export const NOTICE_TYPES = [
  { id: 'Notice', labelEn: 'Notice', labelMr: 'सूचना (Notice)' },
  { id: 'Alert', labelEn: 'Alert', labelMr: 'तातडीचा अलर्ट (Alert)' },
  { id: 'Events', labelEn: 'Events', labelMr: 'कार्यक्रम (Events)' },
  { id: 'Minutes', labelEn: 'Minutes', labelMr: 'इतिवृत्त (Minutes)' },
];

export const AUDIENCE_OPTIONS = [
  {
    id: 'ALL_RESIDENTS',
    labelEn: 'All Residents',
    labelMr: 'सर्व रहिवासी (All Residents)',
  },
  {
    id: 'COMMITTEE',
    labelEn: 'Committee Members',
    labelMr: 'कमिटी सदस्य (Committee)',
  },
];

export const VISIBILITY_OPTIONS = [
  {
    id: 'internal',
    labelEn: 'App Only (Internal)',
    labelMr: 'फक्त ॲपमध्ये (Internal)',
  },
  {
    id: 'public',
    labelEn: 'Public Website + App',
    labelMr: 'पब्लिक वेबसाईट + ॲप (Public)',
  },
];

export function normalizeNoticeType(raw) {
  const found = NOTICE_TYPES.find(
    (t) => t.id.toLowerCase() === String(raw || 'Notice').trim().toLowerCase()
  );
  return found ? found.id : 'Notice';
}

export function normalizeAudience(raw) {
  return String(raw || '').toUpperCase() === 'COMMITTEE'
    ? 'COMMITTEE'
    : 'ALL_RESIDENTS';
}

export function normalizeVisibility(raw) {
  return String(raw || '').toLowerCase() === 'public' ? 'public' : 'internal';
}

export function getNoticeTypeMeta(type, isMarathi = false) {
  const norm = normalizeNoticeType(type);
  const found = NOTICE_TYPES.find((t) => t.id === norm) || NOTICE_TYPES[0];
  return {
    id: found.id,
    label: isMarathi ? found.labelMr : found.labelEn,
  };
}

export function getAudienceLabel(audience, isMarathi = false) {
  const norm = normalizeAudience(audience);
  const found = AUDIENCE_OPTIONS.find((a) => a.id === norm) || AUDIENCE_OPTIONS[0];
  return isMarathi ? found.labelMr : found.labelEn;
}

export function getVisibilityLabel(visibility, isMarathi = false) {
  const norm = normalizeVisibility(visibility);
  const found = VISIBILITY_OPTIONS.find((v) => v.id === norm) || VISIBILITY_OPTIONS[0];
  return isMarathi ? found.labelMr : found.labelEn;
}

export function formatNoticeDate(dateStr) {
  if (!dateStr) return '-';
  const d = new Date(`${String(dateStr).slice(0, 10)}T00:00:00`);
  if (Number.isNaN(d.getTime())) return String(dateStr);
  return d.toLocaleDateString('en-GB', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

/**
 * Extracts floor number from flat_no (e.g., "103" -> "Floor 1", "002" -> "Ground", "1204" -> "Floor 12").
 */
export function getFloorGroupLabel(flatNo) {
  const digits = String(flatNo || '').replace(/\D/g, '');
  if (!digits) return 'Other';
  if (digits.length <= 2) return 'Ground Floor';
  const floorNum = Number(digits.slice(0, -2));
  if (Number.isNaN(floorNum) || floorNum === 0) return 'Ground Floor';
  return `Floor ${floorNum}`;
}

/**
 * Splits recipient list [{ email, flat_no, name }] into safe Gmail batches (max 24 per batch)
 * either floor-wise or sequential chunks so 88 emails are never blasted in one go.
 */
export function buildEmailBatches(recipients = [], mode = 'FLOOR', maxBatchSize = 24) {
  const valid = [];
  const seenEmails = new Set();

  recipients.forEach((r) => {
    const email = String(r?.email || '').trim().toLowerCase();
    if (!email || !email.includes('@') || seenEmails.has(email)) return;
    seenEmails.add(email);
    valid.push({
      email,
      flat_no: String(r?.flat_no || '').trim(),
      name: String(r?.name || '').trim(),
    });
  });

  if (valid.length === 0) return [];

  // Sort by flat_no ascending
  valid.sort((a, b) =>
    a.flat_no.localeCompare(b.flat_no, undefined, { numeric: true, sensitivity: 'base' })
  );

  if (mode === 'FLOOR') {
    const floorMap = new Map();
    valid.forEach((item) => {
      const floorKey = getFloorGroupLabel(item.flat_no);
      const list = floorMap.get(floorKey) || [];
      list.push(item);
      floorMap.set(floorKey, list);
    });

    const batches = [];
    Array.from(floorMap.entries()).forEach(([floorLabel, members]) => {
      for (let i = 0; i < members.length; i += maxBatchSize) {
        const chunk = members.slice(i, i + maxBatchSize);
        const partSuffix =
          members.length > maxBatchSize ? ` (Part ${Math.floor(i / maxBatchSize) + 1})` : '';
        batches.push({
          batchLabel: `${floorLabel}${partSuffix}`,
          recipients: chunk,
          emails: chunk.map((c) => c.email),
        });
      }
    });
    return batches;
  }

  // Sequential chunk mode (22-24 per batch)
  const batches = [];
  for (let i = 0; i < valid.length; i += maxBatchSize) {
    const chunk = valid.slice(i, i + maxBatchSize);
    batches.push({
      batchLabel: `Batch ${batches.length + 1} (${i + 1}-${i + chunk.length})`,
      recipients: chunk,
      emails: chunk.map((c) => c.email),
    });
  }
  return batches;
}

/**
 * Opens Gmail Web Compose in a new tab with Committee BCC batch prefilled.
 */
export function openGmailComposeForBatch({ bccEmails = [], notice }) {
  if (!bccEmails.length || !notice) return;
  const typeTag = normalizeNoticeType(notice.notice_type).toUpperCase();
  const dueLine = notice.due_date ? `\nDue / Event Date: ${formatNoticeDate(notice.due_date)}` : '';
  const subject = `[Kokan Vaibhav Society - ${typeTag}] ${notice.title}`;
  const body = `${notice.title}\n${'='.repeat(32)}${dueLine}\n\n${notice.body}\n\n--\nManaging Committee\nKokan Vaibhav Co-op. Housing Society Ltd.`;

  const url = `https://mail.google.com/mail/?view=cm&fs=1&bcc=${encodeURIComponent(
    bccEmails.join(',')
  )}&su=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;

  window.open(url, '_blank', 'noopener,noreferrer');
}
