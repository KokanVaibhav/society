// src/components/reports/FlatDuesMatrixReport.jsx
import React, { useMemo, useState } from 'react';
import { Building2, Download, Printer, Search } from 'lucide-react';
import { formatINR, toMarathiDigits } from '../../utils/formatters';
import { exportRowsToExcelCsv, formatReportTimestamp } from '../../utils/reportExportUtils';
import { showSuccess, showWarning } from '../../utils/alert';

function isCashMode(mode) {
  const m = String(mode || '').trim().toLowerCase();
  return m === 'cash' || m === 'रोख';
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

export default function FlatDuesMatrixReport({
  records = [],
  yearFilter = 'ALL',
  paymentYearFilter = 'ALL',
  statusFilter = 'ALL',
  isMarathi = false,
  actorName = 'Admin',
}) {
  const [search, setSearch] = useState('');

  const fmtAmt = (v) => formatINR(v, { marathiDigits: isMarathi });
  const fmtNum = (v) => (isMarathi ? toMarathiDigits(v) : String(v ?? ''));

  const flatRows = useMemo(() => {
    const map = new Map();

    (Array.isArray(records) ? records : []).forEach((r) => {
      if (!r || r.type !== 'Income' || r.status === 'Deleted') return;
      if (statusFilter !== 'ALL' && r.status !== statusFilter) return;

      const flatNo = String(r.flat_no || '').trim();
      if (!flatNo) return;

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

      if (!map.has(flatNo)) {
        map.set(flatNo, {
          flatNo,
          paidCash: 0,
          paidOnline: 0,
          requestedTotal: 0,
          pendingTotal: 0,
          billCount: 0,
        });
      }

      const row = map.get(flatNo);
      const amt = Number(r.amount) || 0;
      row.billCount += 1;

      if (r.status === 'Paid') {
        if (isCashMode(r.mode)) row.paidCash += amt;
        else row.paidOnline += amt;
      } else if (r.status === 'Requested') {
        row.requestedTotal += amt;
      } else if (r.status === 'Pending') {
        row.pendingTotal += amt;
      }
    });

    const q = search.trim().toLowerCase().replace(/^(flat|rm|room|फ्लॅट)\s*/i, '');

    return Array.from(map.values())
      .map((r) => {
        const paidTotal = r.paidCash + r.paidOnline;
        const billedTotal = paidTotal + r.requestedTotal + r.pendingTotal;
        return {
          ...r,
          paidTotal,
          billedTotal,
        };
      })
      .filter((r) =>
        !q ? true : r.flatNo.toLowerCase() === q || r.flatNo.toLowerCase().includes(q)
      )
      .sort((a, b) => {
        const numCmp = a.flatNo.localeCompare(b.flatNo, undefined, { numeric: true });
        if (numCmp !== 0) return numCmp;
        return b.billCount - a.billCount;
      });
  }, [records, yearFilter, paymentYearFilter, statusFilter, search]);

  const totals = useMemo(() => {
    return flatRows.reduce(
      (acc, r) => ({
        paidCash: acc.paidCash + r.paidCash,
        paidOnline: acc.paidOnline + r.paidOnline,
        paidTotal: acc.paidTotal + r.paidTotal,
        requestedTotal: acc.requestedTotal + r.requestedTotal,
        pendingTotal: acc.pendingTotal + r.pendingTotal,
        billCount: acc.billCount + r.billCount,
      }),
      {
        paidCash: 0,
        paidOnline: 0,
        paidTotal: 0,
        requestedTotal: 0,
        pendingTotal: 0,
        billCount: 0,
      }
    );
  }, [flatRows]);

  const handleExportExcel = () => {
    if (flatRows.length === 0) {
      showWarning(isMarathi ? 'एक्सपोर्टसाठी डेटा नाही' : 'No rows to export');
      return;
    }
    const exportData = flatRows.map((r) => ({
      Flat_No: r.flatNo,
      Bills: r.billCount,
      Paid_Cash: r.paidCash,
      Paid_Online: r.paidOnline,
      Paid_Total: r.paidTotal,
      Requested: r.requestedTotal,
      Pending: r.pendingTotal,
      Billed_Total: r.billedTotal,
    }));
    const ok = exportRowsToExcelCsv(exportData, 'flat-wise-dues-matrix');
    if (ok) showSuccess(isMarathi ? 'Excel/CSV डाउनलोड झाले' : 'Excel/CSV Exported');
  };

  const handlePrint = () => {
    const win = window.open('', '_blank', 'width=980,height=740');
    if (!win) return;
    const stamp = formatReportTimestamp();

    const bodyRows = flatRows
      .map(
        (r) => `
          <tr>
            <td style="font-weight:800;">Flat ${escapeHtml(r.flatNo)}</td>
            <td style="text-align:center;">${escapeHtml(r.billCount)}</td>
            <td style="text-align:right;">${escapeHtml(formatINR(r.paidCash))}</td>
            <td style="text-align:right;">${escapeHtml(formatINR(r.paidOnline))}</td>
            <td style="text-align:right; font-weight:700;">${escapeHtml(formatINR(r.paidTotal))}</td>
            <td style="text-align:right;">${escapeHtml(formatINR(r.requestedTotal))}</td>
            <td style="text-align:right; font-weight:800;">${escapeHtml(formatINR(r.pendingTotal))}</td>
          </tr>
        `
      )
      .join('');

    win.document.write(`
      <!doctype html>
      <html lang="mr">
        <head>
          <meta charset="utf-8" />
          <title>Flat-wise Dues Matrix</title>
          <style>
            @page { size: A4 portrait; margin: 12mm; }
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
            tfoot td { background:#e2e8f0; font-weight:900; }
            tr { break-inside:avoid; page-break-inside:avoid; }
            .footer { margin-top:16px; font-size:9px; color:#64748b; display:flex; justify-content:space-between; }
          </style>
        </head>
        <body>
          <h2>कोकण वैभव चाळ कमिटी — Flat-wise Dues &amp; Collection Matrix (All Flats)</h2>
          <div class="sub">Year: ${escapeHtml(yearFilter)} • Pay Yr: ${escapeHtml(paymentYearFilter)} • Status: ${escapeHtml(statusFilter)}</div>
          <div class="cards">
            <div class="card">
              <div class="card-lbl">Total Paid</div>
              <div class="card-val">${escapeHtml(formatINR(totals.paidTotal))}</div>
              <div class="card-sub">Cash: ${escapeHtml(formatINR(totals.paidCash))} • Online: ${escapeHtml(formatINR(totals.paidOnline))}</div>
            </div>
            <div class="card">
              <div class="card-lbl">Requested</div>
              <div class="card-val">${escapeHtml(formatINR(totals.requestedTotal))}</div>
              <div class="card-sub">Awaiting approval</div>
            </div>
            <div class="card">
              <div class="card-lbl">Total Pending</div>
              <div class="card-val">${escapeHtml(formatINR(totals.pendingTotal))}</div>
              <div class="card-sub">Unpaid dues</div>
            </div>
            <div class="card">
              <div class="card-lbl">Flats Listed</div>
              <div class="card-val">${flatRows.length}</div>
              <div class="card-sub">Bills: ${totals.billCount}</div>
            </div>
          </div>
          <table>
            <thead>
              <tr>
                <th>Flat</th>
                <th style="text-align:center;">Bills</th>
                <th style="text-align:right;">Cash</th>
                <th style="text-align:right;">Online</th>
                <th style="text-align:right;">Paid Total</th>
                <th style="text-align:right;">Requested</th>
                <th style="text-align:right;">Pending</th>
              </tr>
            </thead>
            <tbody>${bodyRows}</tbody>
            <tfoot>
              <tr>
                <td>TOTAL (${flatRows.length})</td>
                <td style="text-align:center;">${totals.billCount}</td>
                <td style="text-align:right;">${escapeHtml(formatINR(totals.paidCash))}</td>
                <td style="text-align:right;">${escapeHtml(formatINR(totals.paidOnline))}</td>
                <td style="text-align:right;">${escapeHtml(formatINR(totals.paidTotal))}</td>
                <td style="text-align:right;">${escapeHtml(formatINR(totals.requestedTotal))}</td>
                <td style="text-align:right;">${escapeHtml(formatINR(totals.pendingTotal))}</td>
              </tr>
            </tfoot>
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

  return (
    <div className="space-y-3 text-xs">
      {/* Toolbar */}
      <div className="bg-white rounded-2xl border border-slate-200 p-3.5 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <div className="w-8 h-8 rounded-xl bg-sky-50 text-sky-700 flex items-center justify-center">
            <Building2 className="w-4 h-4" />
          </div>
          <div>
            <h2 className="text-sm font-extrabold text-slate-900">
              {isMarathi
                ? 'फ्लॅटनिहाय देयके व जमा मॅट्रिक्स (सर्व फ्लॅट्स)'
                : 'Flat-wise Dues & Collection Matrix (All Flats)'}
            </h2>
            <p className="text-[11px] text-slate-500">
              {isMarathi
                ? 'प्रत्येक फ्लॅटचा Cash, Online, Requested व Pending थकबाकी अहवाल'
                : 'Per-flat breakdown of paid cash/online, requested & pending dues'}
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

      {/* Search */}
      <div className="relative max-w-sm">
        <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-2.5" />
        <input
          type="text"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder={isMarathi ? 'फ्लॅट नंबर शोधा...' : 'Search flat number...'}
          className="w-full pl-8 pr-3 py-1.5 rounded-xl border border-slate-200 bg-white"
        />
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5">
        <div className="rounded-2xl bg-emerald-50 border border-emerald-200 p-3">
          <div className="text-[10px] font-extrabold text-emerald-800 uppercase">
            {isMarathi ? 'एकूण जमा (Paid)' : 'Total Paid'}
          </div>
          <div className="text-base font-black text-slate-900 tabular-nums mt-0.5">
            {fmtAmt(totals.paidTotal)}
          </div>
          <div className="text-[10px] text-slate-600 tabular-nums">
            Cash: {fmtAmt(totals.paidCash)} • Online: {fmtAmt(totals.paidOnline)}
          </div>
        </div>

        <div className="rounded-2xl bg-amber-50 border border-amber-200 p-3">
          <div className="text-[10px] font-extrabold text-amber-800 uppercase">Requested</div>
          <div className="text-base font-black text-slate-900 tabular-nums mt-0.5">
            {fmtAmt(totals.requestedTotal)}
          </div>
        </div>

        <div className="rounded-2xl bg-rose-50 border border-rose-200 p-3">
          <div className="text-[10px] font-extrabold text-rose-800 uppercase">
            {isMarathi ? 'थकबाकी (Pending)' : 'Total Pending'}
          </div>
          <div className="text-base font-black text-slate-900 tabular-nums mt-0.5">
            {fmtAmt(totals.pendingTotal)}
          </div>
        </div>

        <div className="rounded-2xl bg-slate-50 border border-slate-200 p-3">
          <div className="text-[10px] font-extrabold text-slate-700 uppercase">
            {isMarathi ? 'फ्लॅट्स संख्या' : 'Flats Listed'}
          </div>
          <div className="text-base font-black text-slate-900 tabular-nums mt-0.5">
            {fmtNum(flatRows.length)}
          </div>
        </div>
      </div>

      {/* Desktop Table */}
      <div className="hidden md:block bg-white rounded-2xl border border-slate-200 overflow-x-auto">
        <table className="w-full text-left border-collapse">
          <thead className="bg-slate-50 text-slate-600 font-extrabold border-b border-slate-200">
            <tr>
              <th className="px-3.5 py-2.5">{isMarathi ? 'फ्लॅट' : 'Flat'}</th>
              <th className="px-3.5 py-2.5 text-center">{isMarathi ? 'बिले' : 'Bills'}</th>
              <th className="px-3.5 py-2.5 text-right">Cash</th>
              <th className="px-3.5 py-2.5 text-right">Online</th>
              <th className="px-3.5 py-2.5 text-right">Paid Total</th>
              <th className="px-3.5 py-2.5 text-right">Requested</th>
              <th className="px-3.5 py-2.5 text-right">Pending</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {flatRows.length === 0 ? (
              <tr>
                <td colSpan={7} className="p-6 text-center text-slate-400">
                  {isMarathi ? 'कोणताही फ्लॅट डेटा नाही.' : 'No flat dues records found.'}
                </td>
              </tr>
            ) : (
              flatRows.map((r) => (
                <tr key={r.flatNo} className="hover:bg-slate-50/70">
                  <td className="px-3.5 py-2.5 font-black text-slate-900">
                    {isMarathi ? `फ्लॅट ${fmtNum(r.flatNo)}` : `Flat ${r.flatNo}`}
                  </td>
                  <td className="px-3.5 py-2.5 text-center text-slate-600 tabular-nums">
                    {fmtNum(r.billCount)}
                  </td>
                  <td className="px-3.5 py-2.5 text-right text-slate-700 tabular-nums">
                    {fmtAmt(r.paidCash)}
                  </td>
                  <td className="px-3.5 py-2.5 text-right text-slate-700 tabular-nums">
                    {fmtAmt(r.paidOnline)}
                  </td>
                  <td className="px-3.5 py-2.5 text-right text-emerald-700 font-bold tabular-nums">
                    {fmtAmt(r.paidTotal)}
                  </td>
                  <td className="px-3.5 py-2.5 text-right text-amber-700 font-semibold tabular-nums">
                    {fmtAmt(r.requestedTotal)}
                  </td>
                  <td className="px-3.5 py-2.5 text-right text-rose-700 font-black tabular-nums">
                    {fmtAmt(r.pendingTotal)}
                  </td>
                </tr>
              ))
            )}
          </tbody>
          {flatRows.length > 0 && (
            <tfoot className="bg-slate-100 border-t-2 border-slate-300 font-black text-slate-900 tabular-nums">
              <tr>
                <td className="px-3.5 py-2.5">
                  {isMarathi ? `एकूण (${fmtNum(flatRows.length)})` : `TOTAL (${flatRows.length})`}
                </td>
                <td className="px-3.5 py-2.5 text-center">{fmtNum(totals.billCount)}</td>
                <td className="px-3.5 py-2.5 text-right">{fmtAmt(totals.paidCash)}</td>
                <td className="px-3.5 py-2.5 text-right">{fmtAmt(totals.paidOnline)}</td>
                <td className="px-3.5 py-2.5 text-right text-emerald-800">{fmtAmt(totals.paidTotal)}</td>
                <td className="px-3.5 py-2.5 text-right text-amber-800">{fmtAmt(totals.requestedTotal)}</td>
                <td className="px-3.5 py-2.5 text-right text-rose-800">{fmtAmt(totals.pendingTotal)}</td>
              </tr>
            </tfoot>
          )}
        </table>
      </div>

      {/* Mobile Cards */}
      <div className="md:hidden space-y-2">
        {flatRows.map((r) => (
          <div key={r.flatNo} className="bg-white rounded-2xl border border-slate-200 p-3 space-y-1.5">
            <div className="flex items-center justify-between">
              <span className="font-black text-slate-900">
                {isMarathi ? `फ्लॅट ${fmtNum(r.flatNo)}` : `Flat ${r.flatNo}`}
              </span>
              <span className="font-black text-rose-700 tabular-nums">
                Pending: {fmtAmt(r.pendingTotal)}
              </span>
            </div>
            <div className="grid grid-cols-2 gap-1 text-[11px] text-slate-700 tabular-nums">
              <div>Paid: <strong>{fmtAmt(r.paidTotal)}</strong></div>
              <div>Requested: <strong>{fmtAmt(r.requestedTotal)}</strong></div>
              <div>Cash: <strong>{fmtAmt(r.paidCash)}</strong></div>
              <div>Online: <strong>{fmtAmt(r.paidOnline)}</strong></div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
