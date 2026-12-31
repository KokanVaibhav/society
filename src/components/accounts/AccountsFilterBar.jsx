// src/components/accounts/AccountsFilterBar.jsx
import React from 'react';
import { Search, RotateCcw } from 'lucide-react';
import { ACCOUNT_ENDPOINT_OPTIONS, toProperCase } from '../../utils/accounts/accountsHelpers';
import { toMarathiDigits } from '../../utils/formatters';

export default function AccountsFilterBar({
  search,
  flatFilter,
  categoryFilter,
  userFilter,
  accountFilter = 'ALL',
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
  onAccountChange,
  onModeBucketChange,
  onTypeChange,
  onStatusChange,
  onYearChange,
  onPaymentYearChange,
  onResetFilters,
}) {
  const fmtNum = (val) => (isMarathi ? toMarathiDigits(val) : val);

  const hasActiveFilter =
    Boolean(search.trim()) ||
    flatFilter !== 'ALL' ||
    categoryFilter !== 'ALL' ||
    userFilter !== 'ALL' ||
    accountFilter !== 'ALL' ||
    modeBucket !== 'ALL' ||
    typeFilter !== 'ALL' ||
    statusFilter !== 'ALL' ||
    paymentYearFilter !== 'ALL';

  const selectClass =
    'shrink-0 px-2 py-1 rounded-lg sm:rounded-xl border border-slate-200 bg-slate-50 font-bold text-slate-700 text-[11px] sm:text-xs cursor-pointer focus:outline-none focus:ring-2 focus:ring-indigo-500';

  return (
    <div className="bg-white rounded-xl sm:rounded-2xl border border-slate-200/90 p-1.5 sm:p-2 space-y-1.5 text-xs">
      {/* Row 1: Search bar + Reset */}
      <div className="flex items-center gap-1.5">
        <div className="relative flex-1 min-w-0">
          <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-2" />
          <input
            type="text"
            value={search}
            onChange={(e) => onSearchChange(e.target.value)}
            placeholder={
              isMarathi
                ? 'फ्लॅट १, UTR/Ref, कॅटेगरी, यूजर शोधा...'
                : 'Search Flat 1, UTR/Ref, category, user...'
            }
            className="w-full pl-8 pr-2.5 py-1 rounded-lg sm:rounded-xl border border-slate-200 bg-slate-50/70 text-[11px] sm:text-xs focus:outline-none focus:ring-2 focus:ring-indigo-500"
          />
        </div>
        {hasActiveFilter && onResetFilters && (
          <button
            type="button"
            onClick={onResetFilters}
            className="inline-flex items-center gap-1 px-2 py-1 rounded-lg sm:rounded-xl border border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100 text-[11px] font-bold shrink-0 cursor-pointer"
            title={isMarathi ? 'फिल्टर रीसेट' : 'Reset filters'}
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">{isMarathi ? 'रीसेट' : 'Reset'}</span>
          </button>
        )}
      </div>

      {/* Row 2: All filters in one single horizontal line */}
      <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5 sm:pb-0">
        <select
          value={flatFilter}
          onChange={(e) => onFlatChange(e.target.value)}
          title={isMarathi ? 'फ्लॅट' : 'Flat'}
          className={selectClass}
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
          title={isMarathi ? 'कॅटेगरी' : 'Category'}
          className={selectClass}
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
          title={isMarathi ? 'यूजर' : 'User'}
          className={selectClass}
        >
          <option value="ALL">{isMarathi ? 'सर्व यूजर' : 'All Users'}</option>
          {availableUsers.map((u) => (
            <option key={u.key} value={u.key}>
              {u.label}
            </option>
          ))}
          <option value="UNASSIGNED">{isMarathi ? 'नोंद नसलेले' : 'Unassigned'}</option>
        </select>

        {onAccountChange && (
          <select
            value={accountFilter}
            onChange={(e) => onAccountChange(e.target.value)}
            title={isMarathi ? 'खाते / बँक' : 'Account / Bank'}
            className={selectClass}
          >
            <option value="ALL">{isMarathi ? 'सर्व खाती' : 'All Accounts'}</option>
            {ACCOUNT_ENDPOINT_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {isMarathi ? opt.mr : opt.en}
              </option>
            ))}
          </select>
        )}

        <select
          value={modeBucket}
          onChange={(e) => onModeBucketChange(e.target.value)}
          title={isMarathi ? 'पेमेंट मोड' : 'Mode'}
          className={selectClass}
        >
          <option value="ALL">{isMarathi ? 'Cash / Online' : 'Cash & Online'}</option>
          <option value="CASH">Cash</option>
          <option value="ONLINE">Online</option>
        </select>

        <select
          value={typeFilter}
          onChange={(e) => onTypeChange(e.target.value)}
          title={isMarathi ? 'प्रकार' : 'Type'}
          className={selectClass}
        >
          <option value="ALL">{isMarathi ? 'प्रकार' : 'Type'}</option>
          <option value="Income">Income</option>
          <option value="Expense">Expense</option>
          <option value="Transfer">Transfer</option>
        </select>

        <select
          value={statusFilter}
          onChange={(e) => onStatusChange(e.target.value)}
          title={isMarathi ? 'स्टेटस' : 'Status'}
          className={selectClass}
        >
          <option value="ALL">{isMarathi ? 'स्टेटस' : 'Status'}</option>
          <option value="Requested">Requested</option>
          <option value="Pending">Pending</option>
          <option value="Paid">Paid</option>
        </select>

        <select
          value={yearFilter}
          onChange={(e) => onYearChange(e.target.value)}
          title={isMarathi ? 'एंट्री/बिल वर्ष (year)' : 'Entry / Bill Year (year)'}
          className={selectClass}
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
          className={selectClass}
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
