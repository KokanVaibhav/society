// src/utils/cashbookHelpers.js
import {
  buildBankAccountOptions,
  isBankToBankMode,
  isBankToCashMode,
  isBankToInvestmentMode,
  isCashMode,
  isCashToBankMode,
  isInvestmentToBankMode,
  isOnlineMode,
  isTransferMode,
  normalizeBankCode,
  normalizeKey,
} from './accounts/accountsHelpers';
import { evaluateModuleTimeLock } from './accessControlHelpers';

// [SECTION: CONSTANTS & CLASSIFICATION START]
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
// [SECTION: CONSTANTS & CLASSIFICATION END]

// [SECTION: PARSERS & MODE CHECKS START]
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

function getOpeningBankTotal(row) {
  const banks = parseJsonArrayIfNeeded(row?.bank_accounts);
  if (banks.length > 0) {
    return banks.reduce((sum, acc) => sum + (Number(acc?.balance) || 0), 0);
  }
  return Number(row?.bank_opening) || 0;
}

export function isCashBlMode(mode) {
  const m = String(mode || '').trim().toLowerCase();
  return m === 'cash bl' || m === 'cash_bl' || m === 'backlog';
}

export function isUpiOrOnlineCashbookMode(mode) {
  const m = String(mode || '').trim().toLowerCase();
  if (!m || isCashBlMode(m)) return false;
  return !isCashMode(m);
}

function isMemberAdvanceIssue(row) {
  const toAcc = String(row?.to_account || '').trim().toUpperCase();
  const cat = String(row?.category || '').trim().toLowerCase();
  return toAcc === 'MEMBER_ADVANCE' || (cat.includes('advance') && !cat.includes('return'));
}

function isMemberAdvanceReturn(row) {
  const fromAcc = String(row?.from_account || '').trim().toUpperCase();
  const cat = String(row?.category || '').trim().toLowerCase();
  return fromAcc === 'MEMBER_ADVANCE' || cat.includes('return');
}

export function getTransferBadge(row) {
  const mode = row?.mode;
  const fromAcc = String(row?.from_account || '').trim().toUpperCase();
  const toAcc = String(row?.to_account || '').trim().toUpperCase();

  if (toAcc === 'MEMBER_ADVANCE') return 'ADV→M';
  if (fromAcc === 'MEMBER_ADVANCE') return 'M→RET';
  if (isBankToInvestmentMode(mode) || toAcc === 'INVESTMENT_FD') return 'B→I';
  if (isInvestmentToBankMode(mode) || fromAcc === 'INVESTMENT_FD') return 'I→B';
  if (isBankToBankMode(mode)) return 'B→B';
  if (isCashToBankMode(mode)) return 'C→B';
  if (isBankToCashMode(mode)) return 'B→C';
  return mode || 'TRANSFER';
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
    cat.includes('bank transfer') ||
    cat.includes('bank to investment') ||
    cat.includes('investment to bank') ||
    cat.includes('advance')
  );
}

export function isCashBacklogSettlementTransfer(row) {
  return isCashBlMode(row?.mode);
}

function resolveCashActorKey(row, profilesByEmail = {}, emailByName = {}) {
  const rawVal = row?.created_by || row?.collected_by || row?.updated_by || '';
  const k = normalizeKey(rawVal);
  if (!k) return 'unassigned';
  if (profilesByEmail[k]) return k;
  if (emailByName[k]) return emailByName[k];
  return k;
}
// [SECTION: PARSERS & MODE CHECKS END]

