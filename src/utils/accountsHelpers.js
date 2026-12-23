// src/utils/accountsHelpers.js
export const PAGE_SIZE = 20;
export const DATA_MIN_YEAR = 2012;

export const DEFAULT_INCOME_CATEGORIES = [
  'Annual Fee',
  'Pujechi Fee',
  'NOC',
  'Sponsor',
  'Donation',
  'Penalty / Fine',
  'Interest',
  'Other Income',
];

export const DEFAULT_EXPENSE_CATEGORIES = [
  'Electricity / MSEB',
  'Water Bill',
  'Cleaning / Sweeper',
  'Security',
  'Repairs & Maintenance',
  'Puja / Festival',
  'Stationery & Printing',
  'Legal / Audit',
  'Other Expense',
];

export const TRANSFER_MODES = ['Cash to Bank', 'Bank to Cash'];

// 88 Society Rooms: Ground (1-22), 1st (101-122), 2nd (201-222), 3rd (301-322)
export const SOCIETY_ROOMS_88 = [
  ...Array.from({ length: 22 }, (_, i) => String(i + 1)),
  ...Array.from({ length: 22 }, (_, i) => String(101 + i)),
  ...Array.from({ length: 22 }, (_, i) => String(201 + i)),
  ...Array.from({ length: 22 }, (_, i) => String(301 + i)),
];

const UPPER_ACRONYMS = new Set([
  'NOC',
  'FD',
  'UPI',
  'NEFT',
  'RTGS',
  'IMPS',
  'BMC',
  'BEST',
  'MHADA',
  'AGM',
  'SGM',
  'GST',
  'PAN',
  'AMC',
]);

export function toProperCase(text = '') {
  const clean = String(text || '').trim();
  if (!clean) return '';
  return clean
    .split(/(\s+)/)
    .map((part) => {
      if (/^\s+$/.test(part)) return part;
      const upper = part.toUpperCase();
      if (UPPER_ACRONYMS.has(upper)) return upper;
      if (/\d/.test(part) && part.includes('-')) return upper;
      if (/^[a-zA-Z]/.test(part)) {
        return part.charAt(0).toUpperCase() + part.slice(1).toLowerCase();
      }
      return part;
    })
    .join('');
}

export function normalizeInvoiceNo(inv = '') {
  return String(inv || '').trim().toUpperCase();
}

export function normalizeKey(val = '') {
  return String(val || '').trim().toLowerCase();
}

export function normalizeFlatToken(val = '') {
  return String(val || '')
    .trim()
    .toLowerCase()
    .replace(/^(flat|rm|room|unit|खोली|फ्लॅट)\s*#?\s*/i, '')
    .trim();
}

// Strict column-based year (only `year` column, never `date`)
export function getRowYear(row) {
  if (row?.year !== null && row?.year !== undefined && String(row.year).trim() !== '') {
    return String(row.year).trim();
  }
  return '';
}

// Strict column-based payment year (only `payment_year` column)
export function getRowPaymentYear(row) {
  if (
    row?.payment_year !== null &&
    row?.payment_year !== undefined &&
    String(row.payment_year).trim() !== ''
  ) {
    return String(row.payment_year).trim();
  }
  return '';
}

export function getTodayIso() {
  return new Date().toISOString().slice(0, 10);
}

export function getSystemYear() {
  return String(new Date().getFullYear());
}

export function isTransferMode(mode) {
  const m = String(mode || '').trim().toLowerCase();
  return (
    m === 'cash to bank' ||
    m === 'cash_to_bank' ||
    m === 'bank to cash' ||
    m === 'bank_to_cash'
  );
}

export function isCashMode(mode) {
  const m = String(mode || '').trim().toLowerCase();
  return m === 'cash' || m === 'रोख';
}

export function isOnlineMode(mode) {
  const m = String(mode || '').trim().toLowerCase();
  return (
    m === 'upi' ||
    m === 'online' ||
    m === 'bank' ||
    m === 'neft' ||
    m === 'rtgs' ||
    m === 'imps' ||
    m === 'cheque' ||
    m === 'card'
  );
}

export function buildEmptyEntryForm() {
  const sysYear = getSystemYear();
  return {
    id: null,
    invoice_no: '',
    transaction_ref: '',
    year: sysYear,
    payment_year: sysYear,
    type: 'Income',
    category: 'Annual Fee',
    flat_no: '',
    amount: '',
    date: getTodayIso(),
    status: 'Pending',
    mode: 'UPI',
    description: '',
    note: '',
  };
}
