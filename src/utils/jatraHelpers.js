// src/utils/jatraHelpers.js

export const DEFAULT_JATRA_SLUG = 'jatra_2026';
export const JATRA_EVENT_SLUG = DEFAULT_JATRA_SLUG;

export const BUILDING_NAME_OPTIONS = [
  'Kokan Vaibhav',
  'Hasan Building',
  'IHJC',
  'Outside',
];

export const USER_TYPE_OPTIONS = [
  'Owner',
  'Ex-Resident',
  'Tenant',
  'Ex-Tenant',
  'Guest',
];

export const CURRENT_STATUS_OPTIONS = [
  'Living Here',
  'Rented',
  'Left Society',
];

export const FOOD_CHOICE_OPTIONS = [
  'Mutton',
  'Chicken',
];

export const PAYMENT_STATUS_OPTIONS = [
  'Pending',
  'Paid',
  'Cancelled',
];

const DEVANAGARI_REGEX = /[\u0900-\u097F]/g;

export function hasDevanagari(text = '') {
  return /[\u0900-\u097F]/.test(String(text || ''));
}

export function stripDevanagari(text = '') {
  return String(text || '').replace(DEVANAGARI_REGEX, '');
}

export function sanitizeMobileInput(raw = '') {
  return String(raw || '').replace(/\D/g, '').slice(0, 10);
}

export function isValidIndianMobile(mobile = '') {
  return /^[6-9]\d{9}$/.test(String(mobile || '').trim());
}

export function calculateAmount(quantity = 1, ratePerQty = 0) {
  const qty = Math.max(1, parseInt(quantity, 10) || 1);
  const rate = Math.max(0, Number(ratePerQty) || 0);
  return qty * rate;
}

export function buildSearchTag({
  fullName = '',
  mobileNumber = '',
  buildingName = '',
  referenceName = '',
  foodChoice = '',
  userType = '',
  currentStatus = '',
} = {}) {
  return [
    fullName,
    mobileNumber,
    buildingName,
    referenceName,
    foodChoice,
    userType,
    currentStatus,
  ]
    .map((v) => String(v || '').trim().toLowerCase())
    .filter(Boolean)
    .join(' ');
}

export function validateJatraForm(form = {}) {
  const fullName = String(form.fullName || '').trim();
  const mobileNumber = sanitizeMobileInput(form.mobileNumber);
  const referenceName = String(form.referenceName || '').trim();
  const remarks = String(form.remarks || '').trim();

  if (!fullName) {
    return 'Please enter Full Name (English only).';
  }
  if (hasDevanagari(fullName)) {
    return 'Marathi/Devanagari typing is not allowed in Full Name. Please use English.';
  }
  if (!isValidIndianMobile(mobileNumber)) {
    return 'Please enter a valid 10-digit Indian mobile number (starting with 6-9).';
  }
  if (!referenceName) {
    return 'Please enter Room Number / Reference Name.';
  }
  if (hasDevanagari(referenceName) || hasDevanagari(remarks)) {
    return 'Marathi/Devanagari font is not allowed in this form. Please type in English only.';
  }
  return '';
}

export function mapRegistrationError(error) {
  if (!error) return '';
  const code = String(error.code || '');
  const msg = String(error.message || '').toLowerCase();

  if (code === '23505' || msg.includes('duplicate') || msg.includes('unique')) {
    return 'This mobile number is already registered for this event.';
  }
  if (code === '42501' || msg.includes('policy') || msg.includes('permission')) {
    return 'Registrations are currently closed by the committee.';
  }
  return error.message || 'Failed to save registration.';
}

