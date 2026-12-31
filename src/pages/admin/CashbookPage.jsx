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
  RefreshCw,
  ArrowDownLeft,
  ArrowUpRight,
} from 'lucide-react';
import { supabase } from '../../config/supabaseClient';
import { useAuth } from '../../context/AuthContext';
import { useLanguage } from '../../context/LanguageContext';
import { usePermission } from '../../hooks/usePermission';
import { isSuperadminRole } from '../../utils/accessControlHelpers';
import {
  isBankToInvestmentMode,
  isCashMode,
  isInvestmentToBankMode,
  normalizeKey,
} from '../../utils/accounts/accountsHelpers';

import {
  CASHBOOK_EVENTS,
  buildBankWiseSplit,
  buildUserWiseCash,
  checkCashbookAccess,
  computeCashBlOffset,
  computeCashbookLedger,
  getTransferBadge,
  isUpiOrOnlineCashbookMode,
  resolveOpeningForYear,
} from '../../utils/cashbookHelpers';
import { buildAdvanceLedgerDataset } from '../../utils/reports/custodyHelpers';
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

// [SECTION: CONSTANTS & FETCHERS START]
const DETAIL_PAGE_SIZE = 10;
const FETCH_BATCH_SIZE = 1000;
const MAX_FETCH_ROWS = 50000;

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
// [SECTION: CONSTANTS & FETCHERS END]

