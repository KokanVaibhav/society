// src/pages/admin/AccountsPage.jsx
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import Swal from 'sweetalert2';
import {
  BookOpenCheck,
  Plus,
  Search,
  Pencil,
  Trash2,
  ChevronLeft,
  ChevronRight,
  CheckCircle2,
  Layers,
} from 'lucide-react';
import { supabase } from '../../config/supabaseClient';
import { useAuth } from '../../context/AuthContext';
import { useLanguage } from '../../context/LanguageContext';
import { usePermission } from '../../hooks/usePermission';
import { ROLES } from '../../config/modulePermissions';
import {
  DEFAULT_EXPENSE_CATEGORIES,
  DEFAULT_INCOME_CATEGORIES,
  PAGE_SIZE,
  SOCIETY_ROOMS_88,
  buildEmptyEntryForm,
  getSystemYear,
  getTodayIso,
  isCashMode,
  isOnlineMode,
} from '../../utils/accountsHelpers';
import AccountEntryModal from '../../components/accounts/AccountEntryModal';
import BulkFeeModal from '../../components/accounts/BulkFeeModal';
import RequestedApprovalActions from '../../components/accounts/RequestedApprovalActions';
import { formatINR, toMarathiDigits } from '../../utils/formatters';
import { showError, showSuccess } from '../../utils/alert';

const UPPER_ACRONYMS = new Set([
  'NOC',
  'FD',
  'UPI',
  'NEFT',
  'RTGS',
  'IMPS',
  'BMC',
  'BEST',
  'MHADA',
  'AGM',
  'SGM',
  'GST',
  'PAN',
  'AMC',
]);

function toProperCase(text = '') {
  const clean = String(text || '').trim();
  if (!clean) return '';
  return clean
    .split(/(\s+)/)
    .map((part) => {
      if (/^\s+$/.test(part)) return part;
      const upper = part.toUpperCase();
      if (UPPER_ACRONYMS.has(upper)) return upper;
      if (/\d/.test(part) && part.includes('-')) return upper;
      if (/^[a-zA-Z]/.test(part)) {
        return part.charAt(0).toUpperCase() + part.slice(1).toLowerCase();
      }
      return part;
    })
    .join('');
}

function normalizeInvoiceNo(inv = '') {
  return String(inv || '').trim().toUpperCase();
}

function normalizeKey(val = '') {
  return String(val || '').trim().toLowerCase();
}

