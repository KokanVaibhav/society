// src/pages/admin/RentAndNocPage.jsx
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Download,
  KeyRound,
  Plus,
  Printer,
  Search,
} from 'lucide-react';
import { supabase } from '../../config/supabaseClient';
import { useAuth } from '../../context/AuthContext';
import { useLanguage } from '../../context/LanguageContext';
import { analyzeRentRecord } from '../../utils/rentHelpers';
import { exportRowsToExcelCsv } from '../../utils/reportExportUtils';
import { printRentNocReport } from '../../utils/pdfPrintUtils';
import RentEntryModal from '../../components/rent/RentEntryModal';
import RentSummaryCards from '../../components/rent/RentSummaryCards';
import RentRecordCard from '../../components/rent/RentRecordCard';
import AgreementPreviewModal from '../../components/rent/AgreementPreviewModal';
import {
  buildWhatsAppUrl,
  formatINR,
  formatShortDate,
  toMarathiDigits,
} from '../../utils/formatters';
import { showError, showSuccess, showWarning } from '../../utils/alert';

const CHIP_FILTERS = [
  { key: 'ALL', mr: 'सर्व', en: 'All' },
  { key: 'ACTIVE', mr: 'Active (चालू)', en: 'Active' },
  { key: 'PAID', mr: 'Paid', en: 'Paid' },
  { key: 'UNPAID', mr: 'Pending / Unpaid', en: 'Pending / Unpaid' },
  { key: 'EXPIRING', mr: '⏳ संपणारे', en: '⏳ Expiring' },
  { key: 'EXPIRED', mr: 'मुदत संपलेले', en: 'Expired' },
  { key: 'MISSING', mr: 'माहिती अपूर्ण', en: 'Missing Info' },
];

const PAGE_SIZE_OPTIONS = [10, 15, 20, 25];
const FETCH_BATCH_SIZE = 1000;
const MAX_FETCH_ROWS = 50000;

function normalizeToken(v = '') {
  return String(v || '').trim().toLowerCase();
}

// Extract the highest numeric year from financial_year (e.g. "2024, 2025" -> 2025)
function getMaxFinancialYear(fyValue = '') {
  const matches = String(fyValue || '').match(/\d{4}/g);
  if (!matches || matches.length === 0) return 0;
  return Math.max(...matches.map((y) => Number(y) || 0));
}

async function fetchAllRoomLeases() {
  const allRows = [];
  let from = 0;

  while (from < MAX_FETCH_ROWS) {
    const to = from + FETCH_BATCH_SIZE - 1;
    const { data, error } = await supabase
      .from('room_leases')
      .select('*')
      .order('created_at', { ascending: false })
      .order('id', { ascending: false })
      .range(from, to);

    if (error) return { data: null, error };

    const chunk = Array.isArray(data) ? data : [];
    allRows.push(...chunk);

    if (chunk.length < FETCH_BATCH_SIZE) break;
    from += FETCH_BATCH_SIZE;
  }

  return { data: allRows, error: null };
}

async function fetchAllNocAccounts() {
  const allRows = [];
  let from = 0;

  while (from < MAX_FETCH_ROWS) {
    const to = from + FETCH_BATCH_SIZE - 1;
    const { data, error } = await supabase
      .from('society_accounts')
      .select('*')
      .eq('category', 'NOC Charges')
      .or('status.is.null,status.neq.Deleted')
      .order('date', { ascending: false })
      .order('id', { ascending: false })
      .range(from, to);

    if (error) return { data: null, error };

    const chunk = Array.isArray(data) ? data : [];
    allRows.push(...chunk);

    if (chunk.length < FETCH_BATCH_SIZE) break;
    from += FETCH_BATCH_SIZE;
  }

  return { data: allRows, error: null };
}

