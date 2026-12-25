// src/utils/cashbookHelpers.js
import {
  isBankToBankMode,
  isBankToCashMode,
  isBankToInvestmentMode,
  isCashMode,
  isCashToBankMode,
  isInvestmentToBankMode,
  isOnlineMode,
  isTransferMode,
} from './accountsHelpers';
import { evaluateModuleTimeLock } from './accessControlHelpers';

export const CASHBOOK_EVENTS = [
  { value: 'ALL', mr: 'सर्व (Annual)', en: 'All (Annual)' },
  { value: 'Puja', mr: 'पुजा महोत्सव', en: 'Puja Utsav' },
  { value: 'Holi', mr: 'होळी उत्सव', en: 'Holi Utsav' },
  { value: 'Jatra', mr: 'जागेवाला बाबा जत्रा', en: 'Jagewala Baba Jatra' },
];

const PUJA_KEYS = ['puja', 'pujechi', 'pujeche', 'पूजा', 'पूजेची', 'sponsor', 'प्रायोजक'];
const HOLI_KEYS = ['holi', 'होळी'];
const JATRA_KEYS = ['jatra', 'जत्रा', 'जागेवाला'];
const NON_EVENT_CATEGORIES = ['noc', 'rent', 'lease', 'annual fee', 'maintenance'];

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
    cat.includes('bank transfer') ||
    cat.includes('bank to investment') ||
    cat.includes('investment to bank')
  );
}

/**
 * Identifies Cash BL / backlog settlement transfers so they do not
 * double-deduct from Cash in Hand closing balance.
 */
export function isCashBacklogSettlementTransfer(row) {
  const mode = String(row?.mode || '').trim().toLowerCase();
  const hay = `${mode} ${row?.category || ''} ${row?.description || ''} ${row?.note || ''} ${row?.invoice_no || ''}`.toLowerCase();
  return (
    mode === 'cash bl' ||
    mode === 'cash_bl' ||
    hay.includes('cash bl') ||
    hay.includes('cash_bl') ||
    hay.includes('back log') ||
    hay.includes('backlog')
  );
}

/**
 * Determines transfer direction for a single Transfer row:
 * - 'CASH_TO_ONLINE': deducts from Cash, adds to Bank/Online/UPI
 * - 'ONLINE_TO_CASH': deducts from Bank/Online/UPI, adds to Cash
 * - 'BANK_TO_BANK': internal bank move (0 Cash/Online delta)
 * - 'BANK_TO_INVESTMENT': Bank/Post -> FD/Investment (0 Cash/Bank liquid delta)
 * - 'INVESTMENT_TO_BANK': FD/Investment -> Bank/Post (0 Cash/Bank liquid delta)
 */
export function getTransferDirection(row) {
  const mode = String(row?.mode || '').trim();
  const modeLower = mode.toLowerCase();
  const fromAcc = String(row?.from_account || '').trim().toUpperCase();
  const toAcc = String(row?.to_account || '').trim().toUpperCase();
  const hay = `${modeLower} ${row?.category || ''} ${row?.description || ''} ${row?.note || ''}`.toLowerCase();

  if (
    isBankToInvestmentMode(mode) ||
    toAcc === 'INVESTMENT_FD' ||
    hay.includes('bank to investment') ||
    hay.includes('bank_to_investment')
  ) {
    return 'BANK_TO_INVESTMENT';
  }

  if (
    isInvestmentToBankMode(mode) ||
    fromAcc === 'INVESTMENT_FD' ||
    hay.includes('investment to bank') ||
    hay.includes('investment_to_bank')
  ) {
    return 'INVESTMENT_TO_BANK';
  }

  if (isBankToBankMode(mode) || hay.includes('bank to bank') || hay.includes('bank_to_bank')) {
    return 'BANK_TO_BANK';
  }

  if (
    isCashToBankMode(mode) ||
    fromAcc === 'CASH' ||
    modeLower.includes('cash to bank') ||
    modeLower.includes('cash_to_bank') ||
    modeLower.includes('cash->bank') ||
    hay.includes('deposit to bank') ||
    hay.includes('cash to upi') ||
    hay.includes('cash to online')
  ) {
    return 'CASH_TO_ONLINE';
  }

  if (
    isBankToCashMode(mode) ||
    toAcc === 'CASH' ||
    modeLower.includes('bank to cash') ||
    modeLower.includes('bank_to_cash') ||
    modeLower.includes('bank->cash') ||
    hay.includes('withdrawal') ||
    hay.includes('withdraw') ||
    hay.includes('bank to cash')
  ) {
    return 'ONLINE_TO_CASH';
  }

  if (isOnlineMode(modeLower) || modeLower.includes('bank')) return 'BANK_TO_BANK';
  if (isCashMode(modeLower)) return 'ONLINE_TO_CASH';
  return 'CASH_TO_ONLINE';
}

