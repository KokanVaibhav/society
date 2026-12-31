// src/components/accounts/AdvancesTabPanel.jsx
import React, { useMemo, useState } from 'react';
import {
  Landmark,
  Wallet,
  RotateCcw,
  Receipt,
  Filter,
  ChevronDown,
  ChevronRight,
  UserCheck,
} from 'lucide-react';
import { formatINR, toMarathiDigits } from '../../utils/formatters';
import { formatAdvanceShortCode } from '../../utils/accounts/accountEntryFormHelpers';

// [SECTION: HELPERS & CONSTANTS START]
function normalizeBucketFilter(val) {
  return String(val || 'ALL').toUpperCase();
}
// [SECTION: HELPERS & CONSTANTS END]

export default function AdvancesTabPanel({
  advanceLedger,
  entries = [],
  isMarathi = false,
  isAdminScoped = false,
  actorId = null,
  onFilterByAdvanceId,
  onFilterByUserId,
}) {
  // [SECTION: STATE START]
  const [bucketFilter, setBucketFilter] = useState('ALL'); // ALL | CASH | BANK
  const [onlyOpen, setOnlyOpen] = useState(true);
  const [expandedAdvId, setExpandedAdvId] = useState(null);
  // [SECTION: STATE END]

  // [SECTION: DERIVED DATA START]
  const ledger = advanceLedger || {
    advances: [],
    holders: [],
    givers: [],
    totals: {
      cashIssued: 0,
      cashUsed: 0,
      cashReturned: 0,
      cashBalance: 0,
      bankIssued: 0,
      bankUsed: 0,
      bankReturned: 0,
      bankBalance: 0,
      totalIssued: 0,
      totalUsed: 0,
      totalReturned: 0,
      totalBalance: 0,
    },
  };

  const linkedRowsByParent = useMemo(() => {
    const map = new Map();
    (Array.isArray(entries) ? entries : []).forEach((r) => {
      if (!r || r.status === 'Deleted') return;
      const pid = String(r.parent_advance_id || '').trim();
      if (!pid) return;
      if (!map.has(pid)) map.set(pid, []);
      map.get(pid).push(r);
    });
    return map;
  }, [entries]);

  const filteredHolders = useMemo(() => {
    const list = Array.isArray(ledger.holders) ? ledger.holders : [];
    const activeBucket = normalizeBucketFilter(bucketFilter);
    return list
      .filter((h) => {
        if (!isAdminScoped && actorId && String(h.userId) !== String(actorId)) {
          return false;
        }
        const bal =
          activeBucket === 'CASH'
            ? h.cash?.balance || 0
            : activeBucket === 'BANK'
            ? h.bank?.balance || 0
            : h.totalBalance || 0;
        if (onlyOpen && Math.abs(bal) === 0) return false;
        return true;
      })
      .sort((a, b) => Math.abs(b.totalBalance || 0) - Math.abs(a.totalBalance || 0));
  }, [ledger.holders, bucketFilter, onlyOpen, isAdminScoped, actorId]);

  const filteredAdvances = useMemo(() => {
    const list = Array.isArray(ledger.advances) ? ledger.advances : [];
    const activeBucket = normalizeBucketFilter(bucketFilter);
    return list
      .filter((adv) => {
        if (!isAdminScoped && actorId && String(adv.holderId) !== String(actorId)) {
          return false;
        }
        if (activeBucket === 'CASH' && !adv.isCash) return false;
        if (activeBucket === 'BANK' && adv.isCash) return false;
        if (onlyOpen && Math.abs(adv.balance || 0) === 0) return false;
        return true;
      })
      .sort((a, b) => String(b.date || '').localeCompare(String(a.date || '')));
  }, [ledger.advances, bucketFilter, onlyOpen, isAdminScoped, actorId]);
  // [SECTION: DERIVED DATA END]

  const fmtNum = (val) => (isMarathi ? toMarathiDigits(val) : val);
  const fmtAmt = (val) => formatINR(Number(val) || 0, { marathiDigits: isMarathi });
  const t = ledger.totals || {};

  return (
    <div className="space-y-2.5 text-xs tabular-nums">
      {/* [SECTION: SUMMARY CARDS (CASH + BANK/UPI) START] */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
        <div className="rounded-xl sm:rounded-2xl border border-amber-200 bg-amber-50/80 p-3 space-y-1">
          <div className="flex items-center justify-between text-amber-900 font-extrabold">
            <span className="inline-flex items-center gap-1.5">
              <Wallet className="w-4 h-4 text-amber-700" />
              {isMarathi ? 'Cash Advance Balance' : 'Cash Advance Balance'}
            </span>
            <span className="text-[10px] px-1.5 py-0.5 rounded-full bg-white border border-amber-200">
              CASH
            </span>
          </div>
          <div className="text-base font-black text-amber-950">{fmtAmt(t.cashBalance)}</div>
          <div className="text-[11px] text-amber-800/90 flex flex-wrap gap-x-2">
            <span>{isMarathi ? 'दिला:' : 'Issued:'} {fmtAmt(t.cashIssued)}</span>
            <span>• {isMarathi ? 'वापरला:' : 'Used:'} {fmtAmt(t.cashUsed)}</span>
            <span>• {isMarathi ? 'परत:' : 'Ret:'} {fmtAmt(t.cashReturned)}</span>
          </div>
        </div>

        <div className="rounded-xl sm:rounded-2xl border border-sky-200 bg-sky-50/80 p-3 space-y-1">
          <div className="flex items-center justify-between text-sky-900 font-extrabold">
            <span className="inline-flex items-center gap-1.5">
              <Landmark className="w-4 h-4 text-sky-700" />
              {isMarathi ? 'Bank/UPI Advance Balance' : 'Bank/UPI Advance Balance'}
            </span>
            <span className="text-[10px] px-1.5 py-0.5 rounded-full bg-white border border-sky-200">
              BANK/UPI
            </span>
          </div>
          <div className="text-base font-black text-sky-950">{fmtAmt(t.bankBalance)}</div>
          <div className="text-[11px] text-sky-800/90 flex flex-wrap gap-x-2">
            <span>{isMarathi ? 'दिला:' : 'Issued:'} {fmtAmt(t.bankIssued)}</span>
            <span>• {isMarathi ? 'वापरला:' : 'Used:'} {fmtAmt(t.bankUsed)}</span>
            <span>• {isMarathi ? 'परत:' : 'Ret:'} {fmtAmt(t.bankReturned)}</span>
          </div>
        </div>

        <div className="rounded-xl sm:rounded-2xl border border-indigo-200 bg-indigo-50/80 p-3 space-y-1">
          <div className="flex items-center justify-between text-indigo-900 font-extrabold">
            <span className="inline-flex items-center gap-1.5">
              <UserCheck className="w-4 h-4 text-indigo-700" />
              {isMarathi ? 'एकूण Open Advance' : 'Total Open Advance'}
            </span>
            <span className="text-[10px] px-1.5 py-0.5 rounded-full bg-white border border-indigo-200">
              {fmtNum(filteredAdvances.length)}
            </span>
          </div>
          <div className="text-base font-black text-indigo-950">{fmtAmt(t.totalBalance)}</div>
          <div className="text-[11px] text-indigo-800/90 flex flex-wrap gap-x-2">
            <span>{isMarathi ? 'एकूण दिला:' : 'Issued:'} {fmtAmt(t.totalIssued)}</span>
            <span>• {isMarathi ? 'परत:' : 'Ret:'} {fmtAmt(t.totalReturned)}</span>
          </div>
        </div>
      </div>
      {/* [SECTION: SUMMARY CARDS (CASH + BANK/UPI) END] */}

      {/* [SECTION: FILTER BAR START] */}
      <div className="bg-white rounded-xl sm:rounded-2xl border border-slate-200 px-3 py-2 flex flex-wrap items-center justify-between gap-2">
        <div className="inline-flex items-center gap-1.5">
          <Filter className="w-3.5 h-3.5 text-slate-500" />
          {[
            { key: 'ALL', label: isMarathi ? 'सर्व (Cash+Bank)' : 'All (Cash+Bank)' },
            { key: 'CASH', label: 'Cash' },
            { key: 'BANK', label: 'Bank/UPI' },
          ].map((btn) => (
            <button
              key={btn.key}
              type="button"
              onClick={() => setBucketFilter(btn.key)}
              className={`px-2.5 py-1 rounded-lg text-[11px] font-extrabold cursor-pointer border ${
                bucketFilter === btn.key
                  ? 'bg-indigo-600 text-white border-indigo-600'
                  : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
              }`}
            >
              {btn.label}
            </button>
          ))}
        </div>

        <label className="inline-flex items-center gap-1.5 font-bold text-slate-700 cursor-pointer">
          <input
            type="checkbox"
            checked={onlyOpen}
            onChange={(e) => setOnlyOpen(e.target.checked)}
            className="rounded border-slate-300 text-indigo-600"
          />
          <span>{isMarathi ? 'फक्त शिल्लक (Open) असलेले' : 'Open balances only'}</span>
        </label>
      </div>
      {/* [SECTION: FILTER BAR END] */}

      {/* [SECTION: MEMBER-WISE TABLE START] */}
      <div className="bg-white rounded-xl sm:rounded-2xl border border-slate-200 overflow-hidden">
        <div className="px-3.5 py-2 border-b border-slate-100 font-extrabold text-slate-900 flex items-center justify-between">
          <span>
            {isMarathi
              ? 'सभासदनिहाय Advance हिशोब (Cash व Bank/UPI)'
              : 'Member-wise Advance Ledger (Cash & Bank/UPI)'}
          </span>
          <span className="text-[11px] text-slate-500 font-semibold">
            {fmtNum(filteredHolders.length)} {isMarathi ? 'सभासद' : 'members'}
          </span>
        </div>

        {filteredHolders.length === 0 ? (
          <div className="p-4 text-center text-slate-500 font-semibold">
            {isMarathi ? 'कोणताही Advance डेटा नाही.' : 'No advance records found.'}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-[11px]">
              <thead>
                <tr className="bg-slate-50 text-slate-600 border-b border-slate-200">
                  <th className="py-2 px-3 font-extrabold">{isMarathi ? 'सभासद' : 'Member'}</th>
                  <th className="py-2 px-2.5 font-extrabold text-right">
                    {isMarathi ? 'Cash Bal' : 'Cash Bal'}
                  </th>
                  <th className="py-2 px-2.5 font-extrabold text-right">
                    {isMarathi ? 'Bank Bal' : 'Bank Bal'}
                  </th>
                  <th className="py-2 px-2.5 font-extrabold text-right">
                    {isMarathi ? 'वापरला' : 'Used'}
                  </th>
                  <th className="py-2 px-2.5 font-extrabold text-right">
                    {isMarathi ? 'परत' : 'Returned'}
                  </th>
                  <th className="py-2 px-3 font-extrabold text-right">
                    {isMarathi ? 'एकूण बाकी' : 'Total Bal'}
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredHolders.map((h) => (
                  <tr key={h.userId} className="hover:bg-slate-50/80">
                    <td className="py-2 px-3 font-bold text-slate-900">
                      <button
                        type="button"
                        onClick={() => onFilterByUserId?.(h.userId)}
                        className="text-indigo-700 hover:underline font-extrabold cursor-pointer text-left"
                      >
                        {h.name}
                      </button>
                      <span className="ml-1.5 text-[10px] text-slate-500">
                        ({fmtNum(h.advanceCount)})
                      </span>
                    </td>
                    <td className="py-2 px-2.5 text-right font-bold text-amber-800">
                      {fmtAmt(h.cash?.balance)}
                    </td>
                    <td className="py-2 px-2.5 text-right font-bold text-sky-800">
                      {fmtAmt(h.bank?.balance)}
                    </td>
                    <td className="py-2 px-2.5 text-right text-rose-700 font-semibold">
                      {fmtAmt(h.totalUsed)}
                    </td>
                    <td className="py-2 px-2.5 text-right text-emerald-700 font-semibold">
                      {fmtAmt(h.totalReturned)}
                    </td>
                    <td className="py-2 px-3 text-right font-black text-slate-950">
                      {fmtAmt(h.totalBalance)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
      {/* [SECTION: MEMBER-WISE TABLE END] */}

      {/* [SECTION: ADVANCE-WISE LINKED LIST START] */}
      <div className="bg-white rounded-xl sm:rounded-2xl border border-slate-200 overflow-hidden">
        <div className="px-3.5 py-2 border-b border-slate-100 font-extrabold text-slate-900">
          {isMarathi
            ? 'Advance ID निहाय तपशील (Expenses & Returns)'
            : 'Advance-wise Breakdown (Expenses & Returns)'}
        </div>

        {filteredAdvances.length === 0 ? (
          <div className="p-4 text-center text-slate-500 font-semibold">
            {isMarathi ? 'कोणतेही Advance ID नाहीत.' : 'No advance items found.'}
          </div>
        ) : (
          <div className="divide-y divide-slate-100">
            {filteredAdvances.map((adv) => {
              const isOpen = expandedAdvId === adv.id;
              const linked = linkedRowsByParent.get(String(adv.id)) || [];
              return (
                <div key={adv.id} className="p-2.5 sm:px-3.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <button
                      type="button"
                      onClick={() => setExpandedAdvId(isOpen ? null : adv.id)}
                      className="inline-flex items-center gap-1.5 text-left font-extrabold text-slate-900 cursor-pointer"
                    >
                      {isOpen ? (
                        <ChevronDown className="w-3.5 h-3.5 text-slate-500" />
                      ) : (
                        <ChevronRight className="w-3.5 h-3.5 text-slate-500" />
                      )}
                      <span className="px-1.5 py-0.5 rounded bg-indigo-50 text-indigo-700 text-[10px]">
                        {formatAdvanceShortCode(adv.id)}
                      </span>
                      <span>{adv.holderName}</span>
                      <span
                        className={`px-1.5 py-0.5 rounded-full text-[10px] font-bold ${
                          adv.isCash
                            ? 'bg-amber-100 text-amber-900'
                            : 'bg-sky-100 text-sky-900'
                        }`}
                      >
                        {adv.isCash ? 'CASH' : adv.fromAccount || 'BANK/UPI'}
                      </span>
                      <span className="text-[11px] text-slate-500 font-semibold">
                        {adv.date}
                      </span>
                    </button>

                    <div className="flex flex-wrap items-center gap-2.5 text-[11px]">
                      <span className="text-slate-600">
                        {isMarathi ? 'दिला:' : 'Issued:'} <b>{fmtAmt(adv.issued)}</b>
                      </span>
                      <span className="text-rose-700 inline-flex items-center gap-0.5">
                        <Receipt className="w-3 h-3" />
                        <b>{fmtAmt(adv.used)}</b>
                      </span>
                      <span className="text-emerald-700 inline-flex items-center gap-0.5">
                        <RotateCcw className="w-3 h-3" />
                        <b>{fmtAmt(adv.returned)}</b>
                      </span>
                      <span className="px-2 py-0.5 rounded-lg bg-slate-900 text-white font-black">
                        {isMarathi ? 'बाकी:' : 'Bal:'} {fmtAmt(adv.balance)}
                      </span>
                      {onFilterByAdvanceId && (
                        <button
                          type="button"
                          onClick={() => onFilterByAdvanceId(adv.id)}
                          className="px-2 py-0.5 rounded-lg border border-slate-200 hover:bg-slate-50 text-indigo-700 font-bold cursor-pointer"
                        >
                          {isMarathi ? 'नोंदी पाहा' : 'Entries'}
                        </button>
                      )}
                    </div>
                  </div>

                  {isOpen && (
                    <div className="mt-2 pl-5 space-y-1 text-[11px]">
                      {linked.length === 0 ? (
                        <div className="text-slate-500 italic">
                          {isMarathi
                            ? 'या Advance शी लिंक झालेले Expense/Return नाहीत.'
                            : 'No linked expenses or returns yet.'}
                        </div>
                      ) : (
                        linked.map((tx) => (
                          <div
                            key={tx.id}
                            className="flex flex-wrap items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg bg-slate-50 border border-slate-200/70"
                          >
                            <div className="flex items-center gap-2">
                              <span
                                className={`px-1.5 py-0.5 rounded text-[10px] font-extrabold ${
                                  tx.type === 'Expense'
                                    ? 'bg-rose-100 text-rose-800'
                                    : 'bg-emerald-100 text-emerald-800'
                                }`}
                              >
                                {tx.type}
                              </span>
                              <span className="font-bold text-slate-800">{tx.category}</span>
                              <span className="text-slate-500">{tx.date}</span>
                              <span className="text-slate-500">({tx.mode})</span>
                            </div>
                            <div className="flex items-center gap-2">
                              <span className="font-black text-slate-900">{fmtAmt(tx.amount)}</span>
                              <span className="text-[10px] px-1.5 py-0.5 rounded bg-white border border-slate-200 text-slate-600 font-bold">
                                {tx.status}
                              </span>
                            </div>
                          </div>
                        ))
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>
      {/* [SECTION: ADVANCE-WISE LINKED LIST END] */}
    </div>
  );
}
