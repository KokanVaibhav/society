// src/utils/cashbookHelpers.js
import { isCashMode, isOnlineMode } from './accountsHelpers';
import { evaluateModuleTimeLock } from './accessControlHelpers';

export const CASHBOOK_EVENTS = [
  { value: 'ALL', mr: 'सर्व (Annual)', en: 'All (Annual)' },
  { value: 'Puja', mr: 'पुजा महोत्सव', en: 'Puja Utsav' },
  { value: 'Holi', mr: 'होळी उत्सव', en: 'Holi Utsav' },
  { value: 'Jatra', mr: 'जागेवाला बाबा जत्रा', en: 'Jagewala Baba Jatra' },
];

const PUJA_KEYS = ['puja', 'pujechi', 'पूजा', 'पूजेची', 'sponsor', 'प्रायोजक'];
const HOLI_KEYS = ['holi', 'होळी'];
const JATRA_KEYS = ['jatra', 'जत्रा', 'जागेवाला'];

/**
 * Matches an account row against selected festival/event ('ALL', 'Puja', 'Holi', 'Jatra').
 */
export function matchesCashbookEvent(row, eventKey) {
  if (!eventKey || eventKey === 'ALL') return true;
  const hay = `${row.category || ''} ${row.description || ''} ${row.note || ''}`.toLowerCase();

  if (eventKey === 'Puja') {
    return PUJA_KEYS.some((k) => hay.includes(k.toLowerCase()));
  }
  if (eventKey === 'Holi') {
    return HOLI_KEYS.some((k) => hay.includes(k.toLowerCase()));
  }
  if (eventKey === 'Jatra') {
    return JATRA_KEYS.some((k) => hay.includes(k.toLowerCase()));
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
 * Computes ledger totals, Cash vs Online split, and Opening/Closing balances.
 * Note: Only 'Paid' entries count as settled cashbook movement.
 */
export function computeCashbookLedger(allEntries, { selectedYear, eventKey, openingBalance = 0 }) {
  const yrNum = Number(selectedYear) || new Date().getFullYear();

  const paidRows = (allEntries || []).filter((r) => r.status === 'Paid');

  // Prior years net movement for automatic carry-forward opening balance
  let priorNet = 0;
  paidRows.forEach((r) => {
    const rYr = Number(r.year) || yrNum;
    const payYr = Number(r.payment_year) || rYr;
    const effectiveYr = Math.max(rYr, payYr);
    if (effectiveYr < yrNum) {
      const amt = Number(r.amount) || 0;
      if (r.type === 'Income') priorNet += amt;
      else if (r.type === 'Expense') priorNet -= amt;
    }
  });

  const effectiveOpening = Number(openingBalance || 0) + priorNet;

  // Entries belonging to selectedYear (either transaction year or payment_year)
  const yearRows = paidRows.filter((r) => {
    const rYr = Number(r.year) || yrNum;
    const payYr = Number(r.payment_year) || rYr;
    return rYr === yrNum || payYr === yrNum;
  });

  const eventRows = yearRows.filter((r) => matchesCashbookEvent(r, eventKey));

  const receipts = eventRows.filter((r) => r.type === 'Income');
  const payments = eventRows.filter((r) => r.type === 'Expense');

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

  const netDiff = totalIn - totalOut;
  const closingBalance = effectiveOpening + netDiff;

  // Group receipts & payments by category for summary & detailed report sections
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
    totalIn,
    cashIn,
    onlineIn,
    totalOut,
    cashOut,
    onlineOut,
    netDiff,
    closingBalance,
    receipts,
    payments,
    incomeGroups: groupByCategory(receipts),
    expenseGroups: groupByCategory(payments),
  };
}

export function checkCashbookAccess(lockRule, { isSuperadmin = false, canEdit = false } = {}) {
  return evaluateModuleTimeLock(lockRule, { isSuperadmin, canEdit });
}
