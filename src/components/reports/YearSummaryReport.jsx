// src/components/reports/YearSummaryReport.jsx
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Download,
  Printer,
  CalendarRange,
  Eye,
  Search,
  ArrowLeft,
  ChevronLeft,
  ChevronRight,
} from 'lucide-react';
import { formatINR, toMarathiDigits } from '../../utils/formatters';
import { exportRowsToExcelCsv, formatReportTimestamp } from '../../utils/reportExportUtils';
import { showSuccess, showWarning } from '../../utils/alert';
import {
  YEAR_DETAIL_PAGE_SIZE,
  YEAR_PAGE_SIZE,
  YEAR_SUBVIEW_STORAGE_KEY,
  buildYearSummaryDataset,
  filterYearTransactions,
  getStrictColumnYear,
  isTransferRow,
  normalizeCode,
  readYearFromHash,
  writeYearToHash,
} from '../../utils/reports/yearSummaryHelpers';
import {
  buildYearSummaryPrintHtml,
  buildYearTransactionsPrintHtml,
} from '../../utils/reports/yearSummaryPrintHtml';

export default function YearSummaryReport({
  records = [],
  yearFilter = 'ALL',
  paymentYearFilter = 'ALL',
  statusFilter = 'ALL',
  isMarathi = false,
  actorName = 'Admin',
}) {
  const [selectedYear, setSelectedYear] = useState(() => {
    const fromHash = readYearFromHash();
    if (fromHash) return fromHash;
    try {
      return sessionStorage.getItem(YEAR_SUBVIEW_STORAGE_KEY) || null;
    } catch {
      return null;
    }
  });
  const [yearPage, setYearPage] = useState(1);
  const [modeTab, setModeTab] = useState('ALL'); // ALL | CASH | ONLINE
  const [typeChip, setTypeChip] = useState('ALL'); // ALL | Income | Expense | Transfer
  const [detailSearch, setDetailSearch] = useState('');
  const [detailPage, setDetailPage] = useState(1);

  const fmtAmt = (v) => formatINR(v, { marathiDigits: isMarathi });
  const fmtNum = (v) => (isMarathi ? toMarathiDigits(v) : String(v ?? ''));

  const selectYearSubView = useCallback((yr) => {
    const clean = yr ? String(yr) : null;
    setSelectedYear(clean);
    setModeTab('ALL');
    setTypeChip('ALL');
    setDetailSearch('');
    setDetailPage(1);
    try {
      if (clean) sessionStorage.setItem(YEAR_SUBVIEW_STORAGE_KEY, clean);
      else sessionStorage.removeItem(YEAR_SUBVIEW_STORAGE_KEY);
    } catch {
      // ignore
    }
    writeYearToHash(clean);
  }, []);

  useEffect(() => {
    const syncFromLocation = () => {
      const fromHash = readYearFromHash();
      setSelectedYear(fromHash || null);
      try {
        if (fromHash) sessionStorage.setItem(YEAR_SUBVIEW_STORAGE_KEY, fromHash);
        else sessionStorage.removeItem(YEAR_SUBVIEW_STORAGE_KEY);
      } catch {
        // ignore
      }
    };
    window.addEventListener('popstate', syncFromLocation);
    window.addEventListener('hashchange', syncFromLocation);
    return () => {
      window.removeEventListener('popstate', syncFromLocation);
      window.removeEventListener('hashchange', syncFromLocation);
    };
  }, []);

  const { yearRows, totals } = useMemo(
    () =>
      buildYearSummaryDataset({
        records,
        yearFilter,
        paymentYearFilter,
        statusFilter,
      }),
    [records, yearFilter, paymentYearFilter, statusFilter]
  );

  const totalYearPages = Math.max(1, Math.ceil(yearRows.length / YEAR_PAGE_SIZE));
  const safeYearPage = Math.min(yearPage, totalYearPages);
  const paginatedYearRows = useMemo(() => {
    const start = (safeYearPage - 1) * YEAR_PAGE_SIZE;
    return yearRows.slice(start, start + YEAR_PAGE_SIZE);
  }, [yearRows, safeYearPage]);

  const selectedYearRow = useMemo(
    () => yearRows.find((r) => r.year === selectedYear) || null,
    [yearRows, selectedYear]
  );

  const filteredTransactions = useMemo(
    () =>
      filterYearTransactions(selectedYearRow?.transactions || [], {
        modeTab,
        typeChip,
        search: detailSearch,
      }),
    [selectedYearRow, modeTab, typeChip, detailSearch]
  );

  const totalDetailPages = Math.max(1, Math.ceil(filteredTransactions.length / YEAR_DETAIL_PAGE_SIZE));
  const safeDetailPage = Math.min(detailPage, totalDetailPages);
  const paginatedTransactions = useMemo(() => {
    const start = (safeDetailPage - 1) * YEAR_DETAIL_PAGE_SIZE;
    return filteredTransactions.slice(start, start + YEAR_DETAIL_PAGE_SIZE);
  }, [filteredTransactions, safeDetailPage]);

  const handleExportExcel = () => {
    if (yearRows.length === 0) {
      showWarning(isMarathi ? 'एक्सपोर्टसाठी डेटा नाही' : 'No rows to export');
      return;
    }
    const exportData = yearRows.map((r) => ({
      Year: r.year,
      Transactions: r.txCount,
      Income_Cash: r.incomeCash,
      Income_Online: r.incomeOnline,
      Income_Total: r.incomeTotal,
      Expense_Cash: r.expenseCash,
      Expense_Online: r.expenseOnline,
      Expense_Total: r.expenseTotal,
      Transfer_Total: r.transferTotal,
      Cash_Net: r.cashNet,
      Online_Net: r.onlineNet,
      Net_Balance: r.netBalance,
      Pending_Amount: r.pendingTotal,
      Requested_Amount: r.requestedTotal,
    }));
    const ok = exportRowsToExcelCsv(exportData, 'year-wise-cash-online-report');
    if (ok) showSuccess(isMarathi ? 'Excel/CSV डाउनलोड झाले' : 'Excel/CSV Exported');
  };

  const handleExportDetailExcel = () => {
    if (!selectedYearRow || filteredTransactions.length === 0) {
      showWarning(isMarathi ? 'एक्सपोर्टसाठी नोंदी नाहीत' : 'No transactions to export');
      return;
    }
    const rows = filteredTransactions.map((tx) => ({
      Year: getStrictColumnYear(tx, 'year'),
      Payment_Year: getStrictColumnYear(tx, 'payment_year'),
      Date: tx.date || '',
      Invoice_No: normalizeCode(tx.invoice_no),
      Transaction_Ref: normalizeCode(tx.transaction_ref),
      Type: tx.type || '',
      Category: tx.category || '',
      Flat_No: tx.flat_no || '',
      Mode: tx.mode || '',
      Status: tx.status || '',
      Amount: Number(tx.amount) || 0,
    }));
    const ok = exportRowsToExcelCsv(rows, `year-${selectedYearRow.year}-transactions`);
    if (ok) showSuccess(isMarathi ? 'Excel/CSV डाउनलोड झाले' : 'Excel/CSV Exported');
  };

  const openPrintWindow = (html, title) => {
    const win = window.open('', '_blank', 'width=980,height=740');
    if (!win) return;
    win.document.write(html);
    win.document.title = title;
    win.document.close();
    win.focus();
    setTimeout(() => {
      win.print();
      win.close();
    }, 300);
  };

  const handleSummaryPrint = () => {
    const html = buildYearSummaryPrintHtml({
      title: 'कोकण वैभव चाळ कमिटी — Year-wise Cash & Online Report',
      subtitle: `Scope: Year=${yearFilter} • Pay Yr=${paymentYearFilter} • Status=${statusFilter}`,
      rows: yearRows,
      totals,
      stamp: formatReportTimestamp(),
      actorName,
    });
    openPrintWindow(html, 'Year-wise Cash & Online Report');
  };

  const handleDetailPrint = () => {
    if (!selectedYearRow) return;
    const html = buildYearTransactionsPrintHtml({
      yearRow: selectedYearRow,
      transactions: filteredTransactions,
      paymentYearFilter,
      modeTab,
      typeChip,
      stamp: formatReportTimestamp(),
      actorName,
    });
    openPrintWindow(html, `Year ${selectedYearRow.year} Transactions`);
  };

  // Sub-view inside Year Summary tab (mobile-friendly, no modal)
  if (selectedYearRow) {
    return (
      <div className="space-y-3 text-xs">
        <div className="sticky top-0 z-20 bg-slate-900 text-white rounded-2xl px-3.5 py-3 flex items-center justify-between gap-2 shadow">
          <div className="flex items-center gap-2.5 min-w-0">
            <button
              type="button"
              onClick={() => selectYearSubView(null)}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-white/15 hover:bg-white/25 text-white font-extrabold shrink-0 cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>{isMarathi ? 'मागे' : 'Back'}</span>
            </button>
            <div className="min-w-0">
              <h3 className="text-sm font-extrabold truncate">
                {isMarathi
                  ? `वर्ष ${fmtNum(selectedYearRow.year)} — व्यवहार तपशील`
                  : `Year ${selectedYearRow.year} — Transactions`}
              </h3>
              <p className="text-[10px] sm:text-[11px] text-slate-300 truncate tabular-nums">
                Income: {fmtAmt(selectedYearRow.incomeTotal)} • Expense:{' '}
                {fmtAmt(selectedYearRow.expenseTotal)} • Net: {fmtAmt(selectedYearRow.netBalance)}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={handleExportDetailExcel}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Excel</span>
            </button>
            <button
              type="button"
              onClick={handleDetailPrint}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-white/15 hover:bg-white/25 text-white font-bold cursor-pointer"
            >
              <Printer className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">PDF</span>
            </button>
          </div>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200 p-3 flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1">
            {[
              { key: 'ALL', label: isMarathi ? 'सर्व' : 'All' },
              { key: 'CASH', label: 'Cash' },
              { key: 'ONLINE', label: 'Online' },
            ].map((m) => (
              <button
                key={m.key}
                type="button"
                onClick={() => {
                  setModeTab(m.key);
                  setDetailPage(1);
                }}
                className={`px-2 py-1 rounded-xl font-extrabold cursor-pointer ${
                  modeTab === m.key
                    ? 'bg-indigo-600 text-white'
                    : 'bg-slate-50 border border-slate-200 text-slate-700'
                }`}
              >
                {m.label}
              </button>
            ))}

            {[
              { key: 'ALL', label: isMarathi ? 'सर्व प्रकार' : 'All Types' },
              { key: 'Income', label: 'Income' },
              { key: 'Expense', label: 'Expense' },
              { key: 'Transfer', label: 'Transfer' },
            ].map((tc) => (
              <button
                key={tc.key}
                type="button"
                onClick={() => {
                  setTypeChip(tc.key);
                  setDetailPage(1);
                }}
                className={`px-2 py-1 rounded-xl font-bold cursor-pointer ${
                  typeChip === tc.key
                    ? tc.key === 'Income'
                      ? 'bg-emerald-600 text-white'
                      : tc.key === 'Expense'
                      ? 'bg-rose-600 text-white'
                      : tc.key === 'Transfer'
                      ? 'bg-sky-600 text-white'
                      : 'bg-slate-800 text-white'
                    : 'bg-slate-50 border border-slate-200 text-slate-700'
                }`}
              >
                {tc.label}
              </button>
            ))}
          </div>

          <div className="relative flex-1 sm:flex-initial min-w-[180px]">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-2" />
            <input
              type="text"
              value={detailSearch}
              onChange={(e) => {
                setDetailSearch(e.target.value);
                setDetailPage(1);
              }}
              placeholder={
                isMarathi ? 'INV, Ref, Flat किंवा कॅटेगरी...' : 'Search INV, Ref, flat, category...'
              }
              className="w-full pl-8 pr-2.5 py-1 rounded-xl border border-slate-200 bg-white text-[11px]"
            />
          </div>
        </div>

        {/* Mobile Cards */}
        <div className="md:hidden space-y-2">
          {paginatedTransactions.length === 0 ? (
            <div className="bg-white rounded-2xl border border-slate-200 p-4 text-center text-slate-400">
              {isMarathi ? 'या फिल्टरमध्ये नोंदी नाहीत.' : 'No transactions in this filter.'}
            </div>
          ) : (
            paginatedTransactions.map((tx, idx) => {
              const txIsTransfer = isTransferRow(tx);
              const isIncome = tx?.type === 'Income';
              return (
                <div
                  key={tx.id || `${tx.date}-${idx}`}
                  className="bg-white rounded-2xl border border-slate-200 p-3 space-y-1 tabular-nums"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-bold text-slate-900">
                      {tx.category || '-'}
                      {tx.flat_no ? ` • Flat ${fmtNum(tx.flat_no)}` : ''}
                    </span>
                    <span
                      className={`font-black ${
                        txIsTransfer
                          ? 'text-sky-700'
                          : isIncome
                          ? 'text-emerald-700'
                          : 'text-rose-700'
                      }`}
                    >
                      {txIsTransfer ? '⇄' : isIncome ? '+' : '-'} {fmtAmt(tx.amount)}
                    </span>
                  </div>
                  <div className="text-[10px] text-slate-500">
                    {tx.date || '-'} • {tx.mode || '-'} • {tx.status || '-'}
                  </div>
                </div>
              );
            })
          )}
        </div>

        {/* Desktop Table */}
        <div className="hidden md:block bg-white rounded-2xl border border-slate-200 overflow-x-auto">
          <table className="w-full text-left border-collapse text-[11px] tabular-nums">
            <thead className="bg-slate-50 text-slate-600 font-extrabold border-b border-slate-200">
              <tr>
                <th className="py-2 px-2">Date</th>
                <th className="py-2 px-2 text-center">Yr / Pay</th>
                <th className="py-2 px-2">INV / Ref</th>
                <th className="py-2 px-2">Type</th>
                <th className="py-2 px-2">Category / Flat</th>
                <th className="py-2 px-2">Mode</th>
                <th className="py-2 px-2">Status</th>
                <th className="py-2 px-2 text-right">Amount</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {paginatedTransactions.length === 0 ? (
                <tr>
                  <td colSpan={8} className="p-4 text-center text-slate-400">
                    {isMarathi ? 'या फिल्टरमध्ये नोंदी नाहीत.' : 'No transactions in this filter.'}
                  </td>
                </tr>
              ) : (
                paginatedTransactions.map((tx, idx) => {
                  const txIsTransfer = isTransferRow(tx);
                  const isIncome = tx?.type === 'Income';
                  const invStr = normalizeCode(tx?.invoice_no);
                  const refStr = normalizeCode(tx?.transaction_ref);
                  return (
                    <tr key={tx.id || `${tx.date}-${idx}`}>
                      <td className="py-1.5 px-2 whitespace-nowrap">{tx.date || '-'}</td>
                      <td className="py-1.5 px-2 whitespace-nowrap text-center text-slate-600">
                        {getStrictColumnYear(tx, 'year') || '-'} /{' '}
                        {getStrictColumnYear(tx, 'payment_year') || '-'}
                      </td>
                      <td className="py-1.5 px-2 whitespace-nowrap font-mono font-bold text-slate-700">
                        {invStr || '-'}
                        {refStr ? ` • ${refStr}` : ''}
                      </td>
                      <td className="py-1.5 px-2 font-bold">{tx.type || '-'}</td>
                      <td className="py-1.5 px-2">
                        {tx.category || '-'}
                        {tx.flat_no ? ` • Flat ${fmtNum(tx.flat_no)}` : ''}
                      </td>
                      <td className="py-1.5 px-2">{tx.mode || '-'}</td>
                      <td className="py-1.5 px-2">{tx.status || '-'}</td>
                      <td
                        className={`py-1.5 px-2 text-right font-extrabold ${
                          txIsTransfer
                            ? 'text-sky-700'
                            : isIncome
                            ? 'text-emerald-700'
                            : 'text-rose-700'
                        }`}
                      >
                        {txIsTransfer ? '⇄' : isIncome ? '+' : '-'} {fmtAmt(tx.amount)}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {/* Sub-view Pagination */}
        <div className="bg-white rounded-2xl border border-slate-200 px-3.5 py-2.5 flex items-center justify-between">
          <span className="text-[11px] font-bold text-slate-600 tabular-nums">
            {isMarathi
              ? `पान ${fmtNum(safeDetailPage)} / ${fmtNum(totalDetailPages)} (${fmtNum(filteredTransactions.length)} नोंदी)`
              : `Page ${safeDetailPage} of ${totalDetailPages} (${filteredTransactions.length} tx)`}
          </span>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              disabled={safeDetailPage <= 1}
              onClick={() => setDetailPage((p) => Math.max(1, p - 1))}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-50 border border-slate-200 font-bold disabled:opacity-40 cursor-pointer"
            >
              <ChevronLeft className="w-3.5 h-3.5" />
              <span>{isMarathi ? 'मागे' : 'Prev'}</span>
            </button>
            <button
              type="button"
              disabled={safeDetailPage >= totalDetailPages}
              onClick={() => setDetailPage((p) => Math.min(totalDetailPages, p + 1))}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-50 border border-slate-200 font-bold disabled:opacity-40 cursor-pointer"
            >
              <span>{isMarathi ? 'पुढे' : 'Next'}</span>
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-3 text-xs">
      {/* Toolbar */}
      <div className="bg-white rounded-2xl border border-slate-200 p-3.5 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <div className="w-8 h-8 rounded-xl bg-indigo-50 text-indigo-700 flex items-center justify-center">
            <CalendarRange className="w-4 h-4" />
          </div>
          <div>
            <h2 className="text-sm font-extrabold text-slate-900">
              {isMarathi ? 'वर्षनिहाय Cash व Online अहवाल' : 'Year-wise Cash & Online Summary'}
            </h2>
            <p className="text-[11px] text-slate-500">
              {isMarathi
                ? 'तपशिलासाठी कोणत्याही वर्षावर क्लिक करा'
                : 'Click any year row to open transactions sub-view'}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={handleExportExcel}
            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-extrabold cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Excel</span>
          </button>
          <button
            type="button"
            onClick={handleSummaryPrint}
            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white font-extrabold cursor-pointer"
          >
            <Printer className="w-3.5 h-3.5" />
            <span>PDF</span>
          </button>
        </div>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5">
        <div className="rounded-2xl bg-emerald-50 border border-emerald-200 p-3">
          <div className="text-[10px] font-extrabold text-emerald-800 uppercase">
            {isMarathi ? 'एकूण जमा (Income)' : 'Total Income'}
          </div>
          <div className="text-base font-black text-slate-900 tabular-nums mt-0.5">
            {fmtAmt(totals.incomeTotal)}
          </div>
          <div className="text-[10px] text-slate-600 tabular-nums">
            Cash: {fmtAmt(totals.incomeCash)} • Online: {fmtAmt(totals.incomeOnline)}
          </div>
        </div>

        <div className="rounded-2xl bg-rose-50 border border-rose-200 p-3">
          <div className="text-[10px] font-extrabold text-rose-800 uppercase">
            {isMarathi ? 'एकूण खर्च (Expense)' : 'Total Expense'}
          </div>
          <div className="text-base font-black text-slate-900 tabular-nums mt-0.5">
            {fmtAmt(totals.expenseTotal)}
          </div>
          <div className="text-[10px] text-slate-600 tabular-nums">
            Cash: {fmtAmt(totals.expenseCash)} • Online: {fmtAmt(totals.expenseOnline)}
          </div>
        </div>

        <div className="rounded-2xl bg-indigo-50 border border-indigo-200 p-3">
          <div className="text-[10px] font-extrabold text-indigo-800 uppercase">
            {isMarathi ? 'निव्वळ शिल्लक (Net)' : 'Net Balance'}
          </div>
          <div className="text-base font-black text-slate-900 tabular-nums mt-0.5">
            {fmtAmt(totals.netBalance)}
          </div>
          <div className="text-[10px] text-slate-600">
            {isMarathi ? 'Income − Expense' : 'Income minus Expense'}
          </div>
        </div>

        <div className="rounded-2xl bg-amber-50 border border-amber-200 p-3">
          <div className="text-[10px] font-extrabold text-amber-800 uppercase">
            {isMarathi ? 'थकीत (Pending)' : 'Pending Dues'}
          </div>
          <div className="text-base font-black text-slate-900 tabular-nums mt-0.5">
            {fmtAmt(totals.pendingTotal)}
          </div>
          <div className="text-[10px] text-slate-600">
            {isMarathi ? 'मंजुरी बाकी / थकबाकी' : 'Unpaid / awaiting'}
          </div>
        </div>
      </div>

      {/* Desktop Table */}
      <div className="hidden md:block bg-white rounded-2xl border border-slate-200 overflow-x-auto">
        <table className="w-full text-left border-collapse">
          <thead className="bg-slate-50 text-slate-600 font-extrabold border-b border-slate-200">
            <tr>
              <th className="px-3.5 py-2.5">{isMarathi ? 'वर्ष' : 'Year'}</th>
              <th className="px-3.5 py-2.5 text-center">Tx</th>
              <th className="px-3.5 py-2.5 text-right">Income Cash</th>
              <th className="px-3.5 py-2.5 text-right">Income Online</th>
              <th className="px-3.5 py-2.5 text-right">Expense Cash</th>
              <th className="px-3.5 py-2.5 text-right">Expense Online</th>
              <th className="px-3.5 py-2.5 text-right">Net Balance</th>
              <th className="px-3.5 py-2.5 text-right">Pending</th>
              <th className="px-3.5 py-2.5 text-center">Details</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {paginatedYearRows.length === 0 ? (
              <tr>
                <td colSpan={9} className="p-6 text-center text-slate-400">
                  {isMarathi ? 'अहवालासाठी नोंदी नाहीत.' : 'No records for selected filters.'}
                </td>
              </tr>
            ) : (
              paginatedYearRows.map((r) => (
                <tr
                  key={r.year}
                  onClick={() => selectYearSubView(r.year)}
                  className="hover:bg-indigo-50/50 cursor-pointer transition"
                >
                  <td className="px-3.5 py-2.5 font-black text-slate-900">{fmtNum(r.year)}</td>
                  <td className="px-3.5 py-2.5 text-center text-slate-600 tabular-nums">
                    {fmtNum(r.txCount)}
                  </td>
                  <td className="px-3.5 py-2.5 text-right text-emerald-700 font-bold tabular-nums">
                    {fmtAmt(r.incomeCash)}
                  </td>
                  <td className="px-3.5 py-2.5 text-right text-emerald-700 font-bold tabular-nums">
                    {fmtAmt(r.incomeOnline)}
                  </td>
                  <td className="px-3.5 py-2.5 text-right text-rose-700 font-bold tabular-nums">
                    {fmtAmt(r.expenseCash)}
                  </td>
                  <td className="px-3.5 py-2.5 text-right text-rose-700 font-bold tabular-nums">
                    {fmtAmt(r.expenseOnline)}
                  </td>
                  <td
                    className={`px-3.5 py-2.5 text-right font-black tabular-nums ${
                      r.netBalance >= 0 ? 'text-indigo-700' : 'text-rose-700'
                    }`}
                  >
                    {fmtAmt(r.netBalance)}
                  </td>
                  <td className="px-3.5 py-2.5 text-right text-amber-700 font-bold tabular-nums">
                    {fmtAmt(r.pendingTotal)}
                  </td>
                  <td className="px-3.5 py-2.5 text-center">
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-indigo-50 text-indigo-700 font-bold">
                      <Eye className="w-3 h-3" />
                      {fmtNum(r.transactions.length)}
                    </span>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {/* Mobile Cards */}
      <div className="md:hidden space-y-2">
        {paginatedYearRows.map((r) => (
          <button
            key={r.year}
            type="button"
            onClick={() => selectYearSubView(r.year)}
            className="w-full text-left bg-white rounded-2xl border border-slate-200 p-3 space-y-1.5 cursor-pointer"
          >
            <div className="flex items-center justify-between">
              <span className="text-sm font-black text-slate-900">{fmtNum(r.year)}</span>
              <span
                className={`text-xs font-black tabular-nums ${
                  r.netBalance >= 0 ? 'text-indigo-700' : 'text-rose-700'
                }`}
              >
                Net: {fmtAmt(r.netBalance)}
              </span>
            </div>
            <div className="grid grid-cols-2 gap-1.5 text-[11px] text-slate-700 tabular-nums">
              <div>Income Cash: <strong>{fmtAmt(r.incomeCash)}</strong></div>
              <div>Income Online: <strong>{fmtAmt(r.incomeOnline)}</strong></div>
              <div>Expense Cash: <strong>{fmtAmt(r.expenseCash)}</strong></div>
              <div>Expense Online: <strong>{fmtAmt(r.expenseOnline)}</strong></div>
            </div>
          </button>
        ))}
      </div>

      {/* Main Report Pagination */}
      {yearRows.length > YEAR_PAGE_SIZE && (
        <div className="bg-white rounded-2xl border border-slate-200 px-3.5 py-2.5 flex items-center justify-between">
          <span className="text-[11px] font-bold text-slate-600 tabular-nums">
            {isMarathi
              ? `पान ${fmtNum(safeYearPage)} / ${fmtNum(totalYearPages)}`
              : `Page ${safeYearPage} of ${totalYearPages}`}
          </span>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              disabled={safeYearPage <= 1}
              onClick={() => setYearPage((p) => Math.max(1, p - 1))}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-50 border border-slate-200 font-bold disabled:opacity-40 cursor-pointer"
            >
              <ChevronLeft className="w-3.5 h-3.5" />
              <span>{isMarathi ? 'मागे' : 'Prev'}</span>
            </button>
            <button
              type="button"
              disabled={safeYearPage >= totalYearPages}
              onClick={() => setYearPage((p) => Math.min(totalYearPages, p + 1))}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-50 border border-slate-200 font-bold disabled:opacity-40 cursor-pointer"
            >
              <span>{isMarathi ? 'पुढे' : 'Next'}</span>
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
