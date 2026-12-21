// src/utils/pollHelpers.js

export const POLL_AUDIENCE_OPTIONS = [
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

export function normalizePollAudience(raw) {
  return String(raw || '').toUpperCase() === 'COMMITTEE'
    ? 'COMMITTEE'
    : 'ALL_RESIDENTS';
}

export function getPollAudienceLabel(audience, isMarathi = false) {
  const norm = normalizePollAudience(audience);
  const found =
    POLL_AUDIENCE_OPTIONS.find((a) => a.id === norm) || POLL_AUDIENCE_OPTIONS[0];
  return isMarathi ? found.labelMr : found.labelEn;
}

export function isPollClosed(poll) {
  if (!poll) return true;
  if (poll.is_active === false) return true;
  if (!poll.closes_at) return false;
  const end = new Date(poll.closes_at).getTime();
  return !Number.isNaN(end) && Date.now() > end;
}

export function formatPollDateTime(dateStr) {
  if (!dateStr) return '';
  const d = new Date(dateStr);
  if (Number.isNaN(d.getTime())) return String(dateStr);
  return d.toLocaleString('en-GB', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

/**
 * Aggregates vote counts per option and returns percentages + total votes.
 */
export function buildPollResults(options = [], votes = []) {
  const countMap = new Map();
  options.forEach((opt) => countMap.set(opt.id, 0));

  votes.forEach((v) => {
    if (!v?.option_id) return;
    countMap.set(v.option_id, (countMap.get(v.option_id) || 0) + 1);
  });

  const totalVotes = votes.length;

  const items = options.map((opt) => {
    const count = countMap.get(opt.id) || 0;
    const percent = totalVotes > 0 ? Math.round((count / totalVotes) * 100) : 0;
    return {
      ...opt,
      count,
      percent,
    };
  });

  return { totalVotes, items };
}
