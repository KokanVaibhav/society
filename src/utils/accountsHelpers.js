// src/utils/accountsHelpers.js
export const PAGE_SIZE = 20;

export const DEFAULT_INCOME_CATEGORIES = [
  'Annual Fee',
  'Pujechi Fee',
  'Maintenance',
  'Rent',
  'Donation',
  'Jatra Fund',
  'Penalty / Interest',
];

export const DEFAULT_EXPENSE_CATEGORIES = [
  'Electricity',
  'Water Bill',
  'Repairs & Plumbing',
  'Cleaning & Security',
  'Jatra Expense',
];

export function buildSocietyRooms() {
  const rooms = [];
  const floors = [0, 100, 200, 300];
  floors.forEach((base) => {
    for (let n = 1; n <= 22; n += 1) {
      rooms.push(String(base + n));
    }
  });
  return rooms;
}

export const SOCIETY_ROOMS_88 = buildSocietyRooms();

export function getSystemYear() {
  return String(new Date().getFullYear());
}

export function getTodayIso() {
  return new Date().toISOString().slice(0, 10);
}

export function isCashMode(mode) {
  return String(mode || '').trim().toLowerCase() === 'cash';
}

export function isOnlineMode(mode) {
  const m = String(mode || '').trim().toLowerCase();
  return (
    m === 'upi' ||
    m === 'online' ||
    m === 'bank' ||
    m === 'bank transfer' ||
    m === 'cheque' ||
    m === 'neft' ||
    m === 'rtgs'
  );
}

export function buildEmptyEntryForm() {
  const sysYr = getSystemYear();
  return {
    id: null,
    invoice_no: '',
    year: sysYr,
    payment_year: sysYr,
    type: 'Income',
    category: 'Annual Fee',
    flat_no: '',
    amount: '',
    date: getTodayIso(),
    status: 'Paid',
    mode: 'UPI',
    description: '',
    note: '',
  };
}
