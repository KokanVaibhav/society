// src/pages/admin/AccountsPage.jsx
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import Swal from 'sweetalert2';
import {
  BookOpenCheck,
  Plus,
  ChevronLeft,
  ChevronRight,
  Layers,
  Download,
  Printer,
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
  PAGE_SIZE,
  SOCIETY_ROOMS_88,
  buildEmptyEntryForm,
  getRowPaymentYear,
  getRowYear,
  getSystemYear,
  getTodayIso,
  isCashMode,
  isOnlineMode,
  isTransferMode,
  normalizeFlatToken,
  normalizeInvoiceNo,
  normalizeKey,
  toProperCase,
} from '../../utils/accountsHelpers';
import AccountsSummaryCards from '../../components/accounts/AccountsSummaryCards';
import AccountsFilterBar from '../../components/accounts/AccountsFilterBar';
import AccountsEntryRow from '../../components/accounts/AccountsEntryRow';
import AccountEntryModal from '../../components/accounts/AccountEntryModal';
import BulkFeeModal from '../../components/accounts/BulkFeeModal';
import { formatINR, toMarathiDigits } from '../../utils/formatters';
import { exportRowsToExcelCsv, formatReportTimestamp } from '../../utils/reportExportUtils';
import { showError, showSuccess, showWarning } from '../../utils/alert';

const FETCH_BATCH_SIZE = 1000;
const MAX_FETCH_ROWS = 50000;

