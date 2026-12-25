// src/components/reports/InvestmentsReport.jsx
import React, { useMemo, useState } from 'react';
import {
  PiggyBank,
  Download,
  Printer,
  Search,
  CheckCircle2,
  AlertCircle,
} from 'lucide-react';
import { formatINR, formatShortDate, toMarathiDigits } from '../../utils/formatters';
import { exportRowsToExcelCsv, formatReportTimestamp } from '../../utils/reportExportUtils';
import { showSuccess, showWarning } from '../../utils/alert';

function isClosedStatus(status) {
  const s = String(status || '').trim().toLowerCase();
  return s === 'closed' || s === 'matured' || s === 'completed' || s === 'inactive';
}

function formatDateShortSafe(d) {
  try {
    return formatShortDate(d);
  } catch {
    return String(d || '-');
  }
}

function escapeHtml(val = '') {
  return String(val ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function parseDateTimestamp(val) {
  if (!val) return 0;
  const t = new Date(val).getTime();
  return Number.isFinite(t) ? t : 0;
}

export default function InvestmentsReport({
  investments = [],
  records = [],
  isMarathi = false,
  actorName = 'Admin',
}) {
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('ALL'); // 'ALL' | 'ACTIVE' | 'CLOSED'

  const fmtAmt = (v) => formatINR(v, { marathiDigits: isMarathi });
  const fmtNum = (v) => (isMarathi ? toMarathiDigits(v) : String(v ?? ''));

  const investmentLedgerRows = useMemo(() => {
    return (Array.isArray(records) ? records : []).filter((r) => {
      if (!r || r.status === 'Deleted') return false;
      const hay = `${r.category || ''} ${r.description || ''} ${r.note || ''}`.toLowerCase();
      return (
        hay.includes('invest') ||
        hay.includes('fd') ||
        hay.includes('deposit') ||
        hay.includes('bond') ||
        hay.includes('गुंतवणूक')
      );
    });
  }, [records]);

  const ledgerInvestmentTotal = useMemo(
    () =>
      investmentLedgerRows.reduce((sum, r) => {
        if (r.status === 'Pending' || r.status === 'Requested') return sum;
        const amt = Number(r.amount) || 0;
        return r.type === 'Expense' ? sum + amt : sum - amt;
      }, 0),
    [investmentLedgerRows]
  );

  const sortedRows = useMemo(() => {
    const q = search.trim().toLowerCase();

    const enriched = (Array.isArray(investments) ? investments : []).map((inv) => {
      const statusRaw = inv.inv_status ?? inv.status ?? 'ACTIVE';
      const closed = isClosedStatus(statusRaw);

      const invId = String(inv.inv_id || '').trim();
      const invType = String(inv.inv_type || inv.type || 'FD').trim();
      const bankName = String(inv.bank_name || inv.institution || inv.title || inv.name || '').trim();
      const receiptNo = String(inv.fd_receipt_no || '').trim();
      const holderName = String(inv.name_on_fd || '').trim();
      const noteText = String(inv.inv_note || '').trim();

      const title = [invId, invType].filter(Boolean).join(' • ') || bankName || '-';
      const subtitle = [receiptNo, holderName].filter(Boolean).join(' • ') || noteText || '-';

      const principal = Number(inv.principal_amount ?? inv.amount ?? 0) || 0;
      const maturityAmt =
        Number(inv.maturity_amount ?? inv.expected_maturity ?? principal) || principal;
      const startDate = inv.start_date || inv.date || '';
      const maturityDate = inv.maturity_date || inv.end_date || '';

      const hasLedgerMatch = investmentLedgerRows.some((tx) => {
        const txAmt = Math.abs(Number(tx.amount) || 0);
        const txText = `${tx.category || ''} ${tx.description || ''} ${tx.note || ''}`.toLowerCase();
        return (
          Math.abs(txAmt - principal) <= 1 ||
          (invId && txText.includes(invId.toLowerCase())) ||
          (receiptNo && txText.includes(receiptNo.toLowerCase())) ||
          (bankName && txText.includes(bankName.toLowerCase()))
        );
      });

      return {
        ...inv,
        statusRaw,
        closed,
        invId,
        invType,
        bankName: bankName || '-',
        receiptNo,
        holderName,
        title,
        subtitle,
        principal,
        maturityAmt,
        startDate,
        maturityDate,
        hasLedgerMatch,
      };
    });

    return enriched
      .filter((r) => {
        if (statusFilter === 'ACTIVE' && r.closed) return false;
        if (statusFilter === 'CLOSED' && !r.closed) return false;
        if (!q) return true;
        const hay = `${r.invId} ${r.invType} ${r.bankName} ${r.receiptNo} ${r.holderName} ${r.statusRaw}`.toLowerCase();
        return hay.includes(q);
      })
      .sort((a, b) => {
        // 1) Active first, Closed at bottom
        if (a.closed !== b.closed) return a.closed ? 1 : -1;
        // 2) Latest start_date first
        const tA = parseDateTimestamp(a.startDate);
        const tB = parseDateTimestamp(b.startDate);
        if (tB !== tA) return tB - tA;
        // 3) Deterministic tie-breaker
        return String(b.id || b.invId || '').localeCompare(String(a.id || a.invId || ''));
      });
  }, [investments, investmentLedgerRows, statusFilter, search]);

  const metrics = useMemo(() => {
    const activeRows = sortedRows.filter((r) => !r.closed);
    const closedRows = sortedRows.filter((r) => r.closed);

    const activePrincipal = activeRows.reduce((s, r) => s + r.principal, 0);
    const expectedMaturity = activeRows.reduce((s, r) => s + r.maturityAmt, 0);
    const closedPrincipal = closedRows.reduce((s, r) => s + r.principal, 0);

    return {
      activeCount: activeRows.length,
      closedCount: closedRows.length,
      activePrincipal,
      expectedMaturity,
      closedPrincipal,
      ledgerDiff: activePrincipal - ledgerInvestmentTotal,
    };
  }, [sortedRows, ledgerInvestmentTotal]);

  const handleExportExcel = () => {
    if (sortedRows.length === 0) {
      showWarning(isMarathi ? 'एक्सपोर्टसाठी डेटा नाही' : 'No rows to export');
      return;
    }
    const exportData = sortedRows.map((r) => ({
      Inv_ID: r.invId || '-',
      Type: r.invType || 'FD',
      Bank_Name: r.bankName || '-',
      Receipt_No: r.receiptNo || '-',
      Name_On_FD: r.holderName || '-',
      Status: r.statusRaw || (r.closed ? 'CLOSED' : 'ACTIVE'),
      Start_Date: r.startDate || '',
      Maturity_Date: r.maturityDate || '',
      Interest_Rate: r.interest_rate ?? '',
      Principal: r.principal,
      Maturity_Amount: r.maturityAmt,
      Ledger_Match: r.hasLedgerMatch ? 'Matched' : 'Check',
    }));
    const ok = exportRowsToExcelCsv(exportData, 'investments-report');
    if (ok) showSuccess(isMarathi ? 'Excel/CSV डाउनलोड झाले' : 'Excel/CSV Exported');
  };

  const handlePrint = () => {
    const win = window.open('', '_blank', 'width=1060,height=740');
    if (!win) return;
    const stamp = formatReportTimestamp();

    const bodyRows = sortedRows
      .map(
        (r) => `
          <tr>
            <td style="font-weight:700;">${escapeHtml(r.title)}</td>
            <td>${escapeHtml(r.bankName)}</td>
            <td>${escapeHtml(r.holderName || '-')}</td>
            <td>${escapeHtml(r.startDate ? formatDateShortSafe(r.startDate) : '-')}</td>
            <td>${escapeHtml(r.maturityDate ? formatDateShortSafe(r.maturityDate) : '-')}</td>
            <td style="text-align:center;">${escapeHtml(r.statusRaw)}</td>
            <td style="text-align:right; font-weight:700;">${escapeHtml(formatINR(r.principal))}</td>
            <td style="text-align:right;">${escapeHtml(formatINR(r.maturityAmt))}</td>
          </tr>
        `
      )
      .join('');

    win.document.write(`
      <!doctype html>
      <html lang="mr">
        <head>
          <meta charset="utf-8" />
          <title>Investments Report</title>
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
          <h2>कोकण वैभव चाळ कमिटी — Investments &amp; Maturity Report</h2>
          <div class="sub">Status Scope: ${escapeHtml(statusFilter)} • Rows: ${sortedRows.length}</div>
          <div class="cards">
            <div class="card">
              <div class="card-lbl">Active Principal</div>
              <div class="card-val">${escapeHtml(formatINR(metrics.activePrincipal))}</div>
              <div class="card-sub">Count: ${metrics.activeCount}</div>
            </div>
            <div class="card">
              <div class="card-lbl">Expected Maturity</div>
              <div class="card-val">${escapeHtml(formatINR(metrics.expectedMaturity))}</div>
              <div class="card-sub">Active investments</div>
            </div>
            <div class="card">
              <div class="card-lbl">Ledger Investment Net</div>
              <div class="card-val">${escapeHtml(formatINR(ledgerInvestmentTotal))}</div>
              <div class="card-sub">Cashbook / Accounts</div>
            </div>
            <div class="card">
              <div class="card-lbl">Cross-Check Diff</div>
              <div class="card-val">${escapeHtml(formatINR(metrics.ledgerDiff))}</div>
              <div class="card-sub">Closed: ${metrics.closedCount}</div>
            </div>
          </div>
          <table>
            <thead>
              <tr>
                <th>Investment</th>
                <th>Bank / Institution</th>
                <th>Name on FD</th>
                <th>Start Date</th>
                <th>Maturity Date</th>
                <th style="text-align:center;">Status</th>
                <th style="text-align:right;">Principal</th>
                <th style="text-align:right;">Maturity</th>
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

  return (
    <div className="space-y-3 text-xs">
      {/* Toolbar */}
      <div className="bg-white rounded-2xl border border-slate-200 p-3.5 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <div className="w-8 h-8 rounded-xl bg-violet-50 text-violet-700 flex items-center justify-center">
            <PiggyBank className="w-4 h-4" />
          </div>
          <div>
            <h2 className="text-sm font-extrabold text-slate-900">
              {isMarathi ? 'गुंतवणूक व Maturity अहवाल' : 'Investments & Ledger Cross-Check'}
            </h2>
            <p className="text-[11px] text-slate-500">
              {isMarathi
                ? 'Active वरती, Closed तळाशी व Accounts/Cashbook शी पडताळणी'
                : 'Active investments first, Closed at bottom, cross-checked with ledger'}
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
            placeholder={
              isMarathi
                ? 'INV ID, बँक, पावती किंवा नाव शोधा...'
                : 'Search INV ID, bank, receipt or name...'
            }
            className="w-full pl-8 pr-3 py-1.5 rounded-xl border border-slate-200 bg-white"
          />
        </div>

        <div className="flex gap-1">
          {[
            { k: 'ALL', mr: 'सर्व', en: 'All' },
            { k: 'ACTIVE', mr: 'सक्रिय', en: 'Active' },
            { k: 'CLOSED', mr: 'बंद / Matured', en: 'Closed' },
          ].map((tab) => (
            <button
              key={tab.k}
              type="button"
              onClick={() => setStatusFilter(tab.k)}
              className={`px-3 py-1.5 rounded-xl font-extrabold cursor-pointer ${
                statusFilter === tab.k
                  ? 'bg-indigo-600 text-white'
                  : 'bg-white text-slate-700 border border-slate-200'
              }`}
            >
              {isMarathi ? tab.mr : tab.en}
            </button>
          ))}
        </div>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5">
        <div className="rounded-2xl bg-violet-50 border border-violet-200 p-3">
          <div className="text-[10px] font-extrabold text-violet-800 uppercase">
            {isMarathi ? 'सक्रिय गुंतवणूक' : 'Active Principal'}
          </div>
          <div className="text-base font-black text-slate-900 tabular-nums mt-0.5">
            {fmtAmt(metrics.activePrincipal)}
          </div>
          <div className="text-[10px] text-slate-600">
            {isMarathi ? `नोंदी: ${fmtNum(metrics.activeCount)}` : `Count: ${metrics.activeCount}`}
          </div>
        </div>

        <div className="rounded-2xl bg-emerald-50 border border-emerald-200 p-3">
          <div className="text-[10px] font-extrabold text-emerald-800 uppercase">
            {isMarathi ? 'अपेक्षित Maturity' : 'Expected Maturity'}
          </div>
          <div className="text-base font-black text-slate-900 tabular-nums mt-0.5">
            {fmtAmt(metrics.expectedMaturity)}
          </div>
        </div>

        <div className="rounded-2xl bg-slate-50 border border-slate-200 p-3">
          <div className="text-[10px] font-extrabold text-slate-700 uppercase">
            {isMarathi ? 'Ledger Investment Net' : 'Ledger Investment Net'}
          </div>
          <div className="text-base font-black text-slate-900 tabular-nums mt-0.5">
            {fmtAmt(ledgerInvestmentTotal)}
          </div>
        </div>

        <div className="rounded-2xl bg-amber-50 border border-amber-200 p-3">
          <div className="text-[10px] font-extrabold text-amber-800 uppercase">
            {isMarathi ? 'Ledger फरक' : 'Cross-Check Diff'}
          </div>
          <div className="text-base font-black text-slate-900 tabular-nums mt-0.5">
            {fmtAmt(metrics.ledgerDiff)}
          </div>
          <div className="text-[10px] text-slate-600">
            {isMarathi ? `Closed: ${fmtNum(metrics.closedCount)}` : `Closed: ${metrics.closedCount}`}
          </div>
        </div>
      </div>

      {/* Desktop Table */}
      <div className="hidden md:block bg-white rounded-2xl border border-slate-200 overflow-x-auto">
        <table className="w-full text-left border-collapse">
          <thead className="bg-slate-50 text-slate-600 font-extrabold border-b border-slate-200">
            <tr>
              <th className="px-3.5 py-2.5">{isMarathi ? 'तपशील' : 'Investment'}</th>
              <th className="px-3 py-2.5">{isMarathi ? 'कालावधी' : 'Period'}</th>
              <th className="px-3 py-2.5 text-center">{isMarathi ? 'स्थिती' : 'Status'}</th>
              <th className="px-3 py-2.5 text-right">{isMarathi ? 'मुद्दल' : 'Principal'}</th>
              <th className="px-3 py-2.5 text-right">Maturity</th>
              <th className="px-3.5 py-2.5 text-center">Ledger</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {sortedRows.length === 0 ? (
              <tr>
                <td colSpan={6} className="p-6 text-center text-slate-400">
                  {isMarathi ? 'गुंतवणूक नोंदी नाहीत.' : 'No investment records found.'}
                </td>
              </tr>
            ) : (
              sortedRows.map((r) => (
                <tr
                  key={r.id || r.title}
                  className={r.closed ? 'bg-slate-50/70 text-slate-500' : 'hover:bg-slate-50/70'}
                >
                  <td className="px-3.5 py-2.5">
                    <div className="font-extrabold text-slate-900">{r.title}</div>
                    <div className="text-[10px] text-slate-500">
                      {r.bankName} • {r.subtitle}
                    </div>
                  </td>
                  <td className="px-3 py-2.5 whitespace-nowrap text-slate-700">
                    {r.startDate ? formatDateShortSafe(r.startDate) : '-'} →{' '}
                    {r.maturityDate ? formatDateShortSafe(r.maturityDate) : '-'}
                  </td>
                  <td className="px-3 py-2.5 text-center whitespace-nowrap">
                    <span
                      className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold ${
                        r.closed
                          ? 'bg-slate-200 text-slate-700'
                          : 'bg-emerald-100 text-emerald-800'
                      }`}
                    >
                      {r.statusRaw}
                    </span>
                  </td>
                  <td className="px-3 py-2.5 text-right font-black text-slate-900 tabular-nums">
                    {fmtAmt(r.principal)}
                  </td>
                  <td className="px-3 py-2.5 text-right font-bold text-slate-700 tabular-nums">
                    {fmtAmt(r.maturityAmt)}
                  </td>
                  <td className="px-3.5 py-2.5 text-center whitespace-nowrap">
                    {r.hasLedgerMatch ? (
                      <span className="inline-flex items-center gap-1 text-emerald-700 font-bold">
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        OK
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 text-amber-700 font-bold">
                        <AlertCircle className="w-3.5 h-3.5" />
                        Check
                      </span>
                    )}
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {/* Mobile Cards */}
      <div className="md:hidden space-y-2">
        {sortedRows.length === 0 ? (
          <div className="bg-white rounded-2xl border border-slate-200 p-5 text-center text-slate-400">
            {isMarathi ? 'गुंतवणूक नोंदी नाहीत.' : 'No investment records found.'}
          </div>
        ) : (
          sortedRows.map((r) => (
            <div
              key={r.id || r.title}
              className={`rounded-2xl border p-3 space-y-1.5 ${
                r.closed
                  ? 'bg-slate-50 border-slate-200 text-slate-500'
                  : 'bg-white border-slate-200'
              }`}
            >
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="font-extrabold text-slate-900 truncate">{r.title}</div>
                  <div className="text-[10px] text-slate-500 truncate">
                    {r.bankName} • {r.subtitle}
                  </div>
                </div>
                <span
                  className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold shrink-0 ${
                    r.closed
                      ? 'bg-slate-200 text-slate-700'
                      : 'bg-emerald-100 text-emerald-800'
                  }`}
                >
                  {r.statusRaw}
                </span>
              </div>

              <div className="flex items-center justify-between text-[11px] text-slate-600 tabular-nums">
                <span>
                  {r.startDate ? formatDateShortSafe(r.startDate) : '-'} →{' '}
                  {r.maturityDate ? formatDateShortSafe(r.maturityDate) : '-'}
                </span>
                <span className="font-bold">
                  {r.hasLedgerMatch ? '✓ Ledger OK' : '! Check'}
                </span>
              </div>

              <div className="flex items-center justify-between pt-1.5 border-t border-slate-100 tabular-nums">
                <div>
                  <span className="text-[10px] text-slate-500">Principal: </span>
                  <strong className="text-slate-900">{fmtAmt(r.principal)}</strong>
                </div>
                <div>
                  <span className="text-[10px] text-slate-500">Maturity: </span>
                  <strong className="text-emerald-700">{fmtAmt(r.maturityAmt)}</strong>
                </div>
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
}
