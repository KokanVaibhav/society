// src/pages/admin/ReportsPage.jsx
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  BarChart3,
  CalendarRange,
  WalletCards,
  Landmark,
  PiggyBank,
  Building2,
  FileCheck2,
  RefreshCw,
  Download,
  Printer,
} from 'lucide-react';
import { supabase } from '../../config/supabaseClient';
import { useAuth } from '../../context/AuthContext';
import { useLanguage } from '../../context/LanguageContext';
import { showError } from '../../utils/alert';
import YearSummaryReport from '../../components/reports/YearSummaryReport';
import UserCashCustodyReport from '../../components/reports/UserCashCustodyReport';
import BankReconciliationReport from '../../components/reports/BankReconciliationReport';
import InvestmentsReport from '../../components/reports/InvestmentsReport';
import FlatDuesMatrixReport from '../../components/reports/FlatDuesMatrixReport';
import RentComplianceReport from '../../components/reports/RentComplianceReport';

const REPORT_TABS = [
  {
    key: 'YEAR_SUMMARY',
    mr: 'Year Summary',
    en: 'Year Summary',
    subMr: 'जमा, खर्च, रोख/ऑनलाइन विभागणी व निव्वळ शिल्लक',
    subEn: 'Income, expense, cash/online split & net balance by year',
    icon: CalendarRange,
  },
  {
    key: 'USER_CUSTODY',
    mr: 'User Custody',
    en: 'User Custody',
    subMr: 'कोणाकडे किती रोख रक्कम शिल्लक आहे व कोणी किती खर्च केला',
    subEn: 'Track collected cash, self-paid expenses & remaining cash in hand',
    icon: WalletCards,
  },
  {
    key: 'BANK_RECO',
    mr: 'Bank Reco',
    en: 'Bank Reco',
    subMr: 'बँक स्टेटमेंट Excel/CSV अपलोड करा, बँकनिहाय Tally व Online match तपासा',
    subEn: 'Upload bank statement Excel/CSV, inspect bank-wise tally & auto-match entries',
    icon: Landmark,
  },
  {
    key: 'INVESTMENTS',
    mr: 'Investments',
    en: 'Investments',
    subMr: 'Active वरती, Closed तळाशी व Accounts/Cashbook शी पडताळणी',
    subEn: 'Active investments first, Closed at bottom, cross-checked with ledger',
    icon: PiggyBank,
  },
  {
    key: 'FLAT_DUES',
    mr: 'Flat Dues',
    en: 'Flat Dues',
    subMr: 'प्रत्येक फ्लॅटचा Cash, Online, Requested व Pending थकबाकी अहवाल',
    subEn: 'Per-flat breakdown of paid cash/online, requested & pending dues',
    icon: Building2,
  },
  {
    key: 'RENT_COMPLIANCE',
    mr: 'Rent & NOC',
    en: 'Rent Compliance',
    subMr: 'मुदत संपणारे करार, अपूर्ण कागदपत्रे व थकीत NOC',
    subEn: 'Track expiring leases, missing agreements/police verification & pending NOC',
    icon: FileCheck2,
  },
];

const REPORT_TAB_STORAGE_KEY = 'reports_active_tab_v1';
const VALID_TAB_KEYS = new Set(REPORT_TABS.map((t) => t.key));
const DATA_START_YEAR = 2012;
const FETCH_BATCH_SIZE = 1000;
const MAX_FETCH_ROWS = 50000;

function getCurrentYearStr() {
  return String(new Date().getFullYear());
}

function readStoredReportTab() {
  try {
    const saved = window.sessionStorage.getItem(REPORT_TAB_STORAGE_KEY);
    return saved && VALID_TAB_KEYS.has(saved) ? saved : 'YEAR_SUMMARY';
  } catch {
    return 'YEAR_SUMMARY';
  }
}

function normalizeKey(val = '') {
  return String(val || '').trim().toLowerCase();
}

