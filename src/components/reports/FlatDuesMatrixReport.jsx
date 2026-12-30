// src/components/reports/FlatDuesMatrixReport.jsx
import React, { useMemo, useState } from 'react';
import {
  Building2,
  Download,
  Printer,
  Search,
  ChevronLeft,
  ChevronRight,
  ArrowUpDown,
  X,
} from 'lucide-react';
import { formatINR, formatShortDate, toMarathiDigits } from '../../utils/formatters';
import { exportRowsToExcelCsv, formatReportTimestamp } from '../../utils/reportExportUtils';
import { showSuccess, showWarning } from '../../utils/alert';
import {
  FLAT_DUES_PAGE_SIZE,
  buildFlatDuesDataset,
  buildFlatDuesExportRows,
} from '../../utils/reports/flatDuesHelpers';
import { buildFlatDuesPrintHtml } from '../../utils/reports/flatDuesPrintHtml';

export default function FlatDuesMatrixReport({
  records = [],
  yearFilter = 'ALL',
  paymentYearFilter = 'ALL',
  statusFilter = 'ALL',
  isMarathi = false,
  actorName = 'Admin',
}) {
  const [search, setSearch] = useState('');
  const [viewMode, setViewMode] = useState('FLOOR'); // 'FLOOR' | 'FLAT'
  const [sortBy, setSortBy] = useState('FLAT_ASC');
  const [onlyPending, setOnlyPending] = useState(false);
  const [flatPage, setFlatPage] = useState(1);
  const [floorPage, setFloorPage] = useState(1);
  const [inspectedFlat, setInspectedFlat] = useState(null);
  const [inspectorTab, setInspectorTab] = useState('PENDING'); // 'PENDING' | 'ALL'

  const fmtAmt = (v) => formatINR(v, { marathiDigits: isMarathi });
  const fmtNum = (v) => (isMarathi ? toMarathiDigits(v) : String(v ?? ''));

  const { flatRows, floorPages, totals } = useMemo(
    () =>
      buildFlatDuesDataset({
        records,
        yearFilter,
        paymentYearFilter,
        statusFilter,
        search,
        onlyPending,
        sortBy,
      }),
    [records, yearFilter, paymentYearFilter, statusFilter, search, onlyPending, sortBy]
  );

  const totalFlatPages = Math.max(1, Math.ceil(flatRows.length / FLAT_DUES_PAGE_SIZE));
  const safeFlatPage = Math.min(flatPage, totalFlatPages);
  const paginatedFlatRows = useMemo(() => {
    const start = (safeFlatPage - 1) * FLAT_DUES_PAGE_SIZE;
    return flatRows.slice(start, start + FLAT_DUES_PAGE_SIZE);
  }, [flatRows, safeFlatPage]);

  const totalFloorPages = Math.max(1, floorPages.length);
  const safeFloorPage = Math.min(floorPage, totalFloorPages);
  const activeFloorGroup = floorPages[safeFloorPage - 1] || null;

  const openFlatInspector = (flatRow) => {
    setInspectedFlat(flatRow);
    setInspectorTab(flatRow.pendingItems?.length > 0 ? 'PENDING' : 'ALL');
  };

  const handleExportExcel = () => {
    if (flatRows.length === 0) {
      showWarning(isMarathi ? 'एक्सपोर्टसाठी डेटा नाही' : 'No rows to export');
      return;
    }
    const exportData = buildFlatDuesExportRows(flatRows);
    const ok = exportRowsToExcelCsv(
      exportData,
      viewMode === 'FLOOR' ? 'floor-wise-dues-matrix' : 'flat-wise-dues-matrix'
    );
    if (ok) showSuccess(isMarathi ? 'Excel/CSV डाउनलोड झाले' : 'Excel/CSV Exported');
  };

  const handlePrint = () => {
    const win = window.open('', '_blank', 'width=980,height=740');
    if (!win) return;
    const html = buildFlatDuesPrintHtml({
      viewMode,
      rows: flatRows,
      floorPages,
      totals,
      yearFilter,
      paymentYearFilter,
      statusFilter,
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

  const renderRowsTable = (rowsToRender, footerTotals, footerLabel) => (
    <>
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
            {rowsToRender.length === 0 ? (
              <tr>
                <td colSpan={7} className="p-6 text-center text-slate-400">
                  {isMarathi ? 'कोणताही फ्लॅट डेटा नाही.' : 'No flat dues records found.'}
                </td>
              </tr>
            ) : (
              rowsToRender.map((r) => (
                <tr
                  key={r.flatNo}
                  onClick={() => openFlatInspector(r)}
                  className="hover:bg-indigo-50/50 cursor-pointer transition"
                >
                  <td className="px-3.5 py-2.5 font-black text-slate-900">
                    <div>{isMarathi ? `फ्लॅट ${fmtNum(r.flatNo)}` : `Flat ${r.flatNo}`}</div>
                    {r.pendingYears?.length > 0 && (
                      <div className="text-[10px] font-bold text-rose-600">
                        Due Yr: {r.pendingYears.map((y) => fmtNum(y)).join(', ')}
                      </div>
                    )}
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
          {rowsToRender.length > 0 && footerTotals && (
            <tfoot className="bg-slate-100 border-t-2 border-slate-300 font-black text-slate-900 tabular-nums">
              <tr>
                <td className="px-3.5 py-2.5">
                  {footerLabel} ({fmtNum(rowsToRender.length)})
                </td>
                <td className="px-3.5 py-2.5 text-center">{fmtNum(footerTotals.billCount)}</td>
                <td className="px-3.5 py-2.5 text-right">{fmtAmt(footerTotals.paidCash)}</td>
                <td className="px-3.5 py-2.5 text-right">{fmtAmt(footerTotals.paidOnline)}</td>
                <td className="px-3.5 py-2.5 text-right text-emerald-800">
                  {fmtAmt(footerTotals.paidTotal)}
                </td>
                <td className="px-3.5 py-2.5 text-right text-amber-800">
                  {fmtAmt(footerTotals.requestedTotal)}
                </td>
                <td className="px-3.5 py-2.5 text-right text-rose-800">
                  {fmtAmt(footerTotals.pendingTotal)}
                </td>
              </tr>
            </tfoot>
          )}
        </table>
      </div>

      <div className="md:hidden space-y-2">
        {rowsToRender.map((r) => (
          <div
            key={r.flatNo}
            onClick={() => openFlatInspector(r)}
            className="bg-white rounded-2xl border border-slate-200 p-3 space-y-1.5 cursor-pointer active:bg-indigo-50/40"
          >
            <div className="flex items-center justify-between">
              <span className="font-black text-slate-900">
                {isMarathi ? `फ्लॅट ${fmtNum(r.flatNo)}` : `Flat ${r.flatNo}`}
              </span>
              <span className="font-black text-rose-700 tabular-nums">
                Pending: {fmtAmt(r.pendingTotal)}
              </span>
            </div>
            {r.pendingYears?.length > 0 && (
              <div className="text-[10px] font-bold text-rose-600">
                Due Yr: {r.pendingYears.map((y) => fmtNum(y)).join(', ')}
              </div>
            )}
            <div className="grid grid-cols-2 gap-1 text-[11px] text-slate-700 tabular-nums">
              <div>Paid: <strong>{fmtAmt(r.paidTotal)}</strong></div>
              <div>Requested: <strong>{fmtAmt(r.requestedTotal)}</strong></div>
              <div>Cash: <strong>{fmtAmt(r.paidCash)}</strong></div>
              <div>Online: <strong>{fmtAmt(r.paidOnline)}</strong></div>
            </div>
          </div>
        ))}
      </div>
    </>
  );

  const inspectorList = inspectedFlat
    ? inspectorTab === 'PENDING'
      ? inspectedFlat.items.filter((it) => it.status === 'Pending' || it.status === 'Requested')
      : inspectedFlat.items
    : [];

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
                ? 'फ्लॅटनिहाय व मजल्यानिहाय देयके मॅट्रिक्स'
                : 'Flat-wise & Floor-wise Dues Matrix'}
            </h2>
            <p className="text-[11px] text-slate-500">
              {paymentYearFilter !== 'ALL'
                ? isMarathi
                  ? `Pay Yr ${fmtNum(paymentYearFilter)} लागू • तपशिलासाठी फ्लॅटवर क्लिक करा`
                  : `Pay Yr ${paymentYearFilter} active • Click any flat to inspect dues`
                : isMarathi
                ? 'तपशिलासाठी कोणत्याही फ्लॅटवर क्लिक करा'
                : 'Click any flat row to inspect pending items & years'}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1.5 flex-wrap">
          <div className="inline-flex rounded-xl bg-slate-100 p-0.5">
            <button
              type="button"
              onClick={() => {
                setViewMode('FLOOR');
                setFloorPage(1);
              }}
              className={`px-2.5 py-1 rounded-lg font-extrabold cursor-pointer ${
                viewMode === 'FLOOR' ? 'bg-indigo-600 text-white' : 'text-slate-700'
              }`}
            >
              Floor Wise
            </button>
            <button
              type="button"
              onClick={() => {
                setViewMode('FLAT');
                setFlatPage(1);
              }}
              className={`px-2.5 py-1 rounded-lg font-extrabold cursor-pointer ${
                viewMode === 'FLAT' ? 'bg-slate-900 text-white' : 'text-slate-700'
              }`}
            >
              Flat Wise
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

      {/* Search + Sort + Pending Pill */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="relative flex-1 min-w-[200px] max-w-sm">
          <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-2.5" />
          <input
            type="text"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setFlatPage(1);
              setFloorPage(1);
            }}
            placeholder={isMarathi ? 'फ्लॅट नंबर शोधा...' : 'Search flat number...'}
            className="w-full pl-8 pr-3 py-1.5 rounded-xl border border-slate-200 bg-white"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white border border-slate-200 font-bold text-slate-700 cursor-pointer">
            <input
              type="checkbox"
              checked={onlyPending}
              onChange={(e) => {
                setOnlyPending(e.target.checked);
                setFlatPage(1);
                setFloorPage(1);
              }}
              className="rounded border-slate-300"
            />
            <span>{isMarathi ? 'फक्त Pending > 0' : 'Only Pending > 0'}</span>
          </label>

          <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl bg-white border border-slate-200">
            <ArrowUpDown className="w-3.5 h-3.5 text-slate-500" />
            <select
              value={sortBy}
              onChange={(e) => {
                setSortBy(e.target.value);
                setFlatPage(1);
                setFloorPage(1);
              }}
              className="bg-transparent font-bold text-slate-700 focus:outline-none cursor-pointer"
            >
              <option value="FLAT_ASC">
                {isMarathi ? 'फ्लॅट क्र. (1 → 322)' : 'Flat No (Asc)'}
              </option>
              <option value="PENDING_DESC">
                {isMarathi ? 'Pending: जास्त → कमी' : 'Pending: High → Low'}
              </option>
              <option value="PENDING_ASC">
                {isMarathi ? 'Pending: कमी → जास्त' : 'Pending: Low → High'}
              </option>
              <option value="PAID_DESC">
                {isMarathi ? 'Paid: जास्त → कमी' : 'Paid: High → Low'}
              </option>
              <option value="PAID_ASC">
                {isMarathi ? 'Paid: कमी → जास्त' : 'Paid: Low → High'}
              </option>
            </select>
          </div>
        </div>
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

      {/* Floor Quick Pills when in FLOOR mode */}
      {viewMode === 'FLOOR' && floorPages.length > 0 && (
        <div className="flex gap-1.5 overflow-x-auto pb-0.5">
          {floorPages.map((fg, idx) => {
            const pageNum = idx + 1;
            const active = pageNum === safeFloorPage;
            return (
              <button
                key={fg.key}
                type="button"
                onClick={() => setFloorPage(pageNum)}
                className={`px-3 py-1.5 rounded-xl border font-extrabold whitespace-nowrap cursor-pointer ${
                  active
                    ? 'bg-indigo-600 border-indigo-600 text-white'
                    : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
                }`}
              >
                {isMarathi ? fg.mr : fg.en} ({fmtNum(fg.rows.length)})
              </button>
            );
          })}
        </div>
      )}

      {/* Content */}
      {viewMode === 'FLOOR' ? (
        activeFloorGroup ? (
          <div className="space-y-2">
            <div className="bg-indigo-50/70 border border-indigo-200 rounded-2xl px-3.5 py-2 flex flex-wrap items-center justify-between gap-2 tabular-nums">
              <span className="font-extrabold text-indigo-950">
                {isMarathi ? activeFloorGroup.mr : activeFloorGroup.en}
              </span>
              <span className="text-[11px] font-bold text-indigo-900">
                Paid: {fmtAmt(activeFloorGroup.totals.paidTotal)} • Pending:{' '}
                {fmtAmt(activeFloorGroup.totals.pendingTotal)}
              </span>
            </div>
            {renderRowsTable(
              activeFloorGroup.rows,
              activeFloorGroup.totals,
              isMarathi ? 'मजला एकूण' : 'FLOOR TOTAL'
            )}
          </div>
        ) : (
          renderRowsTable([], null, 'TOTAL')
        )
      ) : (
        renderRowsTable(paginatedFlatRows, totals, isMarathi ? 'एकूण' : 'TOTAL')
      )}

      {/* Pagination */}
      {viewMode === 'FLOOR' ? (
        floorPages.length > 1 && (
          <div className="bg-white rounded-2xl border border-slate-200 px-3.5 py-2.5 flex items-center justify-between tabular-nums">
            <span className="text-[11px] font-bold text-slate-600">
              {isMarathi
                ? `मजला पान ${fmtNum(safeFloorPage)} / ${fmtNum(totalFloorPages)} (${fmtNum(
                    activeFloorGroup?.rows.length || 0
                  )} फ्लॅट्स)`
                : `Floor Page ${safeFloorPage} of ${totalFloorPages} (${
                    activeFloorGroup?.rows.length || 0
                  } flats)`}
            </span>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                disabled={safeFloorPage <= 1}
                onClick={() => setFloorPage((p) => Math.max(1, p - 1))}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-50 border border-slate-200 font-bold disabled:opacity-40 cursor-pointer"
              >
                <ChevronLeft className="w-3.5 h-3.5" />
                <span>{isMarathi ? 'मागे' : 'Prev'}</span>
              </button>
              <button
                type="button"
                disabled={safeFloorPage >= totalFloorPages}
                onClick={() => setFloorPage((p) => Math.min(totalFloorPages, p + 1))}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-50 border border-slate-200 font-bold disabled:opacity-40 cursor-pointer"
              >
                <span>{isMarathi ? 'पुढे' : 'Next'}</span>
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        )
      ) : (
        flatRows.length > FLAT_DUES_PAGE_SIZE && (
          <div className="bg-white rounded-2xl border border-slate-200 px-3.5 py-2.5 flex items-center justify-between tabular-nums">
            <span className="text-[11px] font-bold text-slate-600">
              {isMarathi
                ? `पान ${fmtNum(safeFlatPage)} / ${fmtNum(totalFlatPages)} (${fmtNum(flatRows.length)} फ्लॅट्स)`
                : `Page ${safeFlatPage} of ${totalFlatPages} (${flatRows.length} flats)`}
            </span>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                disabled={safeFlatPage <= 1}
                onClick={() => setFlatPage((p) => Math.max(1, p - 1))}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-50 border border-slate-200 font-bold disabled:opacity-40 cursor-pointer"
              >
                <ChevronLeft className="w-3.5 h-3.5" />
                <span>{isMarathi ? 'मागे' : 'Prev'}</span>
              </button>
              <button
                type="button"
                disabled={safeFlatPage >= totalFlatPages}
                onClick={() => setFlatPage((p) => Math.min(totalFlatPages, p + 1))}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-50 border border-slate-200 font-bold disabled:opacity-40 cursor-pointer"
              >
                <span>{isMarathi ? 'पुढे' : 'Next'}</span>
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        )
      )}

      {/* Flat Dues Inspector Modal (Bank Reco style) */}
      {inspectedFlat && (
        <div
          onMouseDown={() => setInspectedFlat(null)}
          className="fixed inset-0 z-50 bg-slate-950/55 flex items-end sm:items-center justify-center p-0 sm:p-3"
        >
          <div
            onMouseDown={(e) => e.stopPropagation()}
            className="w-full max-w-2xl max-h-[86vh] rounded-t-3xl sm:rounded-3xl bg-white border border-slate-200 shadow-2xl flex flex-col overflow-hidden"
          >
            <div className="px-4 py-3 bg-slate-900 text-white flex items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-extrabold">
                  {isMarathi
                    ? `फ्लॅट ${fmtNum(inspectedFlat.flatNo)} — थकबाकी व तपशील`
                    : `Flat ${inspectedFlat.flatNo} — Dues & Breakdown`}
                </h3>
                <p className="text-[11px] text-slate-300 tabular-nums">
                  Paid: {fmtAmt(inspectedFlat.paidTotal)} • Pending:{' '}
                  {fmtAmt(inspectedFlat.pendingTotal)} • Requested:{' '}
                  {fmtAmt(inspectedFlat.requestedTotal)}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setInspectedFlat(null)}
                className="p-1 rounded-full bg-white/15 hover:bg-white/25 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="px-4 py-2 bg-slate-50 border-b border-slate-200 flex items-center justify-between gap-2 flex-wrap">
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setInspectorTab('PENDING')}
                  className={`px-2.5 py-1 rounded-xl font-extrabold cursor-pointer ${
                    inspectorTab === 'PENDING'
                      ? 'bg-rose-600 text-white'
                      : 'bg-white border border-slate-200 text-slate-700'
                  }`}
                >
                  {isMarathi ? 'थकीत / Pending' : 'Pending / Req'} (
                  {fmtNum(
                    inspectedFlat.items.filter(
                      (it) => it.status === 'Pending' || it.status === 'Requested'
                    ).length
                  )}
                  )
                </button>
                <button
                  type="button"
                  onClick={() => setInspectorTab('ALL')}
                  className={`px-2.5 py-1 rounded-xl font-extrabold cursor-pointer ${
                    inspectorTab === 'ALL'
                      ? 'bg-indigo-600 text-white'
                      : 'bg-white border border-slate-200 text-slate-700'
                  }`}
                >
                  {isMarathi ? 'सर्व नोंदी' : 'All Bills'} ({fmtNum(inspectedFlat.items.length)})
                </button>
              </div>

              {inspectedFlat.pendingYears?.length > 0 && (
                <div className="text-[11px] font-bold text-rose-700">
                  {isMarathi ? 'Pending वर्षे:' : 'Pending Years:'}{' '}
                  {inspectedFlat.pendingYears.map((y) => fmtNum(y)).join(', ')}
                </div>
              )}
            </div>

            <div className="overflow-y-auto p-3">
              {inspectorList.length === 0 ? (
                <div className="p-6 text-center text-slate-400">
                  {isMarathi ? 'या टॅबमध्ये नोंदी नाहीत.' : 'No items in this tab.'}
                </div>
              ) : (
                <table className="w-full text-left border-collapse text-[11px] tabular-nums">
                  <thead className="bg-slate-50 text-slate-600 font-extrabold border-b border-slate-200">
                    <tr>
                      <th className="py-2 px-2">Year / Pay</th>
                      <th className="py-2 px-2">Category</th>
                      <th className="py-2 px-2">Date</th>
                      <th className="py-2 px-2">Status</th>
                      <th className="py-2 px-2 text-right">Amount</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {inspectorList.map((it, idx) => (
                      <tr key={it.id || `${it.category}-${idx}`}>
                        <td className="py-1.5 px-2 whitespace-nowrap font-bold text-slate-800">
                          {fmtNum(it.year)} / {fmtNum(it.paymentYear)}
                        </td>
                        <td className="py-1.5 px-2">
                          <div className="font-bold text-slate-900">{it.category}</div>
                          {(it.description || it.note) && (
                            <div className="text-[10px] text-slate-500 truncate max-w-[260px]">
                              {it.description || it.note}
                            </div>
                          )}
                        </td>
                        <td className="py-1.5 px-2 whitespace-nowrap text-slate-500">
                          {it.date ? formatShortDate(it.date) : '-'}
                        </td>
                        <td className="py-1.5 px-2 whitespace-nowrap">
                          <span
                            className={`px-1.5 py-0.5 rounded text-[10px] font-extrabold ${
                              it.status === 'Pending'
                                ? 'bg-rose-100 text-rose-800'
                                : it.status === 'Requested'
                                ? 'bg-amber-100 text-amber-800'
                                : 'bg-emerald-100 text-emerald-800'
                            }`}
                          >
                            {it.status}
                          </span>
                        </td>
                        <td className="py-1.5 px-2 text-right font-black text-slate-900">
                          {fmtAmt(it.amount)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
