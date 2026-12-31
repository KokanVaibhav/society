// src/utils/reports/bankRecoHelpers.js
import {
  buildBankAccountOptions,
  isBankToBankMode,
  isBankToCashMode,
  isBankToInvestmentMode,
  isCashToBankMode,
  isInvestmentToBankMode,
  isTransferMode,
  normalizeBankCode,
} from '../accounts/accountsHelpers';

export const BANK_PASSBOOK_PAGE_SIZE = 15;
export const BANK_MATCH_PAGE_SIZE = 15;

export function escapeHtml(val = '') {
  return String(val ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function isCashMode(mode) {
  const m = String(mode || '').trim().toLowerCase();
  return m === 'cash' || m === 'रोख';
}

export function isCashBlMode(mode) {
  const m = String(mode || '').trim().toLowerCase();
  return m === 'cash bl' || m === 'cash_bl' || m === 'backlog';
}

export function isUpiOrOnlineMode(mode) {
  const m = String(mode || '').trim().toLowerCase();
  if (!m || isCashBlMode(m)) return false;
  return !isCashMode(m);
}

export function isTransferEntry(row) {
  const t = String(row?.type || '').trim().toLowerCase();
  if (t === 'transfer' || t === 'contra') return true;
  if (isTransferMode(row?.mode)) return true;
  const cat = String(row?.category || '').trim().toLowerCase();
  return (
    cat.includes('contra') ||
    cat.includes('cash deposit to bank') ||
    cat.includes('bank withdrawal to cash') ||
    cat.includes('bank to bank') ||
    cat.includes('bank to investment') ||
    cat.includes('investment to bank')
  );
}

export function getTransferKind(row) {
  const mode = row?.mode;
  const fromAcc = String(row?.from_account || '').trim().toUpperCase();
  const toAcc = String(row?.to_account || '').trim().toUpperCase();

  if (isBankToInvestmentMode(mode) || toAcc === 'INVESTMENT_FD') return 'B_TO_I';
  if (isInvestmentToBankMode(mode) || fromAcc === 'INVESTMENT_FD') return 'I_TO_B';
  if (isBankToBankMode(mode)) return 'B_TO_B';
  if (isCashToBankMode(mode)) return 'C_TO_B';
  if (isBankToCashMode(mode)) return 'B_TO_C';
  if (fromAcc && toAcc && fromAcc !== 'CASH' && toAcc !== 'CASH') return 'B_TO_B';
  if (fromAcc === 'CASH' && toAcc && toAcc !== 'CASH') return 'C_TO_B';
  if (toAcc === 'CASH' && fromAcc && fromAcc !== 'CASH') return 'B_TO_C';
  return 'OTHER';
}

export function getStrictColumnYear(row, field) {
  const val = row?.[field];
  if (val === null || val === undefined) return '';
  return String(val).trim();
}

function parseJsonArrayIfNeeded(raw) {
  if (Array.isArray(raw)) return raw;
  if (typeof raw === 'string' && raw.trim()) {
    try {
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  }
  return [];
}

export function resolveOpeningBankAccounts(openingRows, paymentYearFilter) {
  const list = Array.isArray(openingRows) ? openingRows : [];
  if (list.length === 0) return [];

  const targetNum = Number(paymentYearFilter);
  const byYear = new Map();
  list.forEach((r) => byYear.set(Number(r.fiscal_year), r));

  const sortedDesc = [...list].sort((a, b) => Number(b.fiscal_year) - Number(a.fiscal_year));
  const exactRow = Number.isFinite(targetNum) ? byYear.get(targetNum) : null;
  const fallbackRow =
    sortedDesc.find((r) => !Number.isFinite(targetNum) || Number(r.fiscal_year) <= targetNum) ||
    sortedDesc[0];

  const exactBanks = parseJsonArrayIfNeeded(exactRow?.bank_accounts);
  const picked = exactBanks.length > 0 ? exactRow : fallbackRow;

  return parseJsonArrayIfNeeded(picked?.bank_accounts);
}

export function filterBankReconciliationRecords(
  records = [],
  { yearFilter = 'ALL', paymentYearFilter = 'ALL', statusFilter = 'ALL' } = {}
) {
  return (Array.isArray(records) ? records : []).filter((r) => {
    if (!r || r.status === 'Deleted') return false;
    if (statusFilter !== 'ALL' && r.status !== statusFilter) return false;

    const rowYear = getStrictColumnYear(r, 'year');
    const rowPayYear = getStrictColumnYear(r, 'payment_year');

    if (yearFilter !== 'ALL' && rowYear !== String(yearFilter).trim()) return false;
    if (paymentYearFilter !== 'ALL' && rowPayYear !== String(paymentYearFilter).trim()) {
      return false;
    }
    return true;
  });
}

export function buildBankReconciliationDataset({
  filteredRecords = [],
  openingRows = [],
  paymentYearFilter = 'ALL',
  openingOverrides = {},
  isMarathi = false,
}) {
  const openingBankList = resolveOpeningBankAccounts(openingRows, paymentYearFilter);
  const options = buildBankAccountOptions(openingBankList);
  const labelMap = new Map(options.map((o) => [o.value, isMarathi ? o.mr : o.en]));

  const bankMap = new Map();
  const txMap = new Map();

  const ensureBank = (code) => {
    const norm = normalizeBankCode(code);
    if (!norm) return null;
    if (!bankMap.has(norm)) {
      bankMap.set(norm, {
        code: norm,
        label: labelMap.get(norm) || norm,
        dbOpening: 0,
        opening: 0,
        income: 0,
        expense: 0,
        transferNet: 0,
        closing: 0,
        entryIds: new Set(),
      });
      txMap.set(norm, []);
    }
    return bankMap.get(norm);
  };

  openingBankList.forEach((b) => {
    const code = normalizeBankCode(b?.code || b?.account_key || b?.name || b?.bank_name);
    const item = ensureBank(code);
    if (item) {
      const val = Number(b?.balance ?? b?.amount ?? 0) || 0;
      item.dbOpening += val;
    }
  });

  const emptyTx = [];
  const emptyIds = new Set();
  let emptyNet = 0;

  const pushPassbookTx = (code, row, deposit, withdrawal, tag) => {
    const list = txMap.get(code) || [];
    list.push({
      id: row.id,
      date: row.date || '',
      invoice_no: row.invoice_no || '',
      transaction_ref: row.transaction_ref || '',
      flat_no: row.flat_no || '',
      category: row.category || '',
      description: row.description || '',
      note: row.note || '',
      mode: row.mode || '',
      type: row.type || '',
      tag,
      deposit,
      withdrawal,
      raw: row,
    });
    txMap.set(code, list);
  };

  filteredRecords
    .filter((r) => r.status === 'Paid')
    .forEach((r) => {
      const amt = Number(r?.amount) || 0;
      const rowId = String(r?.id ?? `${r?.date}-${r?.invoice_no}-${amt}`);
      const fromCode = normalizeBankCode(r?.from_account);
      const toCode = normalizeBankCode(r?.to_account);

      if (isTransferEntry(r)) {
        const kind = getTransferKind(r);
        if (kind === 'C_TO_B') {
          if (!toCode) {
            emptyIds.add(rowId);
            emptyNet += amt;
            emptyTx.push({ ...r, deposit: amt, withdrawal: 0, tag: 'C→B' });
          } else {
            const b = ensureBank(toCode);
            b.transferNet += amt;
            b.entryIds.add(rowId);
            pushPassbookTx(toCode, r, amt, 0, 'C→B');
          }
        } else if (kind === 'B_TO_C') {
          if (!fromCode) {
            emptyIds.add(rowId);
            emptyNet -= amt;
            emptyTx.push({ ...r, deposit: 0, withdrawal: amt, tag: 'B→C' });
          } else {
            const b = ensureBank(fromCode);
            b.transferNet -= amt;
            b.entryIds.add(rowId);
            pushPassbookTx(fromCode, r, 0, amt, 'B→C');
          }
        } else if (kind === 'B_TO_I') {
          if (!fromCode) {
            emptyIds.add(rowId);
            emptyNet -= amt;
            emptyTx.push({ ...r, deposit: 0, withdrawal: amt, tag: 'B→I' });
          } else {
            const b = ensureBank(fromCode);
            b.transferNet -= amt;
            b.entryIds.add(rowId);
            pushPassbookTx(fromCode, r, 0, amt, 'B→I');
          }
        } else if (kind === 'I_TO_B') {
          if (!toCode) {
            emptyIds.add(rowId);
            emptyNet += amt;
            emptyTx.push({ ...r, deposit: amt, withdrawal: 0, tag: 'I→B' });
          } else {
            const b = ensureBank(toCode);
            b.transferNet += amt;
            b.entryIds.add(rowId);
            pushPassbookTx(toCode, r, amt, 0, 'I→B');
          }
        } else if (kind === 'B_TO_B') {
          if (fromCode) {
            const bFrom = ensureBank(fromCode);
            bFrom.transferNet -= amt;
            bFrom.entryIds.add(rowId);
            pushPassbookTx(fromCode, r, 0, amt, 'B→B Out');
          } else {
            emptyIds.add(rowId);
            emptyNet -= amt;
          }
          if (toCode) {
            const bTo = ensureBank(toCode);
            bTo.transferNet += amt;
            bTo.entryIds.add(rowId);
            pushPassbookTx(toCode, r, amt, 0, 'B→B In');
          } else {
            emptyIds.add(rowId);
            emptyNet += amt;
          }
        }
        return;
      }

      if (isUpiOrOnlineMode(r?.mode)) {
        if (r.type === 'Income') {
          if (!toCode) {
            emptyIds.add(rowId);
            emptyNet += amt;
            emptyTx.push({ ...r, deposit: amt, withdrawal: 0, tag: 'Income' });
          } else {
            const b = ensureBank(toCode);
            b.income += amt;
            b.entryIds.add(rowId);
            pushPassbookTx(toCode, r, amt, 0, 'Income');
          }
        } else if (r.type === 'Expense') {
          if (!fromCode) {
            emptyIds.add(rowId);
            emptyNet -= amt;
            emptyTx.push({ ...r, deposit: 0, withdrawal: amt, tag: 'Expense' });
          } else {
            const b = ensureBank(fromCode);
            b.expense += amt;
            b.entryIds.add(rowId);
            pushPassbookTx(fromCode, r, 0, amt, 'Expense');
          }
        }
      }
    });

  const rows = Array.from(bankMap.values()).map((b) => {
    const hasOverride = Object.prototype.hasOwnProperty.call(openingOverrides, b.code);
    const opening = hasOverride ? Number(openingOverrides[b.code]) || 0 : b.dbOpening;
    const closing = Math.round((opening + b.income - b.expense + b.transferNet) * 100) / 100;
    return {
      ...b,
      opening,
      hasOverride,
      entryCount: b.entryIds.size,
      closing,
    };
  });

  const passbookMap = new Map();
  rows.forEach((b) => {
    const sorted = [...(txMap.get(b.code) || [])].sort((a, x) => {
      const d = String(a.date || '').localeCompare(String(x.date || ''));
      if (d !== 0) return d;
      return Number(a.id || 0) - Number(x.id || 0);
    });
    let bal = Number(b.opening) || 0;
    const withBal = sorted.map((t) => {
      bal =
        Math.round((bal + (Number(t.deposit) || 0) - (Number(t.withdrawal) || 0)) * 100) / 100;
      return { ...t, runningBalance: bal };
    });
    passbookMap.set(b.code, {
      opening: b.opening,
      dbOpening: b.dbOpening,
      hasOverride: b.hasOverride,
      closing: b.closing,
      rows: withBal,
    });
  });

  passbookMap.set('EMPTY', {
    opening: 0,
    dbOpening: 0,
    hasOverride: false,
    closing: Math.round(emptyNet * 100) / 100,
    rows: emptyTx.map((t) => ({
      ...t,
      tag: t.tag || t.type || 'Empty',
      runningBalance: 0,
    })),
  });

  return {
    bankTallyRows: rows,
    emptyBankSummary: { count: emptyIds.size, net: Math.round(emptyNet * 100) / 100 },
    passbookByBank: passbookMap,
  };
}

export function buildStatementMatchExportRows(bankRows = [], ledgerById = new Map()) {
  return (Array.isArray(bankRows) ? bankRows : []).map((b) => {
    const tx = b.matchedTxId ? ledgerById.get(String(b.matchedTxId)) : null;
    return {
      Bank_Date: b.date,
      Time: b.time || '',
      Ref: b.ref || '',
      Narration: b.narration,
      Amount: b.amount,
      Status: tx ? 'Matched' : 'Missing in App',
      Reason: b.matchReason || '',
      Invoice: tx?.invoice_no || '',
    };
  });
}

export function buildPassbookExportRows(passbookRows = []) {
  return (Array.isArray(passbookRows) ? passbookRows : []).map((r, i) => ({
    Sr: i + 1,
    Date: r.date,
    Type: r.tag,
    Invoice: r.invoice_no || '',
    Txn_Ref: r.transaction_ref || '',
    Description: r.description || r.category || '',
    Deposit: r.deposit || 0,
    Withdrawal: r.withdrawal || 0,
    Running_Balance: r.runningBalance,
  }));
}