async function fetchAllChunked({
  table,
  select = '*',
  orderBy,
  tieBreaker = 'id',
  ascending = false,
  filterFn,
}) {
  const allRows = [];
  let from = 0;

  while (from < MAX_FETCH_ROWS) {
    const to = from + FETCH_BATCH_SIZE - 1;
    let query = supabase.from(table).select(select);

    if (typeof filterFn === 'function') {
      query = filterFn(query);
    }

    if (orderBy) {
      query = query.order(orderBy, { ascending });
    }
    if (tieBreaker && tieBreaker !== orderBy) {
      query = query.order(tieBreaker, { ascending });
    }

    const { data, error } = await query.range(from, to);
    if (error) return { data: null, error };

    const chunk = Array.isArray(data) ? data : [];
    allRows.push(...chunk);

    if (chunk.length < FETCH_BATCH_SIZE) break;
    from += FETCH_BATCH_SIZE;
  }

  return { data: allRows, error: null };
}

async function fetchAllSocietyAccounts() {
  return fetchAllChunked({
    table: 'society_accounts',
    select: '*',
    orderBy: 'date',
    tieBreaker: 'id',
    ascending: false,
    filterFn: (q) => q.or('status.is.null,status.neq.Deleted'),
  });
}

async function fetchAllRoomLeases() {
  return fetchAllChunked({
    table: 'room_leases',
    select: '*',
    orderBy: 'start_date',
    tieBreaker: 'id',
    ascending: false,
  });
}

async function fetchAllInvestments() {
  return fetchAllChunked({
    table: 'investments',
    select: '*',
    orderBy: 'start_date',
    tieBreaker: 'id',
    ascending: false,
  });
}

async function fetchAllOpeningBalances() {
  return fetchAllChunked({
    table: 'opening_balances',
    select: '*',
    orderBy: 'fiscal_year',
    tieBreaker: 'id',
    ascending: false,
  });
}

