// src/components/accounts/AccountsFilterBar.jsx
import React from 'react';
import { Search } from 'lucide-react';
import { toProperCase } from '../../utils/accountsHelpers';
import { toMarathiDigits } from '../../utils/formatters';

export default function AccountsFilterBar({
  search,
  flatFilter,
  categoryFilter,
  userFilter,
  modeBucket,
  typeFilter,
  statusFilter,
  yearFilter,
  paymentYearFilter,
  sortedFlats,
  allFilterCategories,
  availableUsers,
  availableYears,
  availablePaymentYears,
  isMarathi,
  onSearchChange,
  onFlatChange,
  onCategoryChange,
  onUserChange,
  onModeBucketChange,
  onTypeChange,
  onStatusChange,
  onYearChange,
  onPaymentYearChange,
}) {
  const fmtNum = (val) => (isMarathi ? toMarathiDigits(val) : val);

  return (
    <div className="bg-white rounded-xl sm:rounded-2xl border border-slate-200/90 p-2 grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-9 gap-1.5 sm:gap-2 text-xs">
      <div className="relative col-span-2 sm:col-span-3 lg:col-span-2">
        <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-2" />
        <input
          type="text"
          value={search}
          onChange={(e) => onSearchChange(e.target.value)}
          placeholder={
            isMarathi
              ? 'फ्लॅट १, UTR/Ref, कॅटेगरी, यूजर...'
              : 'Flat 1, UTR/Ref, category, user...'
          }
          className="w-full pl-8 pr-2.5 py-1 rounded-lg sm:rounded-xl border border-slate-200 bg-slate-50/70 focus:outline-none focus:ring-2 focus:ring-indigo-500"
        />
      </div>

      <select
        value={flatFilter}
        onChange={(e) => onFlatChange(e.target.value)}
        className="px-2 py-1 rounded-lg sm:rounded-xl border border-slate-200 bg-slate-50 font-bold text-slate-700 cursor-pointer"
      >
        <option value="ALL">{isMarathi ? 'सर्व फ्लॅट्स' : 'All Flats'}</option>
        {sortedFlats.map((rm) => (
          <option key={rm} value={rm}>
            {isMarathi ? `फ्लॅट ${fmtNum(rm)}` : `Flat ${rm}`}
          </option>
        ))}
      </select>

      <select
        value={categoryFilter}
        onChange={(e) => onCategoryChange(e.target.value)}
        className="px-2 py-1 rounded-lg sm:rounded-xl border border-slate-200 bg-slate-50 font-bold text-slate-700 cursor-pointer"
      >
        <option value="ALL">{isMarathi ? 'सर्व कॅटेगरी' : 'All Categories'}</option>
        {allFilterCategories.map((cat) => (
          <option key={cat} value={cat}>
            {toProperCase(cat)}
          </option>
        ))}
      </select>

      <select
        value={userFilter}
        onChange={(e) => onUserChange(e.target.value)}
        className="px-2 py-1 rounded-lg sm:rounded-xl border border-slate-200 bg-slate-50 font-bold text-slate-700 cursor-pointer"
      >
        <option value="ALL">{isMarathi ? 'सर्व यूजर' : 'All Users'}</option>
        {availableUsers.map((u) => (
          <option key={u.key} value={u.key}>
            {u.label}
          </option>
        ))}
        <option value="UNASSIGNED">{isMarathi ? 'नोंद नसलेले' : 'Unassigned'}</option>
      </select>

      <select
        value={modeBucket}
        onChange={(e) => onModeBucketChange(e.target.value)}
        className="px-2 py-1 rounded-lg sm:rounded-xl border border-slate-200 bg-slate-50 font-bold text-slate-700 cursor-pointer"
      >
        <option value="ALL">{isMarathi ? 'Cash / Online' : 'Cash & Online'}</option>
        <option value="CASH">Cash</option>
        <option value="ONLINE">Online</option>
      </select>

      <select
        value={typeFilter}
        onChange={(e) => onTypeChange(e.target.value)}
        className="px-2 py-1 rounded-lg sm:rounded-xl border border-slate-200 bg-slate-50 font-bold text-slate-700 cursor-pointer"
      >
        <option value="ALL">{isMarathi ? 'प्रकार' : 'Type'}</option>
        <option value="Income">Income</option>
        <option value="Expense">Expense</option>
        <option value="Transfer">Transfer</option>
      </select>

      <select
        value={statusFilter}
        onChange={(e) => onStatusChange(e.target.value)}
        className="px-2 py-1 rounded-lg sm:rounded-xl border border-slate-200 bg-slate-50 font-bold text-slate-700 cursor-pointer"
      >
        <option value="ALL">{isMarathi ? 'स्टेटस' : 'Status'}</option>
        <option value="Requested">Requested</option>
        <option value="Pending">Pending</option>
        <option value="Paid">Paid</option>
      </select>

      <div className="flex gap-1.5 col-span-2 sm:col-span-3 lg:col-span-1">
        <select
          value={yearFilter}
          onChange={(e) => onYearChange(e.target.value)}
          title={isMarathi ? 'एंट्री/बिल वर्ष (year)' : 'Entry / Bill Year (year)'}
          className="flex-1 px-1.5 py-1 rounded-lg sm:rounded-xl border border-slate-200 bg-slate-50 font-bold text-slate-700 cursor-pointer"
        >
          <option value="ALL">{isMarathi ? 'वर्ष (सर्व)' : 'Yr: All'}</option>
          {availableYears.map((yr) => (
            <option key={yr} value={yr}>
              {isMarathi ? `वर्ष ${fmtNum(yr)}` : `Yr ${yr}`}
            </option>
          ))}
        </select>

        <select
          value={paymentYearFilter}
          onChange={(e) => onPaymentYearChange(e.target.value)}
          title={isMarathi ? 'पेमेंट वर्ष (payment_year)' : 'Payment Year (payment_year)'}
          className="flex-1 px-1.5 py-1 rounded-lg sm:rounded-xl border border-slate-200 bg-slate-50 font-bold text-slate-700 cursor-pointer"
        >
          <option value="ALL">{isMarathi ? 'पेमेंट (सर्व)' : 'Pay: All'}</option>
          {availablePaymentYears.map((yr) => (
            <option key={yr} value={yr}>
              {isMarathi ? `पे ${fmtNum(yr)}` : `Pay ${yr}`}
            </option>
          ))}
        </select>
      </div>
    </div>
  );
}
