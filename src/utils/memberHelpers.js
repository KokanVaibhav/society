// src/utils/memberHelpers.js
import { ROLES } from '../config/modulePermissions';

export const BASE_ROLE_OPTIONS = Object.values(ROLES);

export const MEMBER_TYPE_OPTIONS = [
  { value: 'Resident', mr: 'रहिवासी (Resident)', en: 'Resident' },
  { value: 'Committee', mr: 'कमिटी सदस्य (Committee)', en: 'Committee' },
  { value: 'Tenant', mr: 'भाडेकरू (Tenant)', en: 'Tenant' },
];

export const DESIGNATION_PRESETS_EN = [
  'President',
  'Vice President',
  'Secretary',
  'Joint Secretary',
  'Treasurer',
  'Committee Member',
  'Resident',
  'Tenant',
];

export const EMPTY_FORM = {
  authUid: '',
  fullName: '',
  email: '',
  mobile: '',
  initialPassword: '',
  globalRole: ROLES.MEMBERS,
  memberType: 'Resident',
  designation: 'Resident',
  flatNo: '',
  occupancy: 'Owner',
};

export function generateTempPassword(flatNo = '') {
  const cleanRoom = String(flatNo || '').replace(/[^a-zA-Z0-9]/g, '') || 'KV';
  const rand = Math.floor(100 + Math.random() * 900);
  return `KV@${cleanRoom}${rand}`;
}

export function sanitizeWhatsAppPhone(rawPhone) {
  const digits = String(rawPhone || '').replace(/\D/g, '');
  if (!digits) return '';
  if (digits.length === 10) return `91${digits}`;
  if (digits.startsWith('0') && digits.length === 11) return `91${digits.slice(1)}`;
  return digits;
}

export function getMemberType(profileRow) {
  if (!profileRow) return 'Resident';
  if (profileRow.member_type) return profileRow.member_type;
  if (profileRow.global_role === ROLES.ADMIN) return 'Committee';
  return 'Resident';
}

export function resolveAppUrl(appUrl = '') {
  const explicit = String(appUrl || '').trim();
  if (explicit) return explicit;
  if (typeof window !== 'undefined' && window.location?.origin) {
    return `${window.location.origin}/`;
  }
  return 'https://kokanvaibhav.github.io/society/#';
}

export function buildCredentialsWhatsAppMessage({
  fullName,
  email,
  password,
  appUrl = '',
  appName = 'Kokan Vaibhav',
  isMarathi = false,
}) {
  const resolvedUrl = resolveAppUrl(appUrl);

  if (isMarathi) {
    return [
      `नमस्कार ${fullName || 'सभासद'},`,
      `${appName} ॲपमध्ये तुमचे अकाउंट तयार झाले आहे.`,
      `ॲप लिंक: ${resolvedUrl}`,
      `ईमेल: ${email}`,
      `तात्पुरता पासवर्ड: ${password}`,
      `कृपया वरील लिंकवरून ॲपमध्ये लॉगिन करा आणि Profile पेजवर जाऊन तुमचा नवीन पासवर्ड सेट/बदला.`,
    ].join('\n');
  }

  return [
    `Hello ${fullName || 'Member'},`,
    `Your account on ${appName} has been created.`,
    `App Link: ${resolvedUrl}`,
    `Email: ${email}`,
    `Temporary Password: ${password}`,
    `Please log in via the link above and go to your Profile page to change/set your password.`,
  ].join('\n');
}
