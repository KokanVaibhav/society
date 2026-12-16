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
  return digits;
}

export function getMemberType(profileRow) {
  if (!profileRow) return 'Resident';
  if (profileRow.member_type) return profileRow.member_type;
  if (profileRow.global_role === ROLES.ADMIN) return 'Committee';
  return 'Resident';
}

export function buildCredentialsWhatsAppMessage({
  fullName,
  email,
  password,
  appName = 'Kokan Vaibhav',
  isMarathi = false,
}) {
  if (isMarathi) {
    return [
      `नमस्कार ${fullName || 'सभासद'},`,
      `${appName} ॲपमध्ये तुमचे अकाउंट तयार झाले आहे.`,
      `ईमेल: ${email}`,
      `तात्पुरता पासवर्ड: ${password}`,
      `कृपया ॲपमध्ये लॉगिन करून Profile पेजवर जा आणि तुमचा नवीन पासवर्ड सेट/बदला.`,
    ].join('\n');
  }

  return [
    `Hello ${fullName || 'Member'},`,
    `Your account on ${appName} has been created.`,
    `Email: ${email}`,
    `Temporary Password: ${password}`,
    `Please log in and go to your Profile page to change/set your password.`,
  ].join('\n');
}
