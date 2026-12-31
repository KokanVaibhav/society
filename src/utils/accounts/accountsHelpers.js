// src/utils/accountsHelpers.js
import { supabase } from '../../config/supabaseClient';

export const PAGE_SIZE = 20;
export const DATA_MIN_YEAR = 2012;
export const FETCH_BATCH_SIZE = 1000;
export const MAX_FETCH_ROWS = 50000;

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

export const TRANSFER_MODES = [
  'Cash to Bank',
  'Bank to Cash',
  'Bank to Bank',
  'Bank to Investment',
  'Investment to Bank',
];

export const BANK_ACCOUNT_OPTIONS = [
  { value: 'SARASWAT_BANK', mr: 'सारस्वत बँक (Saraswat)', en: 'Saraswat Bank' },
  { value: 'POST_SAVINGS', mr: 'पोस्ट सेव्हिंग्ज (Post)', en: 'Post Savings' },
  { value: 'SBI', mr: 'एसबीआय (SBI)', en: 'SBI' },
  { value: 'MAIN_BANK', mr: 'मुख्य बँक (Main Bank)', en: 'Main Bank' },
];

export const ACCOUNT_ENDPOINT_OPTIONS = [
  { value: 'CASH', mr: 'रोख (Cash in Hand)', en: 'Cash in Hand' },
  ...BANK_ACCOUNT_OPTIONS,
  { value: 'INVESTMENT_FD', mr: 'गुंतवणूक / FD', en: 'Investment / FD' },
];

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
  'SBI',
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

export function normalizeTransactionRef(ref = '') {
  return String(ref || '').trim().toUpperCase();
}

export function normalizeKey(val = '') {
  return String(val || '').trim().toLowerCase();
}

export function normalizeBankCode(raw = '') {
  const s = String(raw || '').trim().toUpperCase();
  if (!s) return '';
  if (s.includes('POST')) return 'POST_SAVINGS';
  if (s.includes('SARASWAT')) return 'SARASWAT_BANK';
  if (s === 'SBI' || s.includes('STATE BANK')) return 'SBI';
  if (s.includes('MAIN')) return 'MAIN_BANK';
  return s.replace(/[^A-Z0-9]+/g, '_').replace(/^_+|_+$/g, '');
}

export function buildBankAccountOptions(extraAccounts = []) {
  const map = new Map();
  BANK_ACCOUNT_OPTIONS.forEach((opt) => map.set(opt.value, { ...opt }));

  (Array.isArray(extraAccounts) ? extraAccounts : []).forEach((acc) => {
    const raw =
      typeof acc === 'string'
        ? acc
        : acc?.code || acc?.account_key || acc?.value || acc?.name || acc?.bank_name || '';
    const code = normalizeBankCode(raw);
    if (!code || code === 'CASH' || code === 'INVESTMENT_FD') return;
    if (!map.has(code)) {
      const label =
        typeof acc === 'object' && (acc?.name || acc?.bank_name)
          ? String(acc.name || acc.bank_name).trim()
          : toProperCase(code.replace(/_/g, ' '));
      map.set(code, { value: code, mr: label, en: label });
    }
  });

  return Array.from(map.values());
}

export function buildAccountEndpointOptions(extraBankAccounts = []) {
  const banks = buildBankAccountOptions(extraBankAccounts);
  return [
    { value: 'CASH', mr: 'रोख (Cash in Hand)', en: 'Cash in Hand' },
    ...banks,
    { value: 'INVESTMENT_FD', mr: 'गुंतवणूक / FD', en: 'Investment / FD' },
  ];
}

