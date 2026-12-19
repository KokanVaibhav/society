// src/components/reports/UserCashCustodyReport.jsx
import React, { useMemo, useState } from 'react';
import { Download, Printer, WalletCards, Search } from 'lucide-react';
import { formatINR, toMarathiDigits } from '../../utils/formatters';
import { exportRowsToExcelCsv, formatReportTimestamp } from '../../utils/reportExportUtils';
import { showSuccess, showWarning } from '../../utils/alert';

function isCashMode(mode) {
  return String(mode || '').trim().toLowerCase() === 'cash';
}

function resolveActorName(row) {
  const candidate =
    row?.created_by ||
    row?.collected_by ||
    row?.updated_by ||
    row?.actor_name ||
    'Unassigned';
  return String(candidate || 'Unassigned').trim();
}

export default function UserCashCustodyReport({
  records = [],
  yearFilter = 'ALL',
  isMarathi = false,
  actorName = 'Admin',
}) {
  const [search, setSearch] = useState('');
  const [onlyWithBalance, setOnlyWithBalance] = useState(false);

  const fmtAmt = (v) => formatINR(v, { marathiDigits: isMarathi });
  const fmtNum = (v) => (isMarathi ? toMarathiDigits(v) : String(v ?? ''));

  const custodyRows = useMemo(() => {
    const map = new Map();

    (Array.isArray(records) ? records : []).forEach((r) => {
      if (r?.status === 'Deleted') return;
      const yr = String(r?.year || r?.payment_year || '').trim();
      if (yearFilter !== 'ALL' && yr !== String(yearFilter)) return;

      const user = resolveActorName(r);
      if (!map.has(user)) {
        map.set(user, {
          user,
          cashCollected: 0,
          onlineCollected: 0,
          cashExpense: 0,
          onlineExpense: 0,
          pendingCount: 0,
          requestedCount: 0,
          paidCount: 0,
        });
      }

      const row = map.get(user);
      const amt = Number(r?.amount) || 0;
      const isCash = isCashMode(r?.mode);

      if (r?.status === 'Pending') {
        row.pendingCount += 1;
        return;
      }
      if (r?.status === 'Requested') {
        row.requestedCount += 1;
        return;
      }

      row.paidCount += 1;
      if (r?.type === 'Income') {
        if (isCash) row.cashCollected += amt;
        else row.onlineCollected += amt;
      } else if (r?.type === 'Expense') {
        if (isCash) row.cashExpense += amt;
        else row.onlineExpense += amt;
      }
    });

    const q = search.trim().toLowerCase();

    return Array.from(map.values())
      .map((r) => ({
        ...r,
        cashInHand: r.cashCollected - r.cashExpense,
        totalSelfExpense: r.cashExpense + r.onlineExpense,
      }))
      .filter((r) => {
        if (q && !r.user.toLowerCase().includes(q)) return false;
        if (onlyWithBalance && r.cashInHand === 0) return false;
        return true;
      })
      .sort((a, b) => Math.abs(b.cashInHand) - Math.abs(a.cashInHand));
  }, [records, yearFilter, search, onlyWithBalance]);

  const totals = useMemo(() => {
    return custodyRows.reduce(
      (acc, r) => ({
        cashCollected: acc.cashCollected + r.cashCollected,
        cashExpense: acc.cashExpense + r.cashExpense,
        onlineExpense: acc.onlineExpense + r.onlineExpense,
        cashInHand: acc.cashInHand + r.cashInHand,
      }),
      { cashCollected: 0, cashExpense: 0, onlineExpense: 0, cashInHand: 0 }
    );
  }, [custodyRows]);

  const handleExportExcel = () => {
    if (custodyRows.length === 0) {
      showWarning(isMarathi ? 'एक्सपोर्टसाठी डेटा नाही' : 'No rows to export');
      return;
    }
    const exportData = custodyRows.map((r) => ({
      User: r.user,
      Cash_Collected: r.cashCollected,
      Online_Collected: r.onlineCollected,
      Cash_Expense: r.cashExpense,
      Online_Expense: r.onlineExpense,
      Total_Self_Expense: r.totalSelfExpense,
      Cash_In_Hand: r.cashInHand,
      Paid_Entries: r.paidCount,
      Requested_Entries: r.requestedCount,
      Pending_Entries: r.pendingCount,
    }));
    const ok = exportRowsToExcelCsv(exportData, 'user-cash-custody-report');
    if (ok) showSuccess(isMarathi ? 'Excel/CSV डाउनलोड झाले' : 'Excel/CSV Exported');
  };

  const handlePrint = () => {
    const win = window.open('', '_blank', 'width=980,height=740');
    if (!win) return;
    const stamp = formatReportTimestamp();

    const bodyRows = custodyRows
      .map(
        (r) => `
          <tr>
            <td style="font-weight:700;">${r.user}</td>
            <td style="text-align:right;">${formatINR(r.cashCollected)}</td>
            <td style="text-align:right;">${formatINR(r.cashExpense)}</td>
            <td style="text-align:right;">${formatINR(r.onlineExpense)}</td>
            <td style="text-align:right; font-weight:800;">${formatINR(r.cashInHand)}</td>
            <td style="text-align:center;">${r.paidCount}</td>
          </tr>
        `
      )
      .join('');

    win.document.write(`
      <!doctype html>
      <html lang="mr">
        <head>
          <meta charset="utf-8" />
          <title>User-wise Cash Custody Report</title>
          <style>
            @page { size: A4 portrait; margin: 12mm; }
            body { font-family: 'Noto Sans Devanagari', Arial, sans-serif; color:#0f172a; margin:0; }
            h2 { margin:0 0 2px; color:#1e3a8a; font-size:18px; }
            .sub { font-size:11px; color:#475569; margin-bottom:12px; }
            table { width:100%; border-collapse:collapse; font-size:11px; }
            th, td { border:1px solid #cbd5e1; padding:7px; }
            th { background:#f1f5f9; text-align:left; }
            .footer { margin-top:16px; font-size:9px; color:#64748b; display:flex; justify-content:space-between; }
          </style>
        </head>
        <body>
          <h2>कोकण वैभव चाळ कमिटी — User Cash Custody &amp; Expense</h2>
          <div class="sub">Year Scope: ${yearFilter}</div>
          <table>
            <thead>
              <tr>
                <th>User / Member</th>
                <th style="text-align:right;">Cash Collected</th>
                <th style="text-align:right;">Cash Expense</th>
                <th style="text-align:right;">Online Expense</th>
                <th style="text-align:right;">Cash in Hand</th>
                <th style="text-align:center;">Paid Tx</th>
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
          <div className="w-8 h-8 rounded-xl bg-amber-50 text-amber-700 flex items-center justify-center">
            <WalletCards className="w-4 h-4" />
          </div>
          <div>
            <h2 className="text-sm font-extrabold text-slate-900">
              {isMarathi ? 'यूजरनिहाय Cash Custody व खर्च' : 'User-wise Cash Custody & Expense'}
            </h2>
            <p className="text-[11px] text-slate-500">
              {isMarathi
                ? 'कोणाकडे किती रोख रक्कम शिल्लक आहे व कोणी किती खर्च केला'
                : 'Track collected cash, self-paid expenses & remaining cash in hand'}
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

      {/* Filters */}
      <div className="flex flex-wrap items-center justify-between gap-2">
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

        <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white border border-slate-200 font-bold text-slate-700 cursor-pointer">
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
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5">
        <div className="rounded-2xl bg-emerald-50 border border-emerald-200 p-3">
          <div className="text-[10px] font-extrabold text-emerald-800 uppercase">
            {isMarathi ? 'एकूण Cash जमा' : 'Cash Collected'}
          </div>
          <div className="text-base font-black text-slate-900 tabular-nums mt-0.5">
            {fmtAmt(totals.cashCollected)}
          </div>
        </div>

        <div className="rounded-2xl bg-rose-50 border border-rose-200 p-3">
          <div className="text-[10px] font-extrabold text-rose-800 uppercase">
            {isMarathi ? 'Cash खर्च' : 'Cash Expense'}
          </div>
          <div className="text-base font-black text-slate-900 tabular-nums mt-0.5">
            {fmtAmt(totals.cashExpense)}
          </div>
        </div>

        <div className="rounded-2xl bg-slate-50 border border-slate-200 p-3">
          <div className="text-[10px] font-extrabold text-slate-700 uppercase">
            {isMarathi ? 'Online खर्च' : 'Online Expense'}
          </div>
          <div className="text-base font-black text-slate-900 tabular-nums mt-0.5">
            {fmtAmt(totals.onlineExpense)}
          </div>
        </div>

        <div className="rounded-2xl bg-amber-50 border border-amber-200 p-3">
          <div className="text-[10px] font-extrabold text-amber-800 uppercase">
            {isMarathi ? 'हातात शिल्लक Cash' : 'Total Cash in Hand'}
          </div>
          <div className="text-base font-black text-slate-900 tabular-nums mt-0.5">
            {fmtAmt(totals.cashInHand)}
          </div>
        </div>
      </div>

      {/* Desktop Table */}
      <div className="hidden md:block bg-white rounded-2xl border border-slate-200 overflow-x-auto">
        <table className="w-full text-left border-collapse">
          <thead className="bg-slate-50 text-slate-600 font-extrabold border-b border-slate-200">
            <tr>
              <th className="px-3.5 py-2.5">{isMarathi ? 'यूजर / सभासद' : 'User / Member'}</th>
              <th className="px-3 py-2.5 text-right">Cash Collected</th>
              <th className="px-3 py-2.5 text-right">Cash Expense</th>
              <th className="px-3 py-2.5 text-right">Online Expense</th>
              <th className="px-3 py-2.5 text-right">Cash in Hand</th>
              <th className="px-3 py-2.5 text-center">Pending / Req</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {custodyRows.length === 0 ? (
              <tr>
                <td colSpan={6} className="p-6 text-center text-slate-400">
                  {isMarathi ? 'कोणताही यूजर डेटा नाही.' : 'No custody records found.'}
                </td>
              </tr>
            ) : (
              custodyRows.map((r) => (
                <tr key={r.user} className="hover:bg-slate-50/70">
                  <td className="px-3.5 py-2.5 font-extrabold text-slate-900">{r.user}</td>
                  <td className="px-3 py-2.5 text-right text-emerald-700 font-bold tabular-nums">
                    {fmtAmt(r.cashCollected)}
                  </td>
                  <td className="px-3 py-2.5 text-right text-rose-700 font-bold tabular-nums">
                    {fmtAmt(r.cashExpense)}
                  </td>
                  <td className="px-3 py-2.5 text-right text-slate-700 font-semibold tabular-nums">
                    {fmtAmt(r.onlineExpense)}
                  </td>
                  <td
                    className={`px-3 py-2.5 text-right font-black tabular-nums ${
                      r.cashInHand >= 0 ? 'text-amber-700' : 'text-rose-700'
                    }`}
                  >
                    {fmtAmt(r.cashInHand)}
                  </td>
                  <td className="px-3 py-2.5 text-center text-slate-500 tabular-nums">
                    {fmtNum(r.pendingCount)} / {fmtNum(r.requestedCount)}
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {/* Mobile Cards */}
      <div className="md:hidden space-y-2">
        {custodyRows.map((r) => (
          <div key={r.user} className="bg-white rounded-2xl border border-slate-200 p-3 space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <span className="font-extrabold text-slate-900">{r.user}</span>
              <span
                className={`font-black tabular-nums ${
                  r.cashInHand >= 0 ? 'text-amber-700' : 'text-rose-700'
                }`}
              >
                In Hand: {fmtAmt(r.cashInHand)}
              </span>
            </div>
            <div className="grid grid-cols-2 gap-1 text-[11px] text-slate-700 tabular-nums">
              <div>Collected: <strong>{fmtAmt(r.cashCollected)}</strong></div>
              <div>Cash Exp: <strong>{fmtAmt(r.cashExpense)}</strong></div>
              <div>Online Exp: <strong>{fmtAmt(r.onlineExpense)}</strong></div>
              <div>Pending/Req: <strong>{fmtNum(r.pendingCount)}/{fmtNum(r.requestedCount)}</strong></div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
