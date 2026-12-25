// src/components/reports/YearSummaryReport.jsx
import React, { useMemo, useState } from 'react';
import { Download, Printer, CalendarRange, Eye, Search, X } from 'lucide-react';
import { formatINR, toMarathiDigits } from '../../utils/formatters';
import { exportRowsToExcelCsv, formatReportTimestamp } from '../../utils/reportExportUtils';
import { showSuccess, showWarning } from '../../utils/alert';

function isCashMode(mode) {
  const m = String(mode || '').trim().toLowerCase();
  return m === 'cash' || m === 'रोख';
}

function isTransferRow(row) {
  const t = String(row?.type || '').trim().toLowerCase();
  if (t === 'transfer' || t === 'contra') return true;
  const m = String(row?.mode || '').trim().toLowerCase();
  return (
    m === 'cash to bank' ||
    m === 'cash_to_bank' ||
    m === 'bank to cash' ||
    m === 'bank_to_cash'
  );
}

function normalizeCode(val = '') {
  return String(val || '').trim().toUpperCase();
}

function getStrictColumnYear(row, field) {
  const val = row?.[field];
  if (val === null || val === undefined) return '';
  return String(val).trim();
}

function escapeHtml(val = '') {
  return String(val ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export default function YearSummaryReport({
  records = [],
  yearFilter = 'ALL',
  paymentYearFilter = 'ALL',
  statusFilter = 'ALL',
  isMarathi = false,
  actorName = 'Admin',
}) {
  const [selectedYear, setSelectedYear] = useState(null);
  const [modeTab, setModeTab] = useState('ALL'); // ALL | CASH | ONLINE
  const [typeChip, setTypeChip] = useState('ALL'); // ALL | Income | Expense | Transfer
  const [detailSearch, setDetailSearch] = useState('');

  const fmtAmt = (v) => formatINR(v, { marathiDigits: isMarathi });
  const fmtNum = (v) => (isMarathi ? toMarathiDigits(v) : String(v ?? ''));

  const yearRows = useMemo(() => {
    const map = new Map();

    (Array.isArray(records) ? records : []).forEach((r) => {
      if (!r || r.status === 'Deleted') return;
      if (statusFilter !== 'ALL' && r.status !== statusFilter) return;

      const rowYear = getStrictColumnYear(r, 'year');
      const rowPayYear = getStrictColumnYear(r, 'payment_year');

      // Strict AND combination on year & payment_year columns (no date fallback)
      if (yearFilter !== 'ALL' && rowYear !== String(yearFilter).trim()) return;
      if (
        paymentYearFilter !== 'ALL' &&
        rowPayYear !== String(paymentYearFilter).trim()
      ) {
        return;
      }

      const groupKey = rowYear || 'Unknown';

      if (!map.has(groupKey)) {
        map.set(groupKey, {
          year: groupKey,
          incomeCash: 0,
          incomeOnline: 0,
          expenseCash: 0,
          expenseOnline: 0,
          transferTotal: 0,
          pendingTotal: 0,
          requestedTotal: 0,
          txCount: 0,
          transactions: [],
        });
      }

      const row = map.get(groupKey);
      const amt = Number(r?.amount) || 0;
      row.txCount += 1;
      row.transactions.push(r);

      if (r?.status === 'Pending') {
        row.pendingTotal += amt;
        return;
      }
      if (r?.status === 'Requested') {
        row.requestedTotal += amt;
        return;
      }

      if (isTransferRow(r)) {
        row.transferTotal += amt;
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
          transactions: r.transactions.sort((a, b) => {
            const dCmp = String(b?.date || '').localeCompare(String(a?.date || ''));
            if (dCmp !== 0) return dCmp;
            return String(b?.id || '').localeCompare(String(a?.id || ''));
          }),
          incomeTotal,
          expenseTotal,
          cashNet,
          onlineNet,
          netBalance: incomeTotal - expenseTotal,
        };
      })
      .sort((a, b) => {
        const numA = Number(a.year);
        const numB = Number(b.year);
        if (Number.isFinite(numA) && Number.isFinite(numB)) return numB - numA;
        return String(b.year).localeCompare(String(a.year));
      });
  }, [records, yearFilter, paymentYearFilter, statusFilter]);

  const selectedYearRow = useMemo(
    () => yearRows.find((r) => r.year === selectedYear) || null,
    [yearRows, selectedYear]
  );

  const filteredModalTransactions = useMemo(() => {
    if (!selectedYearRow) return [];
    const q = detailSearch.trim().toLowerCase();

    return selectedYearRow.transactions.filter((tx) => {
      const txIsTransfer = isTransferRow(tx);

      if (typeChip !== 'ALL') {
        if (typeChip === 'Transfer' && !txIsTransfer) return false;
        if (typeChip !== 'Transfer' && (txIsTransfer || tx?.type !== typeChip)) return false;
      }

      if (modeTab === 'CASH' && !isCashMode(tx?.mode) && !txIsTransfer) return false;
      if (modeTab === 'ONLINE' && (isCashMode(tx?.mode) || txIsTransfer)) return false;

      if (!q) return true;

      return (
        String(tx?.invoice_no || '').toLowerCase().includes(q) ||
        String(tx?.transaction_ref || '').toLowerCase().includes(q) ||
        String(tx?.category || '').toLowerCase().includes(q) ||
        String(tx?.flat_no || '').toLowerCase().includes(q) ||
        String(tx?.mode || '').toLowerCase().includes(q) ||
        String(tx?.status || '').toLowerCase().includes(q) ||
        String(tx?.date || '').toLowerCase().includes(q)
      );
    });
  }, [selectedYearRow, modeTab, typeChip, detailSearch]);

  const totals = useMemo(() => {
    return yearRows.reduce(
      (acc, r) => ({
        incomeCash: acc.incomeCash + r.incomeCash,
        incomeOnline: acc.incomeOnline + r.incomeOnline,
        expenseCash: acc.expenseCash + r.expenseCash,
        expenseOnline: acc.expenseOnline + r.expenseOnline,
        incomeTotal: acc.incomeTotal + r.incomeTotal,
        expenseTotal: acc.expenseTotal + r.expenseTotal,
        transferTotal: acc.transferTotal + r.transferTotal,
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
        transferTotal: 0,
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

  const openPrintWindow = (rowsToPrint, title, subtitle, summaryTotals = totals) => {
    const win = window.open('', '_blank', 'width=980,height=740');
    if (!win) return;
    const stamp = formatReportTimestamp();

    const bodyRows = rowsToPrint
      .map(
        (r) => `
          <tr>
            <td>${escapeHtml(r.year)}</td>
            <td style="text-align:center;">${escapeHtml(r.txCount)}</td>
            <td style="text-align:right;">${escapeHtml(formatINR(r.incomeCash))}</td>
            <td style="text-align:right;">${escapeHtml(formatINR(r.incomeOnline))}</td>
            <td style="text-align:right;">${escapeHtml(formatINR(r.expenseCash))}</td>
            <td style="text-align:right;">${escapeHtml(formatINR(r.expenseOnline))}</td>
            <td style="text-align:right;">${escapeHtml(formatINR(r.transferTotal))}</td>
            <td style="text-align:right; font-weight:700;">${escapeHtml(formatINR(r.netBalance))}</td>
            <td style="text-align:right;">${escapeHtml(formatINR(r.pendingTotal))}</td>
          </tr>
        `
      )
      .join('');

    win.document.write(`
      <!doctype html>
      <html lang="mr">
        <head>
          <meta charset="utf-8" />
          <title>${escapeHtml(title)}</title>
          <style>
            @page { size: A4 landscape; margin: 10mm; }
            body { font-family: 'Noto Sans Devanagari', Arial, sans-serif; color:#0f172a; margin:0; }
            h2 { margin:0 0 2px; color:#1e3a8a; font-size:18px; }
            .sub { font-size:11px; color:#475569; margin-bottom:10px; }
            .cards { display:grid; grid-template-columns:repeat(4, 1fr); gap:8px; margin-bottom:12px; }
            .card { border:1px solid #cbd5e1; border-radius:8px; padding:7px 9px; background:#f8fafc; }
            .card-lbl { font-size:9px; font-weight:700; color:#475569; text-transform:uppercase; }
            .card-val { font-size:13px; font-weight:900; color:#0f172a; margin-top:2px; }
            .card-sub { font-size:9px; color:#64748b; margin-top:2px; }
            table { width:100%; border-collapse:collapse; font-size:11px; }
            th, td { border:1px solid #cbd5e1; padding:6px; }
            th { background:#f1f5f9; text-align:left; }
            tr { break-inside:avoid; page-break-inside:avoid; }
            .footer { margin-top:14px; font-size:9px; color:#64748b; display:flex; justify-content:space-between; }
          </style>
        </head>
        <body>
          <h2>${escapeHtml(title)}</h2>
          <div class="sub">${escapeHtml(subtitle)}</div>
          <div class="cards">
            <div class="card">
              <div class="card-lbl">Total Income</div>
              <div class="card-val">${escapeHtml(formatINR(summaryTotals.incomeTotal))}</div>
              <div class="card-sub">Cash: ${escapeHtml(formatINR(summaryTotals.incomeCash))} • Online: ${escapeHtml(formatINR(summaryTotals.incomeOnline))}</div>
            </div>
            <div class="card">
              <div class="card-lbl">Total Expense</div>
              <div class="card-val">${escapeHtml(formatINR(summaryTotals.expenseTotal))}</div>
              <div class="card-sub">Cash: ${escapeHtml(formatINR(summaryTotals.expenseCash))} • Online: ${escapeHtml(formatINR(summaryTotals.expenseOnline))}</div>
            </div>
            <div class="card">
              <div class="card-lbl">Net Balance</div>
              <div class="card-val">${escapeHtml(formatINR(summaryTotals.netBalance))}</div>
              <div class="card-sub">Income minus Expense</div>
            </div>
            <div class="card">
              <div class="card-lbl">Pending Dues</div>
              <div class="card-val">${escapeHtml(formatINR(summaryTotals.pendingTotal))}</div>
              <div class="card-sub">Unpaid / awaiting</div>
            </div>
          </div>
          <table>
            <thead>
              <tr>
                <th>Year</th>
                <th style="text-align:center;">Tx</th>
                <th style="text-align:right;">Income Cash</th>
                <th style="text-align:right;">Income Online</th>
                <th style="text-align:right;">Expense Cash</th>
                <th style="text-align:right;">Expense Online</th>
                <th style="text-align:right;">Transfer</th>
                <th style="text-align:right;">Net Balance</th>
                <th style="text-align:right;">Pending</th>
              </tr>
            </thead>
            <tbody>${bodyRows}</tbody>
          </table>
          <div class="footer">
            <span>Date &amp; Time: ${escapeHtml(stamp)} • Printed by: ${escapeHtml(actorName)}</span>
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

  const openModalPrint = () => {
    if (!selectedYearRow) return;
    const win = window.open('', '_blank', 'width=980,height=740');
    if (!win) return;
    const stamp = formatReportTimestamp();
    const txRowsHtml = filteredModalTransactions
      .map(
        (tx) => `
          <tr>
            <td>${escapeHtml(tx.date || '-')}</td>
            <td style="text-align:center;">${escapeHtml(getStrictColumnYear(tx, 'year') || '-')}</td>
            <td style="text-align:center;">${escapeHtml(getStrictColumnYear(tx, 'payment_year') || '-')}</td>
            <td>${escapeHtml(normalizeCode(tx.invoice_no) || '-')}</td>
            <td>${escapeHtml(normalizeCode(tx.transaction_ref) || '-')}</td>
            <td>${escapeHtml(tx.type || '-')}</td>
            <td>${escapeHtml(tx.category || '-')}${tx.flat_no ? ` (Flat ${escapeHtml(tx.flat_no)})` : ''}</td>
            <td>${escapeHtml(tx.mode || '-')}</td>
            <td>${escapeHtml(tx.status || '-')}</td>
            <td style="text-align:right; font-weight:700;">${escapeHtml(formatINR(tx.amount))}</td>
          </tr>
        `
      )
      .join('');

    win.document.write(`
      <!doctype html>
      <html lang="mr">
        <head>
          <meta charset="utf-8" />
          <title>Year ${escapeHtml(selectedYearRow.year)} Transactions</title>
          <style>
            @page { size: A4 portrait; margin: 12mm; }
            body { font-family: 'Noto Sans Devanagari', Arial, sans-serif; color:#0f172a; margin:0; }
            h2 { margin:0 0 4px; color:#1e3a8a; font-size:17px; }
            .sub { font-size:11px; color:#475569; margin-bottom:10px; }
            .cards { display:grid; grid-template-columns:repeat(3, 1fr); gap:8px; margin-bottom:10px; }
            .card { border:1px solid #cbd5e1; border-radius:8px; padding:6px 8px; background:#f8fafc; }
            .card-lbl { font-size:9px; font-weight:700; color:#475569; text-transform:uppercase; }
            .card-val { font-size:12px; font-weight:900; color:#0f172a; margin-top:2px; }
            table { width:100%; border-collapse:collapse; font-size:10px; }
            th, td { border:1px solid #cbd5e1; padding:5px 6px; }
            th { background:#f1f5f9; text-align:left; }
            tr { break-inside:avoid; page-break-inside:avoid; }
          </style>
        </head>
        <body>
          <h2>Year ${escapeHtml(selectedYearRow.year)} — Transactions Statement</h2>
          <div class="sub">Pay Yr: ${escapeHtml(paymentYearFilter)} • Filter: ${escapeHtml(modeTab)} / ${escapeHtml(typeChip)} • Printed by: ${escapeHtml(actorName)} (${escapeHtml(stamp)})</div>
          <div class="cards">
            <div class="card"><div class="card-lbl">Income</div><div class="card-val">${escapeHtml(formatINR(selectedYearRow.incomeTotal))}</div></div>
            <div class="card"><div class="card-lbl">Expense</div><div class="card-val">${escapeHtml(formatINR(selectedYearRow.expenseTotal))}</div></div>
            <div class="card"><div class="card-lbl">Net Balance</div><div class="card-val">${escapeHtml(formatINR(selectedYearRow.netBalance))}</div></div>
          </div>
          <table>
            <thead>
              <tr>
                <th>Date</th>
                <th style="text-align:center;">Year</th>
                <th style="text-align:center;">Pay Yr</th>
                <th>INV</th>
                <th>Txn Ref</th>
                <th>Type</th>
                <th>Category / Flat</th>
                <th>Mode</th>
                <th>Status</th>
                <th style="text-align:right;">Amount</th>
              </tr>
            </thead>
            <tbody>${txRowsHtml}</tbody>
          </table>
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
                ? 'तपशिलासाठी कोणत्याही वर्षावर क्लिक करा'
                : 'Click any year row to inspect transactions'}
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
            onClick={() =>
              openPrintWindow(
                yearRows,
                'कोकण वैभव चाळ कमिटी — Year-wise Cash & Online Report',
                `Scope: Year=${yearFilter} • Pay Yr=${paymentYearFilter} • Status=${statusFilter}`,
                totals
              )
            }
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
              <th className="px-3 py-2.5 text-right">Pending</th>
              <th className="px-3 py-2.5 text-center">Details</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {yearRows.length === 0 ? (
              <tr>
                <td colSpan={9} className="p-6 text-center text-slate-400">
                  {isMarathi ? 'अहवालासाठी नोंदी नाहीत.' : 'No records for selected filters.'}
                </td>
              </tr>
            ) : (
              yearRows.map((r) => (
                <tr
                  key={r.year}
                  onClick={() => {
                    setSelectedYear(r.year);
                    setModeTab('ALL');
                    setTypeChip('ALL');
                    setDetailSearch('');
                  }}
                  className="hover:bg-indigo-50/50 cursor-pointer transition"
                >
                  <td className="px-3.5 py-2.5 font-black text-slate-900">{fmtNum(r.year)}</td>
                  <td className="px-3 py-2.5 text-center text-slate-600 tabular-nums">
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
        {yearRows.map((r) => (
          <button
            key={r.year}
            type="button"
            onClick={() => {
              setSelectedYear(r.year);
              setModeTab('ALL');
              setTypeChip('ALL');
              setDetailSearch('');
            }}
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

      {/* Year Transactions Popup Modal */}
      {selectedYearRow && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 flex items-center justify-center p-3">
          <div className="w-full max-w-4xl max-h-[85vh] rounded-3xl bg-white border border-slate-200 shadow-2xl flex flex-col overflow-hidden">
            <div className="px-4 py-3 bg-slate-900 text-white flex items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-extrabold">
                  {isMarathi
                    ? `वर्ष ${fmtNum(selectedYearRow.year)} — व्यवहार तपशील`
                    : `Year ${selectedYearRow.year} — Transactions`}
                </h3>
                <p className="text-[11px] text-slate-300 tabular-nums">
                  Income: {fmtAmt(selectedYearRow.incomeTotal)} • Expense:{' '}
                  {fmtAmt(selectedYearRow.expenseTotal)} • Net:{' '}
                  {fmtAmt(selectedYearRow.netBalance)}
                </p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleExportModalExcel}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Excel</span>
                </button>
                <button
                  type="button"
                  onClick={openModalPrint}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-xl bg-white/15 hover:bg-white/25 text-white font-bold cursor-pointer"
                >
                  <Printer className="w-3.5 h-3.5" />
                  <span>PDF</span>
                </button>
                <button
                  type="button"
                  onClick={() => setSelectedYear(null)}
                  className="p-1 rounded-full bg-white/15 hover:bg-white/25 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div className="px-4 py-2 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-1.5">
                {[
                  { key: 'ALL', label: isMarathi ? 'सर्व' : 'All' },
                  { key: 'CASH', label: 'Cash' },
                  { key: 'ONLINE', label: 'Online' },
                ].map((m) => (
                  <button
                    key={m.key}
                    type="button"
                    onClick={() => setModeTab(m.key)}
                    className={`px-2.5 py-1 rounded-xl font-extrabold cursor-pointer ${
                      modeTab === m.key
                        ? 'bg-indigo-600 text-white'
                        : 'bg-white border border-slate-200 text-slate-700'
                    }`}
                  >
                    {m.label}
                  </button>
                ))}

                <span className="text-slate-300">|</span>

                {[
                  { key: 'ALL', label: isMarathi ? 'सर्व प्रकार' : 'All Types' },
                  { key: 'Income', label: isMarathi ? 'जमा (Income)' : 'Income' },
                  { key: 'Expense', label: isMarathi ? 'खर्च (Expense)' : 'Expense' },
                  { key: 'Transfer', label: 'Transfer' },
                ].map((tc) => (
                  <button
                    key={tc.key}
                    type="button"
                    onClick={() => setTypeChip(tc.key)}
                    className={`px-2.5 py-1 rounded-xl font-bold cursor-pointer ${
                      typeChip === tc.key
                        ? tc.key === 'Income'
                          ? 'bg-emerald-600 text-white'
                          : tc.key === 'Expense'
                          ? 'bg-rose-600 text-white'
                          : tc.key === 'Transfer'
                          ? 'bg-sky-600 text-white'
                          : 'bg-slate-800 text-white'
                        : 'bg-white border border-slate-200 text-slate-700'
                    }`}
                  >
                    {tc.label}
                  </button>
                ))}
              </div>

              <div className="relative min-w-[200px]">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-2" />
                <input
                  type="text"
                  value={detailSearch}
                  onChange={(e) => setDetailSearch(e.target.value)}
                  placeholder={
                    isMarathi ? 'INV, Ref, Flat किंवा कॅटेगरी...' : 'Search INV, Ref, flat, category...'
                  }
                  className="w-full pl-8 pr-2.5 py-1 rounded-xl border border-slate-200 bg-white text-[11px]"
                />
              </div>
            </div>

            <div className="overflow-y-auto p-3">
              <table className="w-full text-left border-collapse text-[11px]">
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
                  {filteredModalTransactions.length === 0 ? (
                    <tr>
                      <td colSpan={8} className="p-4 text-center text-slate-400">
                        {isMarathi ? 'या फिल्टरमध्ये नोंदी नाहीत.' : 'No transactions in this filter.'}
                      </td>
                    </tr>
                  ) : (
                    filteredModalTransactions.map((tx) => {
                      const txIsTransfer = isTransferRow(tx);
                      const isIncome = tx?.type === 'Income';
                      const invStr = normalizeCode(tx?.invoice_no);
                      const refStr = normalizeCode(tx?.transaction_ref);
                      const yrStr = getStrictColumnYear(tx, 'year');
                      const payStr = getStrictColumnYear(tx, 'payment_year');

                      return (
                        <tr key={tx.id || `${tx.date}-${tx.invoice_no}-${tx.amount}`}>
                          <td className="py-1.5 px-2 whitespace-nowrap">{tx.date || '-'}</td>
                          <td className="py-1.5 px-2 whitespace-nowrap text-center text-slate-600 tabular-nums">
                            {yrStr || '-'} / {payStr || '-'}
                          </td>
                          <td className="py-1.5 px-2 whitespace-nowrap font-mono font-bold text-slate-700">
                            {invStr || '-'}
                            {refStr ? ` • ${refStr}` : ''}
                          </td>
                          <td className="py-1.5 px-2 font-bold">
                            <span
                              className={`px-1.5 py-0.5 rounded text-[10px] ${
                                txIsTransfer
                                  ? 'bg-sky-50 text-sky-700'
                                  : isIncome
                                  ? 'bg-emerald-50 text-emerald-700'
                                  : 'bg-rose-50 text-rose-700'
                              }`}
                            >
                              {tx.type || '-'}
                            </span>
                          </td>
                          <td className="py-1.5 px-2">
                            {tx.category || '-'}
                            {tx.flat_no ? ` • Flat ${fmtNum(tx.flat_no)}` : ''}
                          </td>
                          <td className="py-1.5 px-2">{tx.mode || '-'}</td>
                          <td className="py-1.5 px-2">{tx.status || '-'}</td>
                          <td
                            className={`py-1.5 px-2 text-right font-extrabold tabular-nums ${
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
          </div>
        </div>
      )}
    </div>
  );
}
