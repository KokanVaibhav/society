// src/components/cashbook/CashbookSummaryCards.jsx
import React from 'react';
import { Landmark, TrendingUp, Layers, UserCheck } from 'lucide-react';

export default function CashbookSummaryCards({
  ledger,
  openingConfig,
  investmentSummary,
  advanceSummary = null,
  isMarathi = false,
  fmtAmt,
  onOpenTransfers,
}) {
  // [SECTION: DERIVED TOTALS START]
  const openCash =
    ledger?.effectiveCashOpening ?? openingConfig?.openingCashBalance ?? 0;
  const openBank =
    ledger?.effectiveOnlineOpening ?? openingConfig?.openingOnlineBalance ?? 0;
  const liquidOpening =
    Number(ledger?.effectiveOpening ?? Number(openCash) + Number(openBank)) || 0;

  const cashClosing = Number(ledger?.cashClosingBalance ?? 0) || 0;
  const bankClosing = Number(ledger?.onlineClosingBalance ?? 0) || 0;

  const invOpening =
    Number(
      investmentSummary?.opening ??
        ledger?.openingInvestmentBalance ??
        openingConfig?.openingInvestmentBalance ??
        0
    ) || 0;
  const invClosing = Number(investmentSummary?.closing ?? 0) || 0;
  const invCount = Number(investmentSummary?.count ?? 0) || 0;

  const openAdvanceTotal = Number(advanceSummary?.totalBalance ?? 0) || 0;
  const openAdvanceCash = Number(advanceSummary?.cashBalance ?? 0) || 0;
  const openAdvanceBank = Number(advanceSummary?.bankBalance ?? 0) || 0;

  const grandTotal =
    Number(
      investmentSummary?.grandTotal ??
        cashClosing + bankClosing + openAdvanceTotal + invClosing
    ) || 0;

  const transferTotal = Number(ledger?.transferTotal ?? 0) || 0;
  const c2b = Number(ledger?.transferCashToBank ?? 0) || 0;
  const b2c = Number(ledger?.transferBankToCash ?? 0) || 0;
  const b2b = Number(ledger?.transferBankToBank ?? 0) || 0;
  const advOut = Number(ledger?.transferAdvanceOut ?? 0) || 0;
  // [SECTION: DERIVED TOTALS END]

  return (
    <div className="space-y-2">
      {/* [SECTION: ROW 1 — OPENING, IN, OUT, CLOSING, TRANSFERS START] */}
      <div className="flex sm:grid sm:grid-cols-2 lg:grid-cols-5 gap-2 overflow-x-auto no-scrollbar snap-x snap-mandatory pb-0.5 sm:pb-0">
        {/* Opening (Cash + Bank) */}
        <div className="snap-start shrink-0 sm:shrink min-w-[168px] sm:min-w-0 bg-white rounded-xl border border-amber-200 px-2.5 py-1.5 sm:px-3">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[10px] sm:text-[11px] font-extrabold text-amber-800 truncate">
              {isMarathi ? 'मागील शिल्लक (C+B)' : 'Opening (C+B)'}
            </span>
            <span className="text-xs sm:text-sm font-black text-slate-900 tabular-nums whitespace-nowrap">
              {fmtAmt(liquidOpening)}
            </span>
          </div>
          <div className="text-[9px] sm:text-[10px] font-semibold text-slate-500 tabular-nums mt-0.5 truncate">
            C:{fmtAmt(openCash)} | B:{fmtAmt(openBank)}
          </div>
        </div>

        {/* Income */}
        <div className="snap-start shrink-0 sm:shrink min-w-[148px] sm:min-w-0 bg-white rounded-xl border border-emerald-200 px-2.5 py-1.5 sm:px-3">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[10px] sm:text-[11px] font-extrabold text-emerald-700 truncate">
              {isMarathi ? 'जमा (In)' : 'Income (In)'}
            </span>
            <span className="text-xs sm:text-sm font-black text-slate-900 tabular-nums whitespace-nowrap">
              {fmtAmt(ledger?.totalIn ?? 0)}
            </span>
          </div>
          <div className="text-[9px] sm:text-[10px] font-semibold text-slate-500 tabular-nums mt-0.5 truncate">
            C:{fmtAmt(ledger?.cashIn ?? 0)} | B:{fmtAmt(ledger?.onlineIn ?? 0)}
          </div>
        </div>

        {/* Expense */}
        <div className="snap-start shrink-0 sm:shrink min-w-[148px] sm:min-w-0 bg-white rounded-xl border border-rose-200 px-2.5 py-1.5 sm:px-3">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[10px] sm:text-[11px] font-extrabold text-rose-700 truncate">
              {isMarathi ? 'खर्च (Out)' : 'Expense (Out)'}
            </span>
            <span className="text-xs sm:text-sm font-black text-slate-900 tabular-nums whitespace-nowrap">
              {fmtAmt(ledger?.totalOut ?? 0)}
            </span>
          </div>
          <div className="text-[9px] sm:text-[10px] font-semibold text-slate-500 tabular-nums mt-0.5 truncate">
            C:{fmtAmt(ledger?.cashOut ?? 0)} | B:{fmtAmt(ledger?.onlineOut ?? 0)}
          </div>
        </div>

        {/* Closing (Cash + Bank reconciliation) */}
        <div className="snap-start shrink-0 sm:shrink min-w-[148px] sm:min-w-0 bg-white rounded-xl border border-indigo-200 px-2.5 py-1.5 sm:px-3">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[10px] sm:text-[11px] font-extrabold text-indigo-700 truncate">
              {isMarathi ? 'शिल्लक (C+B)' : 'Closing (C+B)'}
            </span>
            <span className="text-xs sm:text-sm font-black text-slate-900 tabular-nums whitespace-nowrap">
              {fmtAmt(ledger?.closingBalance ?? 0)}
            </span>
          </div>
          <div className="text-[9px] sm:text-[10px] font-semibold text-slate-500 tabular-nums mt-0.5 truncate">
            C:{fmtAmt(cashClosing)} | B:{fmtAmt(bankClosing)}
          </div>
        </div>

        {/* Transfers (Clickable -> Detail Modal) */}
        <button
          type="button"
          onClick={onOpenTransfers}
          disabled={!onOpenTransfers}
          className="snap-start shrink-0 sm:shrink min-w-[184px] sm:min-w-0 text-left bg-sky-50/70 hover:bg-sky-50 rounded-xl border border-sky-200 px-2.5 py-1.5 sm:px-3 transition cursor-pointer disabled:cursor-default"
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-[10px] sm:text-[11px] font-extrabold text-sky-800 truncate">
              {isMarathi ? 'ट्रान्सफर' : 'Transfers'}
            </span>
            <span className="text-xs sm:text-sm font-black text-sky-900 tabular-nums whitespace-nowrap">
              {fmtAmt(transferTotal)}
            </span>
          </div>
          <div className="text-[9px] sm:text-[10px] font-semibold text-sky-700 tabular-nums mt-0.5 truncate">
            C→B:{fmtAmt(c2b)} | B→C:{fmtAmt(b2c)} | B→B:{fmtAmt(b2b)}
            {advOut > 0 ? ` | ADV:${fmtAmt(advOut)}` : ''}
          </div>
        </button>
      </div>
      {/* [SECTION: ROW 1 — OPENING, IN, OUT, CLOSING, TRANSFERS END] */}

      {/* [SECTION: ROW 2 — INVESTMENT & OPEN ADVANCE START] */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
        <div className="bg-white rounded-xl border border-purple-200 px-3 py-1.5 flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 min-w-0">
            <Landmark className="w-3.5 h-3.5 text-purple-600 shrink-0" />
            <span className="text-[10px] sm:text-[11px] font-extrabold text-purple-900 truncate">
              {isMarathi ? 'गुंतवणूक आरंभ (Opening)' : 'Investment Opening'}
            </span>
          </div>
          <span className="text-xs sm:text-sm font-black text-purple-950 tabular-nums whitespace-nowrap">
            {fmtAmt(invOpening)}
          </span>
        </div>

        <div className="bg-purple-50/70 rounded-xl border border-purple-200 px-3 py-1.5 flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 min-w-0">
            <TrendingUp className="w-3.5 h-3.5 text-purple-700 shrink-0" />
            <span className="text-[10px] sm:text-[11px] font-extrabold text-purple-900 truncate">
              {isMarathi ? 'गुंतवणूक अंतिम (Active)' : 'Investment Closing (Active)'}
              {invCount > 0 ? ` • ${invCount}` : ''}
            </span>
          </div>
          <span className="text-xs sm:text-sm font-black text-purple-950 tabular-nums whitespace-nowrap">
            {fmtAmt(invClosing)}
          </span>
        </div>

        <div className="bg-sky-50/70 rounded-xl border border-sky-200 px-3 py-1.5 flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 min-w-0">
            <UserCheck className="w-3.5 h-3.5 text-sky-700 shrink-0" />
            <div className="min-w-0">
              <div className="text-[10px] sm:text-[11px] font-extrabold text-sky-900 truncate">
                {isMarathi ? 'Open Advance (बाकी)' : 'Open Advances'}
              </div>
              <div className="text-[9px] text-sky-700 tabular-nums truncate">
                C:{fmtAmt(openAdvanceCash)} | B:{fmtAmt(openAdvanceBank)}
              </div>
            </div>
          </div>
          <span className="text-xs sm:text-sm font-black text-sky-950 tabular-nums whitespace-nowrap">
            {fmtAmt(openAdvanceTotal)}
          </span>
        </div>
      </div>
      {/* [SECTION: ROW 2 — INVESTMENT & OPEN ADVANCE END] */}

      {/* [SECTION: ROW 3 — COMBINED TOTAL BREAKDOWN START] */}
      <div className="bg-slate-900 text-white rounded-xl px-3 py-2 flex flex-wrap items-center justify-between gap-2 text-[10px] sm:text-xs">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 tabular-nums">
          <span className="inline-flex items-center gap-1 font-extrabold text-amber-300">
            <Layers className="w-3.5 h-3.5" />
            {isMarathi ? 'एकूण शिल्लक तपशील:' : 'Total Breakdown:'}
          </span>
          <span className="text-slate-200">
            {isMarathi ? 'रोख (Cash in Hand):' : 'Cash in Hand:'}{' '}
            <strong className="text-white">{fmtAmt(cashClosing)}</strong>
          </span>
          <span className="text-slate-200">
            {isMarathi ? 'बँक (Cash in Bank):' : 'Cash in Bank:'}{' '}
            <strong className="text-white">{fmtAmt(bankClosing)}</strong>
          </span>
          {openAdvanceTotal !== 0 && (
            <span className="text-slate-200">
              {isMarathi ? 'Advances:' : 'Advances:'}{' '}
              <strong className="text-sky-200">{fmtAmt(openAdvanceTotal)}</strong>
            </span>
          )}
          <span className="text-slate-200">
            {isMarathi ? 'गुंतवणूक (Closing):' : 'Closing Inv:'}{' '}
            <strong className="text-purple-200">{fmtAmt(invClosing)}</strong>
          </span>
        </div>
        <div className="tabular-nums font-black text-xs sm:text-sm text-emerald-300">
          {isMarathi ? 'एकूण:' : 'Total:'} {fmtAmt(grandTotal)}
        </div>
      </div>
      {/* [SECTION: ROW 3 — COMBINED TOTAL BREAKDOWN END] */}
    </div>
  );
}