async function fetchAllSocietyAccounts() {
  const allRows = [];
  let from = 0;

  while (from < MAX_FETCH_ROWS) {
    const to = from + FETCH_BATCH_SIZE - 1;
    const { data, error } = await supabase
      .from('society_accounts')
      .select('*')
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

  // Filters & Pagination
  const [search, setSearch] = useState('');
  const [flatFilter, setFlatFilter] = useState('ALL');
  const [typeFilter, setTypeFilter] = useState('ALL');
  const [modeBucket, setModeBucket] = useState('ALL');
  const [categoryFilter, setCategoryFilter] = useState('ALL');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [yearFilter, setYearFilter] = useState(() => String(getSystemYear()));
  const [paymentYearFilter, setPaymentYearFilter] = useState('ALL');
  const [userFilter, setUserFilter] = useState('ALL');
  const [page, setPage] = useState(1);

  const [entryModalOpen, setEntryModalOpen] = useState(false);
  const [entryFormInitial, setEntryFormInitial] = useState(buildEmptyEntryForm);
  const [customCategories, setCustomCategories] = useState({ Income: [], Expense: [] });
  const [bulkModalOpen, setBulkModalOpen] = useState(false);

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

  const canFullEditRow = useCallback(
    (row) => (isSuperadmin ? true : canEditAccounts ? isOwnerRow(row) : false),
    [isSuperadmin, canEditAccounts, isOwnerRow]
  );

  const canMarkPaidRow = useCallback(
    (row) =>
      isSuperadmin || canApproveAccounts ? true : canEditAccounts ? isOwnerRow(row) : false,
    [isSuperadmin, canApproveAccounts, canEditAccounts, isOwnerRow]
  );

  const canDeleteRow = isSuperadmin;

  const loadEntries = useCallback(async () => {
    setLoading(true);
    const [{ data, error }, { data: flatRows }, { data: profileRows }] = await Promise.all([
      fetchAllSocietyAccounts(),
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
    entries.forEach((row) => {
      const cat = String(row.category || '').trim();
      if (!cat) return;
      if (row.type === 'Income') incSet.add(cat);
      if (row.type === 'Expense') expSet.add(cat);
    });
    return { Income: Array.from(incSet), Expense: Array.from(expSet) };
  }, [entries, customCategories]);

  const allFilterCategories = useMemo(
    () => Array.from(new Set([...categoriesByType.Income, ...categoriesByType.Expense])),
    [categoriesByType]
  );

  const buildYearOptions = useCallback(
    (extractor) => {
      const currentYr = Number(getSystemYear()) || new Date().getFullYear();
      let minYr = DATA_MIN_YEAR;
      const years = new Set();

      entries.forEach((e) => {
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
    [entries]
  );

  const availableYears = useMemo(() => buildYearOptions(getRowYear), [buildYearOptions]);
  const availablePaymentYears = useMemo(
    () => buildYearOptions(getRowPaymentYear),
    [buildYearOptions]
  );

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

      if (yearFilter !== 'ALL' && getRowYear(item) !== String(yearFilter)) return false;
      if (paymentYearFilter !== 'ALL' && getRowPaymentYear(item) !== String(paymentYearFilter)) {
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
      if (modeBucket === 'ONLINE' && !isOnlineMode(item.mode)) return false;

      if (!rawQ) return true;
      if (exactFlatSearch) return itemFlatNorm === exactFlatSearch;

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
    paymentYearFilter,
    userFilter,
    resolveCreatorFilterKey,
    resolveCreatorName,
  ]);

  const summary = useMemo(() => {
    const acc = {
      incomeTotal: 0,
      incomeCash: 0,
      incomeOnline: 0,
      expenseTotal: 0,
      expenseCash: 0,
      expenseOnline: 0,
      pendingTotal: 0,
      pendingCash: 0,
      pendingOnline: 0,
    };

    filteredEntries.forEach((row) => {
      if (String(row.type || '').toLowerCase() === 'transfer' || isTransferMode(row.mode)) return;
      const amt = Number(row.amount) || 0;
      const cash = isCashMode(row.mode);
      const online = isOnlineMode(row.mode);

      if (row.type === 'Income') {
        acc.incomeTotal += amt;
        if (cash) acc.incomeCash += amt;
        else if (online) acc.incomeOnline += amt;
      }
      if (row.type === 'Expense') {
        acc.expenseTotal += amt;
        if (cash) acc.expenseCash += amt;
        else if (online) acc.expenseOnline += amt;
      }
      if (row.status === 'Pending' || row.status === 'Requested') {
        acc.pendingTotal += amt;
        if (cash) acc.pendingCash += amt;
        else if (online) acc.pendingOnline += amt;
      }
    });

    return acc;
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
    paymentYearFilter,
    userFilter,
  ]);

  const handleFlatFilterChange = (nextFlat) => {
    setFlatFilter(nextFlat);
    if (nextFlat !== 'ALL') {
      setYearFilter('ALL');
      setPaymentYearFilter('ALL');
    }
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
      Transaction_Ref: normalizeInvoiceNo(r.transaction_ref),
      Type: r.type || '',
      Category: r.category || '',
      Mode: r.mode || '',
      Status: r.status || '',
      Amount: Number(r.amount) || 0,
      Created_By: resolveCreatorName(r) || r.created_by || '',
      Description: r.description || '',
      Note: r.note || '',
    }));

    const ok = exportRowsToExcelCsv(rows, `accounts-${yearFilter || 'all'}`);
    if (ok) showSuccess(isMarathi ? 'Excel/CSV डाउनलोड झाले' : 'Excel/CSV Exported');
  };

 const escapeHtml = (val = '') =>
  String(val)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');

const handleExportPdf = () => {
  if (filteredEntries.length === 0) {
    showWarning(isMarathi ? 'प्रिंटसाठी डेटा नाही' : 'No entries to print');
    return;
  }

  const win = window.open('', '_blank', 'width=1080,height=760');
  if (!win) return;

  const stamp = formatReportTimestamp();
  const scopeText = [
    `Flat: ${flatFilter}`,
    `Year: ${yearFilter}`,
    `Pay Yr: ${paymentYearFilter}`,
    `Type: ${typeFilter}`,
    `Status: ${statusFilter}`,
    `Mode: ${modeBucket}`,
  ].join(' • ');

  const bodyRows = filteredEntries
    .map((r) => {
      const isTransfer =
        String(r.type || '').toLowerCase() === 'transfer' || isTransferMode(r.mode);
      const isIncome = r.type === 'Income';
      const prefix = isTransfer ? '⇄ ' : isIncome ? '+ ' : '- ';
      const desc = toProperCase(r.description || '');
      const note = toProperCase(r.note || '');
      const detailParts = [];
      if (desc) detailParts.push(escapeHtml(desc));
      if (note) detailParts.push(`<strong>Note:</strong> ${escapeHtml(note)}`);
      const detailsHtml =
        detailParts.length > 0
          ? `<div class="tx-sub">${detailParts.join(' • ')}</div>`
          : '';

      return `
        <tr>
          <td>${escapeHtml(r.date || '-')}</td>
          <td style="text-align:center;">${escapeHtml(getRowYear(r) || '-')}</td>
          <td style="text-align:center;">${escapeHtml(getRowPaymentYear(r) || '-')}</td>
          <td>${r.flat_no ? `Flat ${escapeHtml(r.flat_no)}` : '-'}</td>
          <td>${escapeHtml(normalizeInvoiceNo(r.invoice_no) || '-')}</td>
          <td>${escapeHtml(normalizeInvoiceNo(r.transaction_ref) || '-')}</td>
          <td>${escapeHtml(r.type || '-')}</td>
          <td>
            <div>${escapeHtml(toProperCase(r.category || '-'))}</div>
            ${detailsHtml}
          </td>
          <td>${escapeHtml(r.mode || '-')}</td>
          <td>${escapeHtml(r.status || '-')}</td>
          <td style="text-align:right; font-weight:700;">${prefix}${escapeHtml(formatINR(r.amount))}</td>
        </tr>
      `;
    })
    .join('');

  win.document.write(`
    <!doctype html>
    <html lang="mr">
      <head>
        <meta charset="utf-8" />
        <title>Accounts Statement</title>
        <style>
          @page { size: A4 landscape; margin: 10mm; }
          body { font-family: 'Noto Sans Devanagari', Arial, sans-serif; color:#0f172a; margin:0; }
          h2 { margin:0 0 2px; color:#1e3a8a; font-size:17px; }
          .sub { font-size:10.5px; color:#475569; margin-bottom:8px; }
          .kpis { display:flex; gap:14px; font-size:11px; margin-bottom:10px; font-weight:700; }
          table { width:100%; border-collapse:collapse; font-size:9.5px; }
          th, td { border:1px solid #cbd5e1; padding:4px 5px; vertical-align:top; }
          th { background:#f1f5f9; text-align:left; }
          tr { break-inside:avoid; page-break-inside:avoid; }
          .tx-sub { margin-top:2px; font-size:8.5px; color:#475569; line-height:1.35; word-break:break-word; }
          .footer { margin-top:10px; font-size:9px; color:#64748b; display:flex; justify-content:space-between; }
        </style>
      </head>
      <body>
        <h2>कोकण वैभव चाळ कमिटी — Accounts Statement</h2>
        <div class="sub">${escapeHtml(scopeText)} • Rows: ${filteredEntries.length}</div>
        <div class="kpis">
          <span>Income: ${escapeHtml(formatINR(summary.incomeTotal))}</span>
          <span>Expense: ${escapeHtml(formatINR(summary.expenseTotal))}</span>
          <span>Pending: ${escapeHtml(formatINR(summary.pendingTotal))}</span>
        </div>
        <table>
          <thead>
            <tr>
              <th>Date</th>
              <th style="text-align:center;">Year</th>
              <th style="text-align:center;">Pay Yr</th>
              <th>Flat</th>
              <th>INV</th>
              <th>Ref</th>
              <th>Type</th>
              <th>Category / Description / Note</th>
              <th>Mode</th>
              <th>Status</th>
              <th style="text-align:right;">Amount</th>
            </tr>
          </thead>
          <tbody>${bodyRows}</tbody>
        </table>
        <div class="footer">
          <span>Generated: ${escapeHtml(stamp)} • By: ${escapeHtml(actorEmail)}</span>
          <span>Kokan Vaibhav Digital Society</span>
        </div>
      </body>
    </html>
  `);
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
        onModeBucketChange={setModeBucket}
        onTypeChange={setTypeFilter}
        onStatusChange={setStatusFilter}
        onYearChange={setYearFilter}
        onPaymentYearChange={setPaymentYearFilter}
      />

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
          paginatedEntries.map((row) => (
            <AccountsEntryRow
              key={row.id}
              row={row}
              isMarathi={isMarathi}
              isSuperadmin={isSuperadmin}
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
