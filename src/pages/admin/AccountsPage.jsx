// src/pages/admin/AccountsPage.jsx
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useLocation } from 'react-router-dom';
import Swal from 'sweetalert2';
import {
  BookOpenCheck,
  Plus,
  ChevronLeft,
  ChevronRight,
  ChevronsLeft,
  ChevronsRight,
  Layers,
  Download,
  Printer,
  Wallet,
  Landmark,
  UserCheck,
  ListChecks,
  RefreshCw,
} from 'lucide-react';
import { supabase } from '../../config/supabaseClient';
import { useAuth } from '../../context/AuthContext';
import { useLanguage } from '../../context/LanguageContext';
import { usePermission } from '../../hooks/usePermission';
import { ROLES } from '../../config/modulePermissions';
import {
  DATA_MIN_YEAR,
  DEFAULT_EXPENSE_CATEGORIES,
  DEFAULT_INCOME_CATEGORIES,
  SOCIETY_ROOMS_88,
  buildEmptyEntryForm,
  computeAccountsSummary,
  fetchAllSocietyAccounts,
  getRowPaymentYear,
  getRowYear,
  getSystemYear,
  getTodayIso,
  isBankToBankMode,
  isCashMode,
  isOnlineMode,
  isTransferMode,
  normalizeFlatToken,
  normalizeInvoiceNo,
  normalizeKey,
  normalizeTransactionRef,
  toProperCase,
} from '../../utils/accounts/accountsHelpers';
import { computeMemberAdvanceBalances } from '../../utils/accounts/accountEntryFormHelpers';
import { buildCustodyDataset } from '../../utils/reports/custodyHelpers';
import AccountsSummaryCards from '../../components/accounts/AccountsSummaryCards';
import AccountsFilterBar from '../../components/accounts/AccountsFilterBar';
import AccountsEntryRow from '../../components/accounts/AccountsEntryRow';
import AccountEntryModal from '../../components/accounts/AccountEntryModal';
import AdvancesTabPanel from '../../components/accounts/AdvancesTabPanel';
import BulkFeeModal from '../../components/accounts/BulkFeeModal';
import { formatINR, toMarathiDigits } from '../../utils/formatters';
import { buildAccountsPrintHtml, exportRowsToExcelCsv } from '../../utils/reportExportUtils';
import { showError, showSuccess, showWarning } from '../../utils/alert';

// [SECTION: CONSTANTS & HELPERS START]
const ACCOUNTS_PAGE_SIZE = 15;

function normalizeEndpointCode(val) {
  return String(val || '').trim().toUpperCase();
}

function normalizeRoleKey(val) {
  return String(val || '').trim().toUpperCase();
}
// [SECTION: CONSTANTS & HELPERS END]

