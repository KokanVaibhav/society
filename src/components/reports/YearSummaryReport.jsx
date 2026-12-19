// src/components/reports/YearSummaryReport.jsx
import React, { useMemo } from 'react';
import { Download, Printer, CalendarRange } from 'lucide-react';
import { formatINR, toMarathiDigits } from '../../utils/formatters';
import { exportRowsToExcelCsv, formatReportTimestamp } from '../../utils/reportExportUtils';
import { showSuccess, showWarning } from '../../utils/alert';

function isCashMode(mode) {
  return String(mode || '').trim().toLowerCase() === 'cash';
}

export default function YearSummaryReport({
  records = [],
  yearFilter = 'ALL',
  statusFilter = 'ALL',
  isMarathi = false,
  actorName = 'Admin',
}) {
  const fmtAmt = (v) => formatINR(v, { marathiDigits: isMarathi });
  const fmtNum = (v) => (isMarathi ? toMarathiDigits(v) : String(v ?? ''));

  const yearRows = useMemo(() => {
    const map = new Map();

    (Array.isArray(records) ? records : []).forEach((r) => {
      if (r?.status === 'Deleted') return;
      if (statusFilter !== 'ALL' && r?.status !== statusFilter) return;

      const yr = String(r?.year || r?.payment_year || 'Unknown').trim();
      if (yearFilter !== 'ALL' && yr !== String(yearFilter)) return;

      if (!map.has(yr)) {
        map.set(yr, {
          year: yr,
          incomeCash: 0,
          incomeOnline: 0,
          expenseCash: 0,
          expenseOnline: 0,
          pendingTotal: 0,
          requestedTotal: 0,
          txCount: 0,
        });
      }

      const row = map.get(yr);
      const amt = Number(r?.amount) || 0;
      row.txCount += 1;

      if (r?.status === 'Pending') {
        row.pendingTotal += amt;
        return;
      }
      if (r?.status === 'Requested') {
        row.requestedTotal += amt;
        return;
      }

      const isCash = isCashMode(r?.mode);
      if (r?.type === 'Income') {
        if (isCash) row.incomeCash += amt;
        else row.incomeOnline += amt;
      } else if (r?.type === 'Expense') {
        if (isCash) row.expenseCash += amt;
        else row.expenseOnline += amt;
      }
    });

    return Array.from(map.values())
      .map((r) => {
        const incomeTotal = r.incomeCash + r.incomeOnline;
        const expenseTotal = r.expenseCash + r.expenseOnline;
        const cashNet = r.incomeCash - r.expenseCash;
        const onlineNet = r.incomeOnline - r.expenseOnline;
        return {
          ...r,
          incomeTotal,
          expenseTotal,
          cashNet,
          onlineNet,
          netBalance: incomeTotal - expenseTotal,
        };
      })
      .sort((a, b) => Number(b.year) - Number(a.year));
  }, [records, yearFilter, statusFilter]);

  const totals = useMemo(() => {
    return yearRows.reduce(
      (acc, r) => ({
        incomeCash: acc.incomeCash + r.incomeCash,
        incomeOnline: acc.incomeOnline + r.incomeOnline,
        expenseCash: acc.expenseCash + r.expenseCash,
        expenseOnline: acc.expenseOnline + r.expenseOnline,
        incomeTotal: acc.incomeTotal + r.incomeTotal,
        expenseTotal: acc.expenseTotal + r.expenseTotal,
        netBalance: acc.netBalance + r.netBalance,
        pendingTotal: acc.pendingTotal + r.pendingTotal,
      }),
      {
        incomeCash: 0,
        incomeOnline: 0,
        expenseCash: 0,
        expenseOnline: 0,
        incomeTotal: 0,
        expenseTotal: 0,
        netBalance: 0,
        pendingTotal: 0,
      }
    );
  }, [yearRows]);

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
      Cash_Net: r.cashNet,
      Online_Net: r.onlineNet,
      Net_Balance: r.netBalance,
      Pending_Amount: r.pendingTotal,
      Requested_Amount: r.requestedTotal,
    }));
    const ok = exportRowsToExcelCsv(exportData, 'year-wise-cash-online-report');
    if (ok) showSuccess(isMarathi ? 'Excel/CSV डाउनलोड झाले' : 'Excel/CSV Exported');
  };

  const handlePrint = () => {
    const win = window.open('', '_blank', 'width=980,height=740');
    if (!win) return;
    const stamp = formatReportTimestamp();

    const bodyRows = yearRows
      .map(
        (r) => `
          <tr>
            <td>${r.year}</td>
            <td style="text-align:center;">${r.txCount}</td>
            <td style="text-align:right;">${formatINR(r.incomeCash)}</td>
            <td style="text-align:right;">${formatINR(r.incomeOnline)}</td>
            <td style="text-align:right;">${formatINR(r.expenseCash)}</td>
            <td style="text-align:right;">${formatINR(r.expenseOnline)}</td>
            <td style="text-align:right; font-weight:700;">${formatINR(r.netBalance)}</td>
            <td style="text-align:right;">${formatINR(r.pendingTotal)}</td>
          </tr>
        `
      )
      .join('');

    win.document.write(`
      <!doctype html>
      <html lang="mr">
        <head>
          <meta charset="utf-8" />
          <title>Year-wise Cash &amp; Online Report</title>
          <style>
            @page { size: A4 landscape; margin: 10mm; }
            body { font-family: 'Noto Sans Devanagari', Arial, sans-serif; color:#0f172a; margin:0; }
            h2 { margin:0 0 2px; color:#1e3a8a; font-size:18px; }
            .sub { font-size:11px; color:#475569; margin-bottom:12px; }
            table { width:100%; border-collapse:collapse; font-size:11px; }
            th, td { border:1px solid #cbd5e1; padding:6px; }
            th { background:#f1f5f9; text-align:left; }
            .footer { margin-top:14px; font-size:9px; color:#64748b; display:flex; justify-content:space-between; }
          </style>
        </head>
        <body>
          <h2>कोकण वैभव चाळ कमिटी — Year-wise Cash &amp; Online Report</h2>
          <div class="sub">Scope: Year=${yearFilter} • Status=${statusFilter}</div>
          <table>
            <thead>
              <tr>
                <th>Year</th>
                <th style="text-align:center;">Tx</th>
                <th style="text-align:right;">Income Cash</th>
                <th style="text-align:right;">Income Online</th>
                <th style="text-align:right;">Expense Cash</th>
                <th style="text-align:right;">Expense Online</th>
                <th style="text-align:right;">Net Balance</th>
                <th style="text-align:right;">Pending</th>
              </tr>
            </thead>
            <tbody>${bodyRows}</tbody>
          </table>
          <div class="footer">
            <span>Date &amp; Time: ${stamp} • Printed by: ${actorName}</span>
            <span>Kokan Vaibhav Digital Society</span>
          </div>
        </body>
      </html>
    `);
    win.document.close();
    win.focus();
    setTimeout(() => {
      win.print();
      win.close();
    }, 300);
  };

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
                ? 'जमा, खर्च, रोख/ऑनलाइन विभागणी व निव्वळ शिल्लक'
                : 'Income, expense, cash/online split & net balance by year'}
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
            onClick={handlePrint}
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
              <th className="px-3 py-2.5 text-center">Tx</th>
              <th className="px-3 py-2.5 text-right">Income Cash</th>
              <th className="px-3 py-2.5 text-right">Income Online</th>
              <th className="px-3 py-2.5 text-right">Expense Cash</th>
              <th className="px-3 py-2.5 text-right">Expense Online</th>
              <th className="px-3 py-2.5 text-right">Net Balance</th>
              <th className="px-3.5 py-2.5 text-right">Pending</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {yearRows.length === 0 ? (
              <tr>
                <td colSpan={8} className="p-6 text-center text-slate-400">
                  {isMarathi ? 'अहवालासाठी नोंदी नाहीत.' : 'No records for selected filters.'}
                </td>
              </tr>
            ) : (
              yearRows.map((r) => (
                <tr key={r.year} className="hover:bg-slate-50/70">
                  <td className="px-3.5 py-2.5 font-black text-slate-900">{fmtNum(r.year)}</td>
                  <td className="px-3 py-2.5 text-center text-slate-600 tabular-nums">
                    {fmtNum(r.txCount)}
                  </td>
                  <td className="px-3 py-2.5 text-right text-emerald-700 font-bold tabular-nums">
                    {fmtAmt(r.incomeCash)}
                  </td>
                  <td className="px-3 py-2.5 text-right text-emerald-700 font-bold tabular-nums">
                    {fmtAmt(r.incomeOnline)}
                  </td>
                  <td className="px-3 py-2.5 text-right text-rose-700 font-bold tabular-nums">
                    {fmtAmt(r.expenseCash)}
                  </td>
                  <td className="px-3 py-2.5 text-right text-rose-700 font-bold tabular-nums">
                    {fmtAmt(r.expenseOnline)}
                  </td>
                  <td
                    className={`px-3 py-2.5 text-right font-black tabular-nums ${
                      r.netBalance >= 0 ? 'text-indigo-700' : 'text-rose-700'
                    }`}
                  >
                    {fmtAmt(r.netBalance)}
                  </td>
                  <td className="px-3.5 py-2.5 text-right text-amber-700 font-bold tabular-nums">
                    {fmtAmt(r.pendingTotal)}
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {/* Mobile Cards */}
      <div className="md:hidden space-y-2">
        {yearRows.map((r) => (
          <div key={r.year} className="bg-white rounded-2xl border border-slate-200 p-3 space-y-1.5">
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
          </div>
        ))}
      </div>
    </div>
  );
}