// [SECTION: OPENING & CASH BL OFFSET START]
export function resolveOpeningForYear(openingRows, targetYearStr) {
  const list = Array.isArray(openingRows) ? openingRows : [];
  if (list.length === 0) {
    return {
      openingBalance: 0,
      openingCashBalance: 0,
      openingOnlineBalance: 0,
      openingInvestmentBalance: 0,
      totalAssetOpening: 0,
      cutoffYear: null,
      cashHolders: [],
      bankAccounts: [],
    };
  }

  const targetNum = Number(targetYearStr);
  const byYear = new Map();
  list.forEach((r) => byYear.set(Number(r.fiscal_year), r));

  const picked =
    Number.isFinite(targetNum) && byYear.has(targetNum)
      ? byYear.get(targetNum)
      : [...list]
          .filter((r) => !Number.isFinite(targetNum) || Number(r.fiscal_year) <= targetNum)
          .sort((a, b) => Number(b.fiscal_year) - Number(a.fiscal_year))[0] || list[0];

  const cash = Number(picked?.cash_opening) || 0;
  const bank = getOpeningBankTotal(picked);
  const investment = Number(picked?.investment_opening) || 0;

  return {
    openingBalance: cash + bank,
    openingCashBalance: cash,
    openingOnlineBalance: bank,
    openingInvestmentBalance: investment,
    totalAssetOpening: Math.round((cash + bank + investment) * 100) / 100,
    cutoffYear: picked?.fiscal_year ?? null,
    cashHolders: parseJsonArrayIfNeeded(picked?.cash_holders),
    bankAccounts: parseJsonArrayIfNeeded(picked?.bank_accounts),
  };
}

export function computeCashBlOffset(
  entries = [],
  { profilesByEmail = {}, emailByName = {} } = {}
) {
  let cashBlTotal = 0;
  let cashBlIn = 0;
  let cashBlOut = 0;
  const blByUser = new Map();

  (Array.isArray(entries) ? entries : [])
    .filter((r) => r && r.status === 'Paid')
    .forEach((r) => {
      if (!isCashBlMode(r?.mode)) return;
      const amt = Number(r?.amount) || 0;
      const userKey = resolveCashActorKey(r, profilesByEmail, emailByName);
      if (r?.type === 'Expense') {
        cashBlOut += amt;
        cashBlTotal -= amt;
        blByUser.set(userKey, (blByUser.get(userKey) || 0) - amt);
      } else {
        cashBlIn += amt;
        cashBlTotal += amt;
        blByUser.set(userKey, (blByUser.get(userKey) || 0) + amt);
      }
    });

  const roundedBl = Math.round(cashBlTotal * 100) / 100;

  return {
    cashBlGross: roundedBl,
    cashBlTotal: roundedBl,
    cashBlIn: Math.round(cashBlIn * 100) / 100,
    cashBlOut: Math.round(cashBlOut * 100) / 100,
    settlementTotal: 0,
    netCashBl: roundedBl,
    dynamicOffset: 0,
    blByUser,
  };
}
// [SECTION: OPENING & CASH BL OFFSET END]

// [SECTION: USER-WISE CASH & BANK-WISE SPLIT START]
export function buildUserWiseCash({
  cashHolders = [],
  paymentYearEntries = [],
  profilesByEmail = {},
  emailByName = {},
}) {
  const map = new Map();

  const ensureUser = (key, label) => {
    if (!map.has(key)) {
      map.set(key, {
        key,
        label,
        opening: 0,
        cashIn: 0,
        cashOut: 0,
        c2bRaw: 0,
        c2b: 0,
        b2c: 0,
        cashBl: 0,
        closing: 0,
      });
    }
    return map.get(key);
  };

  (Array.isArray(cashHolders) ? cashHolders : []).forEach((h) => {
    const rawName = String(h?.name || h?.user || h?.email || 'Holder').trim();
    const key = resolveCashActorKey(
      { created_by: h?.email || rawName },
      profilesByEmail,
      emailByName
    );
    const item = ensureUser(key, profilesByEmail[key] || rawName);
    item.opening += Number(h?.amount ?? h?.balance ?? 0) || 0;
  });

  (Array.isArray(paymentYearEntries) ? paymentYearEntries : [])
    .filter((r) => r && r.status === 'Paid')
    .forEach((r) => {
      const key = resolveCashActorKey(r, profilesByEmail, emailByName);
      const label = profilesByEmail[key] || String(r?.created_by || 'Unassigned').trim();
      const item = ensureUser(key, label);
      const amt = Number(r?.amount) || 0;

      if (isCashBlMode(r?.mode)) {
        item.cashBl += r?.type === 'Expense' ? -amt : amt;
        return;
      }

      if (isTransferEntry(r)) {
        const dir = getTransferDirection(r);
        if (dir === 'CASH_TO_ONLINE') item.c2bRaw += amt;
        else if (dir === 'ONLINE_TO_CASH') item.b2c += amt;
        return;
      }

      if (isCashMode(r?.mode)) {
        if (r.type === 'Income') item.cashIn += amt;
        else if (r.type === 'Expense') item.cashOut += amt;
      }
    });

  return Array.from(map.values())
    .map((u) => {
      const userBl = Math.max(0, Number(u.cashBl) || 0);
      const adjustedC2b = Math.max(0, Math.round((u.c2bRaw - userBl) * 100) / 100);
      const closing =
        Math.round((u.opening + u.cashIn - u.cashOut - adjustedC2b + u.b2c) * 100) / 100;

      return {
        ...u,
        c2b: adjustedC2b,
        closing,
      };
    })
    .sort((a, b) => Math.abs(b.closing) - Math.abs(a.closing));
}

