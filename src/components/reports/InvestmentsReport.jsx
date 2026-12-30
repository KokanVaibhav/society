// src/components/reports/InvestmentsReport.jsx
import React, { useMemo, useState } from 'react';
import {
  PiggyBank,
  Download,
  Printer,
  Search,
  CheckCircle2,
  AlertCircle,
  ChevronLeft,
  ChevronRight,
} from 'lucide-react';
import { formatINR, toMarathiDigits } from '../../utils/formatters';
import { exportRowsToExcelCsv, formatReportTimestamp } from '../../utils/reportExportUtils';
import { showSuccess, showWarning } from '../../utils/alert';
import {
  INVESTMENTS_PAGE_SIZE,
  buildInvestmentsDataset,
  buildInvestmentsExportRows,
  formatDateShortSafe,
} from '../../utils/reports/investmentsHelpers';
import { buildInvestmentsPrintHtml } from '../../utils/reports/investmentsPrintHtml';

export default function InvestmentsReport({
  investments = [],
  records = [],
  isMarathi = false,
  actorName = 'Admin',
}) {
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('ALL'); // 'ALL' | 'ACTIVE' | 'CLOSED'
  const [page, setPage] = useState(1);

  const fmtAmt = (v) => formatINR(v, { marathiDigits: isMarathi });
  const fmtNum = (v) => (isMarathi ? toMarathiDigits(v) : String(v ?? ''));

  const { sortedRows, ledgerInvestmentTotal, metrics } = useMemo(
    () =>
      buildInvestmentsDataset({
        investments,
        records,
        search,
        statusFilter,
      }),
    [investments, records, search, statusFilter]
  );

  const totalPages = Math.max(1, Math.ceil(sortedRows.length / INVESTMENTS_PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const paginatedRows = useMemo(() => {
    const start = (safePage - 1) * INVESTMENTS_PAGE_SIZE;
    return sortedRows.slice(start, start + INVESTMENTS_PAGE_SIZE);
  }, [sortedRows, safePage]);

  const handleExportExcel = () => {
    if (sortedRows.length === 0) {
      showWarning(isMarathi ? 'एक्सपोर्टसाठी डेटा नाही' : 'No rows to export');
      return;
    }
    const exportData = buildInvestmentsExportRows(sortedRows);
    const ok = exportRowsToExcelCsv(exportData, 'investments-report');
    if (ok) showSuccess(isMarathi ? 'Excel/CSV डाउनलोड झाले' : 'Excel/CSV Exported');
  };

  const handlePrint = () => {
    const win = window.open('', '_blank', 'width=1060,height=740');
    if (!win) return;
    const html = buildInvestmentsPrintHtml({
      rows: sortedRows,
      metrics,
      ledgerInvestmentTotal,
      statusFilter,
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

  const renderMaturityBadge = (badge) => {
    if (!badge) return null;
    const cls =
      badge.tone === 'overdue'
        ? 'bg-rose-100 text-rose-800 border border-rose-200'
        : 'bg-amber-100 text-amber-900 border border-amber-200';
    return (
      <span className={`px-1.5 py-0.5 rounded-full text-[9px] font-extrabold ${cls}`}>
        {badge.label}
      </span>
    );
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
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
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
              onClick={() => {
                setStatusFilter(tab.k);
                setPage(1);
              }}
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
          <div className="text-[10px] text-slate-600 tabular-nums">
            {isMarathi
              ? `Closed: ${fmtNum(metrics.closedCount)} (${fmtAmt(metrics.closedPrincipal)})`
              : `Closed: ${metrics.closedCount} (${fmtAmt(metrics.closedPrincipal)})`}
          </div>
        </div>
      </div>

      {/* Desktop Table */}
      <div className="hidden md:block bg-white rounded-2xl border border-slate-200 overflow-x-auto">
        <table className="w-full text-left border-collapse">
          <thead className="bg-slate-50 text-slate-600 font-extrabold border-b border-slate-200">
            <tr>
              <th className="px-3.5 py-2.5">{isMarathi ? 'तपशील' : 'Investment'}</th>
              <th className="px-3.5 py-2.5">{isMarathi ? 'कालावधी' : 'Period'}</th>
              <th className="px-3.5 py-2.5 text-center">{isMarathi ? 'स्थिती' : 'Status'}</th>
              <th className="px-3.5 py-2.5 text-right">{isMarathi ? 'मुद्दल' : 'Principal'}</th>
              <th className="px-3.5 py-2.5 text-right">Maturity</th>
              <th className="px-3.5 py-2.5 text-center">Ledger</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {paginatedRows.length === 0 ? (
              <tr>
                <td colSpan={6} className="p-6 text-center text-slate-400">
                  {isMarathi ? 'गुंतवणूक नोंदी नाहीत.' : 'No investment records found.'}
                </td>
              </tr>
            ) : (
              paginatedRows.map((r) => (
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
                  <td className="px-3.5 py-2.5 whitespace-nowrap text-slate-700">
                    {r.startDate ? formatDateShortSafe(r.startDate) : '-'} →{' '}
                    {r.maturityDate ? formatDateShortSafe(r.maturityDate) : '-'}
                  </td>
                  <td className="px-3.5 py-2.5 text-center whitespace-nowrap">
                    <div className="inline-flex items-center gap-1">
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold ${
                          r.closed
                            ? 'bg-slate-200 text-slate-700'
                            : 'bg-emerald-100 text-emerald-800'
                        }`}
                      >
                        {r.statusRaw}
                      </span>
                      {renderMaturityBadge(r.maturityBadge)}
                    </div>
                  </td>
                  <td className="px-3.5 py-2.5 text-right font-black text-slate-900 tabular-nums">
                    {fmtAmt(r.principal)}
                  </td>
                  <td className="px-3.5 py-2.5 text-right font-bold text-slate-700 tabular-nums">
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
        {paginatedRows.length === 0 ? (
          <div className="bg-white rounded-2xl border border-slate-200 p-5 text-center text-slate-400">
            {isMarathi ? 'गुंतवणूक नोंदी नाहीत.' : 'No investment records found.'}
          </div>
        ) : (
          paginatedRows.map((r) => (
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
                <div className="flex items-center gap-1 shrink-0">
                  <span
                    className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold ${
                      r.closed
                        ? 'bg-slate-200 text-slate-700'
                        : 'bg-emerald-100 text-emerald-800'
                    }`}
                  >
                    {r.statusRaw}
                  </span>
                  {renderMaturityBadge(r.maturityBadge)}
                </div>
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

      {/* Pagination */}
      {sortedRows.length > INVESTMENTS_PAGE_SIZE && (
        <div className="bg-white rounded-2xl border border-slate-200 px-3.5 py-2.5 flex items-center justify-between tabular-nums">
          <span className="text-[11px] font-bold text-slate-600">
            {isMarathi
              ? `पान ${fmtNum(safePage)} / ${fmtNum(totalPages)} (${fmtNum(sortedRows.length)} नोंदी)`
              : `Page ${safePage} of ${totalPages} (${sortedRows.length} rows)`}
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
    </div>
  );
}