export default function ReportsPage() {
  const { user, profile, activeRole, activeFlat, viewAllFlats, flats } = useAuth();
  const { isMarathi } = useLanguage();

  const actorName = profile?.full_name || user?.email || activeRole || 'Admin';
  const reportContainerRef = useRef(null);

  const [activeTab, setActiveTab] = useState(readStoredReportTab);
  // Default: ALL entry years so arrears collected in current payment year are not hidden
  const [yearFilter, setYearFilter] = useState('ALL');
  // Default: current payment year (e.g. 2026)
  const [paymentYearFilter, setPaymentYearFilter] = useState(getCurrentYearStr);
  const [statusFilter, setStatusFilter] = useState('ALL');

  const [records, setRecords] = useState([]);
  const [leases, setLeases] = useState([]);
  const [investments, setInvestments] = useState([]);
  const [openingRows, setOpeningRows] = useState([]);
  const [profilesByEmail, setProfilesByEmail] = useState({});
  const [profilesById, setProfilesById] = useState({});
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    try {
      window.sessionStorage.setItem(REPORT_TAB_STORAGE_KEY, activeTab);
    } catch {
      // ignore storage errors in restricted contexts
    }
  }, [activeTab]);

  const currentTabMeta = useMemo(
    () => REPORT_TABS.find((t) => t.key === activeTab) || REPORT_TABS[0],
    [activeTab]
  );

  const allowedFlats = useMemo(() => {
    const set = new Set();
    (Array.isArray(flats) ? flats : []).forEach((f) => {
      const fn = String(f?.flat_no || '').trim();
      if (fn) set.add(fn);
    });
    if (activeFlat) set.add(String(activeFlat).trim());
    return Array.from(set);
  }, [flats, activeFlat]);

  const loadReportsData = useCallback(async () => {
    setLoading(true);
    const [accRes, leaseRes, invRes, openingRes, profileRes] = await Promise.all([
      fetchAllSocietyAccounts(),
      fetchAllRoomLeases(),
      fetchAllInvestments(),
      fetchAllOpeningBalances(),
      supabase.from('user_profiles').select('id, email, full_name'),
    ]);
    setLoading(false);

    if (accRes.error) {
      showError(
        isMarathi ? 'हिशोब डेटा लोड झाला नाही' : 'Failed to load accounts data',
        accRes.error.message
      );
    } else {
      setRecords(Array.isArray(accRes.data) ? accRes.data : []);
    }

    setLeases(leaseRes.error || !Array.isArray(leaseRes.data) ? [] : leaseRes.data);
    setInvestments(invRes.error || !Array.isArray(invRes.data) ? [] : invRes.data);
    setOpeningRows(openingRes.error || !Array.isArray(openingRes.data) ? [] : openingRes.data);

    if (!profileRes.error && Array.isArray(profileRes.data)) {
      const byEmail = {};
      const byId = {};
      profileRes.data.forEach((p) => {
        const fullName = String(p?.full_name || '').trim();
        if (!fullName) return;
        if (p?.email) byEmail[normalizeKey(p.email)] = fullName;
        if (p?.id) byId[String(p.id)] = fullName;
      });
      setProfilesByEmail(byEmail);
      setProfilesById(byId);
    }
  }, [isMarathi]);

  useEffect(() => {
    loadReportsData();
  }, [loadReportsData]);

  const buildYearList = useCallback(
    (field) => {
      const currentYr = new Date().getFullYear();
      let minYr = DATA_START_YEAR;
      const yrs = new Set();

      for (let y = DATA_START_YEAR; y <= currentYr; y += 1) {
        yrs.add(String(y));
      }

      records.forEach((r) => {
        const val = Number(r?.[field]);
        if (val >= 2000 && val <= currentYr + 1) {
          yrs.add(String(val));
          if (val < minYr) minYr = val;
        }
      });

      for (let y = minYr; y <= currentYr; y += 1) {
        yrs.add(String(y));
      }

      return Array.from(yrs).sort((a, b) => Number(b) - Number(a));
    },
    [records]
  );

  const availableYears = useMemo(() => buildYearList('year'), [buildYearList]);
  const availablePaymentYears = useMemo(() => buildYearList('payment_year'), [buildYearList]);

  const triggerActiveReportAction = (labelText) => {
    const host = reportContainerRef.current;
    if (!host) return;
    const buttons = Array.from(host.querySelectorAll('button'));
    const match = buttons.find((btn) =>
      String(btn.textContent || '').trim().toLowerCase().includes(labelText.toLowerCase())
    );
    match?.click();
  };

  const hideDuplicateReportHeader = activeTab !== 'BANK_RECO';

  return (
    <div className="space-y-2 text-xs">
      {/* Merged Compact Header + Filters + Active Report Title + Excel/PDF */}
      <div className="bg-white rounded-xl sm:rounded-2xl border border-slate-200 px-3 py-2 sm:px-3.5 sm:py-2.5 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <div className="w-7 h-7 rounded-lg bg-indigo-50 text-indigo-700 flex items-center justify-center shrink-0">
            <BarChart3 className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-1.5 flex-wrap">
              <h1 className="text-sm font-extrabold text-slate-900">
                {isMarathi ? 'Reports' : 'Reports'}
              </h1>
              <span className="text-slate-300">•</span>
              <span className="text-xs font-bold text-indigo-700 truncate">
                {isMarathi ? currentTabMeta.mr : currentTabMeta.en}
              </span>
            </div>
            <p className="hidden sm:block text-[11px] text-slate-500 truncate">
              {isMarathi ? currentTabMeta.subMr : currentTabMeta.subEn}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1.5 flex-wrap">
          <select
            value={yearFilter}
            onChange={(e) => setYearFilter(e.target.value)}
            title={isMarathi ? 'एंट्री वर्ष (year)' : 'Entry Year (year)'}
            className="px-2 py-1 rounded-lg border border-slate-200 bg-slate-50 font-bold text-slate-800 text-[11px] cursor-pointer"
          >
            <option value="ALL">{isMarathi ? 'वर्ष (सर्व)' : 'Yr: All'}</option>
            {availableYears.map((yr) => (
              <option key={yr} value={yr}>
                {isMarathi ? `वर्ष ${yr}` : `Yr ${yr}`}
              </option>
            ))}
          </select>

          <select
            value={paymentYearFilter}
            onChange={(e) => setPaymentYearFilter(e.target.value)}
            title={isMarathi ? 'पेमेंट वर्ष (payment_year)' : 'Payment Year (payment_year)'}
            className="px-2 py-1 rounded-lg border border-slate-200 bg-slate-50 font-bold text-slate-800 text-[11px] cursor-pointer"
          >
            <option value="ALL">{isMarathi ? 'पेमेंट (सर्व)' : 'Pay: All'}</option>
            {availablePaymentYears.map((yr) => (
              <option key={yr} value={yr}>
                {isMarathi ? `पे ${yr}` : `Pay ${yr}`}
              </option>
            ))}
          </select>

          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="px-2 py-1 rounded-lg border border-slate-200 bg-slate-50 font-bold text-slate-800 text-[11px] cursor-pointer"
          >
            <option value="ALL">{isMarathi ? 'सर्व स्थिती' : 'All Status'}</option>
            <option value="Paid">Paid</option>
            <option value="Requested">Requested</option>
            <option value="Pending">Pending</option>
          </select>

          <button
            type="button"
            onClick={() => triggerActiveReportAction('Excel')}
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-extrabold cursor-pointer"
            title="Export Excel/CSV"
          >
            <Download className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Excel</span>
          </button>
          <button
            type="button"
            onClick={() => triggerActiveReportAction('PDF')}
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-900 hover:bg-slate-800 text-white font-extrabold cursor-pointer"
            title="Print / Save PDF"
          >
            <Printer className="w-3.5 h-3.5" />
            <span>PDF</span>
          </button>
          <button
            type="button"
            onClick={loadReportsData}
            className="p-1.5 rounded-lg border border-slate-200 text-slate-700 hover:bg-slate-50 cursor-pointer"
            title={isMarathi ? 'रिफ्रेश' : 'Refresh'}
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </div>

      {/* Report Tabs */}
      <div className="flex gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
        {REPORT_TABS.map((tab) => {
          const Icon = tab.icon;
          const active = activeTab === tab.key;
          return (
            <button
              key={tab.key}
              type="button"
              onClick={() => setActiveTab(tab.key)}
              className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl font-extrabold whitespace-nowrap transition cursor-pointer ${
                active
                  ? 'bg-indigo-600 text-white shadow-2xs'
                  : 'bg-white text-slate-700 border border-slate-200 hover:bg-slate-50'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              <span>{isMarathi ? tab.mr : tab.en}</span>
            </button>
          );
        })}
      </div>

      {/* Active Report Body */}
      <div
        ref={reportContainerRef}
        className={`reports-body [&>div>.grid>div]:py-2 [&>div>.grid>div]:px-3 ${
          hideDuplicateReportHeader ? '[&>div>div:first-child]:hidden' : ''
        }`}
      >
        {activeTab === 'YEAR_SUMMARY' && (
          <YearSummaryReport
            records={records}
            openingRows={openingRows}
            yearFilter={yearFilter}
            paymentYearFilter={paymentYearFilter}
            statusFilter={statusFilter}
            isMarathi={isMarathi}
            actorName={actorName}
            profilesByEmail={profilesByEmail}
            profilesById={profilesById}
          />
        )}

        {activeTab === 'USER_CUSTODY' && (
          <UserCashCustodyReport
            records={records}
            openingRows={openingRows}
            yearFilter={yearFilter}
            paymentYearFilter={paymentYearFilter}
            statusFilter={statusFilter}
            isMarathi={isMarathi}
            actorName={actorName}
            profilesByEmail={profilesByEmail}
            profilesById={profilesById}
          />
        )}

        {activeTab === 'BANK_RECO' && (
          <BankReconciliationReport
            records={records}
            openingRows={openingRows}
            openingBalances={openingRows}
            yearFilter={yearFilter}
            paymentYearFilter={paymentYearFilter}
            statusFilter={statusFilter}
            isMarathi={isMarathi}
            actorName={actorName}
            profilesByEmail={profilesByEmail}
            profilesById={profilesById}
          />
        )}

        {activeTab === 'INVESTMENTS' && (
          <InvestmentsReport
            investments={investments}
            records={records}
            openingRows={openingRows}
            isMarathi={isMarathi}
            actorName={actorName}
          />
        )}

        {activeTab === 'FLAT_DUES' && (
          <FlatDuesMatrixReport
            records={records}
            yearFilter={yearFilter}
            paymentYearFilter={paymentYearFilter}
            statusFilter={statusFilter}
            allowedFlats={allowedFlats}
            viewAllFlats={viewAllFlats}
            activeFlat={activeFlat}
            isMarathi={isMarathi}
            actorName={actorName}
          />
        )}

        {activeTab === 'RENT_COMPLIANCE' && (
          <RentComplianceReport
            leases={leases}
            yearFilter={yearFilter}
            paymentYearFilter={paymentYearFilter}
            isMarathi={isMarathi}
            actorName={actorName}
          />
        )}
      </div>
    </div>
  );
}

