// src/components/accounts/AccountEntryFdMaturity.jsx
import React from 'react';
import { Landmark } from 'lucide-react';

export default function AccountEntryFdMaturity({
  enabled,
  onToggle,
  fdCreditAmount,
  onCreditChange,
  fdPrincipalAmount,
  onPrincipalChange,
  fdBankAccount,
  onBankChange,
  bankOptions = [],
  fdInterestNum = 0,
  fdPrincipalNum = 0,
  isMarathi = false,
}) {
  return (
    <>
      <div className="flex items-center justify-between gap-2 px-3 py-2 rounded-2xl border border-amber-200 bg-amber-50/70">
        <label className="inline-flex items-center gap-2 font-extrabold text-amber-950 cursor-pointer">
          <input
            type="checkbox"
            checked={enabled}
            onChange={(e) => onToggle(e.target.checked)}
            className="rounded border-amber-400 text-amber-600"
          />
          <Landmark className="w-3.5 h-3.5 text-amber-700" />
          <span>
            {isMarathi
              ? 'FD Maturity Preset (Credit → व्याज Income + मुद्दल I→B)'
              : 'FD Maturity Preset (Credit → Interest Income + Principal I→B)'}
          </span>
        </label>
      </div>

      {enabled && (
        <div className="p-3 rounded-2xl border border-amber-200 bg-amber-50/80 space-y-2.5">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
            <div>
              <label className="block font-bold text-amber-950 mb-1">
                {isMarathi ? 'पासबुक जमा (₹) *' : 'Passbook Credit (₹) *'}
              </label>
              <input
                type="number"
                step="any"
                value={fdCreditAmount}
                onChange={(e) => onCreditChange(e.target.value)}
                placeholder="644400"
                className="w-full px-2.5 py-1.5 rounded-xl border border-amber-300 bg-white font-black tabular-nums"
              />
            </div>

            <div>
              <label className="block font-bold text-amber-950 mb-1">
                {isMarathi ? 'मुद्दल (₹)' : 'Principal (₹)'}
              </label>
              <input
                type="number"
                step="any"
                value={fdPrincipalAmount}
                onChange={(e) => onPrincipalChange(e.target.value)}
                placeholder="300000"
                className="w-full px-2.5 py-1.5 rounded-xl border border-amber-300 bg-white font-black tabular-nums"
              />
            </div>

            <div>
              <label className="block font-bold text-amber-950 mb-1">
                {isMarathi ? 'जमा खाते (Bank)' : 'Deposited Bank'}
              </label>
              <select
                value={fdBankAccount}
                onChange={(e) => onBankChange(e.target.value)}
                className="w-full px-2.5 py-1.5 rounded-xl border border-amber-300 bg-white font-bold"
              >
                {bankOptions.map((bank) => (
                  <option key={bank.value} value={bank.value}>
                    {isMarathi ? bank.mr : bank.en}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="flex flex-wrap justify-between gap-2 px-3 py-2 rounded-xl bg-white border border-amber-200 font-bold tabular-nums">
            <span className="text-emerald-700">
              Interest (Income): ₹{fdInterestNum.toLocaleString('en-IN')}
            </span>
            <span className="text-sky-700">
              Principal (I→B): ₹{fdPrincipalNum.toLocaleString('en-IN')}
            </span>
          </div>
        </div>
      )}
    </>
  );
}