function getEffectivePaymentYear(row, fallbackYear) {
  const rawPay = row?.payment_year;
  if (rawPay !== null && rawPay !== undefined && String(rawPay).trim() !== '') {
    const parsed = Number(rawPay);
    if (Number.isFinite(parsed)) return parsed;
  }
  const rawYr = row?.year;
  if (rawYr !== null && rawYr !== undefined && String(rawYr).trim() !== '') {
    const parsed = Number(rawYr);
    if (Number.isFinite(parsed)) return parsed;
  }
  return fallbackYear;
}

/**
 * Matches an account row against selected festival/event ('ALL', 'Puja', 'Holi', 'Jatra').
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
    return hasJatra || JATRA_KEYS.some((k) => descNote.includes(k.toLowerCase()));
  }

  if (eventKey === 'Holi') {
    if (hasPuja || hasJatra) return false;
    return hasHoli || HOLI_KEYS.some((k) => descNote.includes(k.toLowerCase()));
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
 * Investment opening metadata, and Opening/Closing balances strictly for the active period.
 */
export function computeCashbookLedger(
  allEntries,
  {
    selectedYear,
    eventKey,
    openingBalance = 0,
    openingCashBalance = null,
    openingOnlineBalance = null,
    openingInvestmentBalance = 0,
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

  let priorNet = 0;
  let priorCashNet = 0;
  let priorOnlineNet = 0;

  paidRows.forEach((r) => {
    const payYr = getEffectivePaymentYear(r, yrNum);
    const isBeforeOrAtCutoff = cutoffNum !== null && payYr <= cutoffNum;
    if (isBeforeOrAtCutoff || payYr >= yrNum) return;

    const amt = Number(r.amount) || 0;
    if (isTransferEntry(r)) {
      if (isCashBacklogSettlementTransfer(r)) return;
      const dir = getTransferDirection(r);
      if (dir === 'CASH_TO_ONLINE') {
        priorCashNet -= amt;
        priorOnlineNet += amt;
      } else if (dir === 'ONLINE_TO_CASH') {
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

  const hasSplitOpening =
    openingCashBalance !== null || openingOnlineBalance !== null;
  const baseCashOpening = hasSplitOpening
    ? Number(openingCashBalance || 0)
    : Number(openingBalance || 0);
  const baseOnlineOpening = hasSplitOpening
    ? Number(openingOnlineBalance || 0)
    : 0;
  const baseInvestmentOpening = Number(openingInvestmentBalance || 0);

  const effectiveCashOpening = baseCashOpening + priorCashNet;
  const effectiveOnlineOpening = baseOnlineOpening + priorOnlineNet;
  const effectiveOpening = hasSplitOpening
    ? effectiveCashOpening + effectiveOnlineOpening
    : Number(openingBalance || 0) + priorNet;
  const totalAssetOpening = effectiveOpening + baseInvestmentOpening;

  // Strict payment_year match for the selected period
  const yearRows = paidRows.filter((r) => getEffectivePaymentYear(r, yrNum) === yrNum);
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
  let transferTotal = 0;
  let transferCashToBank = 0;
  let transferBankToCash = 0;
  let transferBankToBank = 0;
  let transferBankToInvestment = 0;
  let transferInvestmentToBank = 0;
  let transferBacklogSettlement = 0;

  transfers.forEach((r) => {
    const amt = Number(r.amount) || 0;
    transferTotal += amt;
    const dir = getTransferDirection(r);

    if (dir === 'BANK_TO_INVESTMENT') {
      transferBankToInvestment += amt;
      return;
    }
    if (dir === 'INVESTMENT_TO_BANK') {
      transferInvestmentToBank += amt;
      return;
    }
    if (dir === 'CASH_TO_ONLINE') {
      transferCashToBank += amt;
      if (isCashBacklogSettlementTransfer(r)) {
        transferBacklogSettlement += amt;
      } else {
        cashTransferDelta -= amt;
        onlineTransferDelta += amt;
      }
    } else if (dir === 'ONLINE_TO_CASH') {
      transferBankToCash += amt;
      onlineTransferDelta -= amt;
      cashTransferDelta += amt;
    } else {
      transferBankToBank += amt;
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
    return Object.entries(map)
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([category, items]) => {
        const sortedItems = [...items].sort((a, b) => {
          const dCmp = String(b?.date || '').localeCompare(String(a?.date || ''));
          if (dCmp !== 0) return dCmp;
          return String(b?.id || '').localeCompare(String(a?.id || ''));
        });
        const split = splitArrearsAndCurrent(sortedItems, yrNum);
        const total = sortedItems.reduce((s, x) => s + (Number(x.amount) || 0), 0);
        return {
          category,
          items: sortedItems,
          total,
          ...split,
        };
      });
  };

  return {
    effectiveOpening,
    effectiveCashOpening,
    effectiveOnlineOpening,
    openingInvestmentBalance: baseInvestmentOpening,
    totalAssetOpening,
    totalIn,
    cashIn,
    onlineIn,
    totalOut,
    cashOut,
    onlineOut,
    transferTotal,
    transferCashToBank,
    transferBankToCash,
    transferBankToBank,
    transferBankToInvestment,
    transferInvestmentToBank,
    transferBacklogSettlement,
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
