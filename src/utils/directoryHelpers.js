// src/utils/directoryHelpers.js

const DESIGNATION_RANK = [
  { match: ['chairman', 'president', 'अध्यक्ष'], rank: 1 },
  { match: ['secretary', 'चिटणीस', 'सचिव'], rank: 2 },
  { match: ['treasurer', 'खजिनदार', 'कोषाध्यक्ष'], rank: 3 },
  { match: ['committee', 'कमिटी', 'member', 'सदस्य', 'trustee'], rank: 4 },
];

export function getDesignationRank(designation = '', role = '') {
  const text = `${designation || ''} ${role || ''}`.toLowerCase();
  for (const item of DESIGNATION_RANK) {
    if (item.match.some((k) => text.includes(k))) {
      return item.rank;
    }
  }
  return 10;
}

/**
 * Checks whether a profile belongs to active committee / management
 * based on `designation` or `global_role` and `status === 'active'`.
 */
export function isActiveCommitteeMember(profile = {}) {
  const status = String(profile.status || 'active').trim().toLowerCase();
  if (status && status !== 'active') return false;

  const desig = String(profile.designation || '').trim().toLowerCase();
  const role = String(profile.global_role || '').trim().toLowerCase();

  if (
    ['admin', 'superadmin', 'committee', 'treasurer', 'secretary'].some((r) =>
      role.includes(r)
    )
  ) {
    return true;
  }

  return [
    'chairman',
    'president',
    'secretary',
    'treasurer',
    'committee',
    'अध्यक्ष',
    'चिटणीस',
    'सचिव',
    'खजिनदार',
    'कोषाध्यक्ष',
    'कमिटी',
    'सदस्य',
  ].some((k) => desig.includes(k));
}

export function normalizePhoneForLinks(rawPhone = '') {
  const digits = String(rawPhone || '').replace(/[^0-9]/g, '');
  if (!digits) return { telHref: '', waHref: '', display: '' };

  const waDigits =
    digits.length === 10
      ? `91${digits}`
      : digits.startsWith('0') && digits.length === 11
      ? `91${digits.slice(1)}`
      : digits;

  return {
    telHref: `tel:${digits}`,
    waHref: `https://wa.me/${waDigits}`,
    display: rawPhone,
  };
}