export default function AccountsPage() {
  // [SECTION: AUTH & PERMISSIONS START]
  const location = useLocation();
  const { user, profile, activeRole } = useAuth();
  const { isMarathi } = useLanguage();
  const { canEdit, canApprove } = usePermission(activeRole);

  const normalizedRole = normalizeRoleKey(activeRole);
  const isSuperadmin = activeRole === ROLES.SUPERADMIN || normalizedRole === 'SUPERADMIN';
  const isAdminScoped = isSuperadmin || normalizedRole === 'ADMIN';
  const canEditAccounts = isSuperadmin || Boolean(canEdit('accounts'));
  const canApproveAccounts = isSuperadmin || Boolean(canApprove('accounts'));
  const hasCustodyAccess = isSuperadmin || canEditAccounts || canApproveAccounts;

  const actorEmail = user?.email || profile?.email || activeRole || 'Admin';
  const actorId = user?.id || null;
  // [SECTION: AUTH & PERMISSIONS END]

  // [SECTION: STATE START]
  const [entries, setEntries] = useState([]);
  const [openingRows, setOpeningRows] = useState([]);
  const [profilesByEmail, setProfilesByEmail] = useState({});
  const [profilesById, setProfilesById] = useState({});
  const [assignableUsers, setAssignableUsers] = useState([]);
  const [societyFlats, setSocietyFlats] = useState(SOCIETY_ROOMS_88);
  const [loading, setLoading] = useState(false);

  const [activeTab, setActiveTab] = useState(() =>
    location.state?.tab === 'advances' ? 'advances' : 'entries'
  ); // 'entries' | 'advances'
  const [search, setSearch] = useState('');
  const [flatFilter, setFlatFilter] = useState('ALL');
  const [typeFilter, setTypeFilter] = useState('ALL');
  const [modeBucket, setModeBucket] = useState('ALL');
  const [categoryFilter, setCategoryFilter] = useState('ALL');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [accountFilter, setAccountFilter] = useState('ALL');
  const [yearFilter, setYearFilter] = useState('ALL');
  const [paymentYearFilter, setPaymentYearFilter] = useState(() => String(getSystemYear()));
  const [userFilter, setUserFilter] = useState('ALL');
  const [onlyAdvances, setOnlyAdvances] = useState(false);
  const [page, setPage] = useState(1);

  const [entryModalOpen, setEntryModalOpen] = useState(false);
  const [entryFormInitial, setEntryFormInitial] = useState(buildEmptyEntryForm);
  const [customCategories, setCustomCategories] = useState({ Income: [], Expense: [] });
  const [bulkModalOpen, setBulkModalOpen] = useState(false);

  useEffect(() => {
    if (location.state?.tab === 'advances') {
      setActiveTab('advances');
    } else if (location.state?.tab === 'entries') {
      setActiveTab('entries');
    }
  }, [location.state?.tab]);
  // [SECTION: STATE END]

  // [SECTION: ROW OWNERSHIP & RESOLVERS START]
  const resolveCreatorName = useCallback(
    (row) => {
      const emailKey = normalizeKey(row?.created_by);
      if (emailKey && profilesByEmail[emailKey]) return profilesByEmail[emailKey];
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
      if (row.created_by_id && actorId) return String(row.created_by_id) === String(actorId);
      if (row.created_by && user?.email) {
        return normalizeKey(row.created_by) === normalizeKey(user.email);
      }
      return false;
    },
    [actorId, user?.email]
  );

  const isAssignedRow = useCallback(
    (row) =>
      Boolean(
        row?.assigned_to_user_id &&
          actorId &&
          String(row.assigned_to_user_id) === String(actorId)
      ),
    [actorId]
  );

  const canFullEditRow = useCallback(
    (row) => (isSuperadmin ? true : canEditAccounts ? isOwnerRow(row) : false),
    [isSuperadmin, canEditAccounts, isOwnerRow]
  );

  const canMarkPaidRow = useCallback(
    (row) =>
      isSuperadmin || canApproveAccounts
        ? true
        : canEditAccounts
        ? isOwnerRow(row) || isAssignedRow(row)
        : false,
    [isSuperadmin, canApproveAccounts, canEditAccounts, isOwnerRow, isAssignedRow]
  );

  const canDeleteRow = isSuperadmin;
  // [SECTION: ROW OWNERSHIP & RESOLVERS END]

  // [SECTION: DATA LOADING & PERMISSION-BASED USERS START]
  const loadEntries = useCallback(async () => {
    setLoading(true);
    const [
      { data, error },
      { data: flatRows },
      { data: profileRows },
      { data: balRows },
      { data: permRows },
    ] = await Promise.all([
      fetchAllSocietyAccounts(),
      supabase.from('user_flats').select('flat_no'),
      supabase
        .from('user_profiles')
        .select('id, email, full_name, global_role, status'),
      supabase.from('opening_balances').select('*').order('fiscal_year', { ascending: false }),
      supabase
        .from('role_permissions')
        .select('role_name, module_key, can_view, can_edit, can_approve')
        .eq('module_key', 'accounts'),
    ]);

    setLoading(false);
    if (error) {
      showError(isMarathi ? 'हिशोब लोड झाला नाही' : 'Failed to load accounts', error.message);
      return;
    }
    setEntries(Array.isArray(data) ? data : []);
    setOpeningRows(Array.isArray(balRows) ? balRows : []);

    if (Array.isArray(profileRows)) {
      const byEmail = {};
      const byId = {};

      const allowedRoles = new Set(['SUPERADMIN', 'ADMIN']);
      (Array.isArray(permRows) ? permRows : []).forEach((p) => {
        const roleKey = normalizeRoleKey(p?.role_name);
        if (roleKey && (p?.can_view || p?.can_edit || p?.can_approve)) {
          allowedRoles.add(roleKey);
        }
      });

      const usersList = [];
      profileRows.forEach((p) => {
        const statusLower = String(p?.status || '').trim().toLowerCase();
        if (statusLower === 'deleted' || statusLower === 'inactive') return;

        const name = String(p.full_name || '').trim();
        if (p.email && name) byEmail[normalizeKey(p.email)] = name;
        if (p.id && name) byId[String(p.id)] = name;

        if (p.id) {
          const uid = String(p.id);
          const roleKey = normalizeRoleKey(p.global_role);

          if (allowedRoles.has(roleKey)) {
            usersList.push({
              id: uid,
              email: String(p.email || '').trim(),
              full_name: name || String(p.email || '').trim(),
              role: roleKey,
            });
          }
        }
      });

      usersList.sort((a, b) => a.full_name.localeCompare(b.full_name));
      setProfilesByEmail(byEmail);
      setProfilesById(byId);
      setAssignableUsers(usersList);
    }

    if (Array.isArray(flatRows) && flatRows.length > 0) {
      const dbFlats = flatRows.map((r) => String(r.flat_no || '').trim()).filter(Boolean);
      setSocietyFlats(Array.from(new Set([...SOCIETY_ROOMS_88, ...dbFlats])));
    }
  }, [isMarathi]);

  useEffect(() => {
    loadEntries();
  }, [loadEntries]);
  // [SECTION: DATA LOADING & PERMISSION-BASED USERS END]

  // [SECTION: VISIBILITY, ADVANCES & CASH CUSTODY START]
  const visibleEntries = useMemo(() => {
    if (isAdminScoped) return entries;
    return entries.filter((row) => isOwnerRow(row) || isAssignedRow(row));
  }, [entries, isAdminScoped, isOwnerRow, isAssignedRow]);

  const requestedCount = useMemo(
    () => visibleEntries.filter((row) => row?.status === 'Requested').length,
    [visibleEntries]
  );

  const activeAdvances = useMemo(
    () =>
      visibleEntries.filter(
        (row) =>
          row &&
          row.status !== 'Deleted' &&
          String(row.type || '').toLowerCase() === 'transfer' &&
          (normalizeEndpointCode(row.to_account) === 'MEMBER_ADVANCE' ||
            String(row.category || '').toLowerCase().includes('advance'))
      ),
    [visibleEntries]
  );

  const memberAdvanceBalances = useMemo(() => {
    if (!actorId) return null;
    const bal = computeMemberAdvanceBalances(visibleEntries, actorId);
    if (
      bal.cashBalance === 0 &&
      bal.bankBalance === 0 &&
      bal.cashIssued === 0 &&
      bal.bankIssued === 0
    ) {
      return null;
    }
    return bal;
  }, [visibleEntries, actorId]);

  const custodyBundle = useMemo(() => {
    if (!hasCustodyAccess || visibleEntries.length === 0) {
      return { custodyRows: [], advanceLedger: null };
    }
    return buildCustodyDataset({
      records: visibleEntries,
      openingRows,
      yearFilter: 'ALL',
      paymentYearFilter: paymentYearFilter !== 'ALL' ? paymentYearFilter : 'ALL',
      statusFilter: 'ALL',
      profilesByEmail,
      profilesById,
    });
  }, [
    hasCustodyAccess,
    visibleEntries,
    openingRows,
    paymentYearFilter,
    profilesByEmail,
    profilesById,
  ]);

  const myCustody = useMemo(() => {
    const custodyRows = custodyBundle.custodyRows || [];
    if (custodyRows.length === 0) return null;

    const emailKey = normalizeKey(user?.email || profile?.email);
    const idKey = normalizeKey(actorId);
    const nameKey = normalizeKey(profile?.full_name);

    const matched = custodyRows.find((r) => {
      const k = normalizeKey(r.userKey);
      const u = normalizeKey(r.user);
      if (idKey && k === idKey) return true;
      if (emailKey && k === emailKey) return true;
      if (nameKey && (u === nameKey || k === nameKey)) return true;
      return false;
    });

    if (!matched || Number(matched.cashInHand || 0) === 0) return null;
    return matched;
  }, [custodyBundle.custodyRows, user?.email, profile?.email, profile?.full_name, actorId]);
  // [SECTION: VISIBILITY, ADVANCES & CASH CUSTODY END]

  // [SECTION: OPTIONS, FILTERING & SUMMARY START]
  const sortedFlats = useMemo(
    () =>
      Array.from(new Set(societyFlats.map((f) => String(f).trim()).filter(Boolean))).sort(
        (a, b) => a.localeCompare(b, undefined, { numeric: true })
      ),
    [societyFlats]
  );

  const categoriesByType = useMemo(() => {
    const incSet = new Set([...DEFAULT_INCOME_CATEGORIES, ...customCategories.Income]);
    const expSet = new Set([...DEFAULT_EXPENSE_CATEGORIES, ...customCategories.Expense]);
    visibleEntries.forEach((row) => {
      const cat = String(row.category || '').trim();
      if (!cat) return;
      if (row.type === 'Income') incSet.add(cat);
      if (row.type === 'Expense') expSet.add(cat);
    });
    return { Income: Array.from(incSet), Expense: Array.from(expSet) };
  }, [visibleEntries, customCategories]);

  const allFilterCategories = useMemo(
    () => Array.from(new Set([...categoriesByType.Income, ...categoriesByType.Expense])),
    [categoriesByType]
  );

  const buildYearOptions = useCallback(
    (extractor) => {
      const currentYr = Number(getSystemYear()) || new Date().getFullYear();
      let minYr = DATA_MIN_YEAR;
      const years = new Set();

      visibleEntries.forEach((e) => {
        const yrNum = Number(extractor(e));
        if (yrNum >= 2000 && yrNum <= currentYr + 1) {
          years.add(String(yrNum));
          if (yrNum < minYr) minYr = yrNum;
        }
      });

      for (let y = minYr; y <= currentYr; y += 1) {
        years.add(String(y));
      }
      return Array.from(years).sort((a, b) => Number(b) - Number(a));
    },
    [visibleEntries]
  );

  const availableYears = useMemo(() => buildYearOptions(getRowYear), [buildYearOptions]);
  const availablePaymentYears = useMemo(
    () => buildYearOptions(getRowPaymentYear),
    [buildYearOptions]
  );

  const availableUsers = useMemo(() => {
    const map = new Map();
    visibleEntries.forEach((e) => {
      const key = resolveCreatorFilterKey(e);
      if (!key) return;
      const label = resolveCreatorName(e) || String(e.created_by || '').trim();
      if (!map.has(key)) map.set(key, label);
    });
    return Array.from(map.entries())
      .map(([key, label]) => ({ key, label }))
      .sort((a, b) => a.label.localeCompare(b.label));
  }, [visibleEntries, resolveCreatorFilterKey, resolveCreatorName]);

  const filteredEntries = useMemo(() => {
    const rawQ = search.trim().toLowerCase();
    const flatQueryMatch = rawQ.match(/^(?:flat|rm|room|unit|खोली|फ्लॅट)\s*#?\s*([a-z0-9-]+)$/i);
    const exactFlatSearch = flatQueryMatch ? normalizeFlatToken(flatQueryMatch[1]) : '';
    const selectedFlatNorm = flatFilter !== 'ALL' ? normalizeFlatToken(flatFilter) : '';
    const selectedAccount = normalizeEndpointCode(accountFilter);
    const selectedPayYear = String(paymentYearFilter || '').trim();
    const selectedYear = String(yearFilter || '').trim();

    return visibleEntries.filter((item) => {
      if (onlyAdvances) {
        const isAdvTransfer =
          String(item.type || '').toLowerCase() === 'transfer' &&
          (normalizeEndpointCode(item.to_account) === 'MEMBER_ADVANCE' ||
            String(item.category || '').toLowerCase().includes('advance'));
        const isLinkedAdvItem = Boolean(item.parent_advance_id || item.assigned_to_user_id);
        if (!isAdvTransfer && !isLinkedAdvItem) return false;
      }

      if (typeFilter !== 'ALL' && item.type !== typeFilter) return false;
      if (categoryFilter !== 'ALL' && String(item.category || '') !== categoryFilter) return false;
      if (statusFilter !== 'ALL' && item.status !== statusFilter) return false;

      if (selectedAccount && selectedAccount !== 'ALL') {
        const fromAcc = normalizeEndpointCode(item.from_account);
        const toAcc = normalizeEndpointCode(item.to_account);
        const modeMatchesCash = selectedAccount === 'CASH' && isCashMode(item.mode);
        if (fromAcc !== selectedAccount && toAcc !== selectedAccount && !modeMatchesCash) {
          return false;
        }
      }

      if (selectedYear !== 'ALL' && String(getRowYear(item) || '').trim() !== selectedYear) return false;
      if (
        selectedPayYear !== 'ALL' &&
        String(getRowPaymentYear(item) || '').trim() !== selectedPayYear
      ) {
        return false;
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
      if (modeBucket === 'ONLINE' && !isOnlineMode(item.mode) && !isBankToBankMode(item.mode)) {
        return false;
      }

      if (!rawQ) return true;
      if (exactFlatSearch) return itemFlatNorm === exactFlatSearch;

      const creatorLabel = resolveCreatorName(item).toLowerCase();
      const assigneeLabel = String(
        profilesById[String(item.assigned_to_user_id || '')] || ''
      ).toLowerCase();

      return (
        String(item.id || '').toLowerCase().includes(rawQ) ||
        String(item.invoice_no || '').toLowerCase().includes(rawQ) ||
        String(item.transaction_ref || '').toLowerCase().includes(rawQ) ||
        String(item.parent_advance_id || '').toLowerCase().includes(rawQ) ||
        String(item.category || '').toLowerCase().includes(rawQ) ||
        String(item.from_account || '').toLowerCase().includes(rawQ) ||
        String(item.to_account || '').toLowerCase().includes(rawQ) ||
        itemFlatNorm === rawQ ||
        String(item.mode || '').toLowerCase().includes(rawQ) ||
        String(item.status || '').toLowerCase().includes(rawQ) ||
        String(item.description || '').toLowerCase().includes(rawQ) ||
        String(item.note || '').toLowerCase().includes(rawQ) ||
        String(item.created_by || '').toLowerCase().includes(rawQ) ||
        creatorLabel.includes(rawQ) ||
        assigneeLabel.includes(rawQ)
      );
    });
  }, [
    visibleEntries,
    onlyAdvances,
    search,
    flatFilter,
    typeFilter,
    modeBucket,
    categoryFilter,
    statusFilter,
    accountFilter,
    yearFilter,
    paymentYearFilter,
    userFilter,
    resolveCreatorFilterKey,
    resolveCreatorName,
    profilesById,
  ]);

  const summary = useMemo(() => {
    const base = computeAccountsSummary(filteredEntries);
    let transferBankToInvestment = 0;
    let transferInvestmentToBank = 0;

    filteredEntries.forEach((row) => {
      const isTransfer =
        String(row?.type || '').toLowerCase() === 'transfer' || isTransferMode(row?.mode);
      if (!isTransfer) return;
      const amt = Number(row?.amount) || 0;
      const fromAcc = normalizeEndpointCode(row?.from_account);
      const toAcc = normalizeEndpointCode(row?.to_account);
      if (toAcc === 'INVESTMENT_FD') transferBankToInvestment += amt;
      else if (fromAcc === 'INVESTMENT_FD') transferInvestmentToBank += amt;
    });

    return {
      ...base,
      transferBankToInvestment,
      transferInvestmentToBank,
    };
  }, [filteredEntries]);

  const totalPages = Math.max(1, Math.ceil(filteredEntries.length / ACCOUNTS_PAGE_SIZE));
  const safePage = Math.min(page, totalPages);

  const paginatedEntries = useMemo(() => {
    const start = (safePage - 1) * ACCOUNTS_PAGE_SIZE;
    return filteredEntries.slice(start, start + ACCOUNTS_PAGE_SIZE);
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
    accountFilter,
    yearFilter,
    paymentYearFilter,
    userFilter,
    onlyAdvances,
  ]);
  // [SECTION: OPTIONS, FILTERING & SUMMARY END]

  // [SECTION: EXPORT & ACTIONS START]
  const handleFlatFilterChange = (nextFlat) => {
    setFlatFilter(nextFlat);
    if (nextFlat !== 'ALL') {
      setYearFilter('ALL');
      setPaymentYearFilter('ALL');
    }
  };

  const handleResetFilters = () => {
    setSearch('');
    setFlatFilter('ALL');
    setCategoryFilter('ALL');
    setUserFilter('ALL');
    setAccountFilter('ALL');
    setModeBucket('ALL');
    setTypeFilter('ALL');
    setStatusFilter('ALL');
    setYearFilter('ALL');
    setPaymentYearFilter(String(getSystemYear()));
    setOnlyAdvances(false);
  };

  const handleExportExcel = () => {
    if (filteredEntries.length === 0) {
      showWarning(isMarathi ? 'एक्सपोर्टसाठी डेटा नाही' : 'No entries to export');
      return;
    }

    const rows = filteredEntries.map((r) => ({
      Date: r.date || '',
      Year: getRowYear(r),
      Payment_Year: getRowPaymentYear(r),
      Flat_No: r.flat_no || '',
      Invoice_No: normalizeInvoiceNo(r.invoice_no),
      Transaction_Ref: normalizeTransactionRef(r.transaction_ref),
      Type: r.type || '',
      Category: r.category || '',
      From_Account: r.from_account || '',
      To_Account: r.to_account || '',
      Assigned_To: profilesById[String(r.assigned_to_user_id || '')] || '',
      Parent_Advance_Id: r.parent_advance_id || '',
      Mode: r.mode || '',
      Status: r.status || '',
      Amount: Number(r.amount) || 0,
      Created_By: resolveCreatorName(r) || r.created_by || '',
      Description: r.description || '',
      Note: r.note || '',
    }));

    const ok = exportRowsToExcelCsv(
      rows,
      `accounts-pay-${paymentYearFilter || yearFilter || 'all'}`
    );
    if (ok) showSuccess(isMarathi ? 'Excel/CSV डाउनलोड झाले' : 'Excel/CSV Exported');
  };

  const handleExportPdf = () => {
    if (filteredEntries.length === 0) {
      showWarning(isMarathi ? 'प्रिंटसाठी डेटा नाही' : 'No entries to print');
      return;
    }

    const win = window.open('', '_blank', 'width=1080,height=760');
    if (!win) return;

    const scopeText = [
      `Flat: ${flatFilter}`,
      `Account: ${accountFilter}`,
      `Year: ${yearFilter}`,
      `Pay Yr: ${paymentYearFilter}`,
      `Type: ${typeFilter}`,
      `Status: ${statusFilter}`,
      `Mode: ${modeBucket}`,
      onlyAdvances ? 'Advances Only' : null,
    ]
      .filter(Boolean)
      .join(' • ');

    const html = buildAccountsPrintHtml({
      rows: filteredEntries,
      summary,
      scopeText,
      actorEmail,
      formatINR,
      toProperCase,
      normalizeInvoiceNo,
      normalizeTransactionRef,
      getRowYear,
      getRowPaymentYear,
      isTransferMode,
    });

    win.document.write(html);
    win.document.close();
    win.focus();
    setTimeout(() => {
      win.print();
      win.close();
    }, 300);
  };

  const handleOpenCreate = () => {
    if (!canEditAccounts) return;
    const base = buildEmptyEntryForm();
    setEntryFormInitial({
      ...base,
      transaction_ref: '',
      assigned_to_user_id: isAdminScoped ? '' : actorId || '',
      parent_advance_id: '',
      category: isAdminScoped
        ? categoriesByType.Income[0] || 'Annual Fee'
        : categoriesByType.Expense[0] || 'Misc Expense',
      type: isAdminScoped ? 'Income' : 'Expense',
      status: isAdminScoped ? 'Pending' : 'Requested',
    });
    setEntryModalOpen(true);
  };

  const handleOpenEdit = (row) => {
    if (!canFullEditRow(row)) return;
    const sysYr = getSystemYear();
    setEntryFormInitial({
      id: row.id,
      invoice_no: normalizeInvoiceNo(row.invoice_no || ''),
      transaction_ref: normalizeTransactionRef(row.transaction_ref || ''),
      year: String(row.year || sysYr),
      payment_year: isSuperadmin ? String(row.payment_year || sysYr) : sysYr,
      type: row.type || 'Income',
      category: row.category || 'Annual Fee',
      flat_no: row.flat_no || '',
      from_account: row.from_account || '',
      to_account: row.to_account || '',
      assigned_to_user_id: row.assigned_to_user_id || '',
      parent_advance_id: row.parent_advance_id || '',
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
      inputValidator: (value) =>
        !value || value.trim().length < 5
          ? isMarathi
            ? 'कृपया किमान ५ अक्षरांचे कारण लिहा.'
            : 'Please enter a reason (min 5 characters).'
          : null,
      icon: 'question',
      showCancelButton: true,
      confirmButtonColor: '#059669',
      cancelButtonColor: '#64748b',
      confirmButtonText: isMarathi ? 'हो, Paid करा' : 'Yes, Mark Paid',
      cancelButtonText: isMarathi ? 'रद्द करा' : 'Cancel',
    });
    if (!res.isConfirmed) return;

    const cleanReason = res.value.trim();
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
        last_edit_reason: `${cleanReason} (Paid marked by ${actorEmail})`,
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
      inputPlaceholder: isMarathi ? 'उदा. डुप्लिकेट नोंद झाली होती' : 'e.g. Duplicate entry',
      inputValidator: (value) =>
        !value || value.trim().length < 5
          ? isMarathi
            ? 'कृपया किमान ५ अक्षरांचे कारण लिहा.'
            : 'Please enter a reason (min 5 characters).'
          : null,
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
  // [SECTION: EXPORT & ACTIONS END]

  const fmtNum = (val) => (isMarathi ? toMarathiDigits(val) : val);
  const fmtAmt = (val) => formatINR(val, { marathiDigits: isMarathi });

  return (
    <div className="space-y-2 sm:space-y-2.5">
      {/* [SECTION: HEADER & TOOLBAR START] */}
      <div className="bg-white rounded-xl sm:rounded-2xl border border-slate-200/90 px-2.5 py-1.5 sm:px-3.5 sm:py-2 flex flex-wrap items-center justify-between gap-2 shadow-2xs">
        <div className="flex items-center gap-1.5 sm:gap-2 min-w-0 flex-wrap">
          <BookOpenCheck className="w-4 h-4 text-indigo-600 shrink-0" />
          <h1 className="text-sm sm:text-base font-extrabold text-slate-900 truncate">
            {isMarathi ? 'हिशोब (Accounts)' : 'Accounts'}
          </h1>
          <span className="px-1.5 py-0.5 rounded-full bg-slate-100 text-slate-700 text-[10px] font-extrabold tabular-nums shrink-0">
            {fmtNum(filteredEntries.length)}
          </span>

          <div className="inline-flex rounded-xl bg-slate-100 p-0.5 text-[11px] ml-1">
            <button
              type="button"
              onClick={() => setActiveTab('entries')}
              className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg font-extrabold cursor-pointer ${
                activeTab === 'entries'
                  ? 'bg-white text-slate-900 shadow-2xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <ListChecks className="w-3 h-3" />
              <span>{isMarathi ? 'नोंदी' : 'Entries'}</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('advances')}
              className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg font-extrabold cursor-pointer ${
                activeTab === 'advances'
                  ? 'bg-indigo-600 text-white shadow-2xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <UserCheck className="w-3 h-3" />
              <span>{isMarathi ? 'अ‍ॅडव्हान्स' : 'Advances'}</span>
            </button>
          </div>

          {requestedCount > 0 && (
            <button
              type="button"
              onClick={() => {
                setActiveTab('entries');
                setStatusFilter((prev) => (prev === 'Requested' ? 'ALL' : 'Requested'));
              }}
              className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-extrabold tabular-nums cursor-pointer border ${
                statusFilter === 'Requested'
                  ? 'bg-amber-600 text-white border-amber-600'
                  : 'bg-amber-50 text-amber-900 border-amber-300 hover:bg-amber-100'
              }`}
              title={isMarathi ? 'Requested नोंदी पहा' : 'Filter Requested entries'}
            >
              <span>{isMarathi ? 'Requested:' : 'Requested:'}</span>
              <span>{fmtNum(requestedCount)}</span>
            </button>
          )}
        </div>

        <div className="flex items-center gap-1 sm:gap-1.5 shrink-0">
          <button
            type="button"
            disabled={loading}
            onClick={loadEntries}
            className="inline-flex items-center gap-1 px-2 py-1 sm:px-2.5 sm:py-1.5 rounded-lg sm:rounded-xl bg-white hover:bg-slate-50 text-slate-700 border border-slate-200 text-[11px] sm:text-xs font-extrabold transition cursor-pointer disabled:opacity-50"
            title={isMarathi ? 'ताज्या नोंदी रिफ्रेश करा' : 'Refresh entries'}
          >
            <RefreshCw className={`w-3 h-3 sm:w-3.5 sm:h-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span className="hidden sm:inline">{isMarathi ? 'रिफ्रेश' : 'Refresh'}</span>
          </button>
          {activeTab === 'entries' && (
            <button
              type="button"
              onClick={() => setOnlyAdvances((v) => !v)}
              className={`inline-flex items-center gap-1 px-2 py-1 sm:px-2.5 sm:py-1.5 rounded-lg sm:rounded-xl text-[11px] sm:text-xs font-extrabold transition cursor-pointer border ${
                onlyAdvances
                  ? 'bg-indigo-50 text-indigo-700 border-indigo-300'
                  : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
              }`}
            >
              <UserCheck className="w-3 h-3 sm:w-3.5 sm:h-3.5" />
              <span className="hidden sm:inline">{isMarathi ? 'फक्त Adv' : 'Adv Filter'}</span>
            </button>
          )}
          <button
            type="button"
            onClick={handleExportExcel}
            className="inline-flex items-center gap-1 px-2 py-1 sm:px-2.5 sm:py-1.5 rounded-lg sm:rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] sm:text-xs font-extrabold transition cursor-pointer"
            title={isMarathi ? 'Excel/CSV डाउनलोड' : 'Export Excel/CSV'}
          >
            <Download className="w-3 h-3 sm:w-3.5 sm:h-3.5" />
            <span className="hidden sm:inline">Excel</span>
          </button>
          <button
            type="button"
            onClick={handleExportPdf}
            className="inline-flex items-center gap-1 px-2 py-1 sm:px-2.5 sm:py-1.5 rounded-lg sm:rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-[11px] sm:text-xs font-extrabold transition cursor-pointer"
            title={isMarathi ? 'PDF प्रिंट/सेव्ह' : 'Print / Save PDF'}
          >
            <Printer className="w-3 h-3 sm:w-3.5 sm:h-3.5" />
            <span>PDF</span>
          </button>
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
      {/* [SECTION: HEADER & TOOLBAR END] */}

      {/* [SECTION: MEMBER ADVANCE & CASH CUSTODY STRIP START] */}
      {!isAdminScoped && memberAdvanceBalances && (
        <div className="rounded-xl sm:rounded-2xl border border-indigo-200 bg-indigo-50/70 px-3 py-2 flex flex-wrap items-center justify-between gap-2 text-xs text-indigo-950 tabular-nums">
          <div className="flex flex-wrap items-center gap-3">
            <span className="inline-flex items-center gap-1.5 font-extrabold">
              <Wallet className="w-4 h-4 text-indigo-700" />
              {isMarathi ? 'Cash Advance:' : 'Cash Advance:'}{' '}
              <span className="font-black text-sm">{fmtAmt(memberAdvanceBalances.cashBalance)}</span>
            </span>
            <span className="inline-flex items-center gap-1.5 font-extrabold">
              <Landmark className="w-4 h-4 text-sky-700" />
              {isMarathi ? 'Bank/UPI Advance:' : 'Bank/UPI Advance:'}{' '}
              <span className="font-black text-sm">{fmtAmt(memberAdvanceBalances.bankBalance)}</span>
            </span>
          </div>
          <button
            type="button"
            onClick={() => setActiveTab((t) => (t === 'advances' ? 'entries' : 'advances'))}
            className="px-2.5 py-1 rounded-lg bg-white hover:bg-indigo-100/60 border border-indigo-200 text-[11px] font-bold cursor-pointer"
          >
            {activeTab === 'advances'
              ? isMarathi
                ? 'सर्व नोंदी'
                : 'All Entries'
              : isMarathi
              ? 'अ‍ॅडव्हान्स टॅब'
              : 'Advances Tab'}
          </button>
        </div>
      )}

      {myCustody && (
        <div
          className={`rounded-xl sm:rounded-2xl border px-3 py-2 flex flex-wrap items-center justify-between gap-2 text-xs tabular-nums ${
            myCustody.cashInHand < 0
              ? 'bg-rose-50 border-rose-200 text-rose-950'
              : 'bg-amber-50 border-amber-200 text-amber-950'
          }`}
        >
          <div className="flex items-center gap-2 min-w-0">
            <Wallet
              className={`w-4 h-4 shrink-0 ${
                myCustody.cashInHand < 0 ? 'text-rose-700' : 'text-amber-700'
              }`}
            />
            <div className="min-w-0">
              <span className="font-extrabold">
                {isMarathi ? 'तुमचा रोख ताबा (Cash in Hand):' : 'Your Cash in Hand:'}{' '}
              </span>
              <span className="font-black text-sm">{fmtAmt(myCustody.cashInHand)}</span>
              <span className="text-[11px] opacity-80 ml-2">
                {paymentYearFilter !== 'ALL' ? `(Pay ${fmtNum(paymentYearFilter)})` : '(All)'}
              </span>
            </div>
          </div>

          <button
            type="button"
            onClick={() =>
              setUserFilter((prev) => (prev === myCustody.userKey ? 'ALL' : myCustody.userKey))
            }
            className="px-2.5 py-1 rounded-lg bg-white/90 hover:bg-white border border-current/20 text-[11px] font-bold cursor-pointer"
          >
            {userFilter === myCustody.userKey
              ? isMarathi
                ? 'सर्व नोंदी'
                : 'All Users'
              : isMarathi
              ? 'माझ्या नोंदी'
              : 'My Entries'}
          </button>
        </div>
      )}
      {/* [SECTION: MEMBER ADVANCE & CASH CUSTODY STRIP END] */}

      {/* [SECTION: ADVANCES SUB-TAB START] */}
      {activeTab === 'advances' ? (
        <AdvancesTabPanel
          advanceLedger={custodyBundle.advanceLedger}
          entries={visibleEntries}
          isMarathi={isMarathi}
          isAdminScoped={isAdminScoped}
          actorId={actorId}
          onFilterByAdvanceId={(advId) => {
            setSearch(String(advId));
            setOnlyAdvances(true);
            setActiveTab('entries');
          }}
          onFilterByUserId={(userId) => {
            setUserFilter(`id:${String(userId)}`);
            setOnlyAdvances(true);
            setActiveTab('entries');
          }}
        />
      ) : (
        <>
          {/* [SECTION: SUMMARY & FILTERS START] */}
          <AccountsSummaryCards
            summary={summary}
            typeFilter={typeFilter}
            statusFilter={statusFilter}
            isMarathi={isMarathi}
            onToggleType={(targetType) => {
              setTypeFilter((prev) => (prev === targetType ? 'ALL' : targetType));
              setStatusFilter('ALL');
            }}
            onCyclePendingStatus={() =>
              setStatusFilter((prev) =>
                prev === 'Requested' ? 'Pending' : prev === 'Pending' ? 'ALL' : 'Requested'
              )
            }
          />

          <AccountsFilterBar
            search={search}
            flatFilter={flatFilter}
            categoryFilter={categoryFilter}
            userFilter={userFilter}
            accountFilter={accountFilter}
            modeBucket={modeBucket}
            typeFilter={typeFilter}
            statusFilter={statusFilter}
            yearFilter={yearFilter}
            paymentYearFilter={paymentYearFilter}
            sortedFlats={sortedFlats}
            allFilterCategories={allFilterCategories}
            availableUsers={availableUsers}
            availableYears={availableYears}
            availablePaymentYears={availablePaymentYears}
            isMarathi={isMarathi}
            onSearchChange={setSearch}
            onFlatChange={handleFlatFilterChange}
            onCategoryChange={setCategoryFilter}
            onUserChange={setUserFilter}
            onAccountChange={setAccountFilter}
            onModeBucketChange={setModeBucket}
            onTypeChange={setTypeFilter}
            onStatusChange={setStatusFilter}
            onYearChange={setYearFilter}
            onPaymentYearChange={setPaymentYearFilter}
            onResetFilters={handleResetFilters}
          />
          {/* [SECTION: SUMMARY & FILTERS END] */}

          {/* [SECTION: ENTRIES LIST START] */}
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
              paginatedEntries.map((row) => (
                <AccountsEntryRow
                  key={row.id}
                  row={row}
                  isMarathi={isMarathi}
                  isSuperadmin={isSuperadmin}
                  canApproveRow={canApproveAccounts}
                  actorEmail={actorEmail}
                  getSystemYear={getSystemYear}
                  creatorDisplay={resolveCreatorName(row)}
                  allowEdit={canFullEditRow(row)}
                  allowMarkPaid={row.status === 'Pending' && canMarkPaidRow(row)}
                  canDeleteRow={canDeleteRow}
                  onMarkPaid={handleMarkPaid}
                  onEdit={handleOpenEdit}
                  onDelete={handleSoftDelete}
                  onReload={loadEntries}
                />
              ))
            )}
          </div>
          {/* [SECTION: ENTRIES LIST END] */}

          {/* [SECTION: PAGINATION START] */}
          {filteredEntries.length > 0 && (
            <div className="bg-white rounded-xl sm:rounded-2xl border border-slate-200/90 px-3 py-1.5 sm:px-3.5 sm:py-2 flex items-center justify-between gap-2 text-xs tabular-nums">
              <span className="text-slate-600 font-semibold">
                {isMarathi
                  ? `पान ${fmtNum(safePage)} / ${fmtNum(totalPages)} (${fmtNum(ACCOUNTS_PAGE_SIZE)}/पान)`
                  : `Page ${safePage} of ${totalPages} (${ACCOUNTS_PAGE_SIZE}/page)`}
              </span>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  disabled={safePage <= 1}
                  onClick={() => setPage(1)}
                  className="inline-flex items-center gap-0.5 px-2 py-1 sm:px-2.5 rounded-lg sm:rounded-xl bg-slate-50 border border-slate-200 font-bold text-slate-700 disabled:opacity-40 cursor-pointer"
                  title={isMarathi ? 'पहिले पान' : 'First page'}
                >
                  <ChevronsLeft className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">{isMarathi ? 'पहिले' : 'First'}</span>
                </button>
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
                <button
                  type="button"
                  disabled={safePage >= totalPages}
                  onClick={() => setPage(totalPages)}
                  className="inline-flex items-center gap-0.5 px-2 py-1 sm:px-2.5 rounded-lg sm:rounded-xl bg-slate-50 border border-slate-200 font-bold text-slate-700 disabled:opacity-40 cursor-pointer"
                  title={isMarathi ? 'शेवटचे पान' : 'Last page'}
                >
                  <span className="hidden sm:inline">{isMarathi ? 'शेवटचे' : 'Last'}</span>
                  <ChevronsRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          )}
          {/* [SECTION: PAGINATION END] */}
        </>
      )}
      {/* [SECTION: ADVANCES SUB-TAB END] */}

      {/* [SECTION: MODALS START] */}
      <AccountEntryModal
        open={entryModalOpen}
        onClose={() => setEntryModalOpen(false)}
        initialForm={entryFormInitial}
        categoriesByType={categoriesByType}
        onAddCustomCategory={handleAddCustomCategory}
        societyFlats={societyFlats}
        assignableUsers={assignableUsers}
        activeAdvances={activeAdvances}
        isMarathi={isMarathi}
        isSuperadmin={isSuperadmin}
        isAdminScoped={isAdminScoped}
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
      {/* [SECTION: MODALS END] */}
    </div>
  );
}
