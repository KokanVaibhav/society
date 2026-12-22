// src/utils/cashbookHelpers.js
import { isCashMode, isOnlineMode } from './accountsHelpers';
import { evaluateModuleTimeLock } from './accessControlHelpers';

export const CASHBOOK_EVENTS = [
  { value: 'ALL', mr: 'सर्व (Annual)', en: 'All (Annual)' },
  { value: 'Puja', mr: 'पुजा महोत्सव', en: 'Puja Utsav' },
  { value: 'Holi', mr: 'होळी उत्सव', en: 'Holi Utsav' },
  { value: 'Jatra', mr: 'जागेवाला बाबा जत्रा', en: 'Jagewala Baba Jatra' },
];

const PUJA_KEYS = ['puja', 'pujechi', 'pujeche','पूजा', 'पूजेची', 'sponsor', 'प्रायोजक'];
const HOLI_KEYS = ['holi', 'होळी'];
const JATRA_KEYS = ['jatra', 'जत्रा', 'जागेवाला'];
const NON_EVENT_CATEGORIES = ['noc', 'rent', 'lease', 'annual fee', 'maintenance'];

export function isTransferEntry(row) {
  const t = String(row?.type || '').trim().toLowerCase();
  if (t === 'transfer' || t === 'contra') return true;
  const cat = String(row?.category || '').trim().toLowerCase();
  return (
    cat.includes('contra') ||
    cat.includes('cash deposit to bank') ||
    cat.includes('bank transfer')
  );
}

/**
 * Determines transfer direction for a single Transfer row:
 * - 'CASH_TO_ONLINE': deducts from Cash, adds to Bank/Online/UPI
 * - 'ONLINE_TO_CASH': deducts from Bank/Online/UPI, adds to Cash
 */
function getTransferDirection(row) {
  const mode = String(row?.mode || '').trim().toLowerCase();
  const hay = `${mode} ${row?.category || ''} ${row?.description || ''} ${row?.note || ''}`.toLowerCase();

  if (
    mode.includes('cash to bank') ||
    mode.includes('cash_to_bank') ||
    mode.includes('cash->bank') ||
    hay.includes('deposit to bank') ||
    hay.includes('cash to upi') ||
    hay.includes('cash to online')
  ) {
    return 'CASH_TO_ONLINE';
  }

  if (
    mode.includes('bank to cash') ||
    mode.includes('bank_to_cash') ||
    mode.includes('bank->cash') ||
    hay.includes('withdrawal') ||
    hay.includes('withdraw') ||
    hay.includes('bank to cash')
  ) {
    return 'ONLINE_TO_CASH';
  }

  // Default: if mode is Online/UPI/Bank, treat as Cash -> Bank; if Cash, treat as Bank -> Cash
  if (isOnlineMode(mode) || mode.includes('bank')) return 'CASH_TO_ONLINE';
  if (isCashMode(mode)) return 'ONLINE_TO_CASH';
  return 'CASH_TO_ONLINE';
}

/**
 * Matches an account row against selected festival/event ('ALL', 'Puja', 'Holi', 'Jatra').
 * Strict category-first matching prevents NOC/Rent/Annual rows (even if notes mention Puja)
 * and cross-event expenses (like Jatra Expenses) from leaking into Puja Utsav.
 */
export function matchesCashbookEvent(row, eventKey) {
  if (!eventKey || eventKey === 'ALL') return true;

  const cat = String(row?.category || '').trim().toLowerCase();
  const descNote = `${row?.description || ''} ${row?.note || ''}`.toLowerCase();

  if (NON_EVENT_CATEGORIES.some((k) => cat.includes(k))) {
    return false;
  }

  const hasJatra = JATRA_KEYS.some((k) => cat.includes(k.toLowerCase()));
  const hasHoli = HOLI_KEYS.some((k) => cat.includes(k.toLowerCase()));
  const hasPuja = PUJA_KEYS.some((k) => cat.includes(k.toLowerCase()));

  if (eventKey === 'Jatra') {
    if (hasPuja || hasHoli) return false;
    return (
      hasJatra ||
      JATRA_KEYS.some((k) => descNote.includes(k.toLowerCase()))
    );
  }

  if (eventKey === 'Holi') {
    if (hasPuja || hasJatra) return false;
    return (
      hasHoli ||
      HOLI_KEYS.some((k) => descNote.includes(k.toLowerCase()))
    );
  }

  if (eventKey === 'Puja') {
    if (hasJatra || hasHoli) return false;
    if (hasPuja) return true;
    return PUJA_KEYS.some((k) => descNote.includes(k.toLowerCase()));
  }

  return true;
}

/**
 * Classifies paid entries into Arrears Recovery vs Current Year for a selected year.
 */
export function splitArrearsAndCurrent(rows, selectedYear) {
  const targetYr = Number(selectedYear) || new Date().getFullYear();
  const arrears = [];
  const current = [];

  rows.forEach((r) => {
    const entryYear = Number(r.year) || targetYr;
    if (entryYear < targetYr) {
      arrears.push(r);
    } else {
      current.push(r);
    }
  });

  return {
    arrears,
    current,
    arrearsTotal: arrears.reduce((s, r) => s + (Number(r.amount) || 0), 0),
    currentTotal: current.reduce((s, r) => s + (Number(r.amount) || 0), 0),
  };
}

/**
 * Computes ledger totals, Cash vs Online split, Transfer/Contra adjustments,
 * and Opening/Closing balances (respecting optional cutoff year carry-forward).
 * Note: Only 'Paid' entries count as settled cashbook movement.
 */