export function buildBankWiseSplit({
  bankAccounts = [],
  paymentYearEntries = [],
  cashBlTotal = 0,
  isMarathi = false,
}) {
  const bankOptions = buildBankAccountOptions(bankAccounts);
  const labelMap = new Map(bankOptions.map((o) => [o.value, isMarathi ? o.mr : o.en]));

  const map = new Map();
  const ensureBank = (code) => {
    const norm = normalizeBankCode(code);
    if (!norm) return null;
    if (!map.has(norm)) {
      map.set(norm, {
        code: norm,
        label: labelMap.get(norm) || norm,
        opening: 0,
        delta: 0,
        closing: 0,
      });
    }
    return map.get(norm);
  };

  (Array.isArray(bankAccounts) ? bankAccounts : []).forEach((b) => {
    const code = normalizeBankCode(b?.code || b?.account_key || b?.name || b?.bank_name);
    if (!code) return;
    const item = ensureBank(code);
    if (item) item.opening += Number(b?.balance ?? b?.amount ?? 0) || 0;
  });

  let incomeBlankToCount = 0;
  let incomeBlankToTotal = 0;
  let expenseBlankFromCount = 0;
  let expenseBlankFromTotal = 0;
  let emptyBankCount = 0;
  let emptyBankTotal = 0;

  (Array.isArray(paymentYearEntries) ? paymentYearEntries : [])
    .filter((r) => r && r.status === 'Paid')
    .forEach((r) => {
      const amt = Number(r?.amount) || 0;
      const rawFrom = String(r?.from_account || '').trim();
      const rawTo = String(r?.to_account || '').trim();
      const fromAcc = normalizeBankCode(rawFrom);
      const toAcc = normalizeBankCode(rawTo);

      if (isTransferEntry(r)) {
        const dir = getTransferDirection(r);
        if (dir === 'ADVANCE_ISSUE') {
          if (fromAcc && fromAcc !== 'CASH') ensureBank(fromAcc).delta -= amt;
          return;
        }
        if (dir === 'ADVANCE_RETURN') {
          if (toAcc && toAcc !== 'CASH') ensureBank(toAcc).delta += amt;
          return;
        }
        if (dir === 'BANK_TO_INVESTMENT') {
          if (!fromAcc) {
            emptyBankCount += 1;
            emptyBankTotal -= amt;
          } else {
            ensureBank(fromAcc).delta -= amt;
          }
        } else if (dir === 'INVESTMENT_TO_BANK') {
          if (!toAcc) {
            emptyBankCount += 1;
            emptyBankTotal += amt;
          } else {
            ensureBank(toAcc).delta += amt;
          }
        } else if (dir === 'CASH_TO_ONLINE') {
          if (!toAcc) {
            emptyBankCount += 1;
            emptyBankTotal += amt;
          } else {
            ensureBank(toAcc).delta += amt;
          }
        } else if (dir === 'ONLINE_TO_CASH') {
          if (!fromAcc) {
            emptyBankCount += 1;
            emptyBankTotal -= amt;
          } else {
            ensureBank(fromAcc).delta -= amt;
          }
        } else if (dir === 'BANK_TO_BANK') {
          if (fromAcc) ensureBank(fromAcc).delta -= amt;
          if (toAcc) ensureBank(toAcc).delta += amt;
        }
        return;
      }

      if (isUpiOrOnlineCashbookMode(r?.mode)) {
        if (r.type === 'Income') {
          if (!toAcc) {
            incomeBlankToCount += 1;
            incomeBlankToTotal += amt;
            emptyBankCount += 1;
            emptyBankTotal += amt;
          } else {
            ensureBank(toAcc).delta += amt;
          }
        } else if (r.type === 'Expense') {
          if (!fromAcc) {
            expenseBlankFromCount += 1;
            expenseBlankFromTotal += amt;
            emptyBankCount += 1;
            emptyBankTotal -= amt;
          } else {
            ensureBank(fromAcc).delta -= amt;
          }
        }
      }
    });

  const split = Array.from(map.values()).map((b) => ({
    ...b,
    closing: Math.round((b.opening + b.delta) * 100) / 100,
  }));

  return {
    bankWiseSplit: split,
    bankEmptySummary: {
      count: emptyBankCount,
      total: Math.round(emptyBankTotal * 100) / 100,
    },
    auditStats: {
      incomeBlankToCount,
      incomeBlankToTotal,
      expenseBlankFromCount,
      expenseBlankFromTotal,
      cashBlTotal,
    },
  };
}
// [SECTION: USER-WISE CASH & BANK-WISE SPLIT END]