export default function CashbookPage() {
  // [SECTION: AUTH & STATE START]
  const { profile, activeRole } = useAuth();
  const { isMarathi, t } = useLanguage();
  const { canEdit } = usePermission(activeRole);

  const isSuperadmin =
    isSuperadminRole(activeRole) || isSuperadminRole(profile?.global_role);
  const hasCashbookEdit = canEdit('cashbook');

  const [entries, setEntries] = useState([]);
  const [openingRows, setOpeningRows] = useState([]);
  const [profilesByEmail, setProfilesByEmail] = useState({});
  const [profilesById, setProfilesById] = useState({});
  const [emailByName, setEmailByName] = useState({});
  const [activeInvestments, setActiveInvestments] = useState([]);
  const [lockRule, setLockRule] = useState(null);
  const [loading, setLoading] = useState(false);

  const [selectedYear, setSelectedYear] = useState(String(new Date().getFullYear()));
  const [eventKey, setEventKey] = useState('ALL');
  const [showReportPreview, setShowReportPreview] = useState(false);
  const [includeDetailsInPrint, setIncludeDetailsInPrint] = useState(true);
  const [showAuditDebug, setShowAuditDebug] = useState(false);

  const [activeCategoryGroup, setActiveCategoryGroup] = useState(null);
  const [modalModeFilter, setModalModeFilter] = useState('ALL');
  const [detailPage, setDetailPage] = useState(1);
  // [SECTION: STATE END]

  // [SECTION: DATA LOADING START]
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
      const byId = {};
      const byName = {};
      profRes.data.forEach((p) => {
        const name = String(p.full_name || '').trim();
        if (p.id && name) byId[String(p.id)] = name;
        const emailKey = normalizeKey(p.email);
        if (emailKey && name) {
          byEmail[emailKey] = name;
          byName[normalizeKey(name)] = emailKey;
        }
      });
      setProfilesByEmail(byEmail);
      setProfilesById(byId);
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
  // [SECTION: DATA LOADING END]

  // [SECTION: LEDGER, BANK SPLIT, ADVANCES & INVESTMENT SUMMARY START]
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

  const cashBlInfo = useMemo(
    () =>
      computeCashBlOffset(paymentYearEntries, {
        profilesByEmail,
        emailByName,
      }),
    [paymentYearEntries, profilesByEmail, emailByName]
  );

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

  const userWiseCash = useMemo(
    () =>
      buildUserWiseCash({
        cashHolders: openingConfig.cashHolders,
        paymentYearEntries,
        profilesByEmail,
        emailByName,
      }),
    [openingConfig.cashHolders, paymentYearEntries, profilesByEmail, emailByName]
  );

  const { bankWiseSplit, bankEmptySummary, auditStats } = useMemo(
    () =>
      buildBankWiseSplit({
        bankAccounts: openingConfig.bankAccounts,
        paymentYearEntries,
        cashBlTotal: cashBlInfo.cashBlTotal,
        isMarathi,
      }),
    [openingConfig.bankAccounts, paymentYearEntries, cashBlInfo.cashBlTotal, isMarathi]
  );

  const advanceLedger = useMemo(
    () => buildAdvanceLedgerDataset(entries, profilesById),
    [entries, profilesById]
  );
  const advanceSummary = advanceLedger?.totals || null;

  const pendingCashAdvanceHolders = useMemo(() => {
    const holders = Array.isArray(advanceLedger?.holders) ? advanceLedger.holders : [];
    return holders
      .map((h) => ({
        userId: h.userId,
        name: h.name,
        issued: Number(h.cash?.issued || 0),
        used: Number(h.cash?.used || 0),
        returned: Number(h.cash?.returned || 0),
        balance: Math.round((Number(h.cash?.balance || 0)) * 100) / 100,
      }))
      .filter((h) => h.balance > 0)
      .sort((a, b) => b.balance - a.balance);
  }, [advanceLedger?.holders]);

  const pendingCashAdvanceTotal = useMemo(
    () =>
      Math.round(
        pendingCashAdvanceHolders.reduce((s, h) => s + h.balance, 0) * 100
      ) / 100,
    [pendingCashAdvanceHolders]
  );

  // FD Movement lists (I→B matured/closed to bank, B→I new FD created)
  const fdMovement = useMemo(() => {
    const maturedToBank = [];
    const newFromBank = [];
    let totalI2B = 0;
    let totalB2I = 0;

    (ledger.transfers || []).forEach((r) => {
      const amt = Number(r?.amount) || 0;
      const toAcc = String(r?.to_account || '').trim().toUpperCase();
      const fromAcc = String(r?.from_account || '').trim().toUpperCase();

      if (isInvestmentToBankMode(r?.mode) || fromAcc === 'INVESTMENT_FD') {
        maturedToBank.push(r);
        totalI2B += amt;
      } else if (isBankToInvestmentMode(r?.mode) || toAcc === 'INVESTMENT_FD') {
        newFromBank.push(r);
        totalB2I += amt;
      }
    });

    const netDelta = Math.round((totalB2I - totalI2B) * 100) / 100;

    return {
      maturedToBank,
      newFromBank,
      totalI2B: Math.round(totalI2B * 100) / 100,
      totalB2I: Math.round(totalB2I * 100) / 100,
      netDelta,
    };
  }, [ledger.transfers]);

  const investmentSummary = useMemo(() => {
    const dbPrincipalTotal =
      Math.round(
        activeInvestments.reduce((sum, r) => sum + (Number(r?.principal_amount) || 0), 0) * 100
      ) / 100;
    const opening = Number(openingConfig.openingInvestmentBalance) || 0;
    const calculatedClosing =
      Math.round((opening + fdMovement.totalB2I - fdMovement.totalI2B) * 100) / 100;

    const closing =
      activeInvestments.length > 0 ? dbPrincipalTotal : calculatedClosing;

    const cashClosing = Math.round((Number(ledger.cashClosingBalance || 0)) * 100) / 100;

    const bankSplitSum =
      bankWiseSplit.length > 0
        ? Math.round(
            bankWiseSplit.reduce((s, b) => s + (Number(b?.closing) || 0), 0) * 100
          ) / 100
        : null;
    const bankClosing =
      bankSplitSum !== null
        ? bankSplitSum
        : Math.round((Number(ledger.onlineClosingBalance || 0)) * 100) / 100;

    const openAdvanceTotal = Number(advanceSummary?.totalBalance || 0) || 0;
    const grandTotal =
      Math.round((cashClosing + bankClosing + openAdvanceTotal + closing) * 100) / 100;

    return {
      opening,
      calculatedClosing,
      closing,
      count: activeInvestments.length,
      cashClosing,
      bankClosing,
      openAdvanceTotal,
      grandTotal,
      bankToInvestment: fdMovement.totalB2I,
      investmentToBank: fdMovement.totalI2B,
    };
  }, [
    activeInvestments,
    openingConfig.openingInvestmentBalance,
    fdMovement.totalB2I,
    fdMovement.totalI2B,
    ledger.cashClosingBalance,
    ledger.onlineClosingBalance,
    bankWiseSplit,
    advanceSummary?.totalBalance,
  ]);

  const adjustedLedger = useMemo(
    () => ({
      ...ledger,
      onlineClosingBalance: investmentSummary.bankClosing,
      closingBalance:
        Math.round(
          (Number(ledger.cashClosingBalance || 0) + investmentSummary.bankClosing) * 100
        ) / 100,
    }),
    [ledger, investmentSummary.bankClosing]
  );
  // [SECTION: LEDGER, BANK SPLIT, ADVANCES & INVESTMENT SUMMARY END]

  // [SECTION: MODAL & PRINT HANDLERS START]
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
    if (modalModeFilter === 'UPI') return base.filter((r) => isUpiOrOnlineCashbookMode(r.mode));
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
  // [SECTION: MODAL & PRINT HANDLERS END]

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
      else if (isUpiOrOnlineCashbookMode(item.mode)) bank += amt;
    });
    return { cash, bank };
  };

  return (
    <div className="space-y-2 sm:space-y-2.5">
      {/* Compact Header + Filters + Refresh + PDF */}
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
              disabled={loading}
              onClick={loadCashbookData}
              className="inline-flex items-center justify-center gap-1 px-2 py-1 sm:py-1.5 rounded-lg sm:rounded-xl bg-white hover:bg-slate-50 border border-slate-200 text-slate-700 text-[10px] sm:text-xs font-bold whitespace-nowrap cursor-pointer disabled:opacity-50"
              title={isMarathi ? 'ताज्या नोंदी रिफ्रेश करा' : 'Refresh cashbook'}
            >
              <RefreshCw className={`w-3 h-3 ${loading ? 'animate-spin' : ''}`} />
              <span className="hidden sm:inline">{isMarathi ? 'रिफ्रेश' : 'Refresh'}</span>
            </button>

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

      {/* Audit / Blank Account Checking Strip (No hardcode) */}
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
              FD Transfers: <strong>B→I {fmtAmt(investmentSummary.bankToInvestment)}</strong> /{' '}
              <strong>I→B {fmtAmt(investmentSummary.investmentToBank)}</strong>
            </span>
          </div>
        </div>
      )}

      {/* Summary Cards + Separate Investment, Advances & Total Strip */}
      <CashbookSummaryCards
        ledger={adjustedLedger}
        openingConfig={openingConfig}
        investmentSummary={investmentSummary}
        advanceSummary={advanceSummary}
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
          advanceSummary={advanceSummary}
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

      {/* [SECTION: USER-WISE CASH IN HAND & BANK-WISE SPLIT START] */}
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

          {/* [SECTION: PENDING CASH ADVANCE (MEMBER CUSTODY) START] */}
          {pendingCashAdvanceHolders.length > 0 && (
            <div className="pt-1.5 border-t border-sky-200 bg-sky-50/60 rounded-lg px-2 py-1.5 space-y-1">
              <div className="flex items-center justify-between text-[11px] font-extrabold text-sky-950 tabular-nums">
                <span>
                  {isMarathi
                    ? 'रोख अ‍ॅडव्हान्स बाकी (Member Custody)'
                    : 'Pending Cash Advance (Members)'}
                </span>
                <span>{fmtAmt(pendingCashAdvanceTotal)}</span>
              </div>
              <div className="divide-y divide-sky-100">
                {pendingCashAdvanceHolders.map((h) => (
                  <div
                    key={h.userId}
                    className="py-1 flex items-center justify-between gap-2 text-[11px]"
                  >
                    <div className="min-w-0 flex items-center gap-1.5">
                      <span className="font-bold text-slate-800 truncate">{h.name}</span>
                      <span className="px-1.5 py-0.5 rounded bg-sky-100 text-sky-900 text-[9px] font-extrabold shrink-0">
                        Adv Pending
                      </span>
                    </div>
                    <span className="font-black text-sky-900 tabular-nums shrink-0">
                      {fmtAmt(h.balance)}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
          {/* [SECTION: PENDING CASH ADVANCE (MEMBER CUSTODY) END] */}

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
      {/* [SECTION: USER-WISE CASH IN HAND & BANK-WISE SPLIT END] */}

      {/* [SECTION: FD MOVEMENT (I→B & B→I) & RECONCILIATION — AT THE END] */}
      <div className="space-y-2 text-xs">
        {/* Reconciliation Formula Bar */}
        <div className="bg-purple-50/90 border border-purple-200 rounded-xl sm:rounded-2xl px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 tabular-nums">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px] sm:text-xs font-bold text-purple-950">
            <span>
              {isMarathi ? 'Old Investment:' : 'Old Investment:'}{' '}
              <strong>{fmtAmt(investmentSummary.opening)}</strong>
            </span>
            <span className="text-purple-500">+</span>
            <span>
              ({isMarathi ? 'New FD B→I:' : 'New FD B→I:'}{' '}
              <strong className="text-purple-700">{fmtAmt(fdMovement.totalB2I)}</strong>
            </span>
            <span className="text-purple-500">−</span>
            <span>
              {isMarathi ? 'Matured I→B:' : 'Matured I→B:'}{' '}
              <strong className="text-emerald-700">{fmtAmt(fdMovement.totalI2B)}</strong>)
            </span>
          </div>
          <div className="text-xs sm:text-sm font-black text-purple-950">
            = {isMarathi ? 'New Investment:' : 'New Investment:'}{' '}
            <span className="text-purple-800">{fmtAmt(investmentSummary.calculatedClosing)}</span>
          </div>
        </div>

        {(fdMovement.maturedToBank.length > 0 || fdMovement.newFromBank.length > 0) && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5 sm:gap-3">
            {/* Matured / Closed FD -> Bank (I→B) */}
            <div className="bg-white rounded-xl sm:rounded-2xl border border-emerald-200 p-3 sm:p-3.5 space-y-2">
              <div className="flex items-center justify-between border-b border-emerald-100 pb-1.5">
                <span className="inline-flex items-center gap-1.5 font-extrabold text-emerald-900">
                  <ArrowDownLeft className="w-3.5 h-3.5 text-emerald-700" />
                  {isMarathi
                    ? 'मॅच्युअर / परत आलेल्या FD (I→B)'
                    : 'Matured / Returned FD (I→B)'}
                </span>
                <span className="text-[11px] font-black text-emerald-800 tabular-nums">
                  {fmtAmt(fdMovement.totalI2B)}
                </span>
              </div>

              {fdMovement.maturedToBank.length === 0 ? (
                <div className="text-[11px] text-slate-400">
                  {isMarathi ? 'कोणतीही I→B नोंद नाही.' : 'No I→B entries.'}
                </div>
              ) : (
                <div className="divide-y divide-emerald-50">
                  {fdMovement.maturedToBank.map((r) => (
                    <div key={r.id} className="py-1.5 flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="font-bold text-slate-900 truncate">
                          {r.description || catLabel(r.category || 'FD Closure')}
                        </div>
                        <div className="text-[10px] text-slate-500">
                          {formatShortDate(r.date, {
                            marathi: isMarathi,
                            marathiDigits: isMarathi,
                          })}
                          {r.transaction_ref ? ` • Ref: ${r.transaction_ref}` : ''}
                          {r.invoice_no ? ` • ${r.invoice_no}` : ''}
                          {r.note ? ` • ${r.note}` : ''}
                        </div>
                      </div>
                      <span className="font-black text-emerald-700 tabular-nums shrink-0">
                        +{fmtAmt(r.amount)}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* New FD from Bank (B→I) */}
            <div className="bg-white rounded-xl sm:rounded-2xl border border-purple-200 p-3 sm:p-3.5 space-y-2">
              <div className="flex items-center justify-between border-b border-purple-100 pb-1.5">
                <span className="inline-flex items-center gap-1.5 font-extrabold text-purple-900">
                  <ArrowUpRight className="w-3.5 h-3.5 text-purple-700" />
                  {isMarathi ? 'नव्याने केलेल्या FD (B→I)' : 'New FD Created (B→I)'}
                </span>
                <span className="text-[11px] font-black text-purple-800 tabular-nums">
                  {fmtAmt(fdMovement.totalB2I)}
                </span>
              </div>

              {fdMovement.newFromBank.length === 0 ? (
                <div className="text-[11px] text-slate-400">
                  {isMarathi ? 'कोणतीही B→I नोंद नाही.' : 'No B→I entries.'}
                </div>
              ) : (
                <div className="divide-y divide-purple-50">
                  {fdMovement.newFromBank.map((r) => (
                    <div key={r.id} className="py-1.5 flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="font-bold text-slate-900 truncate">
                          {r.description || catLabel(r.category || 'Fixed Deposit')}
                        </div>
                        <div className="text-[10px] text-slate-500">
                          {formatShortDate(r.date, {
                            marathi: isMarathi,
                            marathiDigits: isMarathi,
                          })}
                          {r.from_account ? ` • ${r.from_account}` : ''}
                          {r.transaction_ref ? ` • Ref: ${r.transaction_ref}` : ''}
                          {r.invoice_no ? ` • ${r.invoice_no}` : ''}
                          {r.note ? ` • ${r.note}` : ''}
                        </div>
                      </div>
                      <span className="font-black text-purple-700 tabular-nums shrink-0">
                        {fmtAmt(r.amount)}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}
      </div>
      {/* [SECTION: FD MOVEMENT (I→B & B→I) & RECONCILIATION END] */}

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
                            {row.flat_no
                              ? `${isMarathi ? 'फ्लॅट' : 'Flat'} ${fmtPlain(row.flat_no)} - `
                              : ''}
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
                          {formatShortDate(row.date, {
                            marathi: isMarathi,
                            marathiDigits: isMarathi,
                          })}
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