export default function RentAndNocPage() {
  const { user, profile, activeRole } = useAuth();
  const { isMarathi, t } = useLanguage();

  const actorName = profile?.full_name || user?.email || activeRole || 'Admin';

  const [leases, setLeases] = useState([]);
  const [accounts, setAccounts] = useState([]);
  const [flats, setFlats] = useState([]);
  const [profiles, setProfiles] = useState([]);
  const [loading, setLoading] = useState(false);

  const [search, setSearch] = useState('');
  const [yearFilter, setYearFilter] = useState('ALL');
  const [chipFilter, setChipFilter] = useState('ALL');

  const [pageSize, setPageSize] = useState(15);
  const [page, setPage] = useState(1);

  const [modalOpen, setModalOpen] = useState(false);
  const [editingRecord, setEditingRecord] = useState(null);
  const [markingPaidId, setMarkingPaidId] = useState(null);
  const [previewDoc, setPreviewDoc] = useState(null);
  const [pdfSortBy, setPdfSortBy] = useState('year'); // 'year' | 'flat'

  const loadRentData = useCallback(async () => {
    setLoading(true);
    const [
      { data: leaseRows, error: leaseErr },
      { data: accRows, error: accErr },
      { data: flatRows },
      { data: profRows },
    ] = await Promise.all([
      fetchAllRoomLeases(),
      fetchAllNocAccounts(),
      supabase.from('user_flats').select('*'),
      supabase.from('user_profiles').select('id, full_name, mobile, email, status'),
    ]);

    setLoading(false);

    if (leaseErr) {
      showError(
        isMarathi ? 'भाडेकरू यादी लोड झाली नाही' : 'Failed to load rent records',
        leaseErr.message
      );
      return;
    }

    if (accErr) {
      showError(
        isMarathi ? 'NOC हिशोब नोंदी लोड झाल्या नाहीत' : 'Failed to load NOC account records',
        accErr.message
      );
    }

    setLeases(Array.isArray(leaseRows) ? leaseRows : []);
    setAccounts(Array.isArray(accRows) ? accRows : []);
    setFlats(Array.isArray(flatRows) ? flatRows : []);
    setProfiles(Array.isArray(profRows) ? profRows : []);
  }, [isMarathi]);

  useEffect(() => {
    loadRentData();
  }, [loadRentData]);

  const flatOptions = useMemo(() => {
    const profileMap = {};
    profiles.forEach((p) => {
      profileMap[p.id] = p.full_name || '';
    });

    const seen = new Map();
    flats.forEach((f) => {
      const fNo = String(f.flat_no || '').trim();
      if (!fNo) return;
      if (!seen.has(fNo)) {
        seen.set(fNo, {
          flatNo: fNo,
          // आधी user_flats.owner_name घे, नसेल तरच user_profiles.full_name
          ownerName: f.owner_name || profileMap[f.user_id] || '',
        });
      }
    });

    return Array.from(seen.values()).sort((a, b) =>
      String(a.flatNo).localeCompare(String(b.flatNo), undefined, { numeric: true })
    );
  }, [flats, profiles]);

  const nocAccountByLease = useMemo(() => {
    const byRefOrInv = new Map();
    accounts.forEach((a) => {
      const ref = normalizeToken(a.ref_id);
      const inv = normalizeToken(a.invoice_no);
      if (ref && !byRefOrInv.has(ref)) byRefOrInv.set(ref, a);
      if (inv && !byRefOrInv.has(inv)) byRefOrInv.set(inv, a);
    });

    const map = {};
    leases.forEach((lease) => {
      const ref = normalizeToken(lease.ref_id);
      const code = String(lease.record_code || '').trim();
      const flatNo = String(lease.flat_no || '').trim();

      const refMatch = ref ? byRefOrInv.get(ref) : null;
      const codeMatch =
        !refMatch &&
        code &&
        accounts.find(
          (a) =>
            String(a.note || '').includes(code) ||
            String(a.description || '').includes(code)
        );
      const fallbackMatch =
        !refMatch &&
        !codeMatch &&
        accounts.find(
          (a) =>
            String(a.flat_no || '').trim() === flatNo &&
            a.status === 'Pending'
        );

      map[lease.id] = refMatch || codeMatch || fallbackMatch || null;
    });
    return map;
  }, [leases, accounts]);

  const enrichedLeases = useMemo(() => {
    return leases.map((rec) => {
      const analysis = analyzeRentRecord(rec, 30);
      const linkedAcc = nocAccountByLease[rec.id];
      const isPaid =
        linkedAcc?.status === 'Paid' ||
        String(rec.payment_status || '').toLowerCase() === 'paid';
      const isCurrentlyActive =
        String(rec.status || '').toLowerCase() === 'active' && !analysis.isExpired;

      return {
        ...rec,
        ...analysis,
        linkedAcc,
        isPaid,
        isCurrentlyActive,
      };
    });
  }, [leases, nocAccountByLease]);

  const availableYears = useMemo(() => {
    const yrs = new Set();
    enrichedLeases.forEach((r) => {
      if (r.financial_year) {
        String(r.financial_year)
          .split(',')
          .map((y) => y.trim())
          .filter(Boolean)
          .forEach((y) => yrs.add(y));
      }
    });
    return Array.from(yrs).sort((a, b) => Number(b) - Number(a));
  }, [enrichedLeases]);

  const metrics = useMemo(() => {
    const activeRows = enrichedLeases.filter((r) => r.isCurrentlyActive);
    const uniqueActiveFlats = new Set(
      activeRows.map((r) => String(r.flat_no || '').trim()).filter(Boolean)
    ).size;

    const expiringRows = enrichedLeases.filter(
      (r) => r.isExpiringSoon && !r.isExpired
    );
    const expiredRows = enrichedLeases.filter((r) => r.isExpired);
    const missingRows = enrichedLeases.filter((r) => r.isMissingInfo);
    const paidRows = enrichedLeases.filter((r) => r.isPaid);
    const unpaidRows = enrichedLeases.filter((r) => !r.isPaid);

    const collectedAmt = paidRows.reduce(
      (sum, r) => sum + (Number(r.linkedAcc?.amount || r.noc_amount) || 0),
      0
    );
    const pendingAmt = unpaidRows.reduce(
      (sum, r) => sum + (Number(r.linkedAcc?.amount || r.noc_amount) || 0),
      0
    );

    return {
      activeCount: activeRows.length,
      uniqueActiveFlats,
      expiringCount: expiringRows.length,
      expiredCount: expiredRows.length,
      missingCount: missingRows.length,
      paidCount: paidRows.length,
      unpaidCount: unpaidRows.length,
      collectedAmt,
      pendingAmt,
    };
  }, [enrichedLeases]);

  // Smart Search & Sorting:
  // 1) Exact flat_no match first (when searching)
  // 2) Pending / Unpaid first
  // 3) Financial year descending (newest year first)
  // 4) Created_at descending (tie-breaker)
  const filteredLeases = useMemo(() => {
    const rawQ = search.trim().toLowerCase();
    const flatQ = rawQ.replace(/^(flat|rm|room|खोली)\s*/i, '').trim();
    const isNumericFlatSearch = /^\d+[a-z]?$/i.test(flatQ);

    const matched = enrichedLeases.filter((r) => {
      const matchesYear =
        yearFilter === 'ALL' ||
        String(r.financial_year || '')
          .split(',')
          .map((y) => y.trim())
          .includes(String(yearFilter));

      let matchesChip = true;
      if (chipFilter === 'ACTIVE') matchesChip = r.isCurrentlyActive;
      else if (chipFilter === 'PAID') matchesChip = r.isPaid;
      else if (chipFilter === 'UNPAID') matchesChip = !r.isPaid;
      else if (chipFilter === 'EXPIRING') matchesChip = r.isExpiringSoon && !r.isExpired;
      else if (chipFilter === 'EXPIRED') matchesChip = r.isExpired;
      else if (chipFilter === 'MISSING') matchesChip = r.isMissingInfo;

      if (!matchesYear || !matchesChip) return false;
      if (!rawQ) return true;

      const flatNo = String(r.flat_no || '').trim().toLowerCase();
      if (isNumericFlatSearch && flatNo === flatQ) return true;

      return (
        flatNo.includes(flatQ) ||
        String(r.owner_name || '').toLowerCase().includes(rawQ) ||
        String(r.rent_person_name || '').toLowerCase().includes(rawQ) ||
        String(r.record_code || '').toLowerCase().includes(rawQ) ||
        (!isNumericFlatSearch && String(r.ref_id || '').toLowerCase().includes(rawQ))
      );
    });

    return [...matched].sort((a, b) => {
      if (flatQ) {
        const aExact = String(a.flat_no || '').trim().toLowerCase() === flatQ ? 0 : 1;
        const bExact = String(b.flat_no || '').trim().toLowerCase() === flatQ ? 0 : 1;
        if (aExact !== bExact) return aExact - bExact;
      }

      // Pending / Unpaid first
      const aPendingRank = a.isPaid ? 1 : 0;
      const bPendingRank = b.isPaid ? 1 : 0;
      if (aPendingRank !== bPendingRank) return aPendingRank - bPendingRank;

      // Financial year descending (newest first)
      const aYear = getMaxFinancialYear(a.financial_year);
      const bYear = getMaxFinancialYear(b.financial_year);
      if (aYear !== bYear) return bYear - aYear;

      // Created_at descending tie-breaker
      return String(b.created_at || '').localeCompare(String(a.created_at || ''));
    });
  }, [enrichedLeases, yearFilter, chipFilter, search]);

  useEffect(() => {
    setPage(1);
  }, [search, yearFilter, chipFilter, pageSize]);

  const totalPages = Math.max(1, Math.ceil(filteredLeases.length / pageSize));
  const safePage = Math.min(page, totalPages);

  const paginatedLeases = useMemo(() => {
    const start = (safePage - 1) * pageSize;
    return filteredLeases.slice(start, start + pageSize);
  }, [filteredLeases, safePage, pageSize]);

  const toggleSummaryChip = (key) => {
    setChipFilter((prev) => (prev === key ? 'ALL' : key));
  };

  const handleExportExcel = () => {
    if (filteredLeases.length === 0) {
      showWarning(isMarathi ? 'एक्सपोर्टसाठी डेटा नाही' : 'No records to export');
      return;
    }

    const exportRows = filteredLeases.map((rec) => ({
      Flat_No: rec.flat_no || '',
      Financial_Year: rec.financial_year || '',
      Record_Code: rec.record_code || '',
      Ref_ID: rec.ref_id || '',
      Owner_Name: rec.owner_name || '',
      Tenant_Name: rec.rent_person_name || '',
      Tenant_Mobile: rec.rent_person_mobile || '',
      Start_Date: rec.start_date || '',
      End_Date: rec.end_date || '',
      Lease_Status: rec.isCurrentlyActive ? 'Active' : rec.status || 'Inactive',
      NOC_Amount: Number(rec.noc_amount) || 2000,
      NOC_Status: rec.isPaid ? 'Paid' : 'Pending',
      Agreement:
        rec.agreement_submit === true ||
        rec.agreement_submit === 'Yes' ||
        Boolean(rec.agreement_file_link)
          ? 'Yes'
          : 'No',
      Police_Verification:
        rec.police_verification === true || rec.police_verification === 'Yes' ? 'Yes' : 'No',
      Agent_Name: rec.agent_name || '',
      Admin_Remarks: rec.admin_remarks || '',
      Owner_Remarks: rec.owner_remarks || '',
    }));

    const ok = exportRowsToExcelCsv(
      exportRows,
      isMarathi ? 'rent-noc-report-mr' : 'rent-noc-report'
    );
    if (ok) showSuccess(isMarathi ? 'Excel/CSV डाउनलोड झाले' : 'Excel/CSV Exported');
  };

  const handlePrintPdf = () => {
    if (filteredLeases.length === 0) {
      showWarning(isMarathi ? 'प्रिंटसाठी डेटा नाही' : 'No records to print');
      return;
    }

    printRentNocReport({
      records: filteredLeases,
      printedBy: actorName,
      scopeLabel: `${chipFilter} • ${yearFilter}`,
      isMarathi,
      sortBy: pdfSortBy,
    });
  };

  const handleMarkNocPaid = async (rec) => {
    if (rec.isPaid || markingPaidId === rec.id) return;
    setMarkingPaidId(rec.id);

    const todayStr = new Date().toISOString().slice(0, 10);
    const payYear = new Date().getFullYear();

    if (rec.linkedAcc?.id) {
      const { error: accErr } = await supabase
        .from('society_accounts')
        .update({
          status: 'Paid',
          mode: rec.linkedAcc.mode === 'Pending' ? 'Cash' : rec.linkedAcc.mode,
          payment_year: payYear,
          date: rec.linkedAcc.date || todayStr,
        })
        .eq('id', rec.linkedAcc.id);

      if (accErr) {
        setMarkingPaidId(null);
        showError(isMarathi ? 'NOC जमा झाले नाही' : 'Failed to mark NOC paid', accErr.message);
        return;
      }
    } else {
      const { error: insErr } = await supabase.from('society_accounts').insert({
        date: todayStr,
        year: Number(String(rec.financial_year || payYear).split(',')[0]) || payYear,
        payment_year: payYear,
        flat_no: String(rec.flat_no || '').trim(),
        type: 'Income',
        category: 'NOC Charges',
        amount: Number(rec.noc_amount) || 2000,
        mode: 'Cash',
        status: 'Paid',
        ref_id: rec.ref_id || null,
        description: `Rent NOC Paid - ${rec.rent_person_name || rec.owner_name || ''}`.trim(),
        note: `Rent Record ${rec.record_code || ''}`.trim(),
        created_by: actorName,
      });

      if (insErr) {
        setMarkingPaidId(null);
        showError(isMarathi ? 'NOC जमा झाले नाही' : 'Failed to record NOC paid', insErr.message);
        return;
      }
    }

    const { error: leaseErr } = await supabase
      .from('room_leases')
      .update({
        payment_status: 'Paid',
        updated_by: actorName,
        updated_on: new Date().toISOString(),
      })
      .eq('id', rec.id);

    setMarkingPaidId(null);

    if (leaseErr) {
      showError(
        isMarathi ? 'स्टेटस अपडेट झाला नाही' : 'Lease status update failed',
        leaseErr.message
      );
      return;
    }

    showSuccess(
      isMarathi ? 'NOC जमा (Paid) नोंद झाली' : 'NOC Marked as Paid',
      isMarathi
        ? 'हिशोब व रोकड वहीत (Cashbook) जमा झाली आहे.'
        : 'Reflected in Accounts & Cashbook.'
    );
    loadRentData();
  };

  const handleReminderWhatsApp = (rec) => {
    const endLabel = formatShortDate(rec.end_date, {
      marathi: isMarathi,
      marathiDigits: isMarathi,
    });
    const msg = isMarathi
      ? `नमस्कार ${rec.owner_name || 'सभासद'}, खोली क्र. ${fmtNum(
          rec.flat_no
        )} च्या भाडेकरू कराराची मुदत ${endLabel} रोजी संपत आहे / NOC किंवा करार दस्तऐवज बाकी असल्यास कृपया अद्ययावत करा.`
      : `Hello ${rec.owner_name || 'Member'}, rental agreement for Flat ${
          rec.flat_no
        } ends on ${endLabel}. Please renew or submit pending NOC/agreement details.`;

    const url = buildWhatsAppUrl(rec.rent_person_mobile || '', msg);
    window.open(url, '_blank', 'noopener,noreferrer');
  };

  const fmtAmt = (v) => formatINR(v, { marathiDigits: isMarathi });
  const fmtNum = (v) => (isMarathi ? toMarathiDigits(v) : v);

  const openAgreementPreview = (rec) => {
    if (!rec?.agreement_file_link) return;
    setPreviewDoc({
      url: rec.agreement_file_link,
      title: `${isMarathi ? 'करार प्रत' : 'Agreement'} • ${isMarathi ? 'खोली' : 'Flat'} ${fmtNum(rec.flat_no)}${rec.rent_person_name ? ` • ${rec.rent_person_name}` : ''}`,
    });
  };

  return (
    <div className="space-y-2 sm:space-y-2.5 text-xs">
      {/* Compact Top Bar */}
      <div className="bg-white rounded-xl sm:rounded-2xl border border-slate-200 px-2.5 py-1.5 sm:px-3.5 sm:py-2 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <div className="w-7 h-7 sm:w-8 sm:h-8 rounded-lg sm:rounded-xl bg-indigo-50 text-indigo-600 flex items-center justify-center shrink-0">
            <KeyRound className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <h1 className="text-sm sm:text-base font-extrabold text-slate-900 leading-tight truncate">
              {t('rent')}
            </h1>
            <p className="hidden sm:block text-[10px] text-slate-500 leading-tight truncate">
              {isMarathi
                ? `एकूण नोंदी: ${fmtNum(enrichedLeases.length)} • Unique Active Flats: ${fmtNum(metrics.uniqueActiveFlats)} (Society: ८८)`
                : `Total Leases: ${enrichedLeases.length} • Unique Active Flats: ${metrics.uniqueActiveFlats} (Society: 88)`}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={handleExportExcel}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg sm:rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] sm:text-xs font-extrabold cursor-pointer whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Excel</span>
          </button>

          <button
            type="button"
            onClick={handlePrintPdf}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg sm:rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-[11px] sm:text-xs font-extrabold cursor-pointer whitespace-nowrap"
          >
            <Printer className="w-3.5 h-3.5" />
            <span>PDF</span>
          </button>

          <select
            value={pdfSortBy}
            onChange={(e) => setPdfSortBy(e.target.value)}
            className="px-2 py-1.5 rounded-lg sm:rounded-xl border border-slate-200 bg-slate-50 text-[11px] font-bold text-slate-700 cursor-pointer"
            title={isMarathi ? 'PDF सॉर्टिंग' : 'PDF Sort Order'}
          >
            <option value="year">{isMarathi ? 'PDF: Year' : 'PDF: Year'}</option>
            <option value="flat">{isMarathi ? 'PDF: Flat' : 'PDF: Flat'}</option>
          </select>

          <button
            type="button"
            onClick={() => {
              setEditingRecord(null);
              setModalOpen(true);
            }}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 sm:px-3.5 sm:py-1.5 rounded-lg sm:rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-[11px] sm:text-xs font-extrabold shadow-2xs cursor-pointer shrink-0 whitespace-nowrap"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>{isMarathi ? 'नवीन नोंद' : 'New Entry'}</span>
          </button>
        </div>
      </div>

      {/* Search + Year Filter + Page Size */}
      <div className="grid grid-cols-2 sm:grid-cols-6 gap-1.5 sm:gap-2">
        <div className="col-span-2 sm:col-span-3 relative">
          <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={
              isMarathi
                ? 'फ्लॅट नं. (उदा. 104), मालक, भाडेकरू किंवा Ref ID शोधा...'
                : 'Search flat no. (e.g. 104), owner, tenant or Ref ID...'
            }
            className="w-full pl-8 pr-2.5 py-1.5 rounded-lg sm:rounded-xl border border-slate-200 bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
          />
        </div>

        <select
          value={yearFilter}
          onChange={(e) => setYearFilter(e.target.value)}
          className="px-2 py-1.5 rounded-lg sm:rounded-xl border border-slate-200 bg-white font-bold text-slate-800 cursor-pointer"
        >
          <option value="ALL">{isMarathi ? 'सर्व वर्षे' : 'All Years'}</option>
          {availableYears.map((yr) => (
            <option key={yr} value={yr}>
              {fmtNum(yr)}
            </option>
          ))}
        </select>

        <select
          value={pageSize}
          onChange={(e) => setPageSize(Number(e.target.value))}
          className="col-span-2 sm:col-span-2 px-2 py-1.5 rounded-lg sm:rounded-xl border border-slate-200 bg-white font-bold text-slate-800 cursor-pointer"
        >
          {PAGE_SIZE_OPTIONS.map((sz) => (
            <option key={sz} value={sz}>
              {isMarathi ? `${fmtNum(sz)} / पान` : `${sz} / page`}
            </option>
          ))}
        </select>
      </div>

      {/* Clickable Summary Cards */}
      <RentSummaryCards
        metrics={metrics}
        chipFilter={chipFilter}
        onToggleChip={toggleSummaryChip}
        isMarathi={isMarathi}
        fmtAmt={fmtAmt}
        fmtNum={fmtNum}
      />

      {/* Filter Chips */}
      <div className="flex gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
        {CHIP_FILTERS.map((cf) => (
          <button
            key={cf.key}
            type="button"
            onClick={() => setChipFilter(cf.key)}
            className={`px-2.5 py-1 rounded-full text-[11px] font-bold whitespace-nowrap transition cursor-pointer ${
              chipFilter === cf.key
                ? 'bg-indigo-600 text-white shadow-2xs'
                : 'bg-white text-slate-700 border border-slate-200 hover:bg-slate-50'
            }`}
          >
            {isMarathi ? cf.mr : cf.en}
          </button>
        ))}
      </div>

      {/* Rent Records List */}
      <div className="bg-white rounded-xl sm:rounded-2xl border border-slate-200 divide-y divide-slate-100">
        {loading ? (
          <div className="p-6 text-center text-slate-500">{t('loading')}</div>
        ) : paginatedLeases.length === 0 ? (
          <div className="p-6 text-center text-slate-400">{t('noData')}</div>
        ) : (
          paginatedLeases.map((rec) => (
            <RentRecordCard
              key={rec.id}
              rec={rec}
              isMarathi={isMarathi}
              fmtAmt={fmtAmt}
              fmtNum={fmtNum}
              markingPaidId={markingPaidId}
              onMarkPaid={handleMarkNocPaid}
              onRemind={handleReminderWhatsApp}
              onEdit={(item) => {
                setEditingRecord(item);
                setModalOpen(true);
              }}
              onPreviewDoc={openAgreementPreview}
            />
          ))
        )}
      </div>

      {/* Pagination Bar */}
      {filteredLeases.length > 0 && (
        <div className="bg-white rounded-xl sm:rounded-2xl border border-slate-200 px-3 py-2 flex flex-wrap items-center justify-between gap-2 text-xs">
          <span className="text-slate-600 font-semibold tabular-nums">
            {isMarathi
              ? `एकूण ${fmtNum(filteredLeases.length)} नोंदी • पान ${fmtNum(safePage)} / ${fmtNum(totalPages)}`
              : `Showing ${filteredLeases.length} records • Page ${safePage} of ${totalPages}`}
          </span>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              disabled={safePage <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-xl bg-slate-50 border border-slate-200 font-bold text-slate-700 disabled:opacity-40 cursor-pointer"
            >
              <ChevronLeft className="w-3.5 h-3.5" />
              <span>{isMarathi ? 'मागे' : 'Prev'}</span>
            </button>

            <button
              type="button"
              disabled={safePage >= totalPages}
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-xl bg-slate-50 border border-slate-200 font-bold text-slate-700 disabled:opacity-40 cursor-pointer"
            >
              <span>{isMarathi ? 'पुढे' : 'Next'}</span>
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      )}

      {/* Add / Edit Rent Modal */}
      <RentEntryModal
        open={modalOpen}
        onClose={() => {
          setModalOpen(false);
          setEditingRecord(null);
        }}
        editingRecord={editingRecord}
        flatOptions={flatOptions}
        actorName={actorName}
        onSaved={loadRentData}
      />

      {/* In-App Agreement Preview Modal */}
      <AgreementPreviewModal
        previewDoc={previewDoc}
        onClose={() => setPreviewDoc(null)}
        isMarathi={isMarathi}
      />
    </div>
  );
}
