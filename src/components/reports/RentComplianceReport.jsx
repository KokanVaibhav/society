// src/components/reports/RentComplianceReport.jsx
import React, { useMemo, useState } from 'react';
import {
  FileCheck2,
  Download,
  Printer,
  Search,
  AlertCircle,
  Clock,
  CheckCircle2,
} from 'lucide-react';
import { analyzeRentRecord } from '../../utils/rentHelpers';
import { formatINR, formatShortDate, toMarathiDigits } from '../../utils/formatters';
import { exportRowsToExcelCsv, formatReportTimestamp } from '../../utils/reportExportUtils';
import { showSuccess, showWarning } from '../../utils/alert';

const FILTERS = [
  { key: 'ALL', mr: 'सर्व', en: 'All' },
  { key: 'EXPIRING', mr: 'लवकरच संपणारे', en: 'Expiring Soon' },
  { key: 'MISSING_DOC', mr: 'करार/पोलीस बाकी', en: 'Missing Docs' },
  { key: 'NOC_PENDING', mr: 'NOC थकीत', en: 'NOC Pending' },
];

function escapeHtml(val = '') {
  return String(val ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export default function RentComplianceReport({
  leases = [],
  yearFilter = 'ALL',
  isMarathi = false,
  actorName = 'Admin',
}) {
  const [search, setSearch] = useState('');
  const [chip, setChip] = useState('ALL');

  const fmtAmt = (v) => formatINR(v, { marathiDigits: isMarathi });
  const fmtNum = (v) => (isMarathi ? toMarathiDigits(v) : String(v ?? ''));

  const rows = useMemo(() => {
    const q = search.trim().toLowerCase();

    return (Array.isArray(leases) ? leases : [])
      .map((rec) => {
        const analysis = analyzeRentRecord(rec, 30);
        const agreementDone =
          rec.agreement_submit === true ||
          rec.agreement_submit === 'Yes' ||
          Boolean(rec.agreement_file_link);
        const policeDone =
          rec.police_verification === true || rec.police_verification === 'Yes';
        const nocPaid = String(rec.payment_status || '').toLowerCase() === 'paid';

        return {
          ...rec,
          ...analysis,
          agreementDone,
          policeDone,
          nocPaid,
        };
      })
      .filter((r) => {
        if (yearFilter !== 'ALL') {
          const yrs = String(r.financial_year || '')
            .split(',')
            .map((y) => y.trim());
          if (!yrs.includes(String(yearFilter).trim())) return false;
        }

        if (chip === 'EXPIRING' && !r.isExpiringSoon && !r.isExpired) return false;
        if (chip === 'MISSING_DOC' && r.agreementDone && r.policeDone) return false;
        if (chip === 'NOC_PENDING' && r.nocPaid) return false;

        if (!q) return true;
        const hay = `${r.flat_no || ''} ${r.owner_name || ''} ${r.rent_person_name || ''} ${r.record_code || ''}`.toLowerCase();
        return hay.includes(q);
      })
      .sort((a, b) => {
        const flatCmp = String(a.flat_no || '').localeCompare(String(b.flat_no || ''), undefined, {
          numeric: true,
        });
        if (flatCmp !== 0) return flatCmp;
        const endCmp = String(b.end_date || '').localeCompare(String(a.end_date || ''));
        if (endCmp !== 0) return endCmp;
        return String(b.id || '').localeCompare(String(a.id || ''));
      });
  }, [leases, yearFilter, chip, search]);

  const metrics = useMemo(() => {
    const activeCount = rows.filter((r) => r.isLeaseActive).length;
    const expiringCount = rows.filter((r) => r.isExpiringSoon || r.isExpired).length;
    const missingDocCount = rows.filter((r) => !r.agreementDone || !r.policeDone).length;
    const totalNocAmt = rows.reduce((s, r) => s + (Number(r.noc_amount) || 2000), 0);
    const nocPendingAmt = rows
      .filter((r) => !r.nocPaid)
      .reduce((s, r) => s + (Number(r.noc_amount) || 2000), 0);

    return { activeCount, expiringCount, missingDocCount, totalNocAmt, nocPendingAmt };
  }, [rows]);

  const handleExportExcel = () => {
    if (rows.length === 0) {
      showWarning(isMarathi ? 'एक्सपोर्टसाठी डेटा नाही' : 'No rows to export');
      return;
    }
    const exportData = rows.map((r) => ({
      Flat_No: r.flat_no || '',
      Financial_Year: r.financial_year || '',
      Owner: r.owner_name || '',
      Tenant: r.rent_person_name || '',
      Start_Date: r.start_date || '',
      End_Date: r.end_date || '',
      Agreement: r.agreementDone ? 'Submitted' : 'Pending',
      Police_Verification: r.policeDone ? 'Done' : 'Pending',
      NOC_Amount: Number(r.noc_amount) || 2000,
      NOC_Status: r.nocPaid ? 'Paid' : 'Pending',
      Expiry_Flag: r.isExpired ? 'Expired' : r.isExpiringSoon ? 'Expiring Soon' : 'OK',
    }));
    const ok = exportRowsToExcelCsv(exportData, 'rent-compliance-report');
    if (ok) showSuccess(isMarathi ? 'Excel/CSV डाउनलोड झाले' : 'Excel/CSV Exported');
  };

  const handlePrint = () => {
    const win = window.open('', '_blank', 'width=1020,height=740');
    if (!win) return;
    const stamp = formatReportTimestamp();

    const bodyRows = rows
      .map(
        (r) => `
          <tr>
            <td style="font-weight:800;">Flat ${escapeHtml(r.flat_no || '-')}</td>
            <td>${escapeHtml(r.owner_name || '-')}</td>
            <td>${escapeHtml(r.rent_person_name || '-')}</td>
            <td>${escapeHtml(r.end_date ? formatShortDate(r.end_date) : '-')}</td>
            <td style="text-align:center;">${r.agreementDone ? '✓' : '✕'}</td>
            <td style="text-align:center;">${r.policeDone ? '✓' : '✕'}</td>
            <td style="text-align:right;">${escapeHtml(formatINR(r.noc_amount || 2000))}</td>
            <td style="text-align:center;">${r.nocPaid ? 'Paid' : 'Pending'}</td>
          </tr>
        `
      )
      .join('');

    win.document.write(`
      <!doctype html>
      <html lang="mr">
        <head>
          <meta charset="utf-8" />
          <title>Rent &amp; NOC Compliance Report</title>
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
            tfoot td { background:#e2e8f0; font-weight:900; }
            tr { break-inside:avoid; page-break-inside:avoid; }
            .footer { margin-top:14px; font-size:9px; color:#64748b; display:flex; justify-content:space-between; }
          </style>
        </head>
        <body>
          <h2>कोकण वैभव चाळ कमिटी — Rent, NOC &amp; Agreement Compliance</h2>
          <div class="sub">Financial Year: ${escapeHtml(yearFilter)} • Filter: ${escapeHtml(chip)} • Rows: ${rows.length}</div>
          <div class="cards">
            <div class="card">
              <div class="card-lbl">Active Leases</div>
              <div class="card-val">${metrics.activeCount}</div>
              <div class="card-sub">Total rows: ${rows.length}</div>
            </div>
            <div class="card">
              <div class="card-lbl">Expiring / Expired</div>
              <div class="card-val">${metrics.expiringCount}</div>
              <div class="card-sub">Within 30 days / overdue</div>
            </div>
            <div class="card">
              <div class="card-lbl">Missing Docs</div>
              <div class="card-val">${metrics.missingDocCount}</div>
              <div class="card-sub">Agreement / Police</div>
            </div>
            <div class="card">
              <div class="card-lbl">NOC Pending</div>
              <div class="card-val">${escapeHtml(formatINR(metrics.nocPendingAmt))}</div>
              <div class="card-sub">Total NOC: ${escapeHtml(formatINR(metrics.totalNocAmt))}</div>
            </div>
          </div>
          <table>
            <thead>
              <tr>
                <th>Flat</th>
                <th>Owner</th>
                <th>Tenant</th>
                <th>End Date</th>
                <th style="text-align:center;">Agreement</th>
                <th style="text-align:center;">Police</th>
                <th style="text-align:right;">NOC Amt</th>
                <th style="text-align:center;">NOC</th>
              </tr>
            </thead>
            <tbody>${bodyRows}</tbody>
            <tfoot>
              <tr>
                <td colspan="6">TOTAL (${rows.length})</td>
                <td style="text-align:right;">${escapeHtml(formatINR(metrics.totalNocAmt))}</td>
                <td style="text-align:center;">Pending: ${escapeHtml(formatINR(metrics.nocPendingAmt))}</td>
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
          <div className="w-8 h-8 rounded-xl bg-teal-50 text-teal-700 flex items-center justify-center">
            <FileCheck2 className="w-4 h-4" />
          </div>
          <div>
            <h2 className="text-sm font-extrabold text-slate-900">
              {isMarathi ? 'भाडेकरू, NOC व करार Compliance अहवाल' : 'Rent, NOC & Agreement Compliance'}
            </h2>
            <p className="text-[11px] text-slate-500">
              {isMarathi
                ? 'मुदत संपणारे करार, अपूर्ण कागदपत्रे व थकीत NOC'
                : 'Track expiring leases, missing agreements/police verification & pending NOC'}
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
            placeholder={isMarathi ? 'फ्लॅट, मालक किंवा भाडेकरू शोधा...' : 'Search flat, owner or tenant...'}
            className="w-full pl-8 pr-3 py-1.5 rounded-xl border border-slate-200 bg-white"
          />
        </div>

        <div className="flex gap-1 flex-wrap">
          {FILTERS.map((f) => (
            <button
              key={f.key}
              type="button"
              onClick={() => setChip(f.key)}
              className={`px-2.5 py-1.5 rounded-xl font-extrabold cursor-pointer ${
                chip === f.key
                  ? 'bg-indigo-600 text-white'
                  : 'bg-white text-slate-700 border border-slate-200'
              }`}
            >
              {isMarathi ? f.mr : f.en}
            </button>
          ))}
        </div>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5">
        <div className="rounded-2xl bg-indigo-50 border border-indigo-200 p-3">
          <div className="text-[10px] font-extrabold text-indigo-800 uppercase">
            {isMarathi ? 'सक्रिय करार' : 'Active Leases'}
          </div>
          <div className="text-base font-black text-slate-900 tabular-nums mt-0.5">
            {fmtNum(metrics.activeCount)}
          </div>
        </div>

        <div className="rounded-2xl bg-orange-50 border border-orange-200 p-3">
          <div className="text-[10px] font-extrabold text-orange-800 uppercase">
            {isMarathi ? 'संपणारे / Expired' : 'Expiring / Expired'}
          </div>
          <div className="text-base font-black text-slate-900 tabular-nums mt-0.5">
            {fmtNum(metrics.expiringCount)}
          </div>
        </div>

        <div className="rounded-2xl bg-purple-50 border border-purple-200 p-3">
          <div className="text-[10px] font-extrabold text-purple-800 uppercase">
            {isMarathi ? 'कागदपत्रे बाकी' : 'Missing Docs'}
          </div>
          <div className="text-base font-black text-slate-900 tabular-nums mt-0.5">
            {fmtNum(metrics.missingDocCount)}
          </div>
        </div>

        <div className="rounded-2xl bg-rose-50 border border-rose-200 p-3">
          <div className="text-[10px] font-extrabold text-rose-800 uppercase">
            {isMarathi ? 'NOC थकबाकी' : 'NOC Pending'}
          </div>
          <div className="text-base font-black text-slate-900 tabular-nums mt-0.5">
            {fmtAmt(metrics.nocPendingAmt)}
          </div>
        </div>
      </div>

      {/* Desktop Table */}
      <div className="hidden md:block bg-white rounded-2xl border border-slate-200 overflow-x-auto">
        <table className="w-full text-left border-collapse">
          <thead className="bg-slate-50 text-slate-600 font-extrabold border-b border-slate-200">
            <tr>
              <th className="px-3.5 py-2.5">{isMarathi ? 'खोली' : 'Flat'}</th>
              <th className="px-3.5 py-2.5">{isMarathi ? 'मालक / भाडेकरू' : 'Owner / Tenant'}</th>
              <th className="px-3.5 py-2.5">{isMarathi ? 'मुदत समाप्ती' : 'End Date'}</th>
              <th className="px-3.5 py-2.5 text-center">Agreement</th>
              <th className="px-3.5 py-2.5 text-center">Police</th>
              <th className="px-3.5 py-2.5 text-center">NOC</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {rows.length === 0 ? (
              <tr>
                <td colSpan={6} className="p-6 text-center text-slate-400">
                  {isMarathi ? 'कोणत्याही नोंदी नाहीत.' : 'No compliance records found.'}
                </td>
              </tr>
            ) : (
              rows.map((r) => (
                <tr key={r.id} className="hover:bg-slate-50/70">
                  <td className="px-3.5 py-2.5 font-black text-slate-900 whitespace-nowrap">
                    {isMarathi ? 'रूम' : 'Flat'} {fmtNum(r.flat_no)}
                  </td>
                  <td className="px-3.5 py-2.5">
                    <div className="font-bold text-slate-900">{r.owner_name || '-'}</div>
                    <div className="text-[10px] text-slate-500">
                      {r.rent_person_name || (isMarathi ? 'भाडेकरू नोंद बाकी' : 'No tenant')}
                    </div>
                  </td>
                  <td className="px-3.5 py-2.5 whitespace-nowrap">
                    <div className="text-slate-800 font-semibold">
                      {r.end_date ? formatShortDate(r.end_date) : '-'}
                    </div>
                    {r.isExpired ? (
                      <span className="inline-flex items-center gap-0.5 text-[10px] font-extrabold text-rose-700">
                        <AlertCircle className="w-3 h-3" />
                        Expired
                      </span>
                    ) : r.isExpiringSoon ? (
                      <span className="inline-flex items-center gap-0.5 text-[10px] font-extrabold text-orange-700">
                        <Clock className="w-3 h-3" />
                        {fmtNum(r.daysLeft)}d left
                      </span>
                    ) : null}
                  </td>
                  <td className="px-3.5 py-2.5 text-center font-bold">
                    {r.agreementDone ? (
                      <span className="text-emerald-700">✓</span>
                    ) : (
                      <span className="text-rose-600">✕</span>
                    )}
                  </td>
                  <td className="px-3.5 py-2.5 text-center font-bold">
                    {r.policeDone ? (
                      <span className="text-emerald-700">✓</span>
                    ) : (
                      <span className="text-rose-600">✕</span>
                    )}
                  </td>
                  <td className="px-3.5 py-2.5 text-center whitespace-nowrap">
                    <span
                      className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-extrabold ${
                        r.nocPaid
                          ? 'bg-emerald-100 text-emerald-800'
                          : 'bg-amber-100 text-amber-800'
                      }`}
                    >
                      <CheckCircle2 className="w-3 h-3" />
                      {r.nocPaid ? 'Paid' : fmtAmt(r.noc_amount || 2000)}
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
        {rows.length === 0 ? (
          <div className="bg-white rounded-2xl border border-slate-200 p-5 text-center text-slate-400">
            {isMarathi ? 'कोणत्याही नोंदी नाहीत.' : 'No compliance records found.'}
          </div>
        ) : (
          rows.map((r) => (
            <div key={r.id} className="bg-white rounded-2xl border border-slate-200 p-3 space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <span className="font-black text-slate-900">
                  {isMarathi ? 'रूम' : 'Flat'} {fmtNum(r.flat_no)}
                </span>
                <span
                  className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-extrabold ${
                    r.nocPaid
                      ? 'bg-emerald-100 text-emerald-800'
                      : 'bg-amber-100 text-amber-800'
                  }`}
                >
                  <CheckCircle2 className="w-3 h-3" />
                  {r.nocPaid ? 'Paid' : fmtAmt(r.noc_amount || 2000)}
                </span>
              </div>

              <div className="text-[11px] text-slate-700">
                <strong className="text-slate-900">{r.owner_name || '-'}</strong>
                {r.rent_person_name ? ` • ${r.rent_person_name}` : ''}
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 pt-1.5 border-t border-slate-100 text-[11px]">
                <span className="text-slate-600">
                  End: <strong>{r.end_date ? formatShortDate(r.end_date) : '-'}</strong>
                  {r.isExpired ? (
                    <span className="ml-1.5 text-rose-700 font-extrabold">Expired</span>
                  ) : r.isExpiringSoon ? (
                    <span className="ml-1.5 text-orange-700 font-extrabold">
                      {fmtNum(r.daysLeft)}d left
                    </span>
                  ) : null}
                </span>

                <span className="font-bold">
                  Doc:{' '}
                  <span className={r.agreementDone ? 'text-emerald-700' : 'text-rose-600'}>
                    {r.agreementDone ? '✓' : '✕'}
                  </span>{' '}
                  • Police:{' '}
                  <span className={r.policeDone ? 'text-emerald-700' : 'text-rose-600'}>
                    {r.policeDone ? '✓' : '✕'}
                  </span>
                </span>
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
}