export function formatJatraDate(dateStr) {
  if (!dateStr) return '-';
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
 * Extracts floor bucket for Kokan Vaibhav from room/ref number (e.g. 103 -> 1st Floor, G-1/4 -> Ground Floor)
 */
export function getKokanVaibhavFloor(referenceName = '', userType = '', currentStatus = '') {
  const raw = String(referenceName || '').trim().toUpperCase();
  const status = String(currentStatus || '').toLowerCase();
  const type = String(userType || '').toLowerCase();

  if (
    status.includes('rented') ||
    status.includes('left') ||
    type.includes('ex-') ||
    type.includes('guest') ||
    raw.startsWith('KV ') ||
    raw.startsWith('KV-')
  ) {
    const digitsOnly = raw.replace(/^KV[\s-]?/, '');
    if (!/^\d{3}$/.test(digitsOnly)) {
      return 'Kokan Vaibhav (Ex / Tenants / Guests)';
    }
  }

  const numMatch = raw.match(/\b(\d{1,3})\b/);
  if (numMatch) {
    const n = parseInt(numMatch[1], 10);
    if (n >= 100 && n < 200) return 'Kokan Vaibhav (1st Floor)';
    if (n >= 200 && n < 300) return 'Kokan Vaibhav (2nd Floor)';
    if (n >= 300 && n < 400) return 'Kokan Vaibhav (3rd Floor)';
    if (n >= 1 && n <= 50) return 'Kokan Vaibhav (Ground Floor)';
  }

  if (raw.startsWith('G') || raw.includes('GROUND')) {
    return 'Kokan Vaibhav (Ground Floor)';
  }
  return 'Kokan Vaibhav (Ex / Tenants / Guests)';
}

export function getGroupLabel(row = {}) {
  const extra = row?.extra_data || {};
  const building = String(extra.buildingName || 'Outside').trim();

  if (building.toLowerCase() === 'kokan vaibhav') {
    return getKokanVaibhavFloor(
      row.reference_name,
      extra.userType,
      extra.currentStatus
    );
  }
  return building || 'Outside';
}

export function buildJatraAnalysis(rows = []) {
  const list = Array.isArray(rows) ? rows : [];

  let totalCount = list.length;
  let totalQty = 0;
  let muttonQty = 0;
  let chickenQty = 0;
  let totalAmount = 0;
  let paidAmount = 0;
  let pendingAmount = 0;

  const groupMap = new Map();
  const userTypeMap = new Map();

  USER_TYPE_OPTIONS.forEach((t) => {
    userTypeMap.set(t, { label: t, count: 0, qty: 0, mutton: 0, chicken: 0 });
  });

  list.forEach((r) => {
    const extra = r?.extra_data || {};
    const qty = Math.max(1, Number(r.quantity) || 1);
    const amt = Number(r.amount) || 0;
    const food = extra.foodChoice === 'Chicken' ? 'Chicken' : 'Mutton';
    const status = r.payment_status || 'Pending';
    const userType = extra.userType || 'Guest';
    const group = getGroupLabel(r);

    totalQty += qty;
    if (food === 'Mutton') muttonQty += qty;
    else chickenQty += qty;

    totalAmount += amt;
    if (status === 'Paid') paidAmount += amt;
    if (status === 'Pending') pendingAmount += amt;

    if (!groupMap.has(group)) {
      groupMap.set(group, {
        group,
        count: 0,
        qty: 0,
        mutton: 0,
        chicken: 0,
        estimated: 0,
        received: 0,
        pending: 0,
        rows: [],
      });
    }
    const g = groupMap.get(group);
    g.count += 1;
    g.qty += qty;
    if (food === 'Mutton') g.mutton += qty;
    else g.chicken += qty;
    g.estimated += amt;
    if (status === 'Paid') g.received += amt;
    if (status === 'Pending') g.pending += amt;
    g.rows.push(r);

    if (!userTypeMap.has(userType)) {
      userTypeMap.set(userType, {
        label: userType,
        count: 0,
        qty: 0,
        mutton: 0,
        chicken: 0,
      });
    }
    const ut = userTypeMap.get(userType);
    ut.count += 1;
    ut.qty += qty;
    if (food === 'Mutton') ut.mutton += qty;
    else ut.chicken += qty;
  });

  const orderPriority = [
    'Hasan Building',
    'IHJC',
    'Kokan Vaibhav (Ground Floor)',
    'Kokan Vaibhav (1st Floor)',
    'Kokan Vaibhav (2nd Floor)',
    'Kokan Vaibhav (3rd Floor)',
    'Kokan Vaibhav (Ex / Tenants / Guests)',
    'Outside',
  ];

  const groups = Array.from(groupMap.values()).sort((a, b) => {
    const ia = orderPriority.indexOf(a.group);
    const ib = orderPriority.indexOf(b.group);
    if (ia !== -1 && ib !== -1) return ia - ib;
    if (ia !== -1) return -1;
    if (ib !== -1) return 1;
    return a.group.localeCompare(b.group);
  });

  return {
    totalCount,
    totalQty,
    muttonQty,
    chickenQty,
    totalAmount,
    paidAmount,
    pendingAmount,
    groups,
    userTypes: Array.from(userTypeMap.values()),
  };
}
