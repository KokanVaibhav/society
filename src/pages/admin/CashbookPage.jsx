// src/pages/admin/CashbookPage.jsx
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  BookOpen,
  Printer,
  Lock,
  Eye,
  EyeOff,
  ChevronLeft,
  ChevronRight,
  X,
  AlertTriangle,
  Landmark,
  Users,
  Bug,
} from 'lucide-react';
import { supabase } from '../../config/supabaseClient';
import { useAuth } from '../../context/AuthContext';
import { useLanguage } from '../../context/LanguageContext';
import { usePermission } from '../../hooks/usePermission';
import { isSuperadminRole } from '../../utils/accessControlHelpers';
import {
  buildBankAccountOptions,
  isBankToBankMode,
  isBankToCashMode,
  isBankToInvestmentMode,
  isCashToBankMode,
  isInvestmentToBankMode,
  normalizeBankCode,
  normalizeKey,
} from '../../utils/accountsHelpers';
import {
  CASHBOOK_EVENTS,
  checkCashbookAccess,
  computeCashbookLedger,
  getTransferDirection,
  isCashBacklogSettlementTransfer,
  isTransferEntry,
} from '../../utils/cashbookHelpers';
import CashbookSummaryCards from '../../components/cashbook/CashbookSummaryCards';
import CashbookPrintReport from '../../components/cashbook/CashbookPrintReport';
import {
  formatCategoryLabel,
  formatINR,
  formatShortDate,
  toMarathiDigits,
} from '../../utils/formatters';
import { printHtmlToPdf } from '../../utils/htmlToPdfPrint';
import { showError } from '../../utils/alert';

const DETAIL_PAGE_SIZE = 10;
const FETCH_BATCH_SIZE = 1000;
const MAX_FETCH_ROWS = 50000;

function isCashMode(mode) {
  const m = String(mode || '').trim().toLowerCase();
  return m === 'cash' || m === 'रोख';
}

function isCashBlMode(mode) {
  const m = String(mode || '').trim().toLowerCase();
  return m === 'cash bl' || m === 'cash_bl';
}

function isUpiOrOnlineMode(mode) {
  const m = String(mode || '').trim().toLowerCase();
  if (!m || isCashBlMode(m)) return false;
  return !isCashMode(m);
}

function getTransferBadge(row) {
  const mode = row?.mode;
  const fromAcc = String(row?.from_account || '').trim().toUpperCase();
  const toAcc = String(row?.to_account || '').trim().toUpperCase();

  if (isBankToInvestmentMode(mode) || toAcc === 'INVESTMENT_FD') return 'B→I';
  if (isInvestmentToBankMode(mode) || fromAcc === 'INVESTMENT_FD') return 'I→B';
  if (isBankToBankMode(mode)) return 'B→B';
  if (isCashToBankMode(mode)) return 'C→B';
  if (isBankToCashMode(mode)) return 'B→C';
  return mode || 'TRANSFER';
}

function getOpeningBankTotal(row) {
  if (Array.isArray(row?.bank_accounts) && row.bank_accounts.length > 0) {
    return row.bank_accounts.reduce((sum, acc) => sum + (Number(acc?.balance) || 0), 0);
  }
  return Number(row?.bank_opening) || 0;
}

async function fetchAllCashbookAccounts() {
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

async function fetchActiveInvestments() {
  const { data, error } = await supabase
    .from('investments')
    .select('id, inv_id, inv_status, principal_amount, maturity_amount')
    .neq('inv_status', 'CLOSED');

  if (error) return { data: null, error };
  const rows = (Array.isArray(data) ? data : []).filter(
    (r) => String(r?.inv_status || '').trim().toUpperCase() !== 'CLOSED'
  );
  return { data: rows, error: null };
}

function resolveOpeningForYear(openingRows, targetYearStr) {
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
    cashHolders: Array.isArray(picked?.cash_holders) ? picked.cash_holders : [],
    bankAccounts: Array.isArray(picked?.bank_accounts) ? picked.bank_accounts : [],
  };
}