function normalizeFlatToken(val = '') {
  return String(val || '')
    .trim()
    .toLowerCase()
    .replace(/^(flat|rm|room|unit|खोली|फ्लॅट)\s*#?\s*/i, '')
    .trim();
}

function getRowYear(row) {
  if (row?.date) {
    const m = String(row.date).match(/^(\d{4})-/);
    if (m) return m[1];
  }
  return row?.year ? String(row.year) : '';
}

export default function AccountsPage() {
  const { user, profile, activeRole } = useAuth();
  const { isMarathi } = useLanguage();
  const { canEdit, canApprove } = usePermission(activeRole);

  const normalizedRole = String(activeRole || '').trim().toUpperCase();
  const isSuperadmin = activeRole === ROLES.SUPERADMIN || normalizedRole === 'SUPERADMIN';
  const canEditAccounts = isSuperadmin || Boolean(canEdit('accounts'));
  const canApproveAccounts = isSuperadmin || Boolean(canApprove('accounts'));

  const actorEmail = user?.email || profile?.email || activeRole || 'Admin';
  const actorId = user?.id || null;

  const [entries, setEntries] = useState([]);
  const [profilesByEmail, setProfilesByEmail] = useState({});
  const [profilesById, setProfilesById] = useState({});
  const [societyFlats, setSocietyFlats] = useState(SOCIETY_ROOMS_88);
  const [loading, setLoading] = useState(false);

  // Filters & Pagination (Default year = current year from date)
  const [search, setSearch] = useState('');
  const [flatFilter, setFlatFilter] = useState('ALL');
  const [typeFilter, setTypeFilter] = useState('ALL');
  const [modeBucket, setModeBucket] = useState('ALL');
  const [categoryFilter, setCategoryFilter] = useState('ALL');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [yearFilter, setYearFilter] = useState(() => String(getSystemYear()));
  const [userFilter, setUserFilter] = useState('ALL');
  const [page, setPage] = useState(1);

  const [entryModalOpen, setEntryModalOpen] = useState(false);
  const [entryFormInitial, setEntryFormInitial] = useState(buildEmptyEntryForm);
  const [customCategories, setCustomCategories] = useState({ Income: [], Expense: [] });
  const [bulkModalOpen, setBulkModalOpen] = useState(false);

  const resolveCreatorName = useCallback(
    (row) => {
      const emailKey = normalizeKey(row?.created_by);
      if (emailKey && profilesByEmail[emailKey]) {
        return profilesByEmail[emailKey];
      }
      if (row?.created_by_id && profilesById[String(row.created_by_id)]) {
        return profilesById[String(row.created_by_id)];
      }
      return String(row?.created_by || '').trim();
    },
    [profilesByEmail, profilesById]
  );

  const resolveCreatorFilterKey = useCallback((row) => {
    const emailKey = normalizeKey(row?.created_by);
    if (emailKey) return emailKey;
    if (row?.created_by_id) return `id:${String(row.created_by_id)}`;
    return '';
  }, []);

  const isOwnerRow = useCallback(
    (row) => {
      if (row.created_by_id && actorId) {
        return String(row.created_by_id) === String(actorId);
      }
      if (row.created_by && user?.email) {
        return normalizeKey(row.created_by) === normalizeKey(user.email);
      }
      return false;
    },
    [actorId, user?.email]
  );

  const canFullEditRow = useCallback(
    (row) => {
      if (isSuperadmin) return true;
      if (!canEditAccounts) return false;
      return isOwnerRow(row);
    },
    [isSuperadmin, canEditAccounts, isOwnerRow]
  );

  const canMarkPaidRow = useCallback(
    (row) => {
      if (isSuperadmin || canApproveAccounts) return true;
      if (canEditAccounts && isOwnerRow(row)) return true;
      return false;
    },
    [isSuperadmin, canApproveAccounts, canEditAccounts, isOwnerRow]
  );

  const canDeleteRow = isSuperadmin;

  const loadEntries = useCallback(async () => {
    setLoading(true);
    const [{ data, error }, { data: flatRows }, { data: profileRows }] = await Promise.all([
      supabase
        .from('society_accounts')
        .select('*')
        .neq('status', 'Deleted')
        .order('date', { ascending: false }),
      supabase.from('user_flats').select('flat_no'),
      supabase.from('user_profiles').select('id, email, full_name'),
    ]);

    setLoading(false);
    if (error) {
      showError(isMarathi ? 'हिशोब लोड झाला नाही' : 'Failed to load accounts', error.message);
      return;
    }
    setEntries(Array.isArray(data) ? data : []);

    if (Array.isArray(profileRows)) {
      const byEmail = {};
      const byId = {};
      profileRows.forEach((p) => {
        const name = String(p.full_name || '').trim();
        if (p.email && name) byEmail[normalizeKey(p.email)] = name;
        if (p.id && name) byId[String(p.id)] = name;
      });
      setProfilesByEmail(byEmail);
      setProfilesById(byId);
    }

    if (Array.isArray(flatRows) && flatRows.length > 0) {
      const dbFlats = flatRows.map((r) => String(r.flat_no || '').trim()).filter(Boolean);
      setSocietyFlats(Array.from(new Set([...SOCIETY_ROOMS_88, ...dbFlats])));
    }
  }, [isMarathi]);

  useEffect(() => {
    loadEntries();
  }, [loadEntries]);

  const sortedFlats = useMemo(() => {
    return Array.from(new Set(societyFlats.map((f) => String(f).trim()).filter(Boolean))).sort(
      (a, b) => a.localeCompare(b, undefined, { numeric: true })
    );
  }, [societyFlats]);

  const categoriesByType = useMemo(() => {
    const incSet = new Set([...DEFAULT_INCOME_CATEGORIES, ...customCategories.Income]);
    const expSet = new Set([...DEFAULT_EXPENSE_CATEGORIES, ...customCategories.Expense]);

    entries.forEach((row) => {
      const cat = String(row.category || '').trim();
      if (!cat) return;
      if (row.type === 'Income') incSet.add(cat);
      if (row.type === 'Expense') expSet.add(cat);
    });

    return {
      Income: Array.from(incSet),
      Expense: Array.from(expSet),
    };
  }, [entries, customCategories]);

  const allFilterCategories = useMemo(
    () => Array.from(new Set([...categoriesByType.Income, ...categoriesByType.Expense])),
    [categoriesByType]
  );

  const availableYears = useMemo(() => {
    const years = new Set([String(getSystemYear())]);
    entries.forEach((e) => {
      const yr = getRowYear(e);
      if (yr) years.add(yr);
    });
    return Array.from(years).sort((a, b) => Number(b) - Number(a));
  }, [entries]);

  const availableUsers = useMemo(() => {
    const map = new Map();
    entries.forEach((e) => {
      const key = resolveCreatorFilterKey(e);
      if (!key) return;
      const label = resolveCreatorName(e) || String(e.created_by || '').trim();
      if (!map.has(key)) map.set(key, label);
    });
    return Array.from(map.entries())
      .map(([key, label]) => ({ key, label }))
      .sort((a, b) => a.label.localeCompare(b.label));
  }, [entries, resolveCreatorFilterKey, resolveCreatorName]);

  const filteredEntries = useMemo(() => {
    const rawQ = search.trim().toLowerCase();
    const flatQueryMatch = rawQ.match(/^(?:flat|rm|room|unit|खोली|फ्लॅट)\s*#?\s*([a-z0-9-]+)$/i);
    const exactFlatSearch = flatQueryMatch ? normalizeFlatToken(flatQueryMatch[1]) : '';
    const selectedFlatNorm = flatFilter !== 'ALL' ? normalizeFlatToken(flatFilter) : '';

    return entries.filter((item) => {
      if (typeFilter !== 'ALL' && item.type !== typeFilter) return false;
      if (categoryFilter !== 'ALL' && String(item.category || '') !== categoryFilter) return false;
      if (statusFilter !== 'ALL' && item.status !== statusFilter) return false;

      if (yearFilter !== 'ALL') {
        const rowYr = getRowYear(item);
        if (rowYr !== String(yearFilter)) return false;
      }

      const itemFlatNorm = normalizeFlatToken(item.flat_no);
      if (selectedFlatNorm && itemFlatNorm !== selectedFlatNorm) return false;

      if (userFilter !== 'ALL') {
        const creatorKey = resolveCreatorFilterKey(item);
        if (userFilter === 'UNASSIGNED') {
          if (creatorKey) return false;
        } else if (creatorKey !== userFilter) {
          return false;
        }
      }

      if (modeBucket === 'CASH' && !isCashMode(item.mode)) return false;
      if (modeBucket === 'ONLINE' && !isOnlineMode(item.mode)) return false;

      if (!rawQ) return true;

      if (exactFlatSearch) {
        return itemFlatNorm === exactFlatSearch;
      }

      const creatorLabel = resolveCreatorName(item).toLowerCase();

      return (
        String(item.invoice_no || '').toLowerCase().includes(rawQ) ||
        String(item.transaction_ref || '').toLowerCase().includes(rawQ) ||
        String(item.category || '').toLowerCase().includes(rawQ) ||
        itemFlatNorm === rawQ ||
        String(item.mode || '').toLowerCase().includes(rawQ) ||
        String(item.status || '').toLowerCase().includes(rawQ) ||
        String(item.description || '').toLowerCase().includes(rawQ) ||
        String(item.note || '').toLowerCase().includes(rawQ) ||
        String(item.created_by || '').toLowerCase().includes(rawQ) ||
        creatorLabel.includes(rawQ)
      );
    });
  }, [
    entries,
    search,
    flatFilter,
    typeFilter,
    modeBucket,
    categoryFilter,
    statusFilter,
    yearFilter,
    userFilter,
    resolveCreatorFilterKey,
    resolveCreatorName,
  ]);

  const summary = useMemo(() => {
    let incomeTotal = 0;
    let incomeCash = 0;
    let incomeOnline = 0;
    let expenseTotal = 0;
    let expenseCash = 0;
    let expenseOnline = 0;
    let pendingTotal = 0;
    let pendingCash = 0;
    let pendingOnline = 0;

    filteredEntries.forEach((row) => {
      if (String(row.type || '').toLowerCase() === 'transfer') return;
      const amt = Number(row.amount) || 0;
      const cash = isCashMode(row.mode);
      const online = isOnlineMode(row.mode);

      if (row.type === 'Income') {
        incomeTotal += amt;
        if (cash) incomeCash += amt;
        else if (online) incomeOnline += amt;
      }
      if (row.type === 'Expense') {
        expenseTotal += amt;
        if (cash) expenseCash += amt;
        else if (online) expenseOnline += amt;
      }
      if (row.status === 'Pending' || row.status === 'Requested') {
        pendingTotal += amt;
        if (cash) pendingCash += amt;
        else if (online) pendingOnline += amt;
      }
    });

    return {
      incomeTotal,
      incomeCash,
      incomeOnline,
      expenseTotal,
      expenseCash,
      expenseOnline,
      pendingTotal,
      pendingCash,
      pendingOnline,
    };
  }, [filteredEntries]);

  const totalPages = Math.max(1, Math.ceil(filteredEntries.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);

  const paginatedEntries = useMemo(() => {
    const start = (safePage - 1) * PAGE_SIZE;
    return filteredEntries.slice(start, start + PAGE_SIZE);
  }, [filteredEntries, safePage]);

  useEffect(() => {
    setPage(1);
  }, [
    search,
    flatFilter,
    typeFilter,
    modeBucket,
    categoryFilter,
    statusFilter,
    yearFilter,
    userFilter,
  ]);

  const handleOpenCreate = () => {
    if (!canEditAccounts) return;
    const base = buildEmptyEntryForm();
    setEntryFormInitial({
      ...base,
      transaction_ref: '',
      category: categoriesByType.Income[0] || 'Annual Fee',
    });
    setEntryModalOpen(true);
  };

  const handleOpenEdit = (row) => {
    if (!canFullEditRow(row)) return;
    const sysYr = getSystemYear();
    setEntryFormInitial({
      id: row.id,
      invoice_no: normalizeInvoiceNo(row.invoice_no || ''),
      transaction_ref: normalizeInvoiceNo(row.transaction_ref || ''),
      year: String(row.year || sysYr),
      payment_year: isSuperadmin ? String(row.payment_year || sysYr) : sysYr,
      type: row.type || 'Income',
      category: row.category || 'Annual Fee',
      flat_no: row.flat_no || '',
      amount: row.amount != null ? String(row.amount) : '',
      date: row.date ? String(row.date).slice(0, 10) : getTodayIso(),
      status: row.status || 'Paid',
      mode: row.mode || 'UPI',
      description: row.description || '',
      note: row.note || '',
    });
    setEntryModalOpen(true);
  };

  const handleAddCustomCategory = (type, newCat) => {
    setCustomCategories((prev) => ({
      ...prev,
      [type]: prev[type].includes(newCat) ? prev[type] : [...prev[type], newCat],
    }));
  };

  const handleMarkPaid = async (row) => {
    if (!canMarkPaidRow(row)) return;

    const res = await Swal.fire({
      title: isMarathi ? 'जमा (Paid) करायचे का?' : 'Mark as Paid?',
      text: isMarathi
        ? `${toProperCase(row.category)} (${formatINR(row.amount, { marathiDigits: true })}) ही नोंद Paid म्हणून अपडेट केली जाईल.`
        : `Mark ${toProperCase(row.category)} (${formatINR(row.amount)}) as Paid?`,
      input: 'text',
      inputLabel: isMarathi ? 'बदलाचे कारण (अनिवार्य)' : 'Reason for Paid mark (Required)',
      inputPlaceholder: isMarathi ? 'उदा. बँक/UPI खात्यात रक्कम जमा झाली' : 'e.g. Received in bank / UPI',
      inputValidator: (value) => {
        if (!value || value.trim().length < 5) {
          return isMarathi
            ? 'कृपया किमान ५ अक्षरांचे कारण लिहा.'
            : 'Please enter a reason (min 5 characters).';
        }
        return null;
      },
      icon: 'question',
      showCancelButton: true,
      confirmButtonColor: '#059669',
      cancelButtonColor: '#64748b',
      confirmButtonText: isMarathi ? 'हो, Paid करा' : 'Yes, Mark Paid',
      cancelButtonText: isMarathi ? 'रद्द करा' : 'Cancel',
    });

    if (!res.isConfirmed) return;

    const cleanReason = res.value.trim();
    const auditReason = `${cleanReason} (Paid marked by ${actorEmail})`;

    const { error } = await supabase
      .from('society_accounts')
      .update({
        status: 'Paid',
        mode: row.mode === 'Pending' ? 'UPI' : row.mode,
        payment_year: isSuperadmin
          ? Number(row.payment_year) || Number(getSystemYear())
          : Number(getSystemYear()),
        updated_date: new Date().toISOString(),
        updated_by: actorEmail,
        last_edit_reason: auditReason,
      })
      .eq('id', row.id);

    if (error) {
      showError(isMarathi ? 'अपडेट झाले नाही' : 'Update failed', error.message);
      return;
    }

    showSuccess(isMarathi ? 'नोंद Paid झाली' : 'Marked as Paid');
    loadEntries();
  };

  const handleSoftDelete = async (row) => {
    if (!canDeleteRow) return;

    const res = await Swal.fire({
      title: isMarathi ? 'नोंद डिलीट करायची का?' : 'Soft Delete Entry?',
      text: isMarathi
        ? `${toProperCase(row.category)} ची ही नोंद सॉफ्ट डिलीट होईल.`
        : `This entry under ${toProperCase(row.category)} will be soft-deleted.`,
      input: 'text',
      inputLabel: isMarathi ? 'डिलीट करण्याचे कारण (अनिवार्य)' : 'Reason for deletion (Required)',
      inputPlaceholder: isMarathi
        ? 'उदा. डुप्लिकेट नोंद झाली होती'
        : 'e.g. Duplicate entry created by mistake',
      inputValidator: (value) => {
        if (!value || value.trim().length < 5) {
          return isMarathi
            ? 'कृपया किमान ५ अक्षरांचे कारण लिहा.'
            : 'Please enter a reason (min 5 characters).';
        }
        return null;
      },
      icon: 'warning',
      showCancelButton: true,
      confirmButtonColor: '#e11d48',
      cancelButtonColor: '#64748b',
      confirmButtonText: isMarathi ? 'हो, डिलीट करा' : 'Yes, Delete',
      cancelButtonText: isMarathi ? 'रद्द करा' : 'Cancel',
    });

    if (!res.isConfirmed) return;

    const { error } = await supabase
      .from('society_accounts')
      .update({
        status: 'Deleted',
        updated_date: new Date().toISOString(),
        updated_by: actorEmail,
        last_edit_reason: res.value.trim(),
      })
      .eq('id', row.id);

    if (error) {
      showError(isMarathi ? 'डिलीट झाले नाही' : 'Delete failed', error.message);
      return;
    }

    showSuccess(isMarathi ? 'सॉफ्ट डिलीट पूर्ण' : 'Soft Deleted');
    loadEntries();
  };

  const fmtAmt = (val) => formatINR(val, { marathiDigits: isMarathi });
  const fmtNum = (val) => (isMarathi ? toMarathiDigits(val) : val);

  return (
    <div className="space-y-2 sm:space-y-2.5">
      {/* Compact Header + Actions */}
      <div className="bg-white rounded-xl sm:rounded-2xl border border-slate-200/90 px-2.5 py-1.5 sm:px-3.5 sm:py-2 flex items-center justify-between gap-2 shadow-2xs">
        <div className="flex items-center gap-1.5 sm:gap-2 min-w-0">
          <BookOpenCheck className="w-4 h-4 text-indigo-600 shrink-0" />
          <h1 className="text-sm sm:text-base font-extrabold text-slate-900 truncate">
            {isMarathi ? 'हिशोब (Accounts)' : 'Accounts'}
          </h1>
          <span className="px-1.5 py-0.5 rounded-full bg-slate-100 text-slate-700 text-[10px] font-extrabold tabular-nums shrink-0">
            {fmtNum(filteredEntries.length)}
          </span>
        </div>

        <div className="flex items-center gap-1 sm:gap-1.5 shrink-0">
          {isSuperadmin && (
            <button
              type="button"
              onClick={() => setBulkModalOpen(true)}
              className="inline-flex items-center gap-1 px-2 py-1 sm:px-2.5 sm:py-1.5 rounded-lg sm:rounded-xl bg-amber-500 hover:bg-amber-600 text-white text-[11px] sm:text-xs font-extrabold transition cursor-pointer"
            >
              <Layers className="w-3 h-3 sm:w-3.5 sm:h-3.5" />
              <span>{isMarathi ? 'Bulk 88' : 'Bulk 88'}</span>
            </button>
          )}

          {canEditAccounts && (
            <button
              type="button"
              onClick={handleOpenCreate}
              className="inline-flex items-center gap-1 px-2 py-1 sm:px-3 sm:py-1.5 rounded-lg sm:rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-[11px] sm:text-xs font-extrabold transition cursor-pointer"
            >
              <Plus className="w-3 h-3 sm:w-3.5 sm:h-3.5" />
              <span>{isMarathi ? 'नवीन' : 'Add'}</span>
            </button>
          )}
        </div>
      </div>

      {/* Summary Cards */}
      <div className="flex sm:grid sm:grid-cols-3 gap-2 overflow-x-auto no-scrollbar snap-x snap-mandatory pb-0.5 sm:pb-0">
        <button
          type="button"
          onClick={() => {
            setTypeFilter((prev) => (prev === 'Income' ? 'ALL' : 'Income'));
            setStatusFilter('ALL');
          }}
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
          onClick={() => {
            setTypeFilter((prev) => (prev === 'Expense' ? 'ALL' : 'Expense'));
            setStatusFilter('ALL');
          }}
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
          onClick={() =>
            setStatusFilter((prev) =>
              prev === 'Requested' ? 'Pending' : prev === 'Pending' ? 'ALL' : 'Requested'
            )
          }
          className={`snap-start shrink-0 sm:shrink w-[162px] sm:w-auto text-left px-2.5 py-1.5 sm:px-3 sm:py-2 rounded-xl sm:rounded-2xl border transition cursor-pointer ${
            statusFilter === 'Pending' || statusFilter === 'Requested'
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

      {/* Filter Strip */}
      <div className="bg-white rounded-xl sm:rounded-2xl border border-slate-200/90 p-2 grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-8 gap-1.5 sm:gap-2 text-xs">
        <div className="relative col-span-2 sm:col-span-3 lg:col-span-2">
          <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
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
          onChange={(e) => setFlatFilter(e.target.value)}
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
          onChange={(e) => setCategoryFilter(e.target.value)}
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
          onChange={(e) => setUserFilter(e.target.value)}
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
          onChange={(e) => setModeBucket(e.target.value)}
          className="px-2 py-1 rounded-lg sm:rounded-xl border border-slate-200 bg-slate-50 font-bold text-slate-700 cursor-pointer"
        >
          <option value="ALL">{isMarathi ? 'Cash / Online' : 'Cash & Online'}</option>
          <option value="CASH">Cash</option>
          <option value="ONLINE">Online</option>
        </select>

        <select
          value={typeFilter}
          onChange={(e) => setTypeFilter(e.target.value)}
          className="px-2 py-1 rounded-lg sm:rounded-xl border border-slate-200 bg-slate-50 font-bold text-slate-700 cursor-pointer"
        >
          <option value="ALL">{isMarathi ? 'प्रकार' : 'Type'}</option>
          <option value="Income">Income</option>
          <option value="Expense">Expense</option>
          <option value="Transfer">Transfer</option>
        </select>

        <div className="flex gap-1.5">
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="flex-1 px-1.5 py-1 rounded-lg sm:rounded-xl border border-slate-200 bg-slate-50 font-bold text-slate-700 cursor-pointer"
          >
            <option value="ALL">{isMarathi ? 'स्टेटस' : 'Status'}</option>
            <option value="Requested">Requested</option>
            <option value="Pending">Pending</option>
            <option value="Paid">Paid</option>
          </select>

          <select
            value={yearFilter}
            onChange={(e) => setYearFilter(e.target.value)}
            className="flex-1 px-1.5 py-1 rounded-lg sm:rounded-xl border border-slate-200 bg-slate-50 font-bold text-slate-700 cursor-pointer"
          >
            <option value="ALL">{isMarathi ? 'सर्व वर्षे' : 'All Years'}</option>
            {availableYears.map((yr) => (
              <option key={yr} value={yr}>
                {fmtNum(yr)}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Entries List */}
      <div className="space-y-2 md:space-y-1">
        {loading ? (
          <div className="bg-white rounded-xl sm:rounded-2xl border border-slate-200 p-5 text-center text-xs font-semibold text-slate-500">
            {isMarathi ? 'लोड होत आहे...' : 'Loading...'}
          </div>
        ) : paginatedEntries.length === 0 ? (
          <div className="bg-white rounded-xl sm:rounded-2xl border border-slate-200 p-5 text-center text-xs font-semibold text-slate-500">
            {isMarathi ? 'कोणत्याही नोंदी आढळल्या नाहीत.' : 'No entries found.'}
          </div>
        ) : (
          paginatedEntries.map((row) => {
            const isTransfer = String(row.type || '').toLowerCase() === 'transfer';
            const isIncome = row.type === 'Income';
            const isPending = row.status === 'Pending';
            const isRequested = row.status === 'Requested';
            const cash = isCashMode(row.mode);
            const allowEdit = canFullEditRow(row);
            const allowMarkPaid = isPending && canMarkPaidRow(row);
            const invoiceUpper = normalizeInvoiceNo(row.invoice_no);
            const txnRefUpper = normalizeInvoiceNo(row.transaction_ref);
            const creatorDisplay = resolveCreatorName(row);

            const typeBadgeClass = isTransfer
              ? 'bg-sky-50 text-sky-700'
              : isIncome
              ? 'bg-emerald-50 text-emerald-700'
              : 'bg-rose-50 text-rose-700';

            const amountToneClass = isTransfer
              ? 'text-sky-700'
              : isIncome
              ? 'text-emerald-700'
              : 'text-rose-700';

            return (
              <div
                key={row.id}
                className="bg-white rounded-xl border border-slate-200/90 px-3 py-2 md:px-3 md:py-1.5 flex flex-col md:flex-row md:items-center justify-between gap-1.5 md:gap-3 text-xs shadow-2xs"
              >
                <div className="min-w-0 flex-1 space-y-0.5">
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <span className={`px-1.5 py-0.5 rounded text-[10px] font-extrabold ${typeBadgeClass}`}>
                      {row.type}
                    </span>
                    <span className="font-extrabold text-slate-900">
                      {toProperCase(row.category)}
                    </span>
                    {row.flat_no && (
                      <span className="px-1.5 py-0.5 rounded bg-indigo-50 text-indigo-700 text-[10px] font-bold">
                        {isMarathi ? `फ्लॅट ${fmtNum(row.flat_no)}` : `Flat ${row.flat_no}`}
                      </span>
                    )}
                    {txnRefUpper && (
                      <span className="px-1.5 py-0.5 rounded bg-slate-100 text-slate-700 text-[10px] font-bold">
                        Ref: {txnRefUpper}
                      </span>
                    )}
                    <span className="text-[10px] text-slate-400 font-semibold">
                      {row.date || '-'}
                      {invoiceUpper ? ` • ${invoiceUpper}` : ''}
                      {creatorDisplay ? ` • ${creatorDisplay}` : ''}
                    </span>
                  </div>

                  {(row.description || row.note) && (
                    <div className="text-[11px] text-slate-600 flex flex-col md:flex-row md:items-center gap-0.5 md:gap-3">
                      {row.description && (
                        <span className="text-slate-700 md:truncate">
                          {toProperCase(row.description)}
                        </span>
                      )}
                      {row.note && (
                        <span className="text-slate-500 md:truncate">
                          <strong className="font-bold text-slate-600">
                            {isMarathi ? 'टीप:' : 'Note:'}
                          </strong>{' '}
                          {toProperCase(row.note)}
                        </span>
                      )}
                    </div>
                  )}
                </div>

                <div className="flex items-center justify-between md:justify-end gap-2 shrink-0 border-t md:border-t-0 pt-1.5 md:pt-0 border-slate-100">
                  <div className="flex items-center gap-1.5 sm:gap-2">
                    <span
                      className={`text-xs sm:text-sm font-black tabular-nums whitespace-nowrap md:w-[100px] md:text-right ${amountToneClass}`}
                    >
                      {isTransfer ? '⇄' : isIncome ? '+' : '-'} {fmtAmt(row.amount)}
                    </span>

                    <span
                      className={`px-1.5 py-0.5 rounded text-[10px] font-bold md:w-[64px] md:text-center whitespace-nowrap ${
                        cash ? 'bg-amber-50 text-amber-800' : 'bg-indigo-50 text-indigo-700'
                      }`}
                    >
                      {row.mode || '-'}
                    </span>

                    <span
                      className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold md:w-[76px] md:text-center whitespace-nowrap ${
                        isRequested
                          ? 'bg-amber-100 text-amber-900'
                          : isPending
                          ? 'bg-rose-100 text-rose-800'
                          : 'bg-emerald-100 text-emerald-800'
                      }`}
                    >
                      {row.status || 'Paid'}
                    </span>
                  </div>

                  {isRequested && (
                    <RequestedApprovalActions
                      row={row}
                      isMarathi={isMarathi}
                      isSuperadmin={isSuperadmin}
                      getSystemYear={getSystemYear}
                      actorName={actorEmail}
                      onSuccess={loadEntries}
                    />
                  )}

                  <div className="flex items-center gap-1 md:w-[88px] md:justify-end">
                    {allowMarkPaid && (
                      <button
                        type="button"
                        onClick={() => handleMarkPaid(row)}
                        className="p-1 rounded-lg bg-emerald-50 hover:bg-emerald-100 text-emerald-700 cursor-pointer"
                        title={isMarathi ? 'Paid करा' : 'Mark Paid'}
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                    {allowEdit && (
                      <button
                        type="button"
                        onClick={() => handleOpenEdit(row)}
                        className="p-1 rounded-lg bg-slate-100 hover:bg-indigo-50 text-slate-700 hover:text-indigo-700 cursor-pointer"
                        title={isMarathi ? 'एडिट' : 'Edit'}
                      >
                        <Pencil className="w-3.5 h-3.5" />
                      </button>
                    )}
                    {canDeleteRow && (
                      <button
                        type="button"
                        onClick={() => handleSoftDelete(row)}
                        className="p-1 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-600 cursor-pointer"
                        title={isMarathi ? 'डिलीट' : 'Soft Delete'}
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              </div>
            );
          })
        )}
      </div>

      {/* Pagination Bar */}
      {filteredEntries.length > 0 && (
        <div className="bg-white rounded-xl sm:rounded-2xl border border-slate-200/90 px-3 py-1.5 sm:px-3.5 sm:py-2 flex items-center justify-between gap-2 text-xs">
          <span className="text-slate-600 font-semibold">
            {isMarathi
              ? `पान ${fmtNum(safePage)} / ${fmtNum(totalPages)}`
              : `Page ${safePage} of ${totalPages}`}
          </span>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              disabled={safePage <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              className="inline-flex items-center gap-1 px-2 py-1 sm:px-2.5 rounded-lg sm:rounded-xl bg-slate-50 border border-slate-200 font-bold text-slate-700 disabled:opacity-40 cursor-pointer"
            >
              <ChevronLeft className="w-3.5 h-3.5" />
              <span>{isMarathi ? 'मागे' : 'Prev'}</span>
            </button>

            <button
              type="button"
              disabled={safePage >= totalPages}
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              className="inline-flex items-center gap-1 px-2 py-1 sm:px-2.5 rounded-lg sm:rounded-xl bg-slate-50 border border-slate-200 font-bold text-slate-700 disabled:opacity-40 cursor-pointer"
            >
              <span>{isMarathi ? 'पुढे' : 'Next'}</span>
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      )}

      <AccountEntryModal
        open={entryModalOpen}
        onClose={() => setEntryModalOpen(false)}
        initialForm={entryFormInitial}
        categoriesByType={categoriesByType}
        onAddCustomCategory={handleAddCustomCategory}
        societyFlats={societyFlats}
        isMarathi={isMarathi}
        isSuperadmin={isSuperadmin}
        actorName={actorEmail}
        actorId={actorId}
        onSaved={loadEntries}
      />

      {isSuperadmin && (
        <BulkFeeModal
          open={bulkModalOpen}
          onClose={() => setBulkModalOpen(false)}
          entries={entries}
          societyFlats={societyFlats}
          isMarathi={isMarathi}
          actorName={actorEmail}
          onCreated={loadEntries}
        />
      )}
    </div>
  );
}