export function computeCashbookLedger(
  allEntries,
  {
    selectedYear,
    eventKey,
    openingBalance = 0,
    openingCashBalance = null,
    openingOnlineBalance = null,
    openingBalanceCutoffYear = null,
  } = {}
) {
  const yrNum = Number(selectedYear) || new Date().getFullYear();
  const cutoffNum =
    openingBalanceCutoffYear !== null &&
    openingBalanceCutoffYear !== undefined &&
    openingBalanceCutoffYear !== ''
      ? Number(openingBalanceCutoffYear)
      : null;

  const paidRows = (allEntries || []).filter((r) => r.status === 'Paid');

  // Prior years net movement after cutoff year for automatic carry-forward
  let priorNet = 0;
  let priorCashNet = 0;
  let priorOnlineNet = 0;

  paidRows.forEach((r) => {
    const rYr = Number(r.year) || yrNum;
    const payYr = Number(r.payment_year) || rYr;
    const effectiveYr = Math.max(rYr, payYr);

    const isBeforeOrAtCutoff = cutoffNum !== null && effectiveYr <= cutoffNum;
    if (isBeforeOrAtCutoff || effectiveYr >= yrNum) return;

    const amt = Number(r.amount) || 0;
    if (isTransferEntry(r)) {
      const dir = getTransferDirection(r);
      if (dir === 'CASH_TO_ONLINE') {
        priorCashNet -= amt;
        priorOnlineNet += amt;
      } else {
        priorOnlineNet -= amt;
        priorCashNet += amt;
      }
      return;
    }

    if (r.type === 'Income') {
      priorNet += amt;
      if (isCashMode(r.mode)) priorCashNet += amt;
      else if (isOnlineMode(r.mode)) priorOnlineNet += amt;
    } else if (r.type === 'Expense') {
      priorNet -= amt;
      if (isCashMode(r.mode)) priorCashNet -= amt;
      else if (isOnlineMode(r.mode)) priorOnlineNet -= amt;
    }
  });

  const baseOpening = Number(openingBalance || 0);
  const effectiveOpening = baseOpening + priorNet;

  const hasSplitOpening =
    openingCashBalance !== null || openingOnlineBalance !== null;
  const effectiveCashOpening =
    (hasSplitOpening ? Number(openingCashBalance || 0) : baseOpening) + priorCashNet;
  const effectiveOnlineOpening =
    (hasSplitOpening ? Number(openingOnlineBalance || 0) : 0) + priorOnlineNet;

  // Entries belonging to selectedYear (either transaction year or payment_year)
  const yearRows = paidRows.filter((r) => {
    const rYr = Number(r.year) || yrNum;
    const payYr = Number(r.payment_year) || rYr;
    return rYr === yrNum || payYr === yrNum;
  });

  const eventRows = yearRows.filter((r) => matchesCashbookEvent(r, eventKey));

  const transfers = eventRows.filter((r) => isTransferEntry(r));
  const receipts = eventRows.filter((r) => !isTransferEntry(r) && r.type === 'Income');
  const payments = eventRows.filter((r) => !isTransferEntry(r) && r.type === 'Expense');

  let totalIn = 0;
  let cashIn = 0;
  let onlineIn = 0;

  receipts.forEach((r) => {
    const amt = Number(r.amount) || 0;
    totalIn += amt;
    if (isCashMode(r.mode)) cashIn += amt;
    else if (isOnlineMode(r.mode)) onlineIn += amt;
  });

  let totalOut = 0;
  let cashOut = 0;
  let onlineOut = 0;

  payments.forEach((r) => {
    const amt = Number(r.amount) || 0;
    totalOut += amt;
    if (isCashMode(r.mode)) cashOut += amt;
    else if (isOnlineMode(r.mode)) onlineOut += amt;
  });

  let cashTransferDelta = 0;
  let onlineTransferDelta = 0;

  transfers.forEach((r) => {
    const amt = Number(r.amount) || 0;
    const dir = getTransferDirection(r);
    if (dir === 'CASH_TO_ONLINE') {
      cashTransferDelta -= amt;
      onlineTransferDelta += amt;
    } else {
      onlineTransferDelta -= amt;
      cashTransferDelta += amt;
    }
  });

  const netDiff = totalIn - totalOut;
  const closingBalance = effectiveOpening + netDiff;
  const cashClosingBalance = effectiveCashOpening + cashIn - cashOut + cashTransferDelta;
  const onlineClosingBalance =
    effectiveOnlineOpening + onlineIn - onlineOut + onlineTransferDelta;

  const groupByCategory = (list) => {
    const map = {};
    list.forEach((item) => {
      const cat = String(item.category || 'Other').trim();
      if (!map[cat]) map[cat] = [];
      map[cat].push(item);
    });
    return Object.entries(map).map(([category, items]) => {
      const split = splitArrearsAndCurrent(items, yrNum);
      const total = items.reduce((s, x) => s + (Number(x.amount) || 0), 0);
      return {
        category,
        items,
        total,
        ...split,
      };
    });
  };

  return {
    effectiveOpening,
    effectiveCashOpening,
    effectiveOnlineOpening,
    totalIn,
    cashIn,
    onlineIn,
    totalOut,
    cashOut,
    onlineOut,
    cashTransferDelta,
    onlineTransferDelta,
    netDiff,
    closingBalance,
    cashClosingBalance,
    onlineClosingBalance,
    receipts,
    payments,
    transfers,
    incomeGroups: groupByCategory(receipts),
    expenseGroups: groupByCategory(payments),
  };
}

export function checkCashbookAccess(lockRule, { isSuperadmin = false, canEdit = false } = {}) {
  return evaluateModuleTimeLock(lockRule, { isSuperadmin, canEdit });
}

