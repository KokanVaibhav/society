// src/utils/accounts/accountEntryFormHelpers.js
import { getSystemYear } from './accountsHelpers';

// [SECTION: CONSTANTS START]
export const UPPER_ACRONYMS = new Set([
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

export const TRANSFER_CATEGORIES = [
  'Cash Deposit to Bank',
  'Bank Withdrawal to Cash',
  'Bank to Bank Transfer',
  'Bank to Investment / FD',
  'Investment / FD to Bank',
  'Member Advance / Imprest',
  'Advance Return / Settlement',
];
// [SECTION: CONSTANTS END]

// [SECTION: TEXT & REF NORMALIZERS START]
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

export function isCashModeValue(mode = '') {
  const m = String(mode || '').trim().toLowerCase();
  return m === 'cash' || m === 'रोख';
}

export function formatAdvanceShortCode(advanceId = '') {
  const clean = String(advanceId || '').trim();
  if (!clean) return 'ADV';
  return `ADV-${clean.slice(0, 6).toUpperCase()}`;
}
// [SECTION: TEXT & REF NORMALIZERS END]

// [SECTION: TRANSFER & YEAR HELPERS START]
export function inferTransferMode(fromAcc = '', toAcc = '', fallback = 'Bank to Bank') {
  const from = String(fromAcc || '').trim().toUpperCase();
  const to = String(toAcc || '').trim().toUpperCase();
  if (!from || !to) return fallback;
  if (to === 'INVESTMENT_FD' && from !== 'INVESTMENT_FD') return 'Bank to Investment';
  if (from === 'INVESTMENT_FD' && to !== 'INVESTMENT_FD') return 'Investment to Bank';
  if (to === 'MEMBER_ADVANCE') {
    return from === 'CASH' ? 'Cash to Bank' : 'Bank to Bank';
  }
  if (from === 'MEMBER_ADVANCE') {
    return to === 'CASH' ? 'Bank to Cash' : 'Bank to Bank';
  }
  if (from === 'CASH' && to !== 'CASH') return 'Cash to Bank';
  if (to === 'CASH' && from !== 'CASH') return 'Bank to Cash';
  if (from !== 'CASH' && to !== 'CASH') return 'Bank to Bank';
  return fallback;
}

export function getTransferModeLabel(mode) {
  if (mode === 'Cash to Bank') return 'Cash → Bank/UPI';
  if (mode === 'Bank to Cash') return 'Bank/UPI → Cash';
  if (mode === 'Bank to Investment') return 'Bank → Investment / FD';
  if (mode === 'Investment to Bank') return 'Investment / FD → Bank';
  return 'Bank → Bank';
}

export function resolveFinalPaymentYear(form, isSuperadmin) {
  const sysYearNum = Number(getSystemYear());
  return isSuperadmin ? Number(form?.payment_year) || sysYearNum : sysYearNum;
}
// [SECTION: TRANSFER & YEAR HELPERS END]

// [SECTION: OPEN ADVANCE BALANCES (CASH + BANK/UPI) START]
function isAdvanceIssueRow(row) {
  const typeLower = String(row?.type || '').trim().toLowerCase();
  const toAcc = String(row?.to_account || '').trim().toUpperCase();
  const catLower = String(row?.category || '').trim().toLowerCase();
  return (
    typeLower === 'transfer' &&
    (toAcc === 'MEMBER_ADVANCE' ||
      (catLower.includes('advance') && !catLower.includes('return')))
  );
}

function isAdvanceReturnRow(row) {
  const typeLower = String(row?.type || '').trim().toLowerCase();
  const fromAcc = String(row?.from_account || '').trim().toUpperCase();
  const catLower = String(row?.category || '').trim().toLowerCase();
  return (
    typeLower === 'transfer' &&
    (fromAcc === 'MEMBER_ADVANCE' || catLower.includes('return'))
  );
}

function isRowCashBucket(row, fallbackFromAccount = '') {
  if (isCashModeValue(row?.mode)) return true;
  const fromAcc = String(row?.from_account || fallbackFromAccount || '')
    .trim()
    .toUpperCase();
  return fromAcc === 'CASH';
}

export function computeMemberAdvanceBalances(entries = [], userId = '') {
  const targetUserId = String(userId || '').trim();
  const rows = Array.isArray(entries)
    ? entries.filter((r) => r && r.status !== 'Deleted')
    : [];

  const advances = rows.filter((row) => {
    if (!isAdvanceIssueRow(row)) return false;
    if (!targetUserId) return true;
    return String(row.assigned_to_user_id || '').trim() === targetUserId;
  });

  const advanceMap = new Map();
  let cashIssued = 0;
  let bankIssued = 0;

  advances.forEach((adv) => {
    const amt = Number(adv.amount) || 0;
    const isCash = isRowCashBucket(adv);
    if (isCash) cashIssued += amt;
    else bankIssued += amt;

    advanceMap.set(String(adv.id), {
      id: adv.id,
      assignedToUserId: adv.assigned_to_user_id || '',
      date: adv.date || '',
      mode: adv.mode || (isCash ? 'Cash' : 'UPI'),
      fromAccount: adv.from_account || (isCash ? 'CASH' : 'SARASWAT_BANK'),
      isCash,
      issuedAmount: amt,
      expenseUsed: 0,
      returnedAmount: 0,
      remainingAmount: amt,
      status: adv.status || 'Paid',
      raw: adv,
    });
  });

  let cashUsed = 0;
  let bankUsed = 0;

  rows.forEach((row) => {
    const parentId = String(row.parent_advance_id || '').trim();
    if (!parentId || !advanceMap.has(parentId)) return;

    const advItem = advanceMap.get(parentId);
    const amt = Number(row.amount) || 0;
    const typeLower = String(row.type || '').trim().toLowerCase();

    if (typeLower === 'expense') {
      advItem.expenseUsed += amt;
      const useCashBucket =
        isCashModeValue(row.mode) || (!row.from_account && advItem.isCash);
      if (useCashBucket) cashUsed += amt;
      else bankUsed += amt;
    } else if (isAdvanceReturnRow(row)) {
      advItem.returnedAmount += amt;
      const returnCashBucket =
        isCashModeValue(row.mode) ||
        String(row.to_account || '').trim().toUpperCase() === 'CASH';
      if (returnCashBucket) cashUsed += amt;
      else bankUsed += amt;
    }
  });

  const items = Array.from(advanceMap.values()).map((item) => {
    const remaining =
      Math.round((item.issuedAmount - item.expenseUsed - item.returnedAmount) * 100) / 100;
    return {
      ...item,
      remainingAmount: remaining,
    };
  });

  const cashBalance = Math.round((cashIssued - cashUsed) * 100) / 100;
  const bankBalance = Math.round((bankIssued - bankUsed) * 100) / 100;
  const totalOpenBalance = Math.round((cashBalance + bankBalance) * 100) / 100;

  return {
    cashIssued,
    bankIssued,
    cashUsed,
    bankUsed,
    cashBalance,
    bankBalance,
    totalOpenBalance,
    items,
  };
}

export function getOpenAdvanceOptions(entries = [], userId = '') {
  const { items } = computeMemberAdvanceBalances(entries, userId);
  return items.filter((item) => item.remainingAmount > 0);
}
// [SECTION: OPEN ADVANCE BALANCES (CASH + BANK/UPI) END]

// [SECTION: AUTO EDIT REASON START]
export function buildAutoEditReason(snapshot, current, isMarathi) {
  if (!snapshot || !current) return '';
  const changes = [];

  const oldAmt = Number(snapshot.amount) || 0;
  const newAmt = Number(current.amount) || 0;
  if (oldAmt !== newAmt) {
    changes.push(
      isMarathi
        ? `रक्कम: ₹${oldAmt.toLocaleString('en-IN')} → ₹${newAmt.toLocaleString('en-IN')}`
        : `Amount: ₹${oldAmt.toLocaleString('en-IN')} → ₹${newAmt.toLocaleString('en-IN')}`
    );
  }

  const oldMode = String(snapshot.mode || '').trim();
  const newMode = String(current.mode || '').trim();
  if (oldMode !== newMode) {
    changes.push(isMarathi ? `मोड: ${oldMode} → ${newMode}` : `Mode: ${oldMode} → ${newMode}`);
  }

  const oldStatus = String(snapshot.status || '').trim();
  const newStatus = String(current.status || '').trim();
  if (oldStatus !== newStatus) {
    changes.push(
      isMarathi ? `स्टेटस: ${oldStatus} → ${newStatus}` : `Status: ${oldStatus} → ${newStatus}`
    );
  }

  const oldCat = String(snapshot.category || '').trim();
  const newCat = String(current.category || '').trim();
  if (oldCat !== newCat) {
    changes.push(
      isMarathi ? `कॅटेगरी: ${oldCat} → ${newCat}` : `Category: ${oldCat} → ${newCat}`
    );
  }

  const oldDate = String(snapshot.date || '').trim();
  const newDate = String(current.date || '').trim();
  if (oldDate !== newDate) {
    changes.push(isMarathi ? `तारीख: ${oldDate} → ${newDate}` : `Date: ${oldDate} → ${newDate}`);
  }

  const oldFlat = String(snapshot.flat_no || '').trim();
  const newFlat = String(current.flat_no || '').trim();
  if (oldFlat !== newFlat) {
    changes.push(
      isMarathi
        ? `फ्लॅट: ${oldFlat || '-'} → ${newFlat || '-'}`
        : `Flat: ${oldFlat || '-'} → ${newFlat || '-'}`
    );
  }

  const oldAssignee = String(snapshot.assigned_to_user_id || '').trim();
  const newAssignee = String(current.assigned_to_user_id || '').trim();
  if (oldAssignee !== newAssignee) {
    changes.push(isMarathi ? 'Advance Member बदलला' : 'Assigned member updated');
  }

  const oldParentAdv = String(snapshot.parent_advance_id || '').trim();
  const newParentAdv = String(current.parent_advance_id || '').trim();
  if (oldParentAdv !== newParentAdv) {
    changes.push(isMarathi ? 'Advance Link बदलला' : 'Linked advance updated');
  }

  const oldFrom = String(snapshot.from_account || '').trim();
  const newFrom = String(current.from_account || '').trim();
  if (oldFrom !== newFrom) {
    changes.push(`From: ${oldFrom || '-'} → ${newFrom || '-'}`);
  }

  const oldTo = String(snapshot.to_account || '').trim();
  const newTo = String(current.to_account || '').trim();
  if (oldTo !== newTo) {
    changes.push(`To: ${oldTo || '-'} → ${newTo || '-'}`);
  }

  const oldInv = normalizeInvoiceNo(snapshot.invoice_no);
  const newInv = normalizeInvoiceNo(current.invoice_no);
  if (oldInv !== newInv) {
    changes.push(isMarathi ? 'पावती बदलली' : 'Invoice updated');
  }

  const oldRef = normalizeTransactionRef(snapshot.transaction_ref);
  const newRef = normalizeTransactionRef(current.transaction_ref);
  if (oldRef !== newRef) {
    changes.push(isMarathi ? 'Txn Ref बदलला' : 'Txn Ref updated');
  }

  const oldDesc = String(snapshot.description || '').trim();
  const newDesc = String(current.description || '').trim();
  if (oldDesc !== newDesc) {
    changes.push(isMarathi ? 'तपशील (Description) बदलला' : 'Description updated');
  }

  const oldNote = String(snapshot.note || '').trim();
  const newNote = String(current.note || '').trim();
  if (oldNote !== newNote) {
    changes.push(isMarathi ? 'टीप (Note) बदलली' : 'Note updated');
  }

  return changes.join(' | ');
}
// [SECTION: AUTO EDIT REASON END]
