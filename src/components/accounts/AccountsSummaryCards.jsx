// src/components/accounts/AccountsSummaryCards.jsx
import React from 'react';
import { formatINR } from '../../utils/formatters';

export default function AccountsSummaryCards({
  summary,
  typeFilter,
  statusFilter,
  isMarathi,
  onToggleType,
  onCyclePendingStatus,
}) {
  const fmtAmt = (val) => formatINR(val, { marathiDigits: isMarathi });

  const isPendingActive = statusFilter === 'Pending' || statusFilter === 'Requested';

  return (
    <div className="flex sm:grid sm:grid-cols-3 gap-2 overflow-x-auto no-scrollbar snap-x snap-mandatory pb-0.5 sm:pb-0">
      <button
        type="button"
        onClick={() => onToggleType('Income')}
        className={`snap-start shrink-0 sm:shrink w-[162px] sm:w-auto text-left px-2.5 py-1.5 sm:px-3 sm:py-2 rounded-xl sm:rounded-2xl border transition cursor-pointer ${
          typeFilter === 'Income'
            ? 'bg-emerald-50 border-emerald-400 ring-1 ring-emerald-300'
            : 'bg-white border-slate-200 hover:border-emerald-300'
        }`}
      >
        <div className="flex items-center justify-between gap-1.5">
          <span className="text-[11px] sm:text-xs font-extrabold text-emerald-700 truncate">
            {isMarathi ? 'जमा' : 'Income'}
          </span>
          <span className="text-xs sm:text-sm font-black text-slate-900 tabular-nums whitespace-nowrap">
            {fmtAmt(summary.incomeTotal)}
          </span>
        </div>
        <div className="text-[9px] sm:text-[10px] font-semibold text-slate-500 tabular-nums mt-0.5 truncate">
          C: {fmtAmt(summary.incomeCash)} | O: {fmtAmt(summary.incomeOnline)}
        </div>
      </button>

      <button
        type="button"
        onClick={() => onToggleType('Expense')}
        className={`snap-start shrink-0 sm:shrink w-[162px] sm:w-auto text-left px-2.5 py-1.5 sm:px-3 sm:py-2 rounded-xl sm:rounded-2xl border transition cursor-pointer ${
          typeFilter === 'Expense'
            ? 'bg-rose-50 border-rose-400 ring-1 ring-rose-300'
            : 'bg-white border-slate-200 hover:border-rose-300'
        }`}
      >
        <div className="flex items-center justify-between gap-1.5">
          <span className="text-[11px] sm:text-xs font-extrabold text-rose-700 truncate">
            {isMarathi ? 'खर्च' : 'Expenses'}
          </span>
          <span className="text-xs sm:text-sm font-black text-slate-900 tabular-nums whitespace-nowrap">
            {fmtAmt(summary.expenseTotal)}
          </span>
        </div>
        <div className="text-[9px] sm:text-[10px] font-semibold text-slate-500 tabular-nums mt-0.5 truncate">
          C: {fmtAmt(summary.expenseCash)} | O: {fmtAmt(summary.expenseOnline)}
        </div>
      </button>

      <button
        type="button"
        onClick={onCyclePendingStatus}
        className={`snap-start shrink-0 sm:shrink w-[162px] sm:w-auto text-left px-2.5 py-1.5 sm:px-3 sm:py-2 rounded-xl sm:rounded-2xl border transition cursor-pointer ${
          isPendingActive
            ? 'bg-amber-50 border-amber-400 ring-1 ring-amber-300'
            : 'bg-white border-slate-200 hover:border-amber-300'
        }`}
      >
        <div className="flex items-center justify-between gap-1.5">
          <span className="text-[11px] sm:text-xs font-extrabold text-amber-800 truncate">
            {isMarathi ? 'बाकी' : 'Pending'}
          </span>
          <span className="text-xs sm:text-sm font-black text-slate-900 tabular-nums whitespace-nowrap">
            {fmtAmt(summary.pendingTotal)}
          </span>
        </div>
        <div className="text-[9px] sm:text-[10px] font-semibold text-slate-500 tabular-nums mt-0.5 truncate">
          C: {fmtAmt(summary.pendingCash)} | O: {fmtAmt(summary.pendingOnline)}
        </div>
      </button>
    </div>
  );
}
