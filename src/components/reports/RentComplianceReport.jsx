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
  ChevronLeft,
  ChevronRight,
  ArrowUpDown,
  X,
} from 'lucide-react';
import { formatINR, toMarathiDigits } from '../../utils/formatters';
import { exportRowsToExcelCsv, formatReportTimestamp } from '../../utils/reportExportUtils';
import { showSuccess, showWarning } from '../../utils/alert';
import {
  RENT_COMPLIANCE_FILTERS,
  RENT_COMPLIANCE_PAGE_SIZE,
  buildRentComplianceDataset,
  buildRentComplianceExportRows,
  formatDateShortSafe,
} from '../../utils/reports/rentComplianceHelpers';
import { buildRentCompliancePrintHtml } from '../../utils/reports/rentCompliancePrintHtml';

export default function RentComplianceReport({
  leases = [],
  yearFilter = 'ALL',
  isMarathi = false,
  actorName = 'Admin',
}) {
  const [search, setSearch] = useState('');
  const [chip, setChip] = useState('ALL'); // ALL | PENDING | PAID | EXPIRING | MISSING_DOC
  const [viewMode, setViewMode] = useState('LIST'); // 'LIST' | 'FLAT_SUM'
  const [sortBy, setSortBy] = useState('FLAT_ASC'); // FLAT_ASC | AMOUNT_DESC | AMOUNT_ASC
  const [page, setPage] = useState(1);
  const [inspectedRow, setInspectedRow] = useState(null);

  const fmtAmt = (v) => formatINR(v, { marathiDigits: isMarathi });
  const fmtNum = (v) => (isMarathi ? toMarathiDigits(v) : String(v ?? ''));

  const { rows, metrics } = useMemo(
    () =>
      buildRentComplianceDataset({
        leases,
        yearFilter,
        chip,
        search,
        viewMode,
        sortBy,
      }),
    [leases, yearFilter, chip, search, viewMode, sortBy]
  );

  const totalPages = Math.max(1, Math.ceil(rows.length / RENT_COMPLIANCE_PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const paginatedRows = useMemo(() => {
    const start = (safePage - 1) * RENT_COMPLIANCE_PAGE_SIZE;
    return rows.slice(start, start + RENT_COMPLIANCE_PAGE_SIZE);
  }, [rows, safePage]);

  const handleExportExcel = () => {
    if (rows.length === 0) {
      showWarning(isMarathi ? 'एक्सपोर्टसाठी डेटा नाही' : 'No rows to export');
      return;
    }
    const exportData = buildRentComplianceExportRows(rows, viewMode);
    const ok = exportRowsToExcelCsv(
      exportData,
      viewMode === 'FLAT_SUM' ? 'rent-compliance-flat-sum' : 'rent-compliance-report'
    );
    if (ok) showSuccess(isMarathi ? 'Excel/CSV डाउनलोड झाले' : 'Excel/CSV Exported');
  };

  const handlePrint = () => {
    const win = window.open('', '_blank', 'width=1020,height=740');
    if (!win) return;
    const html = buildRentCompliancePrintHtml({
      rows,
      metrics,
      viewMode,
      yearFilter,
      chip,
      sortBy,
      stamp: formatReportTimestamp(),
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

  const isFlatSum = viewMode === 'FLAT_SUM';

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
                ? 'मुदत संपणारे करार, कागदपत्रे व Paid/Pending NOC'
                : 'Track expiring leases, documents & Paid/Pending NOC'}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1.5 flex-wrap">
          <div className="inline-flex rounded-xl bg-slate-100 p-0.5">
            <button
              type="button"
              onClick={() => {
                setViewMode('LIST');
                setPage(1);
              }}
              className={`px-2.5 py-1 rounded-lg font-extrabold cursor-pointer ${
                viewMode === 'LIST' ? 'bg-slate-900 text-white' : 'text-slate-700'
              }`}
            >
              {isMarathi ? 'सर्व नोंदी' : 'All Leases'}
            </button>
            <button
              type="button"
              onClick={() => {
                setViewMode('FLAT_SUM');
                setPage(1);
              }}
              className={`px-2.5 py-1 rounded-lg font-extrabold cursor-pointer ${
                viewMode === 'FLAT_SUM' ? 'bg-indigo-600 text-white' : 'text-slate-700'
              }`}
            >
              {isMarathi ? 'Flat Sum' : 'Flat Wise'}
            </button>
          </div>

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

      {/* Filters + Sort */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="relative flex-1 min-w-[200px]">
          <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-2.5" />
          <input
            type="text"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
            placeholder={
              isMarathi ? 'फ्लॅट, मालक किंवा भाडेकरू शोधा...' : 'Search flat, owner or tenant...'
            }
            className="w-full pl-8 pr-3 py-1.5 rounded-xl border border-slate-200 bg-white"
          />
        </div>

        <div className="flex gap-1 flex-wrap items-center">
          {RENT_COMPLIANCE_FILTERS.map((f) => (
            <button
              key={f.key}
              type="button"
              onClick={() => {
                setChip(f.key);
                setPage(1);
              }}
              className={`px-2.5 py-1.5 rounded-xl font-extrabold cursor-pointer ${
                chip === f.key
                  ? 'bg-indigo-600 text-white'
                  : 'bg-white text-slate-700 border border-slate-200'
              }`}
            >
              {isMarathi ? f.mr : f.en}
            </button>
          ))}

          <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl bg-white border border-slate-200">
            <ArrowUpDown className="w-3.5 h-3.5 text-slate-500" />
            <select
              value={sortBy}
              onChange={(e) => {
                setSortBy(e.target.value);
                setPage(1);
              }}
              className="bg-transparent font-bold text-slate-700 focus:outline-none cursor-pointer"
            >
              <option value="FLAT_ASC">
                {isMarathi ? 'फ्लॅट क्र.' : 'Flat No'}
              </option>
              <option value="AMOUNT_DESC">
                {isMarathi ? 'NOC रक्कम: जास्त → कमी' : 'NOC Amt: High → Low'}
              </option>
              <option value="AMOUNT_ASC">
                {isMarathi ? 'NOC रक्कम: कमी → जास्त' : 'NOC Amt: Low → High'}
              </option>
            </select>
          </div>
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

        <div className="rounded-2xl bg-emerald-50 border border-emerald-200 p-3">
          <div className="text-[10px] font-extrabold text-emerald-800 uppercase">
            {isMarathi ? 'NOC जमा (Paid)' : 'NOC Paid'}
          </div>
          <div className="text-base font-black text-slate-900 tabular-nums mt-0.5">
            {fmtAmt(metrics.nocPaidAmt)}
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

        <div className="rounded-2xl bg-orange-50 border border-orange-200 p-3">
          <div className="text-[10px] font-extrabold text-orange-800 uppercase">
            {isMarathi ? 'Docs / Expiring' : 'Docs / Expiring'}
          </div>
          <div className="text-base font-black text-slate-900 tabular-nums mt-0.5">
            {fmtNum(metrics.missingDocCount)} / {fmtNum(metrics.expiringCount)}
          </div>
        </div>
      </div>

      {/* Desktop Table */}
      <div className="hidden md:block bg-white rounded-2xl border border-slate-200 overflow-x-auto">
        <table className="w-full text-left border-collapse">
          <thead className="bg-slate-50 text-slate-600 font-extrabold border-b border-slate-200">
            {isFlatSum ? (
              <tr>
                <th className="px-3.5 py-2.5">{isMarathi ? 'खोली' : 'Flat'}</th>
                <th className="px-3.5 py-2.5 text-center">{isMarathi ? 'करार' : 'Leases'}</th>
                <th className="px-3.5 py-2.5">{isMarathi ? 'मालक / भाडेकरू' : 'Owner / Tenant'}</th>
                <th className="px-3.5 py-2.5 text-right">Paid NOC</th>
                <th className="px-3.5 py-2.5 text-right">Pending NOC</th>
                <th className="px-3.5 py-2.5 text-right">Total NOC</th>
              </tr>
            ) : (
              <tr>
                <th className="px-3.5 py-2.5">{isMarathi ? 'खोली' : 'Flat'}</th>
                <th className="px-3.5 py-2.5">{isMarathi ? 'मालक / भाडेकरू' : 'Owner / Tenant'}</th>
                <th className="px-3.5 py-2.5">{isMarathi ? 'मुदत समाप्ती' : 'End Date'}</th>
                <th className="px-3.5 py-2.5 text-center">Agreement</th>
                <th className="px-3.5 py-2.5 text-center">Police</th>
                <th className="px-3.5 py-2.5 text-center">NOC</th>
              </tr>
            )}
          </thead>
          <tbody className="divide-y divide-slate-100">
            {paginatedRows.length === 0 ? (
              <tr>
                <td colSpan={6} className="p-6 text-center text-slate-400">
                  {isMarathi ? 'कोणत्याही नोंदी नाहीत.' : 'No compliance records found.'}
                </td>
              </tr>
            ) : (
              paginatedRows.map((r) => (
                <tr
                  key={r.id || r.flat_no}
                  onClick={() => setInspectedRow(r)}
                  className="hover:bg-indigo-50/40 cursor-pointer transition"
                >
                  <td className="px-3.5 py-2.5 font-black text-slate-900 whitespace-nowrap">
                    {isMarathi ? 'रूम' : 'Flat'} {fmtNum(r.flat_no)}
                  </td>
                  {isFlatSum ? (
                    <>
                      <td className="px-3.5 py-2.5 text-center font-bold text-slate-700 tabular-nums">
                        {fmtNum(r.leaseCount)}
                      </td>
                      <td className="px-3.5 py-2.5">
                        <div className="font-bold text-slate-900">{r.owner_name || '-'}</div>
                        <div className="text-[10px] text-slate-500">
                          {r.rent_person_name || (isMarathi ? 'भाडेकरू नोंद बाकी' : 'No tenant')}
                        </div>
                      </td>
                      <td className="px-3.5 py-2.5 text-right font-bold text-emerald-700 tabular-nums">
                        {fmtAmt(r.paidNocAmt)}
                      </td>
                      <td className="px-3.5 py-2.5 text-right font-bold text-rose-700 tabular-nums">
                        {fmtAmt(r.pendingNocAmt)}
                      </td>
                      <td className="px-3.5 py-2.5 text-right font-black text-slate-900 tabular-nums">
                        {fmtAmt(r.totalNocAmt)}
                      </td>
                    </>
                  ) : (
                    <>
                      <td className="px-3.5 py-2.5">
                        <div className="font-bold text-slate-900">{r.owner_name || '-'}</div>
                        <div className="text-[10px] text-slate-500">
                          {r.rent_person_name || (isMarathi ? 'भाडेकरू नोंद बाकी' : 'No tenant')}
                        </div>
                      </td>
                      <td className="px-3.5 py-2.5 whitespace-nowrap">
                        <div className="text-slate-800 font-semibold">
                          {r.end_date ? formatDateShortSafe(r.end_date) : '-'}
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
                          {r.nocPaid ? 'Paid' : fmtAmt(r.nocAmount)}
                        </span>
                      </td>
                    </>
                  )}
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {/* Mobile Cards */}
      <div className="md:hidden space-y-2">
        {paginatedRows.length === 0 ? (
          <div className="bg-white rounded-2xl border border-slate-200 p-5 text-center text-slate-400">
            {isMarathi ? 'कोणत्याही नोंदी नाहीत.' : 'No compliance records found.'}
          </div>
        ) : (
          paginatedRows.map((r) => (
            <div
              key={r.id || r.flat_no}
              onClick={() => setInspectedRow(r)}
              className="bg-white rounded-2xl border border-slate-200 p-3 space-y-1.5 cursor-pointer"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="font-black text-slate-900">
                  {isMarathi ? 'रूम' : 'Flat'} {fmtNum(r.flat_no)}
                  {isFlatSum ? ` (${fmtNum(r.leaseCount)})` : ''}
                </span>
                <span
                  className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-extrabold ${
                    r.nocPaid
                      ? 'bg-emerald-100 text-emerald-800'
                      : 'bg-amber-100 text-amber-800'
                  }`}
                >
                  <CheckCircle2 className="w-3 h-3" />
                  {isFlatSum
                    ? fmtAmt(r.totalNocAmt)
                    : r.nocPaid
                    ? 'Paid'
                    : fmtAmt(r.nocAmount)}
                </span>
              </div>

              <div className="text-[11px] text-slate-700">
                <strong className="text-slate-900">{r.owner_name || '-'}</strong>
                {r.rent_person_name ? ` • ${r.rent_person_name}` : ''}
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 pt-1.5 border-t border-slate-100 text-[11px] tabular-nums">
                {isFlatSum ? (
                  <>
                    <span className="text-emerald-700 font-bold">
                      Paid: {fmtAmt(r.paidNocAmt)}
                    </span>
                    <span className="text-rose-700 font-bold">
                      Pending: {fmtAmt(r.pendingNocAmt)}
                    </span>
                  </>
                ) : (
                  <>
                    <span className="text-slate-600">
                      End: <strong>{r.end_date ? formatDateShortSafe(r.end_date) : '-'}</strong>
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
                  </>
                )}
              </div>
            </div>
          ))
        )}
      </div>

      {/* Pagination */}
      {rows.length > RENT_COMPLIANCE_PAGE_SIZE && (
        <div className="bg-white rounded-2xl border border-slate-200 px-3.5 py-2.5 flex items-center justify-between tabular-nums">
          <span className="text-[11px] font-bold text-slate-600">
            {isMarathi
              ? `पान ${fmtNum(safePage)} / ${fmtNum(totalPages)} (${fmtNum(rows.length)} नोंदी)`
              : `Page ${safePage} of ${totalPages} (${rows.length} rows)`}
          </span>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              disabled={safePage <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-50 border border-slate-200 font-bold disabled:opacity-40 cursor-pointer"
            >
              <ChevronLeft className="w-3.5 h-3.5" />
              <span>{isMarathi ? 'मागे' : 'Prev'}</span>
            </button>
            <button
              type="button"
              disabled={safePage >= totalPages}
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-50 border border-slate-200 font-bold disabled:opacity-40 cursor-pointer"
            >
              <span>{isMarathi ? 'पुढे' : 'Next'}</span>
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      )}

      {/* Inspector Modal */}
      {inspectedRow && (
        <div
          onMouseDown={() => setInspectedRow(null)}
          className="fixed inset-0 z-50 bg-slate-950/50 flex items-center justify-center p-3"
        >
          <div
            onMouseDown={(e) => e.stopPropagation()}
            className="w-full max-w-md rounded-2xl bg-white border border-slate-200 p-4 space-y-2 shadow-xl"
          >
            <div className="flex items-center justify-between border-b border-slate-100 pb-2">
              <div className="font-extrabold text-slate-900">
                Flat {fmtNum(inspectedRow.flat_no)} — Compliance Details
              </div>
              <button
                type="button"
                onClick={() => setInspectedRow(null)}
                className="p-1 rounded-lg hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="space-y-1 text-[11px] text-slate-700">
              <div><strong>Owner:</strong> {inspectedRow.owner_name || '-'}</div>
              <div><strong>Tenant:</strong> {inspectedRow.rent_person_name || '-'}</div>
              {isFlatSum ? (
                <>
                  <div><strong>Leases:</strong> {fmtNum(inspectedRow.leaseCount)}</div>
                  <div><strong>Paid NOC:</strong> {fmtAmt(inspectedRow.paidNocAmt)}</div>
                  <div><strong>Pending NOC:</strong> {fmtAmt(inspectedRow.pendingNocAmt)}</div>
                  <div><strong>Total NOC:</strong> {fmtAmt(inspectedRow.totalNocAmt)}</div>
                </>
              ) : (
                <>
                  <div><strong>FY:</strong> {inspectedRow.financial_year || '-'}</div>
                  <div>
                    <strong>Period:</strong> {formatDateShortSafe(inspectedRow.start_date)} →{' '}
                    {formatDateShortSafe(inspectedRow.end_date)}
                  </div>
                  <div><strong>Agreement:</strong> {inspectedRow.agreementDone ? 'Submitted' : 'Pending'}</div>
                  <div><strong>Police:</strong> {inspectedRow.policeDone ? 'Done' : 'Pending'}</div>
                  <div><strong>NOC:</strong> {inspectedRow.nocPaid ? 'Paid' : `Pending (${fmtAmt(inspectedRow.nocAmount)})`}</div>
                </>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}