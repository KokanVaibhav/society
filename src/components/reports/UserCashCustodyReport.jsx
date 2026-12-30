// src/components/reports/UserCashCustodyReport.jsx
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Download,
  Printer,
  WalletCards,
  Search,
  Eye,
  X,
  Landmark,
  ChevronDown,
  ChevronRight,
} from 'lucide-react';
import { formatINR, toMarathiDigits } from '../../utils/formatters';
import { exportRowsToExcelCsv, formatReportTimestamp } from '../../utils/reportExportUtils';
import { showSuccess, showWarning } from '../../utils/alert';
import {
  CUSTODY_EVENT_BUCKETS,
  buildCustodyDataset,
} from '../../utils/reports/custodyHelpers';
import { buildCustodyPrintHtml } from '../../utils/reports/custodyPrintHtml';
import UserCustodyPassbookView from './UserCustodyPassbookView';

const CUSTODY_SUBVIEW_STORAGE_KEY = 'kv_user_custody_selected_user_v1';

function readCustodyUserFromHash() {
  try {
    const hash = String(window.location.hash || '');
    const m = hash.match(/[?&]custodyUser=([^&]+)/i);
    if (m && m[1]) return decodeURIComponent(m[1]);
  } catch {
    // ignore hash read errors
  }
  return '';
}

function writeCustodyUserToHash(userKey) {
  try {
    const rawHash = String(window.location.hash || '#');
    const [basePart, queryPart = ''] = rawHash.split('?');
    const params = new URLSearchParams(queryPart);

    if (userKey) {
      params.set('custodyUser', userKey);
    } else {
      params.delete('custodyUser');
    }

    const nextQuery = params.toString();
    const nextHash = `${basePart || '#'}${nextQuery ? `?${nextQuery}` : ''}`;

    if (nextHash !== rawHash) {
      window.history.pushState(null, '', nextHash);
    }
  } catch {
    // ignore history errors
  }
}