export function normalizeFlatToken(val = '') {
  return String(val || '')
    .trim()
    .toLowerCase()
    .replace(/^(flat|rm|room|unit|खोली|फ्लॅट)\s*#?\s*/i, '')
    .trim();
}

export function getAccountEndpointLabel(code = '', { marathi = false } = {}) {
  const clean = normalizeBankCode(code) || String(code || '').trim().toUpperCase();
  if (!clean) return '';
  if (clean === 'CASH') return marathi ? 'रोख (Cash in Hand)' : 'Cash in Hand';
  if (clean === 'INVESTMENT_FD') return marathi ? 'गुंतवणूक / FD' : 'Investment / FD';
  const found = BANK_ACCOUNT_OPTIONS.find((opt) => opt.value === clean);
  if (found) return marathi ? found.mr : found.en;
  return toProperCase(clean.replace(/_/g, ' '));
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

export function isBankToBankMode(mode) {
  const m = String(mode || '').trim().toLowerCase();
  return (
    m === 'bank to bank' ||
    m === 'bank_to_bank' ||
    m === 'bank->bank' ||
    m === 'bank -> bank'
  );
}

export function isCashToBankMode(mode) {
  const m = String(mode || '').trim().toLowerCase();
  return (
    m === 'cash to bank' ||
    m === 'cash_to_bank' ||
    m === 'cash->bank' ||
    m === 'cash -> bank'
  );
}

export function isBankToCashMode(mode) {
  const m = String(mode || '').trim().toLowerCase();
  return (
    m === 'bank to cash' ||
    m === 'bank_to_cash' ||
    m === 'bank->cash' ||
    m === 'bank -> cash'
  );
}

export function isBankToInvestmentMode(mode) {
  const m = String(mode || '').trim().toLowerCase();
  return (
    m === 'bank to investment' ||
    m === 'bank_to_investment' ||
    m === 'bank->investment' ||
    m === 'bank -> investment' ||
    m === 'bank to fd' ||
    m === 'bank_to_fd' ||
    m === 'bank->fd'
  );
}

export function isInvestmentToBankMode(mode) {
  const m = String(mode || '').trim().toLowerCase();
  return (
    m === 'investment to bank' ||
    m === 'investment_to_bank' ||
    m === 'investment->bank' ||
    m === 'investment -> bank' ||
    m === 'fd to bank' ||
    m === 'fd_to_bank' ||
    m === 'fd->bank'
  );
}

export function isTransferMode(mode) {
  return (
    isCashToBankMode(mode) ||
    isBankToCashMode(mode) ||
    isBankToBankMode(mode) ||
    isBankToInvestmentMode(mode) ||
    isInvestmentToBankMode(mode)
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
    from_account: '',
    to_account: 'SARASWAT_BANK',
    amount: '',
    date: getTodayIso(),
    status: 'Pending',
    mode: 'UPI',
    description: '',
    note: '',
  };
}

export function getStrictYear(row, field = 'year') {
  const val = row?.[field];
  if (val === null || val === undefined) return '';
  return String(val).trim();
}

export function matchesYearAndPaymentYear(row, yearFilter = 'ALL', paymentYearFilter = 'ALL') {
  if (yearFilter !== 'ALL' && getStrictYear(row, 'year') !== String(yearFilter).trim()) {
    return false;
  }
  if (
    paymentYearFilter !== 'ALL' &&
    getStrictYear(row, 'payment_year') !== String(paymentYearFilter).trim()
  ) {
    return false;
  }
  return true;
}

export async function fetchAllSocietyAccounts() {
  const allRows = [];
  let from = 0;

  while (from < MAX_FETCH_ROWS) {
    const to = from + FETCH_BATCH_SIZE - 1;
    const { data, error } = await supabase
      .from('society_accounts')
      .select('*')
      .or('status.is.null,status.neq.Deleted')
      .order('date', { ascending: false })
      .order('id', { ascending: false })
      .range(from, to);

    if (error) return { data: null, error };

    const chunk = Array.isArray(data) ? data : [];
    allRows.push(...chunk);

    if (chunk.length < FETCH_BATCH_SIZE) break;
    from += FETCH_BATCH_SIZE;
  }

  return { data: allRows, error: null };
}

export function computeAccountsSummary(entries = []) {
  const acc = {
    incomeTotal: 0,
    incomeCash: 0,
    incomeOnline: 0,
    expenseTotal: 0,
    expenseCash: 0,
    expenseOnline: 0,
    pendingTotal: 0,
    pendingCash: 0,
    pendingOnline: 0,
    transferTotal: 0,
    transferCashToBank: 0,
    transferBankToCash: 0,
    transferBankToBank: 0,
    transferBankToInvestment: 0,
    transferInvestmentToBank: 0,
  };

  (entries || []).forEach((row) => {
    const amt = Number(row.amount) || 0;
    const isTransfer =
      String(row.type || '').toLowerCase() === 'transfer' || isTransferMode(row.mode);

    if (isTransfer) {
      acc.transferTotal += amt;
      const fromAcc = String(row.from_account || '').trim().toUpperCase();
      const toAcc = String(row.to_account || '').trim().toUpperCase();

      if (isBankToInvestmentMode(row.mode) || toAcc === 'INVESTMENT_FD') {
        acc.transferBankToInvestment += amt;
      } else if (isInvestmentToBankMode(row.mode) || fromAcc === 'INVESTMENT_FD') {
        acc.transferInvestmentToBank += amt;
      } else if (isCashToBankMode(row.mode) || fromAcc === 'CASH') {
        acc.transferCashToBank += amt;
      } else if (isBankToCashMode(row.mode) || toAcc === 'CASH') {
        acc.transferBankToCash += amt;
      } else if (isBankToBankMode(row.mode)) {
        acc.transferBankToBank += amt;
      }
      return;
    }

    const cash = isCashMode(row.mode);
    const online = isOnlineMode(row.mode);

    if (row.type === 'Income') {
      acc.incomeTotal += amt;
      if (cash) acc.incomeCash += amt;
      else if (online) acc.incomeOnline += amt;
    }
    if (row.type === 'Expense') {
      acc.expenseTotal += amt;
      if (cash) acc.expenseCash += amt;
      else if (online) acc.expenseOnline += amt;
    }
    if (row.status === 'Pending' || row.status === 'Requested') {
      acc.pendingTotal += amt;
      if (cash) acc.pendingCash += amt;
      else if (online) acc.pendingOnline += amt;
    }
  });

  return acc;
}