// [SECTION: TRANSFER DIRECTION & EVENT MATCHERS START]
export function getTransferDirection(row) {
  const mode = String(row?.mode || '').trim();
  const modeLower = mode.toLowerCase();
  const fromAcc = String(row?.from_account || '').trim().toUpperCase();
  const toAcc = String(row?.to_account || '').trim().toUpperCase();
  const hay = `${modeLower} ${row?.category || ''} ${row?.description || ''} ${row?.note || ''}`.toLowerCase();

  if (isMemberAdvanceIssue(row)) return 'ADVANCE_ISSUE';
  if (isMemberAdvanceReturn(row)) return 'ADVANCE_RETURN';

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
// [SECTION: TRANSFER DIRECTION & EVENT MATCHERS END]

// [SECTION: LEDGER COMPUTATION START]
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
      const dir = getTransferDirection(r);
      if (dir === 'CASH_TO_ONLINE') {
        priorCashNet -= amt;
        priorOnlineNet += amt;
      } else if (dir === 'ONLINE_TO_CASH') {
        priorOnlineNet -= amt;
        priorCashNet += amt;
      } else if (dir === 'BANK_TO_INVESTMENT') {
        priorOnlineNet -= amt;
      } else if (dir === 'INVESTMENT_TO_BANK') {
        priorOnlineNet += amt;
      } else if (dir === 'ADVANCE_ISSUE') {
        const fromAcc = String(r?.from_account || '').trim().toUpperCase();
        if (isCashMode(r?.mode) || fromAcc === 'CASH') priorCashNet -= amt;
        else if (fromAcc) priorOnlineNet -= amt;
      } else if (dir === 'ADVANCE_RETURN') {
        const toAcc = String(r?.to_account || '').trim().toUpperCase();
        if (isCashMode(r?.mode) || toAcc === 'CASH') priorCashNet += amt;
        else if (toAcc) priorOnlineNet += amt;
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

  const yearRows = paidRows.filter((r) => getEffectivePaymentYear(r, yrNum) === yrNum);
  const eventRows = yearRows.filter((r) => matchesCashbookEvent(r, eventKey));

  const transfers = eventRows.filter((r) => isTransferEntry(r));
  const receipts = eventRows.filter((r) => !isTransferEntry(r) && r.type === 'Income');
  const payments = eventRows.filter((r) => !isTransferEntry(r) && r.type === 'Expense');

  let totalIn = 0;
  let cashIn = 0;
  let onlineIn = 0;
  let cashBlIn = 0;

  receipts.forEach((r) => {
    const amt = Number(r.amount) || 0;
    totalIn += amt;
    if (isCashBlMode(r.mode)) {
      cashBlIn += amt;
    } else if (isCashMode(r.mode)) {
      cashIn += amt;
    } else if (isOnlineMode(r.mode)) {
      onlineIn += amt;
    }
  });

  let totalOut = 0;
  let cashOut = 0;
  let onlineOut = 0;
  let cashBlOut = 0;

  payments.forEach((r) => {
    const amt = Number(r.amount) || 0;
    totalOut += amt;
    if (isCashBlMode(r.mode)) {
      cashBlOut += amt;
    } else if (isCashMode(r.mode)) {
      cashOut += amt;
    } else if (isOnlineMode(r.mode)) {
      onlineOut += amt;
    }
  });

  const cashBlTotal = Math.round((cashBlIn - cashBlOut) * 100) / 100;
  const cashBlOffsetForC2b = Math.max(0, cashBlTotal);

  let transferTotal = 0;
  let transferCashToBankRaw = 0;
  let transferBankToCash = 0;
  let transferBankToBank = 0;
  let transferBankToInvestment = 0;
  let transferInvestmentToBank = 0;
  let transferAdvanceOut = 0;
  let transferAdvanceReturn = 0;

  transfers.forEach((r) => {
    const amt = Number(r.amount) || 0;
    transferTotal += amt;
    const dir = getTransferDirection(r);

    if (dir === 'ADVANCE_ISSUE') {
      transferAdvanceOut += amt;
      const fromAcc = String(r?.from_account || '').trim().toUpperCase();
      if (isCashMode(r?.mode) || fromAcc === 'CASH') transferCashToBankRaw += amt;
      return;
    }
    if (dir === 'ADVANCE_RETURN') {
      transferAdvanceReturn += amt;
      const toAcc = String(r?.to_account || '').trim().toUpperCase();
      if (isCashMode(r?.mode) || toAcc === 'CASH') transferBankToCash += amt;
      return;
    }
    if (dir === 'BANK_TO_INVESTMENT') {
      transferBankToInvestment += amt;
      return;
    }
    if (dir === 'INVESTMENT_TO_BANK') {
      transferInvestmentToBank += amt;
      return;
    }
    if (dir === 'CASH_TO_ONLINE') {
      transferCashToBankRaw += amt;
    } else if (dir === 'ONLINE_TO_CASH') {
      transferBankToCash += amt;
    } else {
      transferBankToBank += amt;
    }
  });

  const transferCashToBank = Math.max(
    0,
    Math.round((transferCashToBankRaw - cashBlOffsetForC2b) * 100) / 100
  );
  const transferBacklogSettlement = Math.min(transferCashToBankRaw, cashBlOffsetForC2b);

  const cashTransferDelta =
    Math.round((transferBankToCash - transferCashToBank) * 100) / 100;
  const onlineTransferDelta =
    Math.round(
      (transferCashToBankRaw -
        transferBankToCash -
        transferBankToInvestment +
        transferInvestmentToBank) *
        100
    ) / 100;

  const netDiff = totalIn - totalOut;
  const closingBalance = effectiveOpening + netDiff;
  const cashClosingBalance =
    Math.round((effectiveCashOpening + cashIn - cashOut + cashTransferDelta) * 100) / 100;
  const onlineClosingBalance =
    Math.round((effectiveOnlineOpening + onlineIn - onlineOut + onlineTransferDelta) * 100) / 100;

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
    cashBlIn,
    totalOut,
    cashOut,
    onlineOut,
    cashBlOut,
    cashBlTotal,
    transferTotal,
    transferCashToBankRaw,
    transferCashToBank,
    transferBankToCash,
    transferBankToBank,
    transferBankToInvestment,
    transferInvestmentToBank,
    transferAdvanceOut,
    transferAdvanceReturn,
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
// [SECTION: LEDGER COMPUTATION END]
