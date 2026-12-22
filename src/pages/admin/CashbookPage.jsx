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
  ArrowLeftRight,
} from 'lucide-react';
import { supabase } from '../../config/supabaseClient';
import { useAuth } from '../../context/AuthContext';
import { useLanguage } from '../../context/LanguageContext';
import { usePermission } from '../../hooks/usePermission';
import { isSuperadminRole } from '../../utils/accessControlHelpers';
import {
  CASHBOOK_EVENTS,
  checkCashbookAccess,
  computeCashbookLedger,
} from '../../utils/cashbookHelpers';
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

export default function CashbookPage() {
  const { profile, activeRole } = useAuth();
  const { isMarathi, t } = useLanguage();
  const { canEdit } = usePermission(activeRole);

  const isSuperadmin = isSuperadminRole(activeRole) || isSuperadminRole(profile?.global_role);
  const hasCashbookEdit = canEdit('cashbook');

  const [entries, setEntries] = useState([]);
  const [lockRule, setLockRule] = useState(null);
  const [openingConfig, setOpeningConfig] = useState({
    openingBalance: 0,
    openingCashBalance: null,
    openingOnlineBalance: null,
    cutoffYear: null,
  });
  const [loading, setLoading] = useState(false);

  const [selectedYear, setSelectedYear] = useState(String(new Date().getFullYear()));
  const [eventKey, setEventKey] = useState('ALL');
  const [showReportPreview, setShowReportPreview] = useState(false);
  const [includeDetailsInPrint, setIncludeDetailsInPrint] = useState(true);

  const [activeCategoryGroup, setActiveCategoryGroup] = useState(null);
  const [detailPage, setDetailPage] = useState(1);

  const loadCashbookData = useCallback(async () => {
    setLoading(true);
    const [{ data: accRows, error: accErr }, { data: lockRow }, { data: settingsRows }] =
      await Promise.all([
        supabase
          .from('society_accounts')
          .select('*')
          .neq('status', 'Deleted')
          .order('date', { ascending: false }),
        supabase
          .from('module_time_locks')
          .select('*')
          .eq('module_key', 'cashbook')
          .maybeSingle(),
        supabase.from('society_settings').select('*').limit(1).maybeSingle(),
      ]);

    setLoading(false);
    if (accErr) {
      showError(
        isMarathi ? 'रोकड वही लोड झाली नाही' : 'Failed to load cashbook',
        accErr.message
      );
      return;
    }

    setEntries(Array.isArray(accRows) ? accRows : []);
    if (lockRow) {
      setLockRule(lockRow);
      if (!isSuperadmin && !hasCashbookEdit && lockRow.is_enabled && lockRow.allowed_year) {
        setSelectedYear(String(lockRow.allowed_year));
      }
    }

    if (settingsRows) {
      setOpeningConfig({
        openingBalance: Number(settingsRows.opening_balance ?? 0) || 0,
        openingCashBalance:
          settingsRows.opening_cash_balance !== null &&
          settingsRows.opening_cash_balance !== undefined
            ? Number(settingsRows.opening_cash_balance)
            : null,
        openingOnlineBalance:
          settingsRows.opening_online_balance !== null &&
          settingsRows.opening_online_balance !== undefined
            ? Number(settingsRows.opening_online_balance)
            : null,
        cutoffYear: settingsRows.opening_balance_cutoff_year ?? null,
      });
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
      if (r.year) yrs.add(String(r.year));
      if (r.payment_year) yrs.add(String(r.payment_year));
    });

    if (!isSuperadmin && !hasCashbookEdit && lockRule?.is_enabled && lockRule.allowed_year) {
      return [String(lockRule.allowed_year)];
    }

    return Array.from(yrs).sort((a, b) => Number(b) - Number(a));
  }, [entries, isSuperadmin, hasCashbookEdit, lockRule]);

  const ledger = useMemo(
    () =>
      computeCashbookLedger(entries, {
        selectedYear,
        eventKey,
        openingBalance: openingConfig.openingBalance,
        openingCashBalance: openingConfig.openingCashBalance,
        openingOnlineBalance: openingConfig.openingOnlineBalance,
        openingBalanceCutoffYear: openingConfig.cutoffYear,
      }),
    [entries, selectedYear, eventKey, openingConfig]
  );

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
    setDetailPage(1);
  };

  const openTransfersModal = () => {
    const total = ledger.transfers.reduce((s, r) => s + (Number(r.amount) || 0), 0);
    setActiveCategoryGroup({
      category: isMarathi ? 'ट्रान्सफर / कॉन्ट्रा (Cash ↔ Bank)' : 'Transfers / Contra',
      items: ledger.transfers,
      total,
      sideType: 'Transfer',
    });
    setDetailPage(1);
  };

  const detailItems = activeCategoryGroup?.items || [];
  const totalDetailPages = Math.max(1, Math.ceil(detailItems.length / DETAIL_PAGE_SIZE));
  const safeDetailPage = Math.min(detailPage, totalDetailPages);
  const paginatedDetailItems = useMemo(() => {
    const start = (safeDetailPage - 1) * DETAIL_PAGE_SIZE;
    return detailItems.slice(start, start + DETAIL_PAGE_SIZE);
  }, [detailItems, safeDetailPage]);

  const handlePrintPdf = () => {
    const docTitle = `${t('cashbook')} - ${eventLabel} ${selectedYear}`;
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

  const transfersTotal = ledger.transfers.reduce((s, r) => s + (Number(r.amount) || 0), 0);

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
                {t('cashbook')} • {eventLabel} ({fmtPlain(selectedYear)})
              </h1>
              <p className="text-[10px] sm:text-[11px] text-slate-500 tabular-nums truncate">
                {isMarathi ? 'आरंभ:' : 'Open:'} {fmtAmt(ledger.effectiveOpening)} •{' '}
                {isMarathi ? 'अंतिम:' : 'Close:'} {fmtAmt(ledger.closingBalance)}
                {openingConfig.cutoffYear
                  ? ` • C/F ≤ ${fmtPlain(openingConfig.cutoffYear)}`
                  : ''}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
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

        {/* Year & Festival / Event Filter Row */}
        <div className="grid grid-cols-2 gap-1.5 sm:gap-2 pt-1.5 border-t border-slate-100">
          <div>
            <label className="block text-[9px] sm:text-[10px] font-bold text-slate-500 mb-0.5">
              {isMarathi ? 'वर्ष (Year)' : 'Year'}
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

      {/* 3 Compact Summary Cards */}
      <div className="flex sm:grid sm:grid-cols-3 gap-2 overflow-x-auto no-scrollbar snap-x snap-mandatory pb-0.5 sm:pb-0">
        <div className="snap-start shrink-0 sm:shrink min-w-[148px] sm:min-w-0 bg-white rounded-xl border border-emerald-200 px-2.5 py-1.5 sm:px-3">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[10px] sm:text-[11px] font-extrabold text-emerald-700 truncate">
              {isMarathi ? 'जमा (In)' : 'Income (In)'}
            </span>
            <span className="text-xs sm:text-sm font-black text-slate-900 tabular-nums whitespace-nowrap">
              {fmtAmt(ledger.totalIn)}
            </span>
          </div>
          <div className="text-[9px] sm:text-[10px] font-semibold text-slate-500 tabular-nums mt-0.5 truncate">
            C:{fmtAmt(ledger.cashIn)} | O:{fmtAmt(ledger.onlineIn)}
          </div>
        </div>

        <div className="snap-start shrink-0 sm:shrink min-w-[148px] sm:min-w-0 bg-white rounded-xl border border-rose-200 px-2.5 py-1.5 sm:px-3">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[10px] sm:text-[11px] font-extrabold text-rose-700 truncate">
              {isMarathi ? 'खर्च (Out)' : 'Expense (Out)'}
            </span>
            <span className="text-xs sm:text-sm font-black text-slate-900 tabular-nums whitespace-nowrap">
              {fmtAmt(ledger.totalOut)}
            </span>
          </div>
          <div className="text-[9px] sm:text-[10px] font-semibold text-slate-500 tabular-nums mt-0.5 truncate">
            C:{fmtAmt(ledger.cashOut)} | O:{fmtAmt(ledger.onlineOut)}
          </div>
        </div>

        <div className="snap-start shrink-0 sm:shrink min-w-[148px] sm:min-w-0 bg-white rounded-xl border border-indigo-200 px-2.5 py-1.5 sm:px-3">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[10px] sm:text-[11px] font-extrabold text-indigo-700 truncate">
              {isMarathi ? 'शिल्लक' : 'Closing'}
            </span>
            <span className="text-xs sm:text-sm font-black text-slate-900 tabular-nums whitespace-nowrap">
              {fmtAmt(ledger.closingBalance)}
            </span>
          </div>
          <div className="text-[9px] sm:text-[10px] font-semibold text-slate-500 tabular-nums mt-0.5 truncate">
            {isMarathi ? 'रोख:' : 'Cash:'} {fmtAmt(ledger.cashClosingBalance)} |{' '}
            {isMarathi ? 'बँक:' : 'Bank:'} {fmtAmt(ledger.onlineClosingBalance)}
          </div>
        </div>
      </div>

      {/* Transfers / Contra Strip (excluded from Income/Expense totals) */}
      {ledger.transfers.length > 0 && (
        <button
          type="button"
          onClick={openTransfersModal}
          className="w-full bg-sky-50/80 hover:bg-sky-50 border border-sky-200 rounded-xl px-3 py-2 flex items-center justify-between gap-2 text-xs cursor-pointer"
        >
          <span className="inline-flex items-center gap-1.5 font-extrabold text-sky-900">
            <ArrowLeftRight className="w-3.5 h-3.5 text-sky-700" />
            <span>
              {isMarathi
                ? `ट्रान्सफर / कॉन्ट्रा (${fmtPlain(ledger.transfers.length)} नोंदी • Income/Expense मध्ये मोजलेले नाही)`
                : `Transfers / Contra (${ledger.transfers.length} • Excluded from Income/Expense)`}
            </span>
          </span>
          <span className="font-black text-sky-800 tabular-nums">{fmtAmt(transfersTotal)}</span>
        </button>
      )}

      {/* Report Sheet Preview */}
      {showReportPreview && (
        <CashbookPrintReport
          selectedYear={selectedYear}
          eventLabel={eventLabel}
          ledger={ledger}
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
                {ledger.incomeGroups.map((g) => (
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
                      <div className="text-[10px] text-slate-400">
                        {fmtPlain(g.items.length)}{' '}
                        {isMarathi
                          ? 'नोंदी • तपशिलासाठी क्लिक करा'
                          : 'entries • tap for details'}
                      </div>
                    </div>
                    <span className="font-black text-emerald-700 tabular-nums text-xs sm:text-sm shrink-0">
                      {fmtAmt(g.total)}
                    </span>
                  </button>
                ))}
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
                {ledger.expenseGroups.map((g) => (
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
                      <div className="text-[10px] text-slate-400">
                        {fmtPlain(g.items.length)}{' '}
                        {isMarathi
                          ? 'नोंदी • तपशिलासाठी क्लिक करा'
                          : 'entries • tap for details'}
                      </div>
                    </div>
                    <span className="font-black text-rose-700 tabular-nums text-xs sm:text-sm shrink-0">
                      {fmtAmt(g.total)}
                    </span>
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Category / Transfer Detail Modal with Pagination */}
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
                  {isMarathi ? 'एकूण:' : 'Total:'} {fmtAmt(activeCategoryGroup.total)} •{' '}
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

            <div className="p-3.5 overflow-y-auto divide-y divide-slate-100 flex-1">
              {paginatedDetailItems.map((row) => (
                <div key={row.id} className="py-2.5 flex items-start justify-between gap-3">
                  <div className="min-w-0 space-y-0.5">
                    <div className="font-bold text-slate-900">
                      {row.flat_no
                        ? `${isMarathi ? 'फ्लॅट' : 'Flat'} ${fmtPlain(row.flat_no)} - `
                        : ''}
                      {catLabel(row.category)}
                    </div>
                    {row.description && (
                      <div className="text-[11px] text-slate-700 break-words">
                        {row.description}
                      </div>
                    )}
                    {row.note && (
                      <div className="text-[10px] text-slate-500 break-words">{row.note}</div>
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
              ))}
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
