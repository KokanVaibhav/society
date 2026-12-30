// src/utils/reports/yearSummaryHelpers.js

export const YEAR_PAGE_SIZE = 10;
export const YEAR_DETAIL_PAGE_SIZE = 15;
export const YEAR_SUBVIEW_STORAGE_KEY = 'kv_year_summary_selected_year_v1';

export function isCashMode(mode) {
  const m = String(mode || '').trim().toLowerCase();
  return m === 'cash' || m === 'रोख';
}

export function isTransferRow(row) {
  const t = String(row?.type || '').trim().toLowerCase();
  if (t === 'transfer' || t === 'contra') return true;
  const m = String(row?.mode || '').trim().toLowerCase();
  return (
    m === 'cash to bank' ||
    m === 'cash_to_bank' ||
    m === 'bank to cash' ||
    m === 'bank_to_cash'
  );
}

export function normalizeCode(val = '') {
  return String(val || '').trim().toUpperCase();
}

export function getStrictColumnYear(row, field) {
  const val = row?.[field];
  if (val === null || val === undefined) return '';
  return String(val).trim();
}

export function escapeHtml(val = '') {
  return String(val ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function readYearFromHash() {
  try {
    const hash = String(window.location.hash || '');
    const m = hash.match(/[?&]summaryYear=([^&]+)/i);
    if (m && m[1]) return decodeURIComponent(m[1]);
  } catch {
    // ignore
  }
  return '';
}

export function writeYearToHash(yearVal) {
  try {
    const rawHash = String(window.location.hash || '#');
    const [basePart, queryPart = ''] = rawHash.split('?');
    const params = new URLSearchParams(queryPart);
    if (yearVal) params.set('summaryYear', String(yearVal));
    else params.delete('summaryYear');
    const nextQuery = params.toString();
    const nextHash = `${basePart || '#'}${nextQuery ? `?${nextQuery}` : ''}`;
    if (nextHash !== rawHash) {
      window.history.pushState(null, '', nextHash);
    }
  } catch {
    // ignore
  }
}

export function buildYearSummaryDataset({
  records = [],
  yearFilter = 'ALL',
  paymentYearFilter = 'ALL',
  statusFilter = 'ALL',
}) {
  const map = new Map();

  (Array.isArray(records) ? records : []).forEach((r) => {
    if (!r || r.status === 'Deleted') return;
    if (statusFilter !== 'ALL' && r.status !== statusFilter) return;

    const rowYear = getStrictColumnYear(r, 'year');
    const rowPayYear = getStrictColumnYear(r, 'payment_year');

    if (yearFilter !== 'ALL' && rowYear !== String(yearFilter).trim()) return;
    if (paymentYearFilter !== 'ALL' && rowPayYear !== String(paymentYearFilter).trim()) {
      return;
    }

    const groupKey = rowYear || 'Unknown';
    if (!map.has(groupKey)) {
      map.set(groupKey, {
        year: groupKey,
        incomeCash: 0,
        incomeOnline: 0,
        expenseCash: 0,
        expenseOnline: 0,
        transferTotal: 0,
        pendingTotal: 0,
        requestedTotal: 0,
        txCount: 0,
        transactions: [],
      });
    }

    const row = map.get(groupKey);
    const amt = Number(r?.amount) || 0;
    row.txCount += 1;
    row.transactions.push(r);

    if (r?.status === 'Pending') {
      row.pendingTotal += amt;
      return;
    }
    if (r?.status === 'Requested') {
      row.requestedTotal += amt;
      return;
    }

    if (isTransferRow(r)) {
      row.transferTotal += amt;
      return;
    }

    const isCash = isCashMode(r?.mode);
    if (r?.type === 'Income') {
      if (isCash) row.incomeCash += amt;
      else row.incomeOnline += amt;
    } else if (r?.type === 'Expense') {
      if (isCash) row.expenseCash += amt;
      else row.expenseOnline += amt;
    }
  });

  const yearRows = Array.from(map.values())
    .map((r) => {
      const incomeTotal = r.incomeCash + r.incomeOnline;
      const expenseTotal = r.expenseCash + r.expenseOnline;
      return {
        ...r,
        transactions: r.transactions.sort((a, b) => {
          const dCmp = String(b?.date || '').localeCompare(String(a?.date || ''));
          if (dCmp !== 0) return dCmp;
          return String(b?.id || '').localeCompare(String(a?.id || ''));
        }),
        incomeTotal,
        expenseTotal,
        cashNet: r.incomeCash - r.expenseCash,
        onlineNet: r.incomeOnline - r.expenseOnline,
        netBalance: incomeTotal - expenseTotal,
      };
    })
    .sort((a, b) => {
      const numA = Number(a.year);
      const numB = Number(b.year);
      if (Number.isFinite(numA) && Number.isFinite(numB)) return numB - numA;
      return String(b.year).localeCompare(String(a.year));
    });

  const totals = yearRows.reduce(
    (acc, r) => ({
      incomeCash: acc.incomeCash + r.incomeCash,
      incomeOnline: acc.incomeOnline + r.incomeOnline,
      expenseCash: acc.expenseCash + r.expenseCash,
      expenseOnline: acc.expenseOnline + r.expenseOnline,
      incomeTotal: acc.incomeTotal + r.incomeTotal,
      expenseTotal: acc.expenseTotal + r.expenseTotal,
      transferTotal: acc.transferTotal + r.transferTotal,
      netBalance: acc.netBalance + r.netBalance,
      pendingTotal: acc.pendingTotal + r.pendingTotal,
    }),
    {
      incomeCash: 0,
      incomeOnline: 0,
      expenseCash: 0,
      expenseOnline: 0,
      incomeTotal: 0,
      expenseTotal: 0,
      transferTotal: 0,
      netBalance: 0,
      pendingTotal: 0,
    }
  );

  return { yearRows, totals };
}

export function filterYearTransactions(transactions = [], { modeTab = 'ALL', typeChip = 'ALL', search = '' } = {}) {
  const q = String(search || '').trim().toLowerCase();

  return (Array.isArray(transactions) ? transactions : []).filter((tx) => {
    const txIsTransfer = isTransferRow(tx);

    if (typeChip !== 'ALL') {
      if (typeChip === 'Transfer' && !txIsTransfer) return false;
      if (typeChip !== 'Transfer' && (txIsTransfer || tx?.type !== typeChip)) return false;
    }

    if (modeTab === 'CASH' && !isCashMode(tx?.mode) && !txIsTransfer) return false;
    if (modeTab === 'ONLINE' && (isCashMode(tx?.mode) || txIsTransfer)) return false;

    if (!q) return true;

    return (
      String(tx?.invoice_no || '').toLowerCase().includes(q) ||
      String(tx?.transaction_ref || '').toLowerCase().includes(q) ||
      String(tx?.category || '').toLowerCase().includes(q) ||
      String(tx?.flat_no || '').toLowerCase().includes(q) ||
      String(tx?.mode || '').toLowerCase().includes(q) ||
      String(tx?.status || '').toLowerCase().includes(q) ||
      String(tx?.date || '').toLowerCase().includes(q)
    );
  });
}
