// src/components/rent/RentSummaryCards.jsx
import React from 'react';

export default function RentSummaryCards({
  metrics,
  chipFilter,
  onToggleChip,
  isMarathi,
  fmtAmt,
  fmtNum,
}) {
  return (
    <div className="flex sm:grid sm:grid-cols-5 gap-2 overflow-x-auto no-scrollbar snap-x snap-mandatory pb-0.5 sm:pb-0">
      <button
        type="button"
        onClick={() => onToggleChip('ACTIVE')}
        className={`min-w-[132px] sm:min-w-0 snap-start shrink-0 sm:shrink text-left rounded-xl bg-indigo-50/80 border-t-4 border-indigo-600 px-2.5 py-1.5 cursor-pointer transition ${
          chipFilter === 'ACTIVE' ? 'ring-2 ring-indigo-500' : 'hover:bg-indigo-100/60'
        }`}
      >
        <div className="text-[9px] font-extrabold text-slate-500 uppercase truncate">
          {isMarathi ? 'चालू करार' : 'Active Leases'}
        </div>
        <div className="flex items-baseline gap-1 mt-0.5">
          <span className="text-base sm:text-lg font-black text-slate-900 tabular-nums leading-none">
            {fmtNum(metrics.activeCount)}
          </span>
          <span className="text-[9px] text-slate-500">
            ({fmtNum(metrics.uniqueActiveFlats)} flats)
          </span>
        </div>
        <div className="text-[9px] font-bold text-indigo-700 mt-0.5 truncate">
          ● {isMarathi ? 'फिल्टर लावा' : 'Click to filter'}
        </div>
      </button>

      <button
        type="button"
        onClick={() => onToggleChip('EXPIRING')}
        className={`min-w-[132px] sm:min-w-0 snap-start shrink-0 sm:shrink text-left rounded-xl bg-orange-50/80 border-t-4 border-orange-500 px-2.5 py-1.5 cursor-pointer transition ${
          chipFilter === 'EXPIRING' ? 'ring-2 ring-orange-500' : 'hover:bg-orange-100/60'
        }`}
      >
        <div className="text-[9px] font-extrabold text-slate-500 uppercase truncate">
          {isMarathi ? 'लवकरच संपणारे' : 'Expiring Soon'}
        </div>
        <div className="flex items-baseline gap-1 mt-0.5">
          <span className="text-base sm:text-lg font-black text-rose-600 tabular-nums leading-none">
            {fmtNum(metrics.expiringCount)}
          </span>
          <span className="text-[9px] text-slate-500">
            / {fmtNum(metrics.expiredCount)} exp
          </span>
        </div>
        <div className="text-[9px] font-bold text-orange-700 mt-0.5 truncate">
          {isMarathi ? 'नूतनीकरण' : 'Renewal'}
        </div>
      </button>

      <button
        type="button"
        onClick={() => onToggleChip('MISSING')}
        className={`min-w-[132px] sm:min-w-0 snap-start shrink-0 sm:shrink text-left rounded-xl bg-purple-50/80 border-t-4 border-purple-600 px-2.5 py-1.5 cursor-pointer transition ${
          chipFilter === 'MISSING' ? 'ring-2 ring-purple-500' : 'hover:bg-purple-100/60'
        }`}
      >
        <div className="text-[9px] font-extrabold text-slate-500 uppercase truncate">
          {isMarathi ? 'माहिती अपूर्ण' : 'Missing Info'}
        </div>
        <div className="flex items-baseline gap-1 mt-0.5">
          <span className="text-base sm:text-lg font-black text-purple-700 tabular-nums leading-none">
            {fmtNum(metrics.missingCount)}
          </span>
          <span className="text-[9px] text-slate-500">Rows</span>
        </div>
        <div className="text-[9px] font-bold text-purple-700 mt-0.5 truncate">
          {isMarathi ? 'अपूर्ण प्रोफाइल' : 'Incomplete'}
        </div>
      </button>

      <button
        type="button"
        onClick={() => onToggleChip('PAID')}
        className={`min-w-[138px] sm:min-w-0 snap-start shrink-0 sm:shrink text-left rounded-xl bg-emerald-50/80 border-t-4 border-emerald-600 px-2.5 py-1.5 cursor-pointer transition ${
          chipFilter === 'PAID' ? 'ring-2 ring-emerald-500' : 'hover:bg-emerald-100/60'
        }`}
      >
        <div className="text-[9px] font-extrabold text-slate-500 uppercase truncate">
          {isMarathi ? 'NOC जमा' : 'NOC Paid'}
        </div>
        <div className="flex items-baseline gap-1 mt-0.5">
          <span className="text-base sm:text-lg font-black text-emerald-700 tabular-nums leading-none">
            {fmtNum(metrics.paidCount)}
          </span>
          <span className="text-[9px] text-slate-500">Rows</span>
        </div>
        <div className="text-[9px] font-extrabold text-emerald-800 mt-0.5 tabular-nums truncate">
          {fmtAmt(metrics.collectedAmt)}
        </div>
      </button>

      <button
        type="button"
        onClick={() => onToggleChip('UNPAID')}
        className={`min-w-[138px] sm:min-w-0 snap-start shrink-0 sm:shrink text-left rounded-xl bg-rose-50/80 border-t-4 border-rose-600 px-2.5 py-1.5 cursor-pointer transition ${
          chipFilter === 'UNPAID' ? 'ring-2 ring-rose-500' : 'hover:bg-rose-100/60'
        }`}
      >
        <div className="text-[9px] font-extrabold text-slate-500 uppercase truncate">
          {isMarathi ? 'NOC थकीत' : 'NOC Pending'}
        </div>
        <div className="flex items-baseline gap-1 mt-0.5">
          <span className="text-base sm:text-lg font-black text-rose-600 tabular-nums leading-none">
            {fmtNum(metrics.unpaidCount)}
          </span>
          <span className="text-[9px] text-slate-500">Rows</span>
        </div>
        <div className="text-[9px] font-extrabold text-rose-700 mt-0.5 tabular-nums truncate">
          {fmtAmt(metrics.pendingAmt)}
        </div>
      </button>
    </div>
  );
}
