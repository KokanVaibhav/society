// src/components/dues/PendingDuesSummaryStrip.jsx
import React from 'react';
import { FileCheck2, IndianRupee, ReceiptText, Sparkles } from 'lucide-react';
import { useLanguage } from '../../context/LanguageContext';
import { toMarathiDigits } from '../../utils/formatters';

export default function PendingDuesSummaryStrip({
  summary = {
    ALL: { count: 0, amount: 0 },
    NOC: { count: 0, amount: 0 },
    ANNUAL: { count: 0, amount: 0 },
    PUJECHI: { count: 0, amount: 0 },
    flatCount: 0,
  },
  activeFilter = 'ALL',
  onSelectFilter,
}) {
  const { isMarathi } = useLanguage();
  const fmtNum = (v) => (isMarathi ? toMarathiDigits(v) : String(v));
  const fmtAmt = (v) => `₹${fmtNum(Number(v || 0).toLocaleString('en-IN'))}`;

  const cards = [
    {
      key: 'ALL',
      label: isMarathi ? 'एकूण थकबाकी' : 'Total Pending',
      value: fmtAmt(summary.ALL?.amount),
      sub: isMarathi
        ? `${fmtNum(summary.flatCount || 0)} रूम • ${fmtNum(summary.ALL?.count || 0)} नोंदी`
        : `${fmtNum(summary.flatCount || 0)} Flats • ${fmtNum(summary.ALL?.count || 0)} Items`,
      icon: IndianRupee,
      tone: 'border-rose-200 bg-rose-50/80 text-rose-800',
    },
    {
      key: 'NOC',
      label: isMarathi ? 'NOC थकबाकी' : 'NOC Pending',
      value: fmtAmt(summary.NOC?.amount),
      sub: isMarathi
        ? `${fmtNum(summary.NOC?.count || 0)} नोंदी प्रलंबित`
        : `${fmtNum(summary.NOC?.count || 0)} Pending`,
      icon: FileCheck2,
      tone: 'border-indigo-200 bg-indigo-50/80 text-indigo-800',
    },
    {
      key: 'ANNUAL',
      label: isMarathi ? 'वार्षिक शुल्क (Annual)' : 'Annual Fees',
      value: fmtAmt(summary.ANNUAL?.amount),
      sub: isMarathi
        ? `${fmtNum(summary.ANNUAL?.count || 0)} नोंदी प्रलंबित`
        : `${fmtNum(summary.ANNUAL?.count || 0)} Pending`,
      icon: ReceiptText,
      tone: 'border-amber-200 bg-amber-50/80 text-amber-800',
    },
    {
      key: 'PUJECHI',
      label: isMarathi ? 'पूजेची वर्गणी' : 'Pujechi Fee',
      value: fmtAmt(summary.PUJECHI?.amount),
      sub: isMarathi
        ? `${fmtNum(summary.PUJECHI?.count || 0)} नोंदी प्रलंबित`
        : `${fmtNum(summary.PUJECHI?.count || 0)} Pending`,
      icon: Sparkles,
      tone: 'border-emerald-200 bg-emerald-50/80 text-emerald-800',
    },
  ];

  return (
    <div className="flex sm:grid sm:grid-cols-4 gap-2 overflow-x-auto no-scrollbar snap-x snap-mandatory pb-0.5 sm:pb-0">
      {cards.map((c) => {
        const Icon = c.icon;
        const isSelected = activeFilter === c.key;
        return (
          <button
            key={c.key}
            type="button"
            onClick={() => onSelectFilter?.(c.key)}
            className={`snap-start shrink-0 sm:shrink min-w-[148px] sm:min-w-0 text-left px-3 py-2 rounded-xl border transition cursor-pointer ${
              c.tone
            } ${isSelected ? 'ring-2 ring-slate-900/20' : ''}`}
          >
            <div className="flex items-center justify-between gap-1 text-[10px] font-extrabold">
              <span className="truncate">{c.label}</span>
              <Icon className="w-3.5 h-3.5 shrink-0 opacity-80" />
            </div>
            <div className="text-base font-black text-slate-900 tabular-nums mt-0.5">
              {c.value}
            </div>
            <div className="text-[10px] font-bold opacity-80 mt-0.5 truncate">
              {c.sub}
            </div>
          </button>
        );
      })}
    </div>
  );
}
