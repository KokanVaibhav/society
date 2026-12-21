// src/components/jatra/JatraAdminTable.jsx
import React, { useMemo, useState } from 'react';
import {
  Search,
  Printer,
  Trash2,
  Pencil,
  X,
  Save,
  Phone,
  MessageCircle,
  BarChart3,
  ChevronLeft,
  ChevronRight,
} from 'lucide-react';
import {
  BUILDING_NAME_OPTIONS,
  CURRENT_STATUS_OPTIONS,
  FOOD_CHOICE_OPTIONS,
  PAYMENT_STATUS_OPTIONS,
  USER_TYPE_OPTIONS,
  buildJatraAnalysis,
  formatJatraDate,
  sanitizeMobileInput,
  stripDevanagari,
} from '../../utils/jatraHelpers';

const PAGE_SIZE = 15;

export default function JatraAdminTable({
  registrations = [],
  loading = false,
  canEdit = false,
  canDelete = false,
  onStatusChange,
  onEditRegistration,
  onDeleteRegistration,
  onPrintTable,
}) {
  const [searchText, setSearchText] = useState('');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [foodFilter, setFoodFilter] = useState('ALL');
  const [buildingFilter, setBuildingFilter] = useState('ALL');
  const [page, setPage] = useState(1);
  const [busyId, setBusyId] = useState('');
  const [editingRow, setEditingRow] = useState(null);
  const [editForm, setEditForm] = useState(null);
  const [analysisOpen, setAnalysisOpen] = useState(false);

  const filteredRows = useMemo(() => {
    const q = searchText.trim().toLowerCase();
    return (registrations || []).filter((row) => {
      const extra = row?.extra_data || {};
      if (statusFilter !== 'ALL' && row.payment_status !== statusFilter) {
        return false;
      }
      if (foodFilter !== 'ALL' && (extra.foodChoice || 'Mutton') !== foodFilter) {
        return false;
      }
      if (buildingFilter !== 'ALL' && (extra.buildingName || 'Outside') !== buildingFilter) {
        return false;
      }
      if (!q) return true;
      const haystack = [
        row.full_name,
        row.mobile_number,
        row.reference_name,
        row.remarks,
        row.search_tag,
        extra.buildingName,
        extra.userType,
      ]
        .filter(Boolean)
        .join(' ')
        .toLowerCase();
      return haystack.includes(q);
    });
  }, [registrations, searchText, statusFilter, foodFilter, buildingFilter]);

  const analysis = useMemo(() => buildJatraAnalysis(filteredRows), [filteredRows]);

  const totalPages = Math.max(1, Math.ceil(filteredRows.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const pagedRows = useMemo(() => {
    const start = (safePage - 1) * PAGE_SIZE;
    return filteredRows.slice(start, start + PAGE_SIZE);
  }, [filteredRows, safePage]);

  const resetPage = () => setPage(1);

  const runAction = async (id, fn) => {
    setBusyId(id);
    try {
      await fn?.();
    } finally {
      setBusyId('');
    }
  };

  const openEditModal = (row) => {
    const extra = row.extra_data || {};
    setEditingRow(row);
    setEditForm({
      fullName: row.full_name || '',
      mobileNumber: row.mobile_number || '',
      buildingName: extra.buildingName || BUILDING_NAME_OPTIONS[0],
      referenceName: row.reference_name || '',
      userType: extra.userType || USER_TYPE_OPTIONS[0],
      currentStatus: extra.currentStatus || CURRENT_STATUS_OPTIONS[0],
      foodChoice: extra.foodChoice || FOOD_CHOICE_OPTIONS[0],
      quantity: row.quantity ?? 1,
      amount: row.amount ?? 0,
      paymentStatus: row.payment_status || 'Pending',
      remarks: row.remarks || '',
    });
  };

  const handleSaveEdit = async (e) => {
    e.preventDefault();
    if (!editingRow || !editForm) return;
    setBusyId(editingRow.id);
    try {
      await onEditRegistration?.(editingRow, editForm);
      setEditingRow(null);
      setEditForm(null);
    } finally {
      setBusyId('');
    }
  };

  const getCleanPhone = (raw = '') => sanitizeMobileInput(raw);

  const muttonPct =
    analysis.totalQty > 0
      ? Math.round((analysis.muttonQty / analysis.totalQty) * 100)
      : 0;
  const chickenPct =
    analysis.totalQty > 0 ? 100 - muttonPct : 0;

  return (
    <div className="bg-white border border-slate-200 rounded-2xl p-2.5 sm:p-3.5 shadow-2xs space-y-2.5">
      {/* Compact single-line horizontal scroll summary strip (no scrollbar) */}
      <div className="flex items-center gap-2 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden pb-0.5">
        <div className="shrink-0 rounded-xl bg-slate-50 border border-slate-200 px-3 py-1.5">
          <div className="text-[10px] font-bold text-slate-500">Entries</div>
          <div className="text-xs font-black text-slate-900 tabular-nums">
            {analysis.totalCount} ({analysis.totalQty} qty)
          </div>
        </div>
        <div className="shrink-0 rounded-xl bg-rose-50 border border-rose-200 px-3 py-1.5">
          <div className="text-[10px] font-bold text-rose-700">Mutton</div>
          <div className="text-xs font-black text-rose-900 tabular-nums">
            {analysis.muttonQty}
          </div>
        </div>
        <div className="shrink-0 rounded-xl bg-amber-50 border border-amber-200 px-3 py-1.5">
          <div className="text-[10px] font-bold text-amber-700">Chicken</div>
          <div className="text-xs font-black text-amber-900 tabular-nums">
            {analysis.chickenQty}
          </div>
        </div>
        <div className="shrink-0 rounded-xl bg-indigo-50 border border-indigo-200 px-3 py-1.5">
          <div className="text-[10px] font-bold text-indigo-700">Total</div>
          <div className="text-xs font-black text-indigo-900 tabular-nums">
            ₹{analysis.totalAmount.toLocaleString('en-IN')}
          </div>
        </div>
        <div className="shrink-0 rounded-xl bg-emerald-50 border border-emerald-200 px-3 py-1.5">
          <div className="text-[10px] font-bold text-emerald-700">Paid</div>
          <div className="text-xs font-black text-emerald-900 tabular-nums">
            ₹{analysis.paidAmount.toLocaleString('en-IN')}
          </div>
        </div>
        <div className="shrink-0 rounded-xl bg-orange-50 border border-orange-200 px-3 py-1.5">
          <div className="text-[10px] font-bold text-orange-700">Pending</div>
          <div className="text-xs font-black text-orange-900 tabular-nums">
            ₹{analysis.pendingAmount.toLocaleString('en-IN')}
          </div>
        </div>
      </div>

      {/* Filters + Analysis + Print */}
      <div className="flex flex-wrap items-center gap-1.5">
        <div className="relative flex-1 min-w-[150px]">
          <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchText}
            onChange={(e) => {
              setSearchText(e.target.value);
              resetPage();
            }}
            placeholder="Search name, room, ref..."
            className="w-full pl-8 pr-2.5 py-1.5 rounded-xl border border-slate-300 text-xs focus:outline-none focus:border-indigo-500"
          />
        </div>

        <select
          value={buildingFilter}
          onChange={(e) => {
            setBuildingFilter(e.target.value);
            resetPage();
          }}
          className="px-2 py-1.5 rounded-xl border border-slate-300 bg-white text-[11px] font-bold text-slate-700"
        >
          <option value="ALL">All Buildings</option>
          {BUILDING_NAME_OPTIONS.map((b) => (
            <option key={b} value={b}>
              {b}
            </option>
          ))}
        </select>

        <select
          value={statusFilter}
          onChange={(e) => {
            setStatusFilter(e.target.value);
            resetPage();
          }}
          className="px-2 py-1.5 rounded-xl border border-slate-300 bg-white text-[11px] font-bold text-slate-700"
        >
          <option value="ALL">All Status</option>
          {PAYMENT_STATUS_OPTIONS.map((st) => (
            <option key={st} value={st}>
              {st}
            </option>
          ))}
        </select>

        <select
          value={foodFilter}
          onChange={(e) => {
            setFoodFilter(e.target.value);
            resetPage();
          }}
          className="px-2 py-1.5 rounded-xl border border-slate-300 bg-white text-[11px] font-bold text-slate-700"
        >
          <option value="ALL">All Food</option>
          {FOOD_CHOICE_OPTIONS.map((fc) => (
            <option key={fc} value={fc}>
              {fc}
            </option>
          ))}
        </select>

        <button
          type="button"
          onClick={() => setAnalysisOpen(true)}
          className="px-2.5 py-1.5 rounded-xl bg-indigo-50 hover:bg-indigo-100 border border-indigo-200 text-indigo-700 text-[11px] font-extrabold inline-flex items-center gap-1 cursor-pointer"
          title="Open Analysis"
        >
          <BarChart3 className="w-3.5 h-3.5" />
          <span className="hidden sm:inline">Analysis</span>
        </button>

        <button
          type="button"
          onClick={() => onPrintTable?.(filteredRows)}
          className="px-2.5 py-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-[11px] font-extrabold inline-flex items-center gap-1 cursor-pointer"
          title="Print Report"
        >
          <Printer className="w-3.5 h-3.5" />
          <span className="hidden sm:inline">Print</span>
        </button>
      </div>

      {/* Mobile Compact Card View */}
      <div className="md:hidden space-y-2">
        {loading ? (
          <div className="py-6 text-center text-xs text-slate-500 font-semibold">
            Loading registrations...
          </div>
        ) : pagedRows.length === 0 ? (
          <div className="py-6 text-center text-xs text-slate-500 font-semibold">
            No registrations match the filter.
          </div>
        ) : (
          pagedRows.map((row) => {
            const extra = row.extra_data || {};
            const phone = getCleanPhone(row.mobile_number);
            const isBusy = busyId === row.id;

            return (
              <div
                key={row.id}
                className="rounded-xl border border-slate-200 bg-slate-50/50 p-2.5 space-y-1.5"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="text-xs font-extrabold text-slate-900 truncate">
                      {row.full_name}
                    </div>
                    <div className="text-[10px] text-slate-500 truncate">
                      {extra.buildingName || 'Outside'}
                      {row.reference_name ? ` • ${row.reference_name}` : ''} •{' '}
                      {extra.userType || '-'}
                    </div>
                  </div>
                  <div className="text-right shrink-0">
                    <div className="text-xs font-black text-slate-900 tabular-nums">
                      ₹{(Number(row.amount) || 0).toLocaleString('en-IN')}
                    </div>
                    <span
                      className={`inline-block px-1.5 py-0.5 rounded-full text-[9px] font-extrabold ${
                        extra.foodChoice === 'Chicken'
                          ? 'bg-amber-50 text-amber-800 border border-amber-200'
                          : 'bg-rose-50 text-rose-700 border border-rose-200'
                      }`}
                    >
                      {extra.foodChoice || 'Mutton'} • {row.quantity}
                    </span>
                  </div>
                </div>

                <div className="flex items-center justify-between gap-1.5 pt-1 border-t border-slate-200/70">
                  <div className="flex items-center gap-1">
                    {phone && (
                      <>
                        <a
                          href={`tel:${phone}`}
                          className="p-1.5 rounded-lg bg-sky-50 hover:bg-sky-100 text-sky-700 border border-sky-200"
                          title={`Call ${phone}`}
                        >
                          <Phone className="w-3.5 h-3.5" />
                        </a>
                        <a
                          href={`https://wa.me/91${phone}`}
                          target="_blank"
                          rel="noreferrer"
                          className="p-1.5 rounded-lg bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border border-emerald-200"
                          title={`WhatsApp ${phone}`}
                        >
                          <MessageCircle className="w-3.5 h-3.5" />
                        </a>
                      </>
                    )}
                    <select
                      disabled={isBusy || !canEdit}
                      value={row.payment_status}
                      onChange={(e) =>
                        runAction(row.id, () => onStatusChange?.(row, e.target.value))
                      }
                      className={`px-2 py-1 rounded-lg border text-[10px] font-extrabold ${
                        row.payment_status === 'Paid'
                          ? 'bg-emerald-50 text-emerald-800 border-emerald-300'
                          : row.payment_status === 'Cancelled'
                          ? 'bg-slate-100 text-slate-600 border-slate-300'
                          : 'bg-amber-50 text-amber-800 border-amber-300'
                      }`}
                    >
                      {PAYMENT_STATUS_OPTIONS.map((st) => (
                        <option key={st} value={st}>
                          {st}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="flex items-center gap-1">
                    {canEdit && (
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => openEditModal(row)}
                        className="p-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 cursor-pointer"
                        title="Edit"
                      >
                        <Pencil className="w-3.5 h-3.5" />
                      </button>
                    )}
                    {canDelete && (
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => runAction(row.id, () => onDeleteRegistration?.(row))}
                        className="p-1.5 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-600 cursor-pointer"
                        title="Delete"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              </div>
            );
          })
        )}
      </div>

      {/* Desktop Table View */}
      <div className="hidden md:block overflow-x-auto border border-slate-200 rounded-xl">
        <table className="w-full text-left border-collapse text-xs">
          <thead className="bg-slate-50 text-slate-700 border-b border-slate-200">
            <tr>
              <th className="py-2 px-2.5 font-extrabold">#</th>
              <th className="py-2 px-2.5 font-extrabold">Name</th>
              <th className="py-2 px-2.5 font-extrabold text-center">Contact</th>
              <th className="py-2 px-2.5 font-extrabold">Building / Room</th>
              <th className="py-2 px-2.5 font-extrabold">Food</th>
              <th className="py-2 px-2.5 font-extrabold text-center">Qty</th>
              <th className="py-2 px-2.5 font-extrabold text-right">Amount</th>
              <th className="py-2 px-2.5 font-extrabold">Payment</th>
              <th className="py-2 px-2.5 font-extrabold">Updated</th>
              <th className="py-2 px-2.5 font-extrabold text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {loading ? (
              <tr>
                <td colSpan={10} className="py-6 text-center text-slate-500 font-semibold">
                  Loading registrations...
                </td>
              </tr>
            ) : pagedRows.length === 0 ? (
              <tr>
                <td colSpan={10} className="py-6 text-center text-slate-500 font-semibold">
                  No registrations match the filter.
                </td>
              </tr>
            ) : (
              pagedRows.map((row, idx) => {
                const extra = row.extra_data || {};
                const phone = getCleanPhone(row.mobile_number);
                const isBusy = busyId === row.id;
                const serial = (safePage - 1) * PAGE_SIZE + idx + 1;

                return (
                  <tr key={row.id} className="hover:bg-slate-50/70 align-middle">
                    <td className="py-1.5 px-2.5 text-slate-500 font-bold">{serial}</td>
                    <td className="py-1.5 px-2.5">
                      <div className="font-extrabold text-slate-900">{row.full_name}</div>
                      {row.reference_name && (
                        <div className="text-[10px] text-indigo-600">
                          Room/Ref: {row.reference_name}
                        </div>
                      )}
                    </td>
                    <td className="py-1.5 px-2.5 text-center whitespace-nowrap">
                      {phone ? (
                        <div className="inline-flex items-center gap-1">
                          <a
                            href={`tel:${phone}`}
                            className="p-1.5 rounded-lg bg-sky-50 hover:bg-sky-100 text-sky-700 border border-sky-200"
                            title={`Call ${phone}`}
                          >
                            <Phone className="w-3.5 h-3.5" />
                          </a>
                          <a
                            href={`https://wa.me/91${phone}`}
                            target="_blank"
                            rel="noreferrer"
                            className="p-1.5 rounded-lg bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border border-emerald-200"
                            title={`WhatsApp ${phone}`}
                          >
                            <MessageCircle className="w-3.5 h-3.5" />
                          </a>
                        </div>
                      ) : (
                        '-'
                      )}
                    </td>
                    <td className="py-1.5 px-2.5">
                      <div className="font-bold text-slate-800">{extra.buildingName || '-'}</div>
                      <div className="text-[10px] text-slate-500">
                        {extra.userType || '-'} • {extra.currentStatus || '-'}
                      </div>
                    </td>
                    <td className="py-1.5 px-2.5">
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold ${
                          extra.foodChoice === 'Chicken'
                            ? 'bg-amber-50 text-amber-800 border border-amber-200'
                            : 'bg-rose-50 text-rose-700 border border-rose-200'
                        }`}
                      >
                        {extra.foodChoice || 'Mutton'}
                      </span>
                    </td>
                    <td className="py-1.5 px-2.5 text-center font-extrabold text-slate-800">
                      {row.quantity}
                    </td>
                    <td className="py-1.5 px-2.5 text-right font-black text-slate-900 tabular-nums">
                      ₹{(Number(row.amount) || 0).toLocaleString('en-IN')}
                    </td>
                    <td className="py-1.5 px-2.5">
                      <select
                        disabled={isBusy || !canEdit}
                        value={row.payment_status}
                        onChange={(e) =>
                          runAction(row.id, () => onStatusChange?.(row, e.target.value))
                        }
                        className={`px-2 py-1 rounded-lg border text-[11px] font-extrabold cursor-pointer disabled:opacity-60 ${
                          row.payment_status === 'Paid'
                            ? 'bg-emerald-50 text-emerald-800 border-emerald-300'
                            : row.payment_status === 'Cancelled'
                            ? 'bg-slate-100 text-slate-600 border-slate-300'
                            : 'bg-amber-50 text-amber-800 border-amber-300'
                        }`}
                      >
                        {PAYMENT_STATUS_OPTIONS.map((st) => (
                          <option key={st} value={st}>
                            {st}
                          </option>
                        ))}
                      </select>
                    </td>
                    <td className="py-1.5 px-2.5 text-[10px] text-slate-500">
                      <div>{row.updated_by || '-'}</div>
                      <div>{formatJatraDate(row.updated_on)}</div>
                    </td>
                    <td className="py-1.5 px-2.5 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1">
                        {canEdit && (
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => openEditModal(row)}
                            className="p-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 cursor-pointer"
                            title="Edit all fields"
                          >
                            <Pencil className="w-3.5 h-3.5" />
                          </button>
                        )}
                        {canDelete && (
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => runAction(row.id, () => onDeleteRegistration?.(row))}
                            className="p-1.5 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-600 cursor-pointer"
                            title="Delete (Superadmin only)"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      {/* Pagination Bar */}
      {totalPages > 1 && (
        <div className="flex items-center justify-between pt-1 text-[11px] font-bold text-slate-600">
          <span>
            Page {safePage} / {totalPages} ({filteredRows.length} entries)
          </span>
          <div className="flex items-center gap-1">
            <button
              type="button"
              disabled={safePage <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              className="p-1.5 rounded-lg border border-slate-300 bg-white disabled:opacity-40 cursor-pointer"
              title="Previous page"
            >
              <ChevronLeft className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              disabled={safePage >= totalPages}
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              className="p-1.5 rounded-lg border border-slate-300 bg-white disabled:opacity-40 cursor-pointer"
              title="Next page"
            >
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      )}

      {/* Analysis Popup (Compact, single-screen) */}
      {analysisOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/50 flex items-center justify-center p-3">
          <div className="w-full max-w-2xl bg-white rounded-2xl border border-slate-200 shadow-xl p-4 space-y-3">
            <div className="flex items-center justify-between border-b border-slate-100 pb-2">
              <h2 className="text-sm font-black text-slate-900 flex items-center gap-1.5">
                <BarChart3 className="w-4 h-4 text-indigo-600" />
                <span>Jatra Live Analysis</span>
              </h2>
              <button
                type="button"
                onClick={() => setAnalysisOpen(false)}
                className="p-1 rounded-lg text-slate-500 hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Mutton vs Chicken Visual Bar */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-[11px] font-extrabold">
                <span className="text-rose-700">
                  Mutton: {analysis.muttonQty} ({muttonPct}%)
                </span>
                <span className="text-amber-700">
                  Chicken: {analysis.chickenQty} ({chickenPct}%)
                </span>
              </div>
              <div className="w-full h-3 rounded-full bg-slate-100 overflow-hidden flex">
                <div
                  className="bg-rose-500 h-full transition-all"
                  style={{ width: `${muttonPct}%` }}
                />
                <div
                  className="bg-amber-400 h-full transition-all"
                  style={{ width: `${chickenPct}%` }}
                />
              </div>
            </div>

            {/* Building / Floor & User Type Side by Side */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <div className="border border-slate-200 rounded-xl p-2.5 space-y-1.5">
                <div className="text-[11px] font-black text-slate-800">
                  Building &amp; Floor Breakdown
                </div>
                {analysis.groups.length === 0 ? (
                  <div className="text-[11px] text-slate-400">No data</div>
                ) : (
                  <div className="space-y-1">
                    {analysis.groups.map((g) => (
                      <div
                        key={g.group}
                        className="flex items-center justify-between gap-2 text-[11px]"
                      >
                        <span className="font-bold text-slate-700 truncate">{g.group}</span>
                        <span className="shrink-0 font-extrabold text-slate-900 tabular-nums">
                          {g.qty} <span className="text-rose-600">(M:{g.mutton}</span>{' '}
                          <span className="text-amber-600">C:{g.chicken})</span>
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="border border-slate-200 rounded-xl p-2.5 space-y-1.5">
                <div className="text-[11px] font-black text-slate-800">
                  Member Type Breakdown
                </div>
                <div className="space-y-1">
                  {analysis.userTypes.map((ut) => (
                    <div
                      key={ut.label}
                      className="flex items-center justify-between gap-2 text-[11px]"
                    >
                      <span className="font-bold text-slate-700">{ut.label}</span>
                      <span className="shrink-0 font-extrabold text-slate-900 tabular-nums">
                        {ut.qty} <span className="text-rose-600">(M:{ut.mutton}</span>{' '}
                        <span className="text-amber-600">C:{ut.chicken})</span>
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Full Edit Modal */}
      {editingRow && editForm && (
        <div className="fixed inset-0 z-50 bg-slate-950/50 flex items-center justify-center p-3">
          <form
            onSubmit={handleSaveEdit}
            className="w-full max-w-lg bg-white rounded-2xl border border-slate-200 shadow-xl p-4 space-y-3"
          >
            <div className="flex items-center justify-between border-b border-slate-100 pb-2">
              <h2 className="text-sm font-black text-slate-900">Edit Registration</h2>
              <button
                type="button"
                onClick={() => {
                  setEditingRow(null);
                  setEditForm(null);
                }}
                className="p-1 rounded-lg text-slate-500 hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <div>
                <label className="block text-[10px] font-bold text-slate-600 mb-1">
                  Full Name
                </label>
                <input
                  type="text"
                  required
                  value={editForm.fullName}
                  onChange={(e) =>
                    setEditForm((p) => ({ ...p, fullName: stripDevanagari(e.target.value) }))
                  }
                  className="w-full px-2.5 py-1.5 rounded-xl border border-slate-300 text-xs font-semibold"
                />
              </div>

              <div>
                <label className="block text-[10px] font-bold text-slate-600 mb-1">
                  Mobile Number
                </label>
                <input
                  type="tel"
                  required
                  maxLength={10}
                  value={editForm.mobileNumber}
                  onChange={(e) =>
                    setEditForm((p) => ({
                      ...p,
                      mobileNumber: sanitizeMobileInput(e.target.value),
                    }))
                  }
                  className="w-full px-2.5 py-1.5 rounded-xl border border-slate-300 text-xs font-semibold"
                />
              </div>

              <div>
                <label className="block text-[10px] font-bold text-slate-600 mb-1">
                  Building
                </label>
                <select
                  value={editForm.buildingName}
                  onChange={(e) =>
                    setEditForm((p) => ({ ...p, buildingName: e.target.value }))
                  }
                  className="w-full px-2.5 py-1.5 rounded-xl border border-slate-300 bg-white text-xs font-bold"
                >
                  {BUILDING_NAME_OPTIONS.map((opt) => (
                    <option key={opt} value={opt}>
                      {opt}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-[10px] font-bold text-slate-600 mb-1">
                  Room No. / Ref
                </label>
                <input
                  type="text"
                  required
                  value={editForm.referenceName}
                  onChange={(e) =>
                    setEditForm((p) => ({
                      ...p,
                      referenceName: stripDevanagari(e.target.value),
                    }))
                  }
                  className="w-full px-2.5 py-1.5 rounded-xl border border-slate-300 text-xs font-semibold"
                />
              </div>

              <div>
                <label className="block text-[10px] font-bold text-slate-600 mb-1">
                  User Type
                </label>
                <select
                  value={editForm.userType}
                  onChange={(e) =>
                    setEditForm((p) => ({ ...p, userType: e.target.value }))
                  }
                  className="w-full px-2.5 py-1.5 rounded-xl border border-slate-300 bg-white text-xs font-bold"
                >
                  {USER_TYPE_OPTIONS.map((opt) => (
                    <option key={opt} value={opt}>
                      {opt}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-[10px] font-bold text-slate-600 mb-1">
                  Current Status
                </label>
                <select
                  value={editForm.currentStatus}
                  onChange={(e) =>
                    setEditForm((p) => ({ ...p, currentStatus: e.target.value }))
                  }
                  className="w-full px-2.5 py-1.5 rounded-xl border border-slate-300 bg-white text-xs font-bold"
                >
                  {CURRENT_STATUS_OPTIONS.map((opt) => (
                    <option key={opt} value={opt}>
                      {opt}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-[10px] font-bold text-slate-600 mb-1">
                  Food Choice
                </label>
                <select
                  value={editForm.foodChoice}
                  onChange={(e) =>
                    setEditForm((p) => ({ ...p, foodChoice: e.target.value }))
                  }
                  className="w-full px-2.5 py-1.5 rounded-xl border border-slate-300 bg-white text-xs font-bold"
                >
                  {FOOD_CHOICE_OPTIONS.map((opt) => (
                    <option key={opt} value={opt}>
                      {opt}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-[10px] font-bold text-slate-600 mb-1">
                  Payment Status
                </label>
                <select
                  value={editForm.paymentStatus}
                  onChange={(e) =>
                    setEditForm((p) => ({ ...p, paymentStatus: e.target.value }))
                  }
                  className="w-full px-2.5 py-1.5 rounded-xl border border-slate-300 bg-white text-xs font-bold"
                >
                  {PAYMENT_STATUS_OPTIONS.map((opt) => (
                    <option key={opt} value={opt}>
                      {opt}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-[10px] font-bold text-slate-600 mb-1">
                  Quantity
                </label>
                <input
                  type="number"
                  min={1}
                  required
                  value={editForm.quantity}
                  onChange={(e) =>
                    setEditForm((p) => ({ ...p, quantity: e.target.value }))
                  }
                  className="w-full px-2.5 py-1.5 rounded-xl border border-slate-300 text-xs font-bold"
                />
              </div>

              <div>
                <label className="block text-[10px] font-bold text-slate-600 mb-1">
                  Amount (₹)
                </label>
                <input
                  type="number"
                  min={0}
                  required
                  value={editForm.amount}
                  onChange={(e) =>
                    setEditForm((p) => ({ ...p, amount: e.target.value }))
                  }
                  className="w-full px-2.5 py-1.5 rounded-xl border border-slate-300 text-xs font-bold"
                />
              </div>
            </div>

            <div>
              <label className="block text-[10px] font-bold text-slate-600 mb-1">
                Remarks
              </label>
              <input
                type="text"
                value={editForm.remarks}
                onChange={(e) =>
                  setEditForm((p) => ({ ...p, remarks: stripDevanagari(e.target.value) }))
                }
                className="w-full px-2.5 py-1.5 rounded-xl border border-slate-300 text-xs font-semibold"
              />
            </div>

            <div className="flex items-center justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => {
                  setEditingRow(null);
                  setEditForm(null);
                }}
                className="px-3 py-1.5 rounded-xl border border-slate-300 text-xs font-bold text-slate-700 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={busyId === editingRow.id}
                className="px-4 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-extrabold inline-flex items-center gap-1 cursor-pointer"
              >
                <Save className="w-3.5 h-3.5" />
                <span>Save Changes</span>
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