export default function CashbookPage() {
  const { profile, activeRole } = useAuth();
  const { isMarathi, t } = useLanguage();
  const { canEdit } = usePermission(activeRole);

  const isSuperadmin =
    isSuperadminRole(activeRole) || isSuperadminRole(profile?.global_role);
  const hasCashbookEdit = canEdit('cashbook');

  const [entries, setEntries] = useState([]);
  const [openingRows, setOpeningRows] = useState([]);
  const [profilesByEmail, setProfilesByEmail] = useState({});
  const [emailByName, setEmailByName] = useState({});
  const [activeInvestments, setActiveInvestments] = useState([]);
  const [lockRule, setLockRule] = useState(null);
  const [loading, setLoading] = useState(false);

  const [selectedYear, setSelectedYear] = useState(String(new Date().getFullYear()));
  const [eventKey, setEventKey] = useState('ALL');
  const [showReportPreview, setShowReportPreview] = useState(false);
  const [includeDetailsInPrint, setIncludeDetailsInPrint] = useState(true);
  const [showAuditDebug, setShowAuditDebug] = useState(true);

  const [activeCategoryGroup, setActiveCategoryGroup] = useState(null);
  const [modalModeFilter, setModalModeFilter] = useState('ALL');
  const [detailPage, setDetailPage] = useState(1);

  const loadCashbookData = useCallback(async () => {
    setLoading(true);
    const [accRes, lockRes, balRes, invRes, profRes] = await Promise.all([
      fetchAllCashbookAccounts(),
      supabase
        .from('module_time_locks')
        .select('*')
        .eq('module_key', 'cashbook')
        .maybeSingle(),
      supabase
        .from('opening_balances')
        .select('*')
        .order('fiscal_year', { ascending: false }),
      fetchActiveInvestments(),
      supabase.from('user_profiles').select('id, email, full_name'),
    ]);

    setLoading(false);
    if (accRes.error) {
      showError(
        isMarathi ? 'रोकड वही लोड झाली नाही' : 'Failed to load cashbook',
        accRes.error.message
      );
      return;
    }

    setEntries(Array.isArray(accRes.data) ? accRes.data : []);
    setOpeningRows(Array.isArray(balRes.data) ? balRes.data : []);
    setActiveInvestments(Array.isArray(invRes?.data) ? invRes.data : []);

    if (Array.isArray(profRes?.data)) {
      const byEmail = {};
      const byName = {};
      profRes.data.forEach((p) => {
        const name = String(p.full_name || '').trim();
        const emailKey = normalizeKey(p.email);
        if (emailKey && name) {
          byEmail[emailKey] = name;
          byName[normalizeKey(name)] = emailKey;
        }
      });
      setProfilesByEmail(byEmail);
      setEmailByName(byName);
    }

    if (lockRes.data) {
      setLockRule(lockRes.data);
      if (
        !isSuperadmin &&
        !hasCashbookEdit &&
        lockRes.data.is_enabled &&
        lockRes.data.allowed_year
      ) {
        setSelectedYear(String(lockRes.data.allowed_year));
      }
    }
  }, [isMarathi, isSuperadmin, hasCashbookEdit]);

  useEffect(() => {
    loadCashbookData();
  }, [loadCashbookData]);

  const accessStatus = useMemo(
    () => checkCashbookAccess(lockRule, { isSuperadmin, canEdit: hasCashbookEdit }),
    [lockRule, isSuperadmin, hasCashbookEdit]
  );

  const availableYears = useMemo(() => {
    const yrs = new Set([String(new Date().getFullYear())]);
    entries.forEach((r) => {
      if (
        r.payment_year !== null &&
        r.payment_year !== undefined &&
        String(r.payment_year).trim()
      ) {
        yrs.add(String(r.payment_year).trim());
      }
    });

    if (!isSuperadmin && !hasCashbookEdit && lockRule?.is_enabled && lockRule.allowed_year) {
      return [String(lockRule.allowed_year)];
    }

    return Array.from(yrs).sort((a, b) => Number(b) - Number(a));
  }, [entries, isSuperadmin, hasCashbookEdit, lockRule]);

  const paymentYearEntries = useMemo(() => {
    return entries.filter((r) => {
      const py =
        r.payment_year !== null && r.payment_year !== undefined
          ? String(r.payment_year).trim()
          : '';
      return py === String(selectedYear).trim();
    });
  }, [entries, selectedYear]);

  const openingConfig = useMemo(
    () => resolveOpeningForYear(openingRows, selectedYear),
    [openingRows, selectedYear]
  );

  const ledger = useMemo(
    () =>
      computeCashbookLedger(paymentYearEntries, {
        selectedYear,
        eventKey,
        openingBalance: openingConfig.openingBalance,
        openingCashBalance: openingConfig.openingCashBalance,
        openingOnlineBalance: openingConfig.openingOnlineBalance,
        openingInvestmentBalance: openingConfig.openingInvestmentBalance,
        openingBalanceCutoffYear: openingConfig.cutoffYear,
      }),
    [paymentYearEntries, selectedYear, eventKey, openingConfig]
  );

  const investmentSummary = useMemo(() => {
    const closing =
      Math.round(
        activeInvestments.reduce((sum, r) => sum + (Number(r?.principal_amount) || 0), 0) * 100
      ) / 100;
    const opening = Number(openingConfig.openingInvestmentBalance) || 0;
    const cashClosing = Number(ledger.cashClosingBalance) || 0;

    let bankToInvestment = 0;
    let investmentToBank = 0;
    (ledger.transfers || []).forEach((r) => {
      const amt = Number(r?.amount) || 0;
      const toAcc = String(r?.to_account || '').trim().toUpperCase();
      const fromAcc = String(r?.from_account || '').trim().toUpperCase();
      if (isBankToInvestmentMode(r?.mode) || toAcc === 'INVESTMENT_FD') bankToInvestment += amt;
      else if (isInvestmentToBankMode(r?.mode) || fromAcc === 'INVESTMENT_FD') investmentToBank += amt;
    });

    const bankClosing =
      Math.round(
        (Number(ledger.onlineClosingBalance || 0) - bankToInvestment + investmentToBank) * 100
      ) / 100;
    const grandTotal = Math.round((cashClosing + bankClosing + closing) * 100) / 100;

    return {
      opening,
      closing,
      count: activeInvestments.length,
      cashClosing,
      bankClosing,
      grandTotal,
      bankToInvestment,
      investmentToBank,
    };
  }, [
    activeInvestments,
    openingConfig.openingInvestmentBalance,
    ledger.cashClosingBalance,
    ledger.onlineClosingBalance,
    ledger.transfers,
  ]);

  const adjustedLedger = useMemo(
    () => ({
      ...ledger,
      onlineClosingBalance: investmentSummary.bankClosing,
      closingBalance:
        Math.round((Number(ledger.cashClosingBalance || 0) + investmentSummary.bankClosing) * 100) /
        100,
    }),
    [ledger, investmentSummary.bankClosing]
  );

  const userWiseCash = useMemo(() => {
    const map = new Map();
    const resolveKey = (rawVal) => {
      const k = normalizeKey(rawVal);
      if (!k) return 'unassigned';
      if (profilesByEmail[k]) return k;
      if (emailByName[k]) return emailByName[k];
      return k;
    };
    const ensureUser = (key, label) => {
      if (!map.has(key)) {
        map.set(key, { key, label, opening: 0, cashIn: 0, cashOut: 0, c2b: 0, b2c: 0, closing: 0 });
      }
      return map.get(key);
    };

    (openingConfig.cashHolders || []).forEach((h) => {
      const rawName = String(h?.name || h?.user || h?.email || 'Holder').trim();
      const key = resolveKey(h?.email || rawName);
      const item = ensureUser(key, profilesByEmail[key] || rawName);
      item.opening += Number(h?.amount ?? h?.balance ?? 0) || 0;
    });

    (paymentYearEntries || [])
      .filter((r) => r.status === 'Paid')
      .forEach((r) => {
        const key = resolveKey(r?.created_by);
        const label = profilesByEmail[key] || String(r?.created_by || 'Unassigned').trim();
        const item = ensureUser(key, label);
        const amt = Number(r?.amount) || 0;

        if (isTransferEntry(r)) {
          if (isCashBacklogSettlementTransfer(r)) return;
          const dir = getTransferDirection(r);
          if (dir === 'CASH_TO_ONLINE') item.c2b += amt;
          else if (dir === 'ONLINE_TO_CASH') item.b2c += amt;
          return;
        }
        if (isCashMode(r?.mode)) {
          if (r.type === 'Income') item.cashIn += amt;
          else if (r.type === 'Expense') item.cashOut += amt;
        }
      });

    return Array.from(map.values())
      .map((u) => ({
        ...u,
        closing: Math.round((u.opening + u.cashIn - u.cashOut - u.c2b + u.b2c) * 100) / 100,
      }))
      .sort((a, b) => Math.abs(b.closing) - Math.abs(a.closing));
  }, [openingConfig.cashHolders, paymentYearEntries, profilesByEmail, emailByName]);

  // Bank-wise split: show named banks ONLY + separate 'Bank Name Empty' row with count & total
  const { bankWiseSplit, bankEmptySummary, auditStats } = useMemo(() => {
    const bankOptions = buildBankAccountOptions(openingConfig.bankAccounts);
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

    (openingConfig.bankAccounts || []).forEach((b) => {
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
    let cashBlTotal = 0;
    let temp344kTotal = 0;

    (paymentYearEntries || [])
      .filter((r) => r.status === 'Paid')
      .forEach((r) => {
        const amt = Number(r?.amount) || 0;
        if (isCashBlMode(r?.mode)) cashBlTotal += amt;
        if (String(r?.invoice_no || '').toUpperCase().includes('TEMP-141128')) {
          temp344kTotal += amt;
        }

        const rawFrom = String(r?.from_account || '').trim();
        const rawTo = String(r?.to_account || '').trim();
        const fromAcc = normalizeBankCode(rawFrom);
        const toAcc = normalizeBankCode(rawTo);

        if (isTransferEntry(r)) {
          const dir = getTransferDirection(r);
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

        if (isUpiOrOnlineMode(r?.mode)) {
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
        temp344kTotal,
      },
    };
  }, [openingConfig.bankAccounts, paymentYearEntries, isMarathi]);

  const activeEventObj =
    CASHBOOK_EVENTS.find((ev) => ev.value === eventKey) || CASHBOOK_EVENTS[0];
  const eventLabel = isMarathi ? activeEventObj.mr : activeEventObj.en;

  const fmtAmt = (v) => formatINR(v, { marathiDigits: isMarathi });
  const fmtPlain = (v) => {
    const clean = String(v ?? '').replace(/,/g, '');
    return isMarathi ? toMarathiDigits(clean) : clean;
  };
  const catLabel = (cat) => formatCategoryLabel(cat, { marathi: isMarathi });

  const openCategoryModal = (group, sideType) => {
    setActiveCategoryGroup({ ...group, sideType });
    setModalModeFilter('ALL');
    setDetailPage(1);
  };

  const openTransfersModal = () => {
    const total =
      Number(ledger.transferTotal ?? 0) ||
      ledger.transfers.reduce((s, r) => s + (Number(r.amount) || 0), 0);
    setActiveCategoryGroup({
      category: isMarathi ? 'ट्रान्सफर / कॉन्ट्रा (Cash ↔ Bank ↔ FD)' : 'Transfers / Contra',
      items: ledger.transfers,
      total,
      sideType: 'Transfer',
    });
    setModalModeFilter('ALL');
    setDetailPage(1);
  };

  const detailItems = useMemo(() => {
    const base = activeCategoryGroup?.items || [];
    if (modalModeFilter === 'CASH') return base.filter((r) => isCashMode(r.mode));
    if (modalModeFilter === 'UPI') return base.filter((r) => isUpiOrOnlineMode(r.mode));
    return base;
  }, [activeCategoryGroup, modalModeFilter]);

  const detailFilteredTotal = useMemo(
    () => detailItems.reduce((s, r) => s + (Number(r.amount) || 0), 0),
    [detailItems]
  );

  const totalDetailPages = Math.max(1, Math.ceil(detailItems.length / DETAIL_PAGE_SIZE));
  const safeDetailPage = Math.min(detailPage, totalDetailPages);
  const paginatedDetailItems = useMemo(() => {
    const start = (safeDetailPage - 1) * DETAIL_PAGE_SIZE;
    return detailItems.slice(start, start + DETAIL_PAGE_SIZE);
  }, [detailItems, safeDetailPage]);

  const handlePrintPdf = () => {
    const docTitle = `${t('cashbook')} - ${eventLabel} (Pay ${selectedYear})`;
    if (showReportPreview) {
      printHtmlToPdf('cashbook-print-sheet', docTitle);
      return;
    }
    setShowReportPreview(true);
    setTimeout(() => {
      printHtmlToPdf('cashbook-print-sheet', docTitle);
    }, 150);
  };

  if (accessStatus.isLocked) {
    return (
      <div className="bg-white rounded-2xl border border-rose-200 p-6 text-center max-w-md mx-auto mt-6 space-y-2">
        <div className="w-11 h-11 rounded-2xl bg-rose-50 text-rose-600 flex items-center justify-center mx-auto">
          <Lock className="w-5 h-5" />
        </div>
        <h1 className="text-base font-extrabold text-slate-900">
          {t('cashbook')} ({isMarathi ? 'बंद / लॉक' : 'Locked'})
        </h1>
        <p className="text-xs text-slate-600">
          {isMarathi ? accessStatus.reasonMr : accessStatus.reasonEn}
        </p>
      </div>
    );
  }

  const getGroupSplit = (group) => {
    let cash = 0;
    let bank = 0;
    (group?.items || []).forEach((item) => {
      const amt = Number(item.amount) || 0;
      if (isCashMode(item.mode)) cash += amt;
      else if (isUpiOrOnlineMode(item.mode)) bank += amt;
    });
    return { cash, bank };
  };

  return (
    <div className="space-y-2 sm:space-y-2.5">
      {/* Compact Header + Filters + PDF */}
      <div className="bg-white rounded-xl sm:rounded-2xl border border-slate-200 px-2.5 py-2 sm:px-3.5 sm:py-2.5 space-y-2 text-xs">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <div className="w-7 h-7 sm:w-8 sm:h-8 rounded-lg sm:rounded-xl bg-indigo-50 text-indigo-600 flex items-center justify-center shrink-0">
              <BookOpen className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
            </div>
            <div className="min-w-0">
              <h1 className="text-xs sm:text-sm font-extrabold text-slate-900 leading-tight truncate">
                {t('cashbook')} • {eventLabel} (Pay {fmtPlain(selectedYear)})
              </h1>
              <p className="text-[10px] sm:text-[11px] text-slate-500 tabular-nums truncate">
                {isMarathi ? 'आरंभ (C+B):' : 'Open (C+B):'} {fmtAmt(adjustedLedger.effectiveOpening)} •{' '}
                {isMarathi ? 'अंतिम (C+B):' : 'Close (C+B):'} {fmtAmt(adjustedLedger.closingBalance)}
                {openingConfig.cutoffYear ? ` • FY ${fmtPlain(openingConfig.cutoffYear)}` : ''}
                {` • Total Assets: ${fmtAmt(investmentSummary.grandTotal)}`}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => setShowAuditDebug((v) => !v)}
              className="inline-flex items-center justify-center gap-1 px-2 py-1 sm:py-1.5 rounded-lg sm:rounded-xl bg-amber-50 border border-amber-200 text-amber-900 text-[10px] sm:text-xs font-bold whitespace-nowrap cursor-pointer"
            >
              <Bug className="w-3 h-3" />
              <span>Audit</span>
            </button>

            <button
              type="button"
              onClick={() => setShowReportPreview((v) => !v)}
              className="flex-1 sm:flex-none inline-flex items-center justify-center gap-1 px-2 sm:px-2.5 py-1 sm:py-1.5 rounded-lg sm:rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 text-[10px] sm:text-xs font-bold whitespace-nowrap cursor-pointer"
            >
              {showReportPreview ? (
                <EyeOff className="w-3 h-3 sm:w-3.5 sm:h-3.5" />
              ) : (
                <Eye className="w-3 h-3 sm:w-3.5 sm:h-3.5" />
              )}
              <span>{isMarathi ? 'प्रिव्ह्यू' : 'Preview'}</span>
            </button>

            <button
              type="button"
              onClick={() => setIncludeDetailsInPrint((d) => !d)}
              className={`flex-1 sm:flex-none px-2 sm:px-2.5 py-1 sm:py-1.5 rounded-lg sm:rounded-xl text-[10px] sm:text-xs font-bold border whitespace-nowrap cursor-pointer ${
                includeDetailsInPrint
                  ? 'bg-indigo-50 border-indigo-200 text-indigo-700'
                  : 'bg-white border-slate-200 text-slate-600'
              }`}
            >
              {includeDetailsInPrint
                ? isMarathi
                  ? 'सविस्तर'
                  : 'Detailed'
                : isMarathi
                ? 'गोषवारा'
                : 'Summary'}
            </button>

            <button
              type="button"
              onClick={handlePrintPdf}
              className="inline-flex items-center justify-center gap-1 px-2.5 sm:px-3 py-1 sm:py-1.5 rounded-lg sm:rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-[10px] sm:text-xs font-extrabold whitespace-nowrap cursor-pointer"
            >
              <Printer className="w-3 h-3 sm:w-3.5 sm:h-3.5" />
              <span>PDF</span>
            </button>
          </div>
        </div>

        {/* Payment Year & Festival / Event Filter Row */}
        <div className="grid grid-cols-2 gap-1.5 sm:gap-2 pt-1.5 border-t border-slate-100">
          <div>
            <label className="block text-[9px] sm:text-[10px] font-bold text-slate-500 mb-0.5">
              {isMarathi ? 'पेमेंट वर्ष (Payment Year)' : 'Payment Year'}
            </label>
            <select
              value={selectedYear}
              onChange={(e) => setSelectedYear(e.target.value)}
              className="w-full px-2 py-1 sm:px-2.5 sm:py-1.5 rounded-lg sm:rounded-xl border border-slate-200 bg-slate-50 font-bold text-slate-800 text-[11px] sm:text-xs cursor-pointer"
            >
              {availableYears.map((yr) => (
                <option key={yr} value={yr}>
                  {fmtPlain(yr)}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-[9px] sm:text-[10px] font-bold text-slate-500 mb-0.5">
              {isMarathi ? 'सण / उत्सव फिल्टर' : 'Festival / Event'}
            </label>
            <select
              value={eventKey}
              onChange={(e) => setEventKey(e.target.value)}
              className="w-full px-2 py-1 sm:px-2.5 sm:py-1.5 rounded-lg sm:rounded-xl border border-slate-200 bg-slate-50 font-bold text-slate-800 text-[11px] sm:text-xs cursor-pointer"
            >
              {CASHBOOK_EVENTS.map((ev) => (
                <option key={ev.value} value={ev.value}>
                  {isMarathi ? ev.mr : ev.en}
                </option>
              ))}
            </select>
          </div>
        </div>
      </div>

      {/* Temporary Audit / Blank Account Checking Strip */}
      {showAuditDebug && (
        <div className="bg-amber-50 border border-amber-300 rounded-xl px-3 py-2 flex flex-wrap items-center justify-between gap-2 text-[11px] text-amber-950 tabular-nums">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
            <AlertTriangle className="w-4 h-4 text-amber-700 shrink-0" />
            <span>
              Income (to_account blank): <strong>{auditStats.incomeBlankToCount}</strong> (
              {fmtAmt(auditStats.incomeBlankToTotal)})
            </span>
            <span>
              Expense (from_account blank): <strong>{auditStats.expenseBlankFromCount}</strong> (
              {fmtAmt(auditStats.expenseBlankFromTotal)})
            </span>
            <span>
              Cash BL: <strong>{fmtAmt(auditStats.cashBlTotal)}</strong>
            </span>
            <span>
              TEMP-141128: <strong>{fmtAmt(auditStats.temp344kTotal)}</strong>
            </span>
          </div>
        </div>
      )}

      {/* Summary Cards + Separate Investment & Total Strip */}
      <CashbookSummaryCards
        ledger={adjustedLedger}
        openingConfig={openingConfig}
        investmentSummary={investmentSummary}
        isMarathi={isMarathi}
        fmtAmt={fmtAmt}
        onOpenTransfers={openTransfersModal}
      />

      {/* Report Sheet Preview */}
      {showReportPreview && (
        <CashbookPrintReport
          selectedYear={selectedYear}
          eventLabel={eventLabel}
          ledger={adjustedLedger}
          investmentSummary={investmentSummary}
          includeDetails={includeDetailsInPrint}
          isMarathi={isMarathi}
        />
      )}

      {/* Two-Column Category Sum-up Ledger */}
      {loading ? (
        <div className="bg-white rounded-2xl border border-slate-200 p-6 text-center text-xs text-slate-500">
          {t('loading')}
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5 sm:gap-3 text-xs">
          {/* Left: जमा बाजू */}
          <div className="bg-white rounded-xl sm:rounded-2xl border border-slate-200 p-3 sm:p-3.5 space-y-1.5 sm:space-y-2">
            <div className="flex items-center justify-between border-b border-slate-100 pb-1.5 sm:pb-2">
              <span className="font-extrabold text-emerald-800">
                {isMarathi ? 'जमा बाजू (Receipts)' : 'Receipts (Credit)'}
              </span>
              <span className="px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 text-[10px] font-extrabold tabular-nums">
                {fmtAmt(ledger.totalIn)}
              </span>
            </div>

            {ledger.incomeGroups.length === 0 ? (
              <div className="py-5 text-center text-slate-400">{t('noData')}</div>
            ) : (
              <div className="divide-y divide-slate-100">
                {ledger.incomeGroups.map((g) => {
                  const split = getGroupSplit(g);
                  return (
                    <button
                      key={g.category}
                      type="button"
                      onClick={() => openCategoryModal(g, 'Income')}
                      className="w-full py-2 px-1.5 sm:py-2.5 sm:px-2 hover:bg-emerald-50/50 rounded-xl flex items-center justify-between gap-2 text-left transition cursor-pointer"
                    >
                      <div className="min-w-0">
                        <div className="font-extrabold text-slate-900 truncate">
                          {catLabel(g.category)}
                        </div>
                        <div className="text-[10px] text-slate-500 tabular-nums">
                          {fmtPlain(g.items.length)} {isMarathi ? 'नोंदी' : 'tx'} • C:{fmtAmt(split.cash)} | B:{fmtAmt(split.bank)}
                        </div>
                      </div>
                      <span className="font-black text-emerald-700 tabular-nums text-xs sm:text-sm shrink-0">
                        {fmtAmt(g.total)}
                      </span>
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {/* Right: खर्च बाजू */}
          <div className="bg-white rounded-xl sm:rounded-2xl border border-slate-200 p-3 sm:p-3.5 space-y-1.5 sm:space-y-2">
            <div className="flex items-center justify-between border-b border-slate-100 pb-1.5 sm:pb-2">
              <span className="font-extrabold text-rose-800">
                {isMarathi ? 'खर्च बाजू (Payments)' : 'Payments (Debit)'}
              </span>
              <span className="px-2 py-0.5 rounded-full bg-rose-50 text-rose-700 text-[10px] font-extrabold tabular-nums">
                {fmtAmt(ledger.totalOut)}
              </span>
            </div>

            {ledger.expenseGroups.length === 0 ? (
              <div className="py-5 text-center text-slate-400">{t('noData')}</div>
            ) : (
              <div className="divide-y divide-slate-100">
                {ledger.expenseGroups.map((g) => {
                  const split = getGroupSplit(g);
                  return (
                    <button
                      key={g.category}
                      type="button"
                      onClick={() => openCategoryModal(g, 'Expense')}
                      className="w-full py-2 px-1.5 sm:py-2.5 sm:px-2 hover:bg-rose-50/50 rounded-xl flex items-center justify-between gap-2 text-left transition cursor-pointer"
                    >
                      <div className="min-w-0">
                        <div className="font-extrabold text-slate-900 truncate">
                          {catLabel(g.category)}
                        </div>
                        <div className="text-[10px] text-slate-500 tabular-nums">
                          {fmtPlain(g.items.length)} {isMarathi ? 'नोंदी' : 'tx'} • C:{fmtAmt(split.cash)} | B:{fmtAmt(split.bank)}
                        </div>
                      </div>
                      <span className="font-black text-rose-700 tabular-nums text-xs sm:text-sm shrink-0">
                        {fmtAmt(g.total)}
                      </span>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Bottom Breakdown: User-wise Cash in Hand & Bank-wise Split */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5 sm:gap-3 text-xs">
        <div className="bg-white rounded-xl sm:rounded-2xl border border-amber-200 p-3 sm:p-3.5 space-y-2">
          <div className="flex items-center justify-between border-b border-amber-100 pb-1.5">
            <span className="inline-flex items-center gap-1.5 font-extrabold text-amber-900">
              <Users className="w-3.5 h-3.5 text-amber-700" />
              {isMarathi ? 'रोख ताबा (User-wise Cash in Hand)' : 'User-wise Cash in Hand'}
            </span>
            <span className="text-[11px] font-black text-amber-800 tabular-nums">
              {fmtAmt(adjustedLedger.cashClosingBalance)}
            </span>
          </div>

          {userWiseCash.length === 0 ? (
            <div className="text-[11px] text-slate-500">
              {isMarathi ? 'कोणताही रोख ताबा डेटा उपलब्ध नाही.' : 'No cash holder records found.'}
            </div>
          ) : (
            <div className="divide-y divide-amber-50">
              {userWiseCash.map((u) => (
                <div key={u.key} className="py-1.5 flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <div className="font-bold text-slate-800 truncate">{u.label}</div>
                    <div className="text-[10px] text-slate-500 tabular-nums">
                      Open:{fmtAmt(u.opening)} • In:{fmtAmt(u.cashIn)} • Out:{fmtAmt(u.cashOut)} • C→B:{fmtAmt(u.c2b)}
                    </div>
                  </div>
                  <span className="font-black text-slate-900 tabular-nums shrink-0">
                    {fmtAmt(u.closing)}
                  </span>
                </div>
              ))}
            </div>
          )}

          <div className="pt-1.5 border-t border-amber-100 flex items-center justify-between text-[11px] font-bold text-amber-900 tabular-nums">
            <span>{isMarathi ? 'बॅकलॉग (Cash BL — स्वतंत्र)' : 'Cash BL (Separate)'}</span>
            <span>{fmtAmt(auditStats.cashBlTotal)}</span>
          </div>
        </div>

        <div className="bg-white rounded-xl sm:rounded-2xl border border-indigo-200 p-3 sm:p-3.5 space-y-2">
          <div className="flex items-center justify-between border-b border-indigo-100 pb-1.5">
            <span className="inline-flex items-center gap-1.5 font-extrabold text-indigo-900">
              <Landmark className="w-3.5 h-3.5 text-indigo-700" />
              {isMarathi ? 'बँकनिहाय शिल्लक (Bank-wise Split)' : 'Bank-wise Balance Split'}
            </span>
            <span className="text-[11px] font-black text-indigo-800 tabular-nums">
              {fmtAmt(investmentSummary.bankClosing)}
            </span>
          </div>

          {bankWiseSplit.length === 0 ? (
            <div className="text-[11px] text-slate-500">
              {isMarathi ? 'बँक खाते तपशील उपलब्ध नाही.' : 'No bank account split records found.'}
            </div>
          ) : (
            <div className="divide-y divide-indigo-50">
              {bankWiseSplit.map((b) => (
                <div key={b.code} className="py-1.5 flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <div className="font-bold text-slate-800 truncate">{b.label}</div>
                    <div className="text-[10px] text-slate-500 tabular-nums">
                      Open:{fmtAmt(b.opening)} • Net Δ:{b.delta >= 0 ? `+${fmtAmt(b.delta)}` : fmtAmt(b.delta)}
                    </div>
                  </div>
                  <span className="font-black text-indigo-950 tabular-nums shrink-0">
                    {fmtAmt(b.closing)}
                  </span>
                </div>
              ))}
            </div>
          )}

          {/* Separate Bank Name Empty Row */}
          <div className="pt-1.5 border-t border-rose-200 bg-rose-50/60 rounded-lg px-2 py-1.5 flex items-center justify-between gap-2 text-[11px] tabular-nums">
            <div className="min-w-0">
              <div className="font-extrabold text-rose-900">
                {isMarathi ? 'Bank Name Empty (बँक भरायची बाकी)' : 'Bank Name Empty'}
              </div>
              <div className="text-[10px] text-rose-700">
                {fmtPlain(bankEmptySummary.count)} {isMarathi ? 'नोंदी' : 'entries'}
              </div>
            </div>
            <span className="font-black text-rose-900 shrink-0">
              {fmtAmt(bankEmptySummary.total)}
            </span>
          </div>
        </div>
      </div>

      {/* Category / Transfer Detail Modal */}
      {activeCategoryGroup && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-2xs flex items-center justify-center p-3">
          <div className="w-full max-w-2xl rounded-3xl bg-white border border-slate-200 shadow-2xl overflow-hidden text-xs max-h-[88vh] flex flex-col">
            <div
              className={`px-4 py-3 text-white flex items-center justify-between ${
                activeCategoryGroup.sideType === 'Income'
                  ? 'bg-emerald-700'
                  : activeCategoryGroup.sideType === 'Transfer'
                  ? 'bg-sky-700'
                  : 'bg-rose-700'
              }`}
            >
              <div>
                <div className="text-sm font-extrabold">
                  {catLabel(activeCategoryGroup.category)}
                </div>
                <div className="text-[11px] opacity-90 tabular-nums">
                  {isMarathi ? 'एकूण:' : 'Total:'} {fmtAmt(detailFilteredTotal)} •{' '}
                  {fmtPlain(detailItems.length)} {isMarathi ? 'नोंदी' : 'entries'}
                </div>
              </div>
              <button
                type="button"
                onClick={() => setActiveCategoryGroup(null)}
                className="p-1 rounded-full bg-white/20 hover:bg-white/30 text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="px-4 py-2 bg-slate-50 border-b border-slate-200 flex items-center gap-1.5">
              {[
                { key: 'ALL', label: isMarathi ? 'सर्व' : 'All' },
                { key: 'CASH', label: isMarathi ? 'रोख (Cash)' : 'Cash' },
                { key: 'UPI', label: isMarathi ? 'UPI / बँक' : 'UPI / Bank' },
              ].map((chip) => (
                <button
                  key={chip.key}
                  type="button"
                  onClick={() => {
                    setModalModeFilter(chip.key);
                    setDetailPage(1);
                  }}
                  className={`px-2.5 py-1 rounded-lg font-extrabold cursor-pointer transition ${
                    modalModeFilter === chip.key
                      ? 'bg-slate-900 text-white'
                      : 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-100'
                  }`}
                >
                  {chip.label}
                </button>
              ))}
            </div>

            <div className="p-3.5 overflow-y-auto space-y-2 flex-1">
              {paginatedDetailItems.length === 0 ? (
                <div className="py-6 text-center text-slate-400">{t('noData')}</div>
              ) : (
                paginatedDetailItems.map((row) => {
                  const cashRow = isCashMode(row.mode);
                  const isTransferRow = activeCategoryGroup.sideType === 'Transfer';
                  const badgeText = isTransferRow
                    ? getTransferBadge(row)
                    : cashRow
                    ? 'CASH'
                    : row.mode || 'UPI';

                  return (
                    <div
                      key={row.id}
                      className="p-2.5 rounded-xl border flex items-start justify-between gap-3 bg-sky-50/60 border-sky-200/80"
                    >
                      <div className="min-w-0 space-y-0.5">
                        <div className="font-bold text-slate-900 flex items-center gap-1.5 flex-wrap">
                          <span>
                            {row.flat_no ? `${isMarathi ? 'फ्लॅट' : 'Flat'} ${fmtPlain(row.flat_no)} - ` : ''}
                            {catLabel(row.category)}
                          </span>
                          <span className="px-1.5 py-0.5 rounded text-[9px] font-extrabold bg-sky-100 text-sky-900">
                            {badgeText}
                          </span>
                        </div>
                        {row.description && (
                          <div className="text-[11px] text-slate-700 break-words">
                            {row.description}
                          </div>
                        )}
                        {row.note && (
                          <div className="text-[10px] text-slate-500 break-words">
                            {row.note}
                          </div>
                        )}
                        <div className="text-[10px] text-slate-400">
                          {formatShortDate(row.date, { marathi: isMarathi, marathiDigits: isMarathi })}
                          {row.mode ? ` • ${row.mode}` : ''}
                          {row.invoice_no ? ` • ${row.invoice_no}` : ''}
                          {row.transaction_ref ? ` • Ref: ${row.transaction_ref}` : ''}
                        </div>
                      </div>

                      <span
                        className={`font-black tabular-nums text-sm shrink-0 ${
                          activeCategoryGroup.sideType === 'Income'
                            ? 'text-emerald-700'
                            : activeCategoryGroup.sideType === 'Transfer'
                            ? 'text-sky-700'
                            : 'text-rose-700'
                        }`}
                      >
                        {fmtAmt(row.amount)}
                      </span>
                    </div>
                  );
                })
              )}
            </div>

            <div className="px-4 py-2.5 bg-slate-50 border-t border-slate-200 flex items-center justify-between">
              <span className="text-[11px] font-bold text-slate-600">
                {isMarathi
                  ? `पान ${fmtPlain(safeDetailPage)} / ${fmtPlain(totalDetailPages)}`
                  : `Page ${safeDetailPage} of ${totalDetailPages}`}
              </span>

              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  disabled={safeDetailPage <= 1}
                  onClick={() => setDetailPage((p) => Math.max(1, p - 1))}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white border border-slate-200 font-bold text-slate-700 disabled:opacity-40 cursor-pointer"
                >
                  <ChevronLeft className="w-3.5 h-3.5" />
                  <span>{isMarathi ? 'मागे' : 'Prev'}</span>
                </button>
                <button
                  type="button"
                  disabled={safeDetailPage >= totalDetailPages}
                  onClick={() => setDetailPage((p) => Math.min(totalDetailPages, p + 1))}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white border border-slate-200 font-bold text-slate-700 disabled:opacity-40 cursor-pointer"
                >
                  <span>{isMarathi ? 'पुढे' : 'Next'}</span>
                  <ChevronRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