export default function UserCashCustodyReport({
  records = [],
  openingRows = [],
  yearFilter = 'ALL',
  paymentYearFilter = 'ALL',
  statusFilter = 'ALL',
  isMarathi = false,
  actorName = 'Admin',
  profilesByEmail = {},
  profilesById = {},
}) {
  const [search, setSearch] = useState('');
  const [onlyWithBalance, setOnlyWithBalance] = useState(false);
  const [expandedUserKeys, setExpandedUserKeys] = useState(() => new Set());
  const [selectedUserKey, setSelectedUserKey] = useState(() => {
    const fromHash = readCustodyUserFromHash();
    if (fromHash) return fromHash;
    try {
      return sessionStorage.getItem(CUSTODY_SUBVIEW_STORAGE_KEY) || null;
    } catch {
      return null;
    }
  });
  const [showCashBlModal, setShowCashBlModal] = useState(false);
  const [includeDetailsInPdf, setIncludeDetailsInPdf] = useState(true);

  const fmtAmt = (v) => formatINR(v, { marathiDigits: isMarathi });
  const fmtNum = (v) => (isMarathi ? toMarathiDigits(v) : String(v ?? ''));

  const selectUserSubView = useCallback((userKey) => {
    const clean = userKey ? String(userKey) : null;
    setSelectedUserKey(clean);
    try {
      if (clean) sessionStorage.setItem(CUSTODY_SUBVIEW_STORAGE_KEY, clean);
      else sessionStorage.removeItem(CUSTODY_SUBVIEW_STORAGE_KEY);
    } catch {
      // ignore storage errors
    }
    writeCustodyUserToHash(clean);
  }, []);

  // Intercept browser/main back button so it returns to User Custody tab first
  useEffect(() => {
    const syncFromLocation = () => {
      const fromHash = readCustodyUserFromHash();
      setSelectedUserKey(fromHash || null);
      try {
        if (fromHash) sessionStorage.setItem(CUSTODY_SUBVIEW_STORAGE_KEY, fromHash);
        else sessionStorage.removeItem(CUSTODY_SUBVIEW_STORAGE_KEY);
      } catch {
        // ignore storage errors
      }
    };

    window.addEventListener('popstate', syncFromLocation);
    window.addEventListener('hashchange', syncFromLocation);
    return () => {
      window.removeEventListener('popstate', syncFromLocation);
      window.removeEventListener('hashchange', syncFromLocation);
    };
  }, []);

  const { custodyRows, totals, cashBacklogTotal, cashBacklogRows } = useMemo(
    () =>
      buildCustodyDataset({
        records,
        openingRows,
        yearFilter,
        paymentYearFilter,
        statusFilter,
        search,
        onlyWithBalance,
        profilesByEmail,
        profilesById,
      }),
    [
      records,
      openingRows,
      yearFilter,
      paymentYearFilter,
      statusFilter,
      search,
      onlyWithBalance,
      profilesByEmail,
      profilesById,
    ]
  );

  const selectedUserRow = useMemo(
    () => custodyRows.find((r) => r.userKey === selectedUserKey) || null,
    [custodyRows, selectedUserKey]
  );

  const toggleExpandUser = (userKey) => {
    setExpandedUserKeys((prev) => {
      const next = new Set(prev);
      if (next.has(userKey)) next.delete(userKey);
      else next.add(userKey);
      return next;
    });
  };

  const handleExportExcel = () => {
    if (custodyRows.length === 0) {
      showWarning(isMarathi ? 'एक्सपोर्टसाठी डेटा नाही' : 'No rows to export');
      return;
    }
    const exportData = custodyRows.map((r) => ({
      User: r.user,
      Opening_Cash_In_Hand: r.openingCash,
      Cash_Col: r.cashCollected,
      Cash_Exp: r.cashExpense,
      Cash_Transfer: r.cashTransferNet,
      Cash_In_Hand: r.cashInHand,
      Online_Col: r.onlineCollected,
      Online_Exp: r.onlineExpense,
      Jatra_Cash_Net: r.eventBuckets?.Jatra?.net ?? 0,
      Puja_Cash_Net: r.eventBuckets?.Puja?.net ?? 0,
      Annual_Cash_Net: r.eventBuckets?.Annual?.net ?? 0,
      Other_Cash_Net: r.eventBuckets?.Other?.net ?? 0,
      Cash_BL_Offset: r.cashBlOffset,
      Cash_BL_Separate: cashBacklogTotal,
      Paid_Entries: r.paidCount,
      Pending_Entries: r.pendingCount,
      Requested_Entries: r.requestedCount,
    }));
    const ok = exportRowsToExcelCsv(exportData, 'user-cash-custody-report');
    if (ok) showSuccess(isMarathi ? 'Excel/CSV डाउनलोड झाले' : 'Excel/CSV Exported');
  };

  const openPrintWindow = (rowsToPrint, includeDetails, customTitle) => {
    const win = window.open('', '_blank', 'width=1080,height=740');
    if (!win) return;
    const stamp = formatReportTimestamp();
    const localTotals = rowsToPrint.reduce(
      (acc, r) => ({
        openingCash: acc.openingCash + r.openingCash,
        cashCollected: acc.cashCollected + r.cashCollected,
        onlineCollected: acc.onlineCollected + r.onlineCollected,
        cashExpense: acc.cashExpense + r.cashExpense,
        onlineExpense: acc.onlineExpense + r.onlineExpense,
        cashTransferNet: acc.cashTransferNet + r.cashTransferNet,
        totalIncome: acc.totalIncome + r.totalIncome,
        totalExpense: acc.totalExpense + r.totalExpense,
        cashInHand: acc.cashInHand + r.cashInHand,
        paidCount: acc.paidCount + r.paidCount,
      }),
      {
        openingCash: 0,
        cashCollected: 0,
        onlineCollected: 0,
        cashExpense: 0,
        onlineExpense: 0,
        cashTransferNet: 0,
        totalIncome: 0,
        totalExpense: 0,
        cashInHand: 0,
        paidCount: 0,
      }
    );

    const html = buildCustodyPrintHtml({
      title: customTitle || 'कोकण वैभव चाळ कमिटी — User Cash Custody & Expense',
      subtitle: `Year: ${yearFilter} • Pay Yr: ${paymentYearFilter} • Status: ${statusFilter} • Cash BL (Separate): ${formatINR(cashBacklogTotal)}`,
      rows: rowsToPrint,
      totals: localTotals,
      cashBacklog: cashBacklogTotal,
      includeDetails,
      stamp,
      actorName,
    });
    win.document.write(html);
    win.document.close();
    win.focus();
    setTimeout(() => {
      win.print();
      win.close();
    }, 300);
  };

  // Sub-view inside User Custody tab (same module)
  if (selectedUserRow) {
    return (
      <UserCustodyPassbookView
        userRow={selectedUserRow}
        isMarathi={isMarathi}
        onBack={() => selectUserSubView(null)}
        onPrintUserPdf={(row) =>
          openPrintWindow([row], true, `${row.user} — Custody Passbook`)
        }
      />
    );
  }

  return (
    <div className="space-y-3 text-xs">
      {/* Toolbar */}
      <div className="bg-white rounded-2xl border border-slate-200 p-3 sm:p-3.5 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <div className="w-8 h-8 rounded-xl bg-amber-50 text-amber-700 flex items-center justify-center shrink-0">
            <WalletCards className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <h2 className="text-sm font-extrabold text-slate-900 truncate">
              {isMarathi ? 'यूजरनिहाय Cash Custody व Passbook' : 'User-wise Cash Custody & Passbook'}
            </h2>
            <p className="text-[11px] text-slate-500 truncate">
              {isMarathi
                ? 'इव्हेंट Cash साठी row expand करा; Passbook साठी Tx वर क्लिक करा'
                : 'Expand row for Event Cash buckets; click Tx for Passbook sub-view'}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
          <label className="inline-flex items-center gap-1.5 text-[11px] font-bold text-slate-700 cursor-pointer">
            <input
              type="checkbox"
              checked={includeDetailsInPdf}
              onChange={(e) => setIncludeDetailsInPdf(e.target.checked)}
              className="rounded border-slate-300"
            />
            <span>{isMarathi ? 'PDF मध्ये Tx' : 'Include Tx in PDF'}</span>
          </label>
          <button
            type="button"
            onClick={handleExportExcel}
            className="inline-flex items-center gap-1 px-2.5 sm:px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-extrabold cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Excel</span>
          </button>
          <button
            type="button"
            onClick={() => openPrintWindow(custodyRows, includeDetailsInPdf)}
            className="inline-flex items-center gap-1 px-2.5 sm:px-3 py-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white font-extrabold cursor-pointer"
          >
            <Printer className="w-3.5 h-3.5" />
            <span>PDF</span>
          </button>
        </div>
      </div>

      {/* Filters */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <div className="relative flex-1 min-w-[200px]">
          <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-2.5" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={isMarathi ? 'सभासद / यूजर नाव शोधा...' : 'Search user / member...'}
            className="w-full pl-8 pr-3 py-1.5 rounded-xl border border-slate-200 bg-white"
          />
        </div>

        <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white border border-slate-200 font-bold text-slate-700 cursor-pointer shrink-0">
          <input
            type="checkbox"
            checked={onlyWithBalance}
            onChange={(e) => setOnlyWithBalance(e.target.checked)}
            className="rounded border-slate-300"
          />
          <span>{isMarathi ? 'फक्त शिल्लक Cash असलेले' : 'Non-zero Cash in Hand'}</span>
        </label>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2">
        <div className="rounded-2xl bg-slate-50 border border-slate-200 p-2.5 sm:p-3">
          <div className="text-[10px] font-extrabold text-slate-700 uppercase">
            {isMarathi ? 'Opening Cash' : 'Opening Cash'}
          </div>
          <div className="text-sm sm:text-base font-black text-slate-900 tabular-nums mt-0.5">
            {fmtAmt(totals.openingCash)}
          </div>
        </div>

        <div className="rounded-2xl bg-emerald-50 border border-emerald-200 p-2.5 sm:p-3">
          <div className="text-[10px] font-extrabold text-emerald-800 uppercase">
            {isMarathi ? 'Cash जमा' : 'Cash Col'}
          </div>
          <div className="text-sm sm:text-base font-black text-slate-900 tabular-nums mt-0.5">
            {fmtAmt(totals.cashCollected)}
          </div>
        </div>

        <div className="rounded-2xl bg-rose-50 border border-rose-200 p-2.5 sm:p-3">
          <div className="text-[10px] font-extrabold text-rose-800 uppercase">
            {isMarathi ? 'Cash खर्च' : 'Cash Exp'}
          </div>
          <div className="text-sm sm:text-base font-black text-slate-900 tabular-nums mt-0.5">
            {fmtAmt(totals.cashExpense)}
          </div>
        </div>

        <div className="rounded-2xl bg-amber-50 border border-amber-200 p-2.5 sm:p-3">
          <div className="text-[10px] font-extrabold text-amber-800 uppercase">
            {isMarathi ? 'हातात शिल्लक Cash' : 'Cash in Hand'}
          </div>
          <div
            className={`text-sm sm:text-base font-black tabular-nums mt-0.5 ${
              totals.cashInHand >= 0 ? 'text-slate-900' : 'text-rose-700'
            }`}
          >
            {fmtAmt(totals.cashInHand)}
          </div>
        </div>

        <div className="rounded-2xl bg-sky-50 border border-sky-200 p-2.5 sm:p-3">
          <div className="text-[10px] font-extrabold text-sky-800 uppercase">
            {isMarathi ? 'Online जमा / खर्च' : 'Online Col / Exp'}
          </div>
          <div className="text-xs sm:text-sm font-black text-slate-900 tabular-nums mt-0.5">
            {fmtAmt(totals.onlineCollected)} / {fmtAmt(totals.onlineExpense)}
          </div>
        </div>

        <button
          type="button"
          onClick={() => setShowCashBlModal(true)}
          className="text-left rounded-2xl bg-violet-50 border border-violet-200 p-2.5 sm:p-3 hover:bg-violet-100/70 transition cursor-pointer"
        >
          <div className="text-[10px] font-extrabold text-violet-900 uppercase flex items-center gap-1">
            <Landmark className="w-3 h-3" />
            <span>Cash BL (Separate)</span>
          </div>
          <div className="text-sm sm:text-base font-black text-violet-950 tabular-nums mt-0.5">
            {fmtAmt(cashBacklogTotal)}
          </div>
        </button>
      </div>

      {/* Desktop Table with Collapsible Event Cash Accordion */}
      <div className="hidden md:block bg-white rounded-2xl border border-slate-200 overflow-x-auto">
        <table className="w-full text-left border-collapse">
          <thead className="bg-slate-50 text-slate-600 font-extrabold border-b border-slate-200">
            <tr>
              <th className="px-3 py-2.5">{isMarathi ? 'यूजर / सभासद' : 'User / Member'}</th>
              <th className="px-3 py-2.5 text-right">Opening Cash in Hand</th>
              <th className="px-3 py-2.5 text-right">Cash Col</th>
              <th className="px-3 py-2.5 text-right">Cash Exp</th>
              <th className="px-3 py-2.5 text-right">Cash Transfer</th>
              <th className="px-3 py-2.5 text-right">Cash in Hand</th>
              <th className="px-3 py-2.5 text-right">Online Col</th>
              <th className="px-3 py-2.5 text-right">Online Exp</th>
              <th className="px-3 py-2.5 text-center">Pending / Req</th>
              <th className="px-3 py-2.5 text-center">Passbook</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {custodyRows.length === 0 ? (
              <tr>
                <td colSpan={10} className="p-6 text-center text-slate-400">
                  {isMarathi ? 'कोणताही यूजर डेटा नाही.' : 'No custody records found.'}
                </td>
              </tr>
            ) : (
              custodyRows.map((r) => {
                const isExpanded = expandedUserKeys.has(r.userKey);
                return (
                  <React.Fragment key={r.userKey}>
                    <tr className="hover:bg-indigo-50/40 transition">
                      <td className="px-3 py-2.5 font-extrabold text-slate-900">
                        <button
                          type="button"
                          onClick={() => toggleExpandUser(r.userKey)}
                          className="inline-flex items-center gap-1.5 text-left cursor-pointer"
                        >
                          {isExpanded ? (
                            <ChevronDown className="w-3.5 h-3.5 text-slate-500 shrink-0" />
                          ) : (
                            <ChevronRight className="w-3.5 h-3.5 text-slate-500 shrink-0" />
                          )}
                          <span>{r.user}</span>
                        </button>
                      </td>
                      <td className="px-3 py-2.5 text-right text-slate-800 font-bold tabular-nums">
                        {fmtAmt(r.openingCash)}
                      </td>
                      <td className="px-3 py-2.5 text-right text-emerald-700 font-bold tabular-nums">
                        {fmtAmt(r.cashCollected)}
                      </td>
                      <td className="px-3 py-2.5 text-right text-rose-700 font-bold tabular-nums">
                        {fmtAmt(r.cashExpense)}
                      </td>
                      <td className="px-3 py-2.5 text-right text-sky-700 font-semibold tabular-nums">
                        <div>{fmtAmt(r.cashTransferNet)}</div>
                        {r.cashBlOffset > 0 && (
                          <div className="text-[10px] text-violet-700 font-bold">
                            BL -{fmtAmt(r.cashBlOffset)}
                          </div>
                        )}
                      </td>
                      <td
                        className={`px-3 py-2.5 text-right font-black tabular-nums ${
                          r.cashInHand >= 0 ? 'text-amber-700' : 'text-rose-700'
                        }`}
                      >
                        {fmtAmt(r.cashInHand)}
                      </td>
                      <td className="px-3 py-2.5 text-right text-sky-700 font-semibold tabular-nums">
                        {fmtAmt(r.onlineCollected)}
                      </td>
                      <td className="px-3 py-2.5 text-right text-slate-700 font-semibold tabular-nums">
                        {fmtAmt(r.onlineExpense)}
                      </td>
                      <td className="px-3 py-2.5 text-center text-slate-500 tabular-nums">
                        {fmtNum(r.pendingCount)} / {fmtNum(r.requestedCount)}
                      </td>
                      <td className="px-3 py-2.5 text-center">
                        <button
                          type="button"
                          onClick={() => selectUserSubView(r.userKey)}
                          className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-indigo-50 hover:bg-indigo-100 text-indigo-700 font-bold cursor-pointer"
                        >
                          <Eye className="w-3 h-3" />
                          {fmtNum(r.transactions.length)}
                        </button>
                      </td>
                    </tr>

                    {isExpanded && (
                      <tr className="bg-slate-50/80">
                        <td colSpan={10} className="px-4 py-2.5">
                          <div className="grid grid-cols-5 gap-2 tabular-nums">
                            {CUSTODY_EVENT_BUCKETS.map((ev) => {
                              const eb = r.eventBuckets?.[ev.key] || {
                                cashIn: 0,
                                cashOut: 0,
                                net: 0,
                              };
                              return (
                                <div
                                  key={ev.key}
                                  className="rounded-xl bg-white border border-slate-200 p-2 space-y-0.5"
                                >
                                  <div className="flex items-center justify-between font-extrabold text-slate-800">
                                    <span>{isMarathi ? ev.mr : ev.en}</span>
                                    <span
                                      className={
                                        eb.net >= 0 ? 'text-emerald-700' : 'text-rose-700'
                                      }
                                    >
                                      {fmtAmt(eb.net)}
                                    </span>
                                  </div>
                                  <div className="text-[10px] text-slate-500">
                                    In: {fmtAmt(eb.cashIn)} • Out: {fmtAmt(eb.cashOut)}
                                  </div>
                                </div>
                              );
                            })}
                          </div>
                        </td>
                      </tr>
                    )}
                  </React.Fragment>
                );
              })
            )}
          </tbody>
          {custodyRows.length > 0 && (
            <tfoot className="bg-slate-100 border-t-2 border-slate-300 font-black text-slate-900 tabular-nums">
              <tr>
                <td className="px-3 py-2.5">
                  {isMarathi ? `एकूण (${fmtNum(custodyRows.length)})` : `TOTAL (${custodyRows.length})`}
                </td>
                <td className="px-3 py-2.5 text-right text-slate-900">{fmtAmt(totals.openingCash)}</td>
                <td className="px-3 py-2.5 text-right text-emerald-800">{fmtAmt(totals.cashCollected)}</td>
                <td className="px-3 py-2.5 text-right text-rose-800">{fmtAmt(totals.cashExpense)}</td>
                <td className="px-3 py-2.5 text-right text-sky-800">{fmtAmt(totals.cashTransferNet)}</td>
                <td className="px-3 py-2.5 text-right text-amber-900">{fmtAmt(totals.cashInHand)}</td>
                <td className="px-3 py-2.5 text-right text-sky-800">{fmtAmt(totals.onlineCollected)}</td>
                <td className="px-3 py-2.5 text-right text-slate-800">{fmtAmt(totals.onlineExpense)}</td>
                <td className="px-3 py-2.5 text-center">-</td>
                <td className="px-3 py-2.5 text-center">{fmtNum(totals.paidCount)}</td>
              </tr>
            </tfoot>
          )}
        </table>
      </div>

      {/* Mobile Cards with Collapsible Event Cash Accordion */}
      <div className="md:hidden space-y-2">
        {custodyRows.map((r) => {
          const isExpanded = expandedUserKeys.has(r.userKey);
          return (
            <div
              key={r.userKey}
              className="bg-white rounded-2xl border border-slate-200 p-3 space-y-2 tabular-nums"
            >
              <div className="flex items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={() => toggleExpandUser(r.userKey)}
                  className="inline-flex items-center gap-1 font-extrabold text-slate-900 cursor-pointer"
                >
                  {isExpanded ? (
                    <ChevronDown className="w-4 h-4 text-slate-500" />
                  ) : (
                    <ChevronRight className="w-4 h-4 text-slate-500" />
                  )}
                  <span>{r.user}</span>
                </button>
                <span
                  className={`font-black ${
                    r.cashInHand >= 0 ? 'text-amber-700' : 'text-rose-700'
                  }`}
                >
                  In Hand: {fmtAmt(r.cashInHand)}
                </span>
              </div>

              <div className="grid grid-cols-2 gap-1 text-[11px] text-slate-700">
                <div>Opening Cash: <strong>{fmtAmt(r.openingCash)}</strong></div>
                <div>Cash Col: <strong>{fmtAmt(r.cashCollected)}</strong></div>
                <div>Cash Exp: <strong>{fmtAmt(r.cashExpense)}</strong></div>
                <div>
                  Cash Tr: <strong>{fmtAmt(r.cashTransferNet)}</strong>
                  {r.cashBlOffset > 0 ? ` (BL -${fmtAmt(r.cashBlOffset)})` : ''}
                </div>
                <div>Online Col: <strong>{fmtAmt(r.onlineCollected)}</strong></div>
                <div>Online Exp: <strong>{fmtAmt(r.onlineExpense)}</strong></div>
              </div>

              {isExpanded && (
                <div className="grid grid-cols-2 gap-1.5 pt-1.5 border-t border-slate-100">
                  {CUSTODY_EVENT_BUCKETS.map((ev) => {
                    const eb = r.eventBuckets?.[ev.key] || { cashIn: 0, cashOut: 0, net: 0 };
                    return (
                      <div
                        key={ev.key}
                        className="rounded-xl bg-slate-50 border border-slate-200 p-2 text-[10px]"
                      >
                        <div className="flex justify-between font-bold text-slate-800">
                          <span>{isMarathi ? ev.mr : ev.en}</span>
                          <span className={eb.net >= 0 ? 'text-emerald-700' : 'text-rose-700'}>
                            {fmtAmt(eb.net)}
                          </span>
                        </div>
                        <div className="text-slate-500">
                          +{fmtAmt(eb.cashIn)} / -{fmtAmt(eb.cashOut)}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}

              <button
                type="button"
                onClick={() => selectUserSubView(r.userKey)}
                className="w-full py-1.5 rounded-xl bg-indigo-50 hover:bg-indigo-100 text-indigo-700 font-extrabold cursor-pointer"
              >
                {isMarathi ? `पासबुक पहा (${fmtNum(r.transactions.length)}) →` : `Open Passbook (${r.transactions.length}) →`}
              </button>
            </div>
          );
        })}
      </div>

      {/* Separate Cash BL Bucket Footer Card */}
      <button
        type="button"
        onClick={() => setShowCashBlModal(true)}
        className="w-full text-left rounded-2xl bg-violet-50/80 border border-violet-200 hover:bg-violet-100/70 px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 tabular-nums transition cursor-pointer"
      >
        <div className="font-extrabold text-violet-950">
          {isMarathi
            ? 'Cash BL (Separate Pool — Transfer मधून dynamic offset)'
            : 'Cash BL (Separate Pool — Dynamically offset from Transfer)'}
        </div>
        <div className="font-black text-violet-950">
          {fmtAmt(cashBacklogTotal)} • {fmtNum(cashBacklogRows.length)} entries
        </div>
      </button>

      {/* Cash BL Entries Modal */}
      {showCashBlModal && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 flex items-end sm:items-center justify-center p-0 sm:p-3">
          <div className="w-full max-w-4xl max-h-[88vh] rounded-t-3xl sm:rounded-3xl bg-white border border-slate-200 shadow-2xl flex flex-col overflow-hidden">
            <div className="px-4 py-3 bg-violet-900 text-white flex items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-extrabold">Cash BL Entries (mode = Cash BL)</h3>
                <p className="text-[11px] text-violet-200 tabular-nums">
                  Total: {fmtAmt(cashBacklogTotal)} • {fmtNum(cashBacklogRows.length)} entries
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowCashBlModal(false)}
                className="p-1 rounded-full bg-white/15 hover:bg-white/25 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="overflow-y-auto p-3">
              <table className="w-full text-left border-collapse text-[11px] tabular-nums">
                <thead className="bg-slate-50 text-slate-600 font-extrabold border-b border-slate-200">
                  <tr>
                    <th className="py-2 px-2">Date</th>
                    <th className="py-2 px-2">Flat</th>
                    <th className="py-2 px-2">Category</th>
                    <th className="py-2 px-2">Status</th>
                    <th className="py-2 px-2 text-right">Amount</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {cashBacklogRows.map((tx, i) => (
                    <tr key={tx.id || i}>
                      <td className="py-1.5 px-2 whitespace-nowrap">{tx.date || '-'}</td>
                      <td className="py-1.5 px-2">{tx.flat_no || '-'}</td>
                      <td className="py-1.5 px-2">{tx.category || '-'}</td>
                      <td className="py-1.5 px-2">{tx.status || '-'}</td>
                      <td className="py-1.5 px-2 text-right font-extrabold text-violet-900">
                        {fmtAmt(tx.amount)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
