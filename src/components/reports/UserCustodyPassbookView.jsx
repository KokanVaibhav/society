// src/components/reports/UserCustodyPassbookView.jsx
import React, { useMemo, useState } from 'react';
import { ArrowLeft, Download, Printer, Search, Layers, ListFilter } from 'lucide-react';
import { formatINR, toMarathiDigits } from '../../utils/formatters';
import { exportRowsToExcelCsv } from '../../utils/reportExportUtils';
import { showSuccess, showWarning } from '../../utils/alert';
import {
  CUSTODY_EVENT_BUCKETS,
  getColumnYear,
  getTransferBadge,
  isCashMode,
  isTransferRow,
  normalizeInvoice,
} from '../../utils/reports/custodyHelpers';

export default function UserCustodyPassbookView({
  userRow,
  isMarathi = false,
  onBack,
  onPrintUserPdf,
}) {
  const [viewMode, setViewMode] = useState('TX'); // 'TX' | 'EVENT' | 'CATEGORY'
  const [eventChip, setEventChip] = useState('ALL');
  const [modeTab, setModeTab] = useState('ALL'); // 'ALL' | 'CASH' | 'ONLINE'
  const [typeChip, setTypeChip] = useState('ALL'); // 'ALL' | 'Income' | 'Expense' | 'Transfer'
  const [detailSearch, setDetailSearch] = useState('');

  const fmtAmt = (v) => formatINR(v, { marathiDigits: isMarathi });
  const fmtNum = (v) => (isMarathi ? toMarathiDigits(v) : String(v ?? ''));

  const filteredTransactions = useMemo(() => {
    if (!userRow) return [];
    const q = detailSearch.trim().toLowerCase();

    return (userRow.transactions || []).filter((tx) => {
      const txIsTransfer = isTransferRow(tx);

      if (eventChip !== 'ALL' && (tx?.eventBucket || 'Other') !== eventChip) {
        return false;
      }

      if (typeChip !== 'ALL') {
        if (typeChip === 'Transfer' && !txIsTransfer) return false;
        if (typeChip !== 'Transfer' && (txIsTransfer || tx?.type !== typeChip)) return false;
      }

      if (modeTab === 'CASH' && !isCashMode(tx?.mode)) return false;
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
  }, [userRow, eventChip, typeChip, modeTab, detailSearch]);

  const handleExportExcel = () => {
    if (!userRow || filteredTransactions.length === 0) {
      showWarning(isMarathi ? 'एक्सपोर्टसाठी नोंदी नाहीत' : 'No transactions to export');
      return;
    }
    const rows = filteredTransactions.map((tx) => ({
      User: userRow.user,
      Date: tx.date || '',
      Year: getColumnYear(tx, 'year'),
      Payment_Year: getColumnYear(tx, 'payment_year'),
      Invoice_No: normalizeInvoice(tx.invoice_no),
      Transaction_Ref: normalizeInvoice(tx.transaction_ref),
      Event: tx.eventBucket || 'Other',
      Type: tx.type || '',
      Category: tx.category || '',
      Flat_No: tx.flat_no || '',
      Mode: tx.mode || '',
      Status: tx.status || '',
      Amount: Number(tx.amount) || 0,
      Running_Cash_Balance: tx.runningCashBalance ?? '',
      Description: tx.description || '',
    }));
    const safeName = String(userRow.user || 'user')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-');
    const ok = exportRowsToExcelCsv(rows, `custody-${safeName}-passbook`);
    if (ok) showSuccess(isMarathi ? 'Excel/CSV डाउनलोड झाले' : 'Excel/CSV Exported');
  };

  if (!userRow) return null;

  const eventCards = CUSTODY_EVENT_BUCKETS.map((b) => ({
    ...b,
    data: userRow.eventBuckets?.[b.key] || { cashIn: 0, cashOut: 0, net: 0, count: 0 },
  }));

  return (
    <div className="space-y-3 text-xs">
      {/* Sticky Sub-view Header */}
      <div className="sticky top-0 z-20 bg-slate-900 text-white rounded-2xl px-3.5 py-3 flex items-center justify-between gap-2 shadow">
        <div className="flex items-center gap-2.5 min-w-0">
          <button
            type="button"
            onClick={onBack}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-white/15 hover:bg-white/25 text-white font-extrabold shrink-0 cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>{isMarathi ? 'मागे' : 'Back'}</span>
          </button>
          <div className="min-w-0">
            <h3 className="text-sm font-extrabold truncate">{userRow.user}</h3>
            <p className="text-[10px] sm:text-[11px] text-slate-300 truncate tabular-nums">
              Open: {fmtAmt(userRow.openingCash)} • Cash in Hand: {fmtAmt(userRow.cashInHand)} •
              Paid: {fmtNum(userRow.paidCount)}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={handleExportExcel}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Excel</span>
          </button>
          <button
            type="button"
            onClick={() => onPrintUserPdf?.(userRow)}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-white/15 hover:bg-white/25 text-white font-bold cursor-pointer"
          >
            <Printer className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">PDF</span>
          </button>
        </div>
      </div>

      {/* View Switcher (Transactions | Event Cash | Category Cash) */}
      <div className="bg-white rounded-2xl border border-slate-200 p-2.5 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 overflow-x-auto">
          {[
            { key: 'TX', label: isMarathi ? 'पासबुक नोंदी' : 'Passbook Tx', icon: ListFilter },
            { key: 'EVENT', label: isMarathi ? 'इव्हेंट Cash' : 'Event Cash', icon: Layers },
            { key: 'CATEGORY', label: isMarathi ? 'कॅटेगरी Cash' : 'Category Cash', icon: Layers },
          ].map((tab) => {
            const Icon = tab.icon;
            return (
              <button
                key={tab.key}
                type="button"
                onClick={() => setViewMode(tab.key)}
                className={`inline-flex items-center gap-1 px-3 py-1.5 rounded-xl font-extrabold whitespace-nowrap cursor-pointer ${
                  viewMode === tab.key
                    ? 'bg-indigo-600 text-white'
                    : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>

        {userRow.cashBlOffset > 0 && (
          <div className="text-[11px] font-bold text-violet-900 bg-violet-50 border border-violet-200 px-2.5 py-1 rounded-xl tabular-nums">
            Cash BL Offset: -{fmtAmt(userRow.cashBlOffset)}
          </div>
        )}
      </div>

      {/* Event-wise Cash Breakdown View */}
      {viewMode === 'EVENT' && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
          {eventCards.map((ev) => (
            <div
              key={ev.key}
              className="bg-white rounded-2xl border border-slate-200 p-3 space-y-1.5 tabular-nums"
            >
              <div className="flex items-center justify-between">
                <span className="font-extrabold text-slate-900">
                  {isMarathi ? ev.mr : ev.en}
                </span>
                <span
                  className={`font-black ${
                    ev.data.net >= 0 ? 'text-emerald-700' : 'text-rose-700'
                  }`}
                >
                  Net: {fmtAmt(ev.data.net)}
                </span>
              </div>
              <div className="grid grid-cols-3 gap-1 text-[11px] text-slate-600">
                <div>In: <strong className="text-emerald-700">{fmtAmt(ev.data.cashIn)}</strong></div>
                <div>Out: <strong className="text-rose-700">{fmtAmt(ev.data.cashOut)}</strong></div>
                <div>Tx: <strong>{fmtNum(ev.data.count)}</strong></div>
              </div>
              <button
                type="button"
                onClick={() => {
                  setEventChip(ev.key);
                  setViewMode('TX');
                }}
                className="text-[11px] font-extrabold text-indigo-700 hover:underline cursor-pointer"
              >
                {isMarathi ? 'नोंदी पहा →' : 'View entries →'}
              </button>
            </div>
          ))}
        </div>
      )}

      {/* Category-wise Cash Breakdown View */}
      {viewMode === 'CATEGORY' && (
        <div className="bg-white rounded-2xl border border-slate-200 overflow-x-auto">
          <table className="w-full text-left border-collapse tabular-nums">
            <thead className="bg-slate-50 text-slate-600 font-extrabold border-b border-slate-200">
              <tr>
                <th className="px-3 py-2">{isMarathi ? 'कॅटेगरी' : 'Category'}</th>
                <th className="px-3 py-2 text-right">Cash In</th>
                <th className="px-3 py-2 text-right">Cash Out</th>
                <th className="px-3 py-2 text-right">Net Cash</th>
                <th className="px-3 py-2 text-center">Tx</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {(userRow.categoryBucketList || []).length === 0 ? (
                <tr>
                  <td colSpan={5} className="p-4 text-center text-slate-400">
                    {isMarathi ? 'रोख कॅटेगरी नोंदी नाहीत.' : 'No cash category records.'}
                  </td>
                </tr>
              ) : (
                userRow.categoryBucketList.map((c) => (
                  <tr key={c.category}>
                    <td className="px-3 py-2 font-bold text-slate-900">{c.category}</td>
                    <td className="px-3 py-2 text-right text-emerald-700 font-semibold">
                      {fmtAmt(c.cashIn)}
                    </td>
                    <td className="px-3 py-2 text-right text-rose-700 font-semibold">
                      {fmtAmt(c.cashOut)}
                    </td>
                    <td
                      className={`px-3 py-2 text-right font-black ${
                        c.net >= 0 ? 'text-slate-900' : 'text-rose-700'
                      }`}
                    >
                      {fmtAmt(c.net)}
                    </td>
                    <td className="px-3 py-2 text-center text-slate-500">{fmtNum(c.count)}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      )}

      {/* Passbook Transactions View */}
      {viewMode === 'TX' && (
        <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
          <div className="px-3 py-2.5 bg-slate-50 border-b border-slate-200 space-y-2">
            {/* Event Chips */}
            <div className="flex items-center gap-1 overflow-x-auto pb-0.5">
              <button
                type="button"
                onClick={() => setEventChip('ALL')}
                className={`px-2.5 py-1 rounded-xl font-extrabold whitespace-nowrap cursor-pointer ${
                  eventChip === 'ALL'
                    ? 'bg-slate-900 text-white'
                    : 'bg-white border border-slate-200 text-slate-700'
                }`}
              >
                {isMarathi ? 'सर्व इव्हेंट' : 'All Events'}
              </button>
              {CUSTODY_EVENT_BUCKETS.map((ev) => (
                <button
                  key={ev.key}
                  type="button"
                  onClick={() => setEventChip(ev.key)}
                  className={`px-2.5 py-1 rounded-xl font-bold whitespace-nowrap cursor-pointer ${
                    eventChip === ev.key
                      ? 'bg-amber-600 text-white'
                      : 'bg-white border border-slate-200 text-slate-700'
                  }`}
                >
                  {isMarathi ? ev.mr : ev.en}
                </button>
              ))}
            </div>

            {/* Mode + Type + Search */}
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-1">
                {[
                  { key: 'ALL', label: isMarathi ? 'सर्व' : 'All' },
                  { key: 'CASH', label: 'Cash' },
                  { key: 'ONLINE', label: 'Online' },
                ].map((m) => (
                  <button
                    key={m.key}
                    type="button"
                    onClick={() => setModeTab(m.key)}
                    className={`px-2 py-1 rounded-xl font-extrabold cursor-pointer ${
                      modeTab === m.key
                        ? 'bg-indigo-600 text-white'
                        : 'bg-white border border-slate-200 text-slate-700'
                    }`}
                  >
                    {m.label}
                  </button>
                ))}

                {[
                  { key: 'ALL', label: isMarathi ? 'सर्व प्रकार' : 'All Types' },
                  { key: 'Income', label: 'Income' },
                  { key: 'Expense', label: 'Expense' },
                  { key: 'Transfer', label: 'Transfer' },
                ].map((tc) => (
                  <button
                    key={tc.key}
                    type="button"
                    onClick={() => setTypeChip(tc.key)}
                    className={`px-2 py-1 rounded-xl font-bold cursor-pointer ${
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

              <div className="relative flex-1 sm:flex-initial min-w-[180px]">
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
          </div>

          {/* Mobile Cards */}
          <div className="md:hidden divide-y divide-slate-100">
            {filteredTransactions.length === 0 ? (
              <div className="p-4 text-center text-slate-400">
                {isMarathi ? 'या फिल्टरमध्ये नोंदी नाहीत.' : 'No transactions in this filter.'}
              </div>
            ) : (
              filteredTransactions.map((tx, idx) => {
                const txIsTransfer = isTransferRow(tx);
                const isIncome = tx?.type === 'Income';
                return (
                  <div
                    key={tx.id || `${tx.date}-${idx}`}
                    className="p-3 space-y-1 tabular-nums"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-bold text-slate-900">
                        {tx.category || '-'}
                        {tx.flat_no ? ` • Flat ${fmtNum(tx.flat_no)}` : ''}
                      </span>
                      <span
                        className={`font-black ${
                          txIsTransfer
                            ? 'text-sky-700'
                            : isIncome
                            ? 'text-emerald-700'
                            : 'text-rose-700'
                        }`}
                      >
                        {txIsTransfer ? '⇄' : isIncome ? '+' : '-'} {fmtAmt(tx.amount)}
                      </span>
                    </div>
                    <div className="flex flex-wrap items-center justify-between gap-1 text-[10px] text-slate-500">
                      <span>
                        {tx.date || '-'} • {tx.eventBucket || 'Other'} • {tx.mode || '-'}
                        {txIsTransfer ? ` (${getTransferBadge(tx.mode)})` : ''}
                      </span>
                      <span className="font-bold text-slate-800">
                        Bal: {tx.runningCashBalance == null ? '-' : fmtAmt(tx.runningCashBalance)}
                      </span>
                    </div>
                  </div>
                );
              })
            )}
          </div>

          {/* Desktop Table */}
          <div className="hidden md:block overflow-x-auto p-2.5">
            <table className="w-full text-left border-collapse text-[11px] tabular-nums">
              <thead className="bg-slate-50 text-slate-600 font-extrabold border-b border-slate-200">
                <tr>
                  <th className="py-2 px-2">Date</th>
                  <th className="py-2 px-2 text-center">Yr / Pay</th>
                  <th className="py-2 px-2">INV / Ref</th>
                  <th className="py-2 px-2">Event</th>
                  <th className="py-2 px-2">Type</th>
                  <th className="py-2 px-2">Category / Flat</th>
                  <th className="py-2 px-2">Mode</th>
                  <th className="py-2 px-2">Status</th>
                  <th className="py-2 px-2 text-right">Amount</th>
                  <th className="py-2 px-2 text-right">Cash Bal</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredTransactions.length === 0 ? (
                  <tr>
                    <td colSpan={10} className="p-4 text-center text-slate-400">
                      {isMarathi ? 'या फिल्टरमध्ये नोंदी नाहीत.' : 'No transactions in this filter.'}
                    </td>
                  </tr>
                ) : (
                  filteredTransactions.map((tx, idx) => {
                    const txIsTransfer = isTransferRow(tx);
                    const isIncome = tx?.type === 'Income';
                    const refStr = normalizeInvoice(tx?.transaction_ref);
                    const invStr = normalizeInvoice(tx?.invoice_no);
                    const yrStr = getColumnYear(tx, 'year');
                    const payStr = getColumnYear(tx, 'payment_year');

                    return (
                      <tr key={tx.id || `${tx.date}-${idx}`}>
                        <td className="py-1.5 px-2 whitespace-nowrap">{tx.date || '-'}</td>
                        <td className="py-1.5 px-2 whitespace-nowrap text-center text-slate-600">
                          {yrStr || '-'} / {payStr || '-'}
                        </td>
                        <td className="py-1.5 px-2 whitespace-nowrap font-mono font-bold text-slate-700">
                          {invStr || '-'}
                          {refStr ? ` • ${refStr}` : ''}
                        </td>
                        <td className="py-1.5 px-2 whitespace-nowrap">
                          <span className="px-1.5 py-0.5 rounded bg-amber-50 text-amber-900 font-bold text-[10px]">
                            {tx.eventBucket || 'Other'}
                          </span>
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
                        <td className="py-1.5 px-2">
                          {tx.mode || '-'}
                          {txIsTransfer ? ` (${getTransferBadge(tx.mode)})` : ''}
                        </td>
                        <td className="py-1.5 px-2">{tx.status || '-'}</td>
                        <td
                          className={`py-1.5 px-2 text-right font-extrabold ${
                            txIsTransfer
                              ? 'text-sky-700'
                              : isIncome
                              ? 'text-emerald-700'
                              : 'text-rose-700'
                          }`}
                        >
                          {txIsTransfer ? '⇄' : isIncome ? '+' : '-'} {fmtAmt(tx.amount)}
                        </td>
                        <td className="py-1.5 px-2 text-right font-black text-slate-900">
                          {tx.runningCashBalance == null ? '-' : fmtAmt(tx.runningCashBalance)}
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
