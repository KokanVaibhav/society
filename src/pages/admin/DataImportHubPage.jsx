// src/pages/admin/DataImportHubPage.jsx
import React, { useMemo, useState } from 'react';
import Swal from 'sweetalert2';
import {
  Upload,
  CheckCircle2,
  AlertTriangle,
  Database,
  Play,
  Trash2,
  FileSpreadsheet,
  FlaskConical,
  Download,
} from 'lucide-react';
import { supabase } from '../../config/supabaseClient';
import { useAuth } from '../../context/AuthContext';
import { ROLES } from '../../config/modulePermissions';
import { showError, showSuccess } from '../../utils/alert';

// RFC-4180 quote-aware CSV/TSV/PIPE parser (safe for commas & multiline notes inside quotes)
function parseDelimitedText(text = '') {
  const firstLine = text.split(/\r?\n/)[0] || '';
  const delimiter = firstLine.includes('|')
    ? '|'
    : firstLine.includes('\t')
    ? '\t'
    : ',';
  const rows = [];
  let row = [];
  let field = '';
  let inQuotes = false;

  for (let i = 0; i < text.length; i += 1) {
    const ch = text[i];
    const next = text[i + 1];

    if (inQuotes) {
      if (ch === '"' && next === '"') {
        field += '"';
        i += 1;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        field += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === delimiter) {
      row.push(field.trim());
      field = '';
    } else if (ch === '\r' && next === '\n') {
      row.push(field.trim());
      rows.push(row);
      row = [];
      field = '';
      i += 1;
    } else if (ch === '\n' || ch === '\r') {
      row.push(field.trim());
      rows.push(row);
      row = [];
      field = '';
    } else {
      field += ch;
    }
  }
  if (field.length > 0 || row.length > 0) {
    row.push(field.trim());
    rows.push(row);
  }
  return rows.filter((r) => r.some((c) => c !== ''));
}

function normalizeHeader(h = '') {
  return String(h)
    .toLowerCase()
    .replace(/[/]+/g, '')
    .replace(/^[-_\s]+/, '')
    .replace(/[-_\s]+$/g, '')
    .replace(/[-_\s]+/g, '_');
}

function cleanPlaceholder(val) {
  if (val === undefined || val === null) return null;
  const s = String(val).trim();
  if (!s) return null;
  const upper = s.toUpperCase();
  if (upper === 'NA' || upper === 'N/A' || upper === 'NULL' || s === '-') {
    return null;
  }
  return s;
}

function isValidCalendarDate(yyyy, mm, dd) {
  const y = Number(yyyy);
  const m = Number(mm);
  const d = Number(dd);
  if (!Number.isInteger(y) || !Number.isInteger(m) || !Number.isInteger(d)) {
    return false;
  }
  if (m < 1 || m > 12 || d < 1 || d > 31) return false;
  const dt = new Date(Date.UTC(y, m - 1, d));
  return (
    dt.getUTCFullYear() === y &&
    dt.getUTCMonth() === m - 1 &&
    dt.getUTCDate() === d
  );
}

function parseFlexibleDate(val) {
  const s = cleanPlaceholder(val);
  if (!s) return null;

  let m = s.match(/^(\d{4})[/-](\d{1,2})[/-](\d{1,2})/);
  if (m) {
    const [, yyyy, p2, p3] = m;
    if (isValidCalendarDate(yyyy, p2, p3)) {
      return `${yyyy}-${p2.padStart(2, '0')}-${p3.padStart(2, '0')}`;
    }
    if (isValidCalendarDate(yyyy, p3, p2)) {
      return `${yyyy}-${p3.padStart(2, '0')}-${p2.padStart(2, '0')}`;
    }
    return null;
  }

  m = s.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{4})$/);
  if (m) {
    const [, dd, mm, yyyy] = m;
    if (isValidCalendarDate(yyyy, mm, dd)) {
      return `${yyyy}-${mm.padStart(2, '0')}-${dd.padStart(2, '0')}`;
    }
    return null;
  }

  return null;
}

function parseAmount(val) {
  const s = cleanPlaceholder(val);
  if (!s) return null;
  const cleaned = s.replace(/[₹%,\s]/g, '');
  const n = Number(cleaned);
  return Number.isFinite(n) ? n : null;
}

function parseIntOrNull(val) {
  const s = cleanPlaceholder(val);
  if (!s) return null;
  const n = parseInt(s, 10);
  return Number.isFinite(n) ? n : null;
}

function parseReminderDays(val) {
  const s = cleanPlaceholder(val);
  if (!s) return [15, 7, 1];
  const cleaned = s.replace(/[{}[\]\s]/g, '');
  if (!cleaned) return [15, 7, 1];
  const nums = cleaned
    .split(',')
    .map((x) => parseInt(x, 10))
    .filter((n) => Number.isInteger(n) && n >= 0);
  return nums.length > 0 ? nums : [15, 7, 1];
}

function isValidEmail(val) {
  if (!val) return false;
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(val).trim());
}

function cleanMobile(val) {
  const s = cleanPlaceholder(val);
  if (!s) return null;
  const digits = s.replace(/\D/g, '');
  if (!digits) return null;
  return digits.length > 10 && digits.startsWith('91') ? digits.slice(-10) : digits;
}

function mapRole(val) {
  const s = cleanPlaceholder(val);
  if (!s) return 'Members';
  if (s.toLowerCase() === 'users' || s.toLowerCase() === 'user') return 'Members';
  return s;
}

function mapOccupancy(val) {
  const s = cleanPlaceholder(val);
  if (!s) return 'Owner';
  const low = s.toLowerCase();
  if (low === 'owner stay' || low === 'owner') return 'Owner';
  return s;
}

const VALID_ACCOUNT_STATUSES = ['Pending', 'Paid', 'Requested'];

function mapAccountRow(r, currentUser, convertOnlineToUpi) {
  const rawDate = cleanPlaceholder(r.date);
  const date = parseFlexibleDate(rawDate);
  const amount = parseAmount(r.amount);

  const rawType = String(r.type || '').trim().toLowerCase();
  const type =
    rawType === 'expense' ? 'Expense' : rawType === 'income' ? 'Income' : '';

  const rawStatus = cleanPlaceholder(r.status) || 'Paid';
  const matchedStatus = VALID_ACCOUNT_STATUSES.find(
    (s) => s.toLowerCase() === rawStatus.toLowerCase()
  );

  const rawMode = cleanPlaceholder(r.mode) || 'Cash';
  let mode = rawMode;
  if (rawMode.toLowerCase() === 'online' && convertOnlineToUpi) {
    mode = 'UPI';
  }

  const legacyId = cleanPlaceholder(r.id) || cleanPlaceholder(r.legacy_id);
  const invoiceNo = cleanPlaceholder(r.invoice_no);
  const flatNo = cleanPlaceholder(r.flat_no);
  const category = cleanPlaceholder(r.category);
  const note = cleanPlaceholder(r.note);
  const description = cleanPlaceholder(r.description) || note;
  const updatedBy = cleanPlaceholder(r.updated_by);

  const errors = [];
  const warnings = [];

  if (!legacyId) warnings.push('Missing Legacy ID');
  if (!type) errors.push('Invalid Type (Income/Expense only)');
  if (!category) errors.push('Missing Category');
  if (amount === null) errors.push('Invalid Amount');
  if (!date) errors.push(`Invalid Date "${rawDate || ''}"`);
  if (!matchedStatus) {
    errors.push(`Invalid Status "${rawStatus}" (Pending/Paid/Requested)`);
  }

  if (!updatedBy) {
    warnings.push('Missing Updated_By email');
  } else if (!isValidEmail(updatedBy)) {
    warnings.push(`Non-email Updated_By "${updatedBy}"`);
  }

  if (rawMode.toLowerCase() === 'cash bl') {
    warnings.push('Cash BL (backlog)');
  }

  if (rawDate && date && rawDate.slice(0, 10) !== date) {
    warnings.push(`Date swapped: ${rawDate} -> ${date}`);
  }

  const currentYear = new Date().getFullYear();
  const year =
    parseIntOrNull(r.year) ||
    (date ? Number(date.slice(0, 4)) : currentYear);
  const payment_year = parseIntOrNull(r.payment_year) || year;
  const parsedUpdated = parseFlexibleDate(r.updated_date);

  return {
    errors,
    warnings,
    uniqueKey: legacyId,
    payload: {
      legacy_id: legacyId,
      invoice_no: invoiceNo,
      year,
      payment_year,
      type: type || 'Income',
      category: category || '',
      flat_no: flatNo,
      amount: amount ?? 0,
      date: date || new Date().toISOString().slice(0, 10),
      status: matchedStatus || 'Paid',
      mode: mode || 'Cash',
      description,
      note,
      updated_date: parsedUpdated
        ? `${parsedUpdated}T00:00:00Z`
        : new Date().toISOString(),
      updated_by: updatedBy || currentUser?.email || null,
      created_by: updatedBy || currentUser?.email || null,
      created_by_id: currentUser?.id || null,
      last_edit_reason: 'Legacy Google Sheet Import',
    },
  };
}

function mapInvestmentRow(r, currentUser) {
  const invId = cleanPlaceholder(r.inv_id);
  const invType = (cleanPlaceholder(r.inv_type) || 'FD').toUpperCase();
  const bankName = cleanPlaceholder(r.bank_name);
  const fdReceiptNo = cleanPlaceholder(r.fd_receipt_no);
  const principalAmount = parseAmount(r.principal_amount);
  const maturityAmount = parseAmount(r.maturity_amount);
  const interestRate = parseAmount(r.interest_rate);

  const rawStart = cleanPlaceholder(r.start_date);
  const rawMaturity = cleanPlaceholder(r.maturity_date);
  const startDate = parseFlexibleDate(rawStart);
  const maturityDate = parseFlexibleDate(rawMaturity);

  const rawStatus = (cleanPlaceholder(r.inv_status) || 'ACTIVE').toUpperCase();
  const reminderDays = parseReminderDays(r.reminder_days);
  const nameOnFd = cleanPlaceholder(r.name_on_fd);
  const nominiesOnFd = cleanPlaceholder(r.nominies_on_fd || r.nominees_on_fd);
  const invNote = cleanPlaceholder(r.inv_note);

  const updatedBy = cleanPlaceholder(r.updated_by || r.updagted_by);
  const parsedUpdated = parseFlexibleDate(r.updated_on || r.updated_at);

  const errors = [];
  const warnings = [];

  if (!invId) errors.push('Missing Inv_ID');
  if (!bankName) errors.push('Missing Bank_Name');
  if (principalAmount === null) errors.push('Invalid Principal_Amount');
  if (!startDate) errors.push(`Invalid Start_Date "${rawStart || ''}"`);
  if (!maturityDate) errors.push(`Invalid Maturity_Date "${rawMaturity || ''}"`);
  if (!nameOnFd) errors.push('Missing Name_on_FD');

  if (maturityAmount === null) warnings.push('Missing Maturity_Amount (set 0)');
  if (interestRate === null) warnings.push('Missing Interest_Rate (set 0)');
  if (updatedBy && !isValidEmail(updatedBy)) {
    warnings.push(`Non-email Updated_By "${updatedBy}"`);
  }

  return {
    errors,
    warnings,
    uniqueKey: invId,
    payload: {
      inv_id: invId || '',
      inv_type: invType,
      bank_name: bankName || '',
      fd_receipt_no: fdReceiptNo,
      principal_amount: principalAmount ?? 0,
      maturity_amount: maturityAmount ?? 0,
      interest_rate: interestRate ?? 0,
      start_date: startDate || new Date().toISOString().slice(0, 10),
      maturity_date: maturityDate || new Date().toISOString().slice(0, 10),
      inv_status: rawStatus,
      reminder_days: reminderDays,
      name_on_fd: nameOnFd || '',
      nominies_on_fd: nominiesOnFd,
      inv_note: invNote,
      created_by: updatedBy || currentUser?.email || null,
      updated_by: updatedBy || currentUser?.email || null,
      updated_at: parsedUpdated
        ? `${parsedUpdated}T00:00:00Z`
        : new Date().toISOString(),
    },
  };
}

function mapRoomLeaseRow(r, currentUser) {
  const recordCode = cleanPlaceholder(r.record_id || r.record_code);
  const flatNo = cleanPlaceholder(r.flat_no);
  const ownerName = cleanPlaceholder(r.owner_name);

  const rawStart = cleanPlaceholder(r.start_date);
  const rawEnd = cleanPlaceholder(r.end_date);
  const startDate = parseFlexibleDate(rawStart);
  const endDate = parseFlexibleDate(rawEnd);

  const parsedNoc = parseAmount(r.noc_amount);
  const nocAmount = parsedNoc !== null ? parsedNoc : 2000;

  const financialYear =
    cleanPlaceholder(r.financial_year) ||
    (startDate ? startDate.slice(0, 4) : String(new Date().getFullYear()));

  const status = cleanPlaceholder(r.status) || 'Active';
  const paymentStatus = cleanPlaceholder(r.payment_status) || 'Pending';
  const agreementSubmit = cleanPlaceholder(r.agreement_submit) || 'No';
  const policeVerification = cleanPlaceholder(r.police_verification) || 'No';
  const ownerConfirmation = cleanPlaceholder(r.owner_confirmation) || 'Pending';

  const rentPersonName = cleanPlaceholder(r.rent_person_name);
  const rentPersonMobile = cleanPlaceholder(r.rent_person_mobile);
  const rentPersonDetails = cleanPlaceholder(r.rent_person_details);
  const agreementFileLink = cleanPlaceholder(r.agreement_file_link);
  const adminRemarks = cleanPlaceholder(r.admin_remarks);
  const ownerRemarks = cleanPlaceholder(r.owner_remarks);
  const refId = cleanPlaceholder(r.ref_id);
  const agentName = cleanPlaceholder(r.agent_name);
  const agentMobile = cleanPlaceholder(r.agent_mobile);

  const updatedBy = cleanPlaceholder(r.updated_by);
  const parsedUpdated = parseFlexibleDate(r.updated_on);

  const errors = [];
  const warnings = [];

  if (!recordCode) warnings.push('Missing Record_ID (record_code)');
  if (!flatNo) errors.push('Missing FLAT_No');
  if (!startDate) errors.push(`Invalid Start_Date "${rawStart || ''}"`);
  if (!endDate) errors.push(`Invalid End_Date "${rawEnd || ''}"`);
  if (parsedNoc === null) warnings.push('Missing NOC_Amount (default 2000)');
  if (updatedBy && !isValidEmail(updatedBy)) {
    warnings.push(`Non-email Updated_By "${updatedBy}"`);
  }

  return {
    errors,
    warnings,
    uniqueKey: recordCode,
    payload: {
      record_code: recordCode,
      flat_no: flatNo || '',
      owner_name: ownerName,
      start_date: startDate || new Date().toISOString().slice(0, 10),
      end_date: endDate || new Date().toISOString().slice(0, 10),
      noc_amount: nocAmount,
      financial_year: financialYear,
      status,
      payment_status: paymentStatus,
      agreement_submit: agreementSubmit,
      police_verification: policeVerification,
      agreement_file_link: agreementFileLink,
      rent_person_name: rentPersonName,
      rent_person_mobile: rentPersonMobile,
      rent_person_details: rentPersonDetails,
      owner_confirmation: ownerConfirmation,
      owner_remarks: ownerRemarks,
      admin_remarks: adminRemarks,
      agent_name: agentName,
      agent_mobile: agentMobile,
      ref_id: refId,
      updated_by: updatedBy || currentUser?.email || null,
      updated_on: parsedUpdated
        ? `${parsedUpdated}T00:00:00Z`
        : new Date().toISOString(),
    },
  };
}

function mapUserFlatRow(r, idx) {
  const flatNo = cleanPlaceholder(r.flat_no);
  const rawEmail = cleanPlaceholder(r.username || r.email);
  const fullName = cleanPlaceholder(r.full_name);
  const role = mapRole(r.role || r.global_role);
  const rawStatus = (cleanPlaceholder(r.status) || 'inactive').toLowerCase();
  const status = rawStatus === 'active' ? 'active' : 'inactive';
  const createdDate = parseFlexibleDate(r.created_date || r.created_at);
  const mobile = cleanMobile(r.mobile_no || r.mobile);
  const occupancy = mapOccupancy(r.occupancy);

  const errors = [];
  const warnings = [];

  if (!flatNo) errors.push('Missing FLAT_No');
  if (!fullName) errors.push('Missing Full_Name');

  let email = rawEmail ? rawEmail.toLowerCase() : '';
  if (!email) {
    const safeFlat = (flatNo || `row${idx}`).toLowerCase().replace(/[^a-z0-9]/g, '');
    email = `flat${safeFlat}@kokanvaibhav.local`;
    warnings.push(`Placeholder email: ${email}`);
  } else if (!isValidEmail(email)) {
    warnings.push(`Invalid email format "${email}"`);
  }

  if (!mobile) {
    warnings.push('Missing Mobile_No (set null)');
  }

  return {
    errors,
    warnings,
    uniqueKey: email,
    payload: {
      email,
      full_name: fullName || '',
      mobile,
      global_role: role,
      status,
      created_at: createdDate ? `${createdDate}T00:00:00Z` : new Date().toISOString(),
      member_type: 'Resident',
      designation: 'Resident',
      flat_no: flatNo || '',
      flat_role: role,
      occupancy,
    },
  };
}

export default function DataImportHubPage() {
  const { user, activeRole } = useAuth();
  const isSuperadmin =
    activeRole === ROLES.SUPERADMIN ||
    String(activeRole || '').toLowerCase() === 'superadmin';

  const [selectedModule, setSelectedModule] = useState('society_accounts');
  const [rawText, setRawText] = useState('');
  const [expectedCount, setExpectedCount] = useState('');
  const [convertOnlineToUpi, setConvertOnlineToUpi] = useState(true);
  const [confirmedCheck, setConfirmedCheck] = useState(false);
  const [showErrorsOnly, setShowErrorsOnly] = useState(false);
  const [showWarningsOnly, setShowWarningsOnly] = useState(false);

  const [parsedRows, setParsedRows] = useState([]);
  const [existingKeys, setExistingKeys] = useState(new Set());
  const [importing, setImporting] = useState(false);
  const [progress, setProgress] = useState({ done: 0, total: 0, failed: 0 });
  const [failedDetails, setFailedDetails] = useState([]);

  const isInv = selectedModule === 'investments';
  const isLease = selectedModule === 'room_leases';
  const isUsers = selectedModule === 'users_flats';

  const switchModule = (mod) => {
    setSelectedModule(mod);
    setParsedRows([]);
    setExistingKeys(new Set());
    setConfirmedCheck(false);
    setProgress({ done: 0, total: 0, failed: 0 });
    setFailedDetails([]);
    setRawText('');
    if (mod === 'society_accounts') setExpectedCount('2923');
    else if (mod === 'room_leases') setExpectedCount('112');
    else if (mod === 'users_flats') setExpectedCount('88');
    else setExpectedCount('');
  };

  const summary = useMemo(() => {
    let valid = 0;
    let invalid = 0;
    let warningsCount = 0;
    let duplicateDb = 0;
    let duplicateFile = 0;

    let incomeSum = 0;
    let incomePaidSum = 0;
    let incomePendingSum = 0;
    let incomeRequestedSum = 0;
    let expenseSum = 0;

    let principalSum = 0;
    let maturitySum = 0;

    let nocSum = 0;
    let activeUsers = 0;

    const seenIds = new Set();

    for (const r of parsedRows) {
      const isDupDb = r.uniqueKey && existingKeys.has(r.uniqueKey);
      const isDupFile = r.uniqueKey && seenIds.has(r.uniqueKey);
      if (r.uniqueKey) seenIds.add(r.uniqueKey);

      if (isDupDb) duplicateDb += 1;
      if (isDupFile) duplicateFile += 1;

      if (r.errors.length === 0) {
        valid += 1;
        if (isInv) {
          principalSum += Number(r.payload.principal_amount || 0);
          maturitySum += Number(r.payload.maturity_amount || 0);
        } else if (isLease) {
          nocSum += Number(r.payload.noc_amount || 0);
        } else if (isUsers) {
          if (r.payload.status === 'active') activeUsers += 1;
        } else {
          const amt = Number(r.payload.amount || 0);
          if (r.payload.type === 'Income') {
            incomeSum += amt;
            if (r.payload.status === 'Paid') incomePaidSum += amt;
            else if (r.payload.status === 'Pending') incomePendingSum += amt;
            else if (r.payload.status === 'Requested') incomeRequestedSum += amt;
          }
          if (r.payload.type === 'Expense') {
            expenseSum += amt;
          }
        }
      } else {
        invalid += 1;
      }
      warningsCount += r.warnings.length;
    }

    const expected = parseIntOrNull(expectedCount);
    const countMatches = expected !== null ? parsedRows.length === expected : true;

    return {
      total: parsedRows.length,
      valid,
      invalid,
      warningsCount,
      duplicateDb,
      duplicateFile,
      incomeSum,
      incomePaidSum,
      incomePendingSum,
      incomeRequestedSum,
      expenseSum,
      principalSum,
      maturitySum,
      nocSum,
      activeUsers,
      expected,
      countMatches,
    };
  }, [parsedRows, existingKeys, expectedCount, isInv, isLease, isUsers]);

  const visibleRows = useMemo(() => {
    const seenIds = new Set();
    return parsedRows
      .map((r) => {
        const dupDb = Boolean(r.uniqueKey && existingKeys.has(r.uniqueKey));
        const dupFile = Boolean(r.uniqueKey && seenIds.has(r.uniqueKey));
        if (r.uniqueKey) seenIds.add(r.uniqueKey);
        return { ...r, dupDb, dupFile };
      })
      .filter((r) => {
        if (showErrorsOnly && r.errors.length === 0) return false;
        if (showWarningsOnly && r.warnings.length === 0 && !r.dupDb && !r.dupFile) {
          return false;
        }
        return true;
      })
      .slice(0, 150);
  }, [parsedRows, existingKeys, showErrorsOnly, showWarningsOnly]);

  if (!isSuperadmin) {
    return (
      <div className="bg-white border border-rose-200 rounded-2xl p-6 text-center text-sm font-bold text-rose-700">
        Access denied. Superadmin only.
      </div>
    );
  }

  const checkExistingKeys = async (rows, mod) => {
    if (mod === 'users_flats') {
      const emails = Array.from(new Set(rows.map((r) => r.uniqueKey).filter(Boolean)));
      if (emails.length === 0) {
        setExistingKeys(new Set());
        return;
      }
      const { data, error } = await supabase.from('user_profiles').select('email');
      const found = new Set();
      if (!error && Array.isArray(data)) {
        data.forEach((d) => d.email && found.add(String(d.email).toLowerCase()));
      }
      setExistingKeys(found);
      return;
    }

    const table =
      mod === 'investments'
        ? 'investments'
        : mod === 'room_leases'
        ? 'room_leases'
        : 'society_accounts';
    const keyCol =
      mod === 'investments'
        ? 'inv_id'
        : mod === 'room_leases'
        ? 'record_code'
        : 'legacy_id';

    const ids = Array.from(new Set(rows.map((r) => r.uniqueKey).filter(Boolean)));
    if (ids.length === 0) {
      setExistingKeys(new Set());
      return;
    }
    const found = new Set();
    const CHUNK = 200;
    for (let i = 0; i < ids.length; i += CHUNK) {
      const slice = ids.slice(i, i + CHUNK);
      const { data, error } = await supabase
        .from(table)
        .select(keyCol)
        .in(keyCol, slice);
      if (!error && Array.isArray(data)) {
        data.forEach((d) => d[keyCol] && found.add(d[keyCol]));
      }
    }
    setExistingKeys(found);
  };

  const runDryParse = async (text) => {
    const matrix = parseDelimitedText(text);
    if (matrix.length < 2) {
      setParsedRows([]);
      showError('No data rows found', 'Header row + at least 1 data row required.');
      return;
    }
    const headers = matrix[0].map(normalizeHeader);
    const results = matrix.slice(1).map((cols, idx) => {
      const obj = {};
      headers.forEach((h, i) => {
        if (h) obj[h] = cols[i] ?? '';
      });
      const mapped = isInv
        ? mapInvestmentRow(obj, user)
        : isLease
        ? mapRoomLeaseRow(obj, user)
        : isUsers
        ? mapUserFlatRow(obj, idx + 2)
        : mapAccountRow(obj, user, convertOnlineToUpi);
      return {
        rowNo: idx + 2,
        raw: obj,
        payload: mapped.payload,
        errors: mapped.errors,
        warnings: mapped.warnings,
        uniqueKey: mapped.uniqueKey,
      };
    });
    setParsedRows(results);
    setConfirmedCheck(false);
    setProgress({ done: 0, total: 0, failed: 0 });
    setFailedDetails([]);
    await checkExistingKeys(results, selectedModule);
  };

  const handleFileUpload = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const content = String(reader.result || '');
      setRawText(content);
      runDryParse(content);
    };
    reader.readAsText(file, 'UTF-8');
  };

  const exportIssuesCsv = () => {
    const seenIds = new Set();
    const issueRows = parsedRows.filter((r) => {
      const dupDb = r.uniqueKey && existingKeys.has(r.uniqueKey);
      const dupFile = r.uniqueKey && seenIds.has(r.uniqueKey);
      if (r.uniqueKey) seenIds.add(r.uniqueKey);
      return r.errors.length > 0 || r.warnings.length > 0 || dupDb || dupFile;
    });
    if (issueRows.length === 0) return;

    const escapeCsv = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;
    const lines = [
      ['Row', 'Key_ID', 'Errors', 'Warnings', 'Updated_By'].join(','),
      ...issueRows.map((r) =>
        [
          r.rowNo,
          r.uniqueKey || '',
          r.errors.join(' | '),
          r.warnings.join(' | '),
          r.payload.updated_by || r.payload.email || '',
        ]
          .map(escapeCsv)
          .join(',')
      ),
    ];
    const blob = new Blob([lines.join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${selectedModule}_import_issues.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

   const executeUsersImport = async (rowsToInsert, label) => {
    if (!confirmedCheck) {
      showError(
        'Confirm first',
        'Tick the count & totals confirmation checkbox before importing.'
      );
      return;
    }
    if (rowsToInsert.length === 0) {
      showError('No valid rows', 'Fix errors first.');
      return;
    }

    const res = await Swal.fire({
      title: `${label}: ${rowsToInsert.length} rows?`,
      text: 'Imports unique profiles by email into user_profiles, then maps flats (with owner_name) in user_flats.',
      icon: 'warning',
      showCancelButton: true,
      confirmButtonColor: '#4f46e5',
      confirmButtonText: 'Start Import',
    });
    if (!res.isConfirmed) return;

    setImporting(true);
    setFailedDetails([]);
    let done = 0;
    let failed = 0;
    const errorsLog = [];
    setProgress({ done: 0, total: rowsToInsert.length, failed: 0 });

    try {
      const { data: existingProfs } = await supabase
        .from('user_profiles')
        .select('id, email');
      const emailToId = new Map();
      (existingProfs || []).forEach((p) => {
        if (p.email && p.id) emailToId.set(String(p.email).toLowerCase(), p.id);
      });

      const primaryAssigned = new Set();

      for (const r of rowsToInsert) {
        const p = r.payload;
        let userId = emailToId.get(p.email);

        if (!userId) {
          userId = crypto.randomUUID();
          const { error: profErr } = await supabase.from('user_profiles').insert({
            id: userId,
            email: p.email,
            full_name: p.full_name,
            mobile: p.mobile,
            global_role: p.global_role,
            status: p.status,
            created_at: p.created_at,
            member_type: p.member_type,
            designation: p.designation,
          });
          if (profErr) {
            failed += 1;
            errorsLog.push(`Row #${r.rowNo} (${p.email}): ${profErr.message}`);
            setProgress({ done, total: rowsToInsert.length, failed });
            continue;
          }
          emailToId.set(p.email, userId);
        }

        const isPrimary = !primaryAssigned.has(userId);
        primaryAssigned.add(userId);

        const { error: flatErr } = await supabase.from('user_flats').upsert(
          {
            user_id: userId,
            flat_no: p.flat_no,
            flat_role: p.flat_role,
            occupancy: p.occupancy,
            owner_name: p.full_name,
            is_primary: isPrimary,
          },
          { onConflict: 'user_id,flat_no' }
        );

        if (flatErr) {
          failed += 1;
          errorsLog.push(`Row #${r.rowNo} flat ${p.flat_no}: ${flatErr.message}`);
        } else {
          done += 1;
        }
        setProgress({ done, total: rowsToInsert.length, failed });
      }

      setFailedDetails(errorsLog);
      await checkExistingKeys(parsedRows, selectedModule);
      showSuccess(`Processed: ${done} | Failed rows: ${failed}`);
    } catch (err) {
      showError('Import error', err?.message);
    } finally {
      setImporting(false);
    }
  };



  const executeInsert = async (rowsToInsert, label) => {
    if (isUsers) {
      return executeUsersImport(rowsToInsert, label);
    }

    if (!confirmedCheck) {
      showError(
        'Confirm first',
        'Tick the count & totals confirmation checkbox before importing.'
      );
      return;
    }
    const payloads = rowsToInsert.map((r) => r.payload);
    if (payloads.length === 0) {
      showError('No valid rows', 'Fix errors first.');
      return;
    }

    const table = isInv
      ? 'investments'
      : isLease
      ? 'room_leases'
      : 'society_accounts';
    const conflictCol = isInv
      ? 'inv_id'
      : isLease
      ? 'record_code'
      : 'legacy_id';

    const res = await Swal.fire({
      title: `${label}: ${payloads.length} rows?`,
      text: isLease
        ? `Make sure room_leases triggers are DISABLED first! Uses upsert on ${conflictCol}.`
        : `Uses upsert on ${conflictCol} (ignoreDuplicates) in ${table}.`,
      icon: 'warning',
      showCancelButton: true,
      confirmButtonColor: '#4f46e5',
      confirmButtonText: 'Start Import',
    });
    if (!res.isConfirmed) return;

    setImporting(true);
    setFailedDetails([]);
    const CHUNK = 100;
    let done = 0;
    let failed = 0;
    const errorsLog = [];
    setProgress({ done: 0, total: payloads.length, failed: 0 });

    try {
      for (let i = 0; i < payloads.length; i += CHUNK) {
        const batch = payloads.slice(i, i + CHUNK);
        const { error } = await supabase
          .from(table)
          .upsert(batch, { onConflict: conflictCol, ignoreDuplicates: true });

        if (error) {
          failed += batch.length;
          errorsLog.push(`Batch ${Math.floor(i / CHUNK) + 1}: ${error.message}`);
        } else {
          done += batch.length;
        }
        setProgress({ done, total: payloads.length, failed });
      }
      setFailedDetails(errorsLog);
      await checkExistingKeys(parsedRows, selectedModule);
      showSuccess(`Processed: ${done} | Failed rows: ${failed}`);
    } catch (err) {
      showError('Import error', err?.message);
    } finally {
      setImporting(false);
    }
  };

  const validRows = useMemo(
    () => parsedRows.filter((r) => r.errors.length === 0),
    [parsedRows]
  );

  return (
    <div className="space-y-3">
      {/* Header */}
      <div className="bg-white border border-slate-200 rounded-2xl p-3.5 shadow-2xs space-y-2">
        <div className="flex items-center justify-between gap-2 flex-wrap">
          <div className="flex items-center gap-2">
            <Database className="w-5 h-5 text-indigo-600" />
            <div>
              <h1 className="text-sm sm:text-base font-black text-slate-900">
                Data Import Hub — {selectedModule} (Dry-Run)
              </h1>
              <p className="text-[11px] text-slate-500">
                Verify row count, totals, duplicates &amp; formats before DB insert.
              </p>
            </div>
          </div>
          <div className="flex items-center gap-1.5 flex-wrap">
            <button
              type="button"
              onClick={() => switchModule('society_accounts')}
              className={`px-3 py-1.5 rounded-xl text-xs font-extrabold cursor-pointer ${
                !isInv && !isLease && !isUsers
                  ? 'bg-indigo-600 text-white'
                  : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
              }`}
            >
              society_accounts
            </button>
            <button
              type="button"
              onClick={() => switchModule('investments')}
              className={`px-3 py-1.5 rounded-xl text-xs font-extrabold cursor-pointer ${
                isInv
                  ? 'bg-indigo-600 text-white'
                  : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
              }`}
            >
              investments
            </button>
            <button
              type="button"
              onClick={() => switchModule('room_leases')}
              className={`px-3 py-1.5 rounded-xl text-xs font-extrabold cursor-pointer ${
                isLease
                  ? 'bg-indigo-600 text-white'
                  : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
              }`}
            >
              room_leases
            </button>
            <button
              type="button"
              onClick={() => switchModule('users_flats')}
              className={`px-3 py-1.5 rounded-xl text-xs font-extrabold cursor-pointer ${
                isUsers
                  ? 'bg-indigo-600 text-white'
                  : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
              }`}
            >
              users_flats
            </button>
          </div>
        </div>

        {/* Trigger warning banner for room_leases */}
        {isLease && (
          <div className="p-2.5 rounded-xl bg-amber-50 border border-amber-300 text-[11px] text-amber-950 space-y-1">
            <div className="font-extrabold flex items-center gap-1.5">
              <AlertTriangle className="w-3.5 h-3.5 text-amber-700 shrink-0" />
              <span>Important: Disable triggers BEFORE importing room_leases (prevents duplicate NOC entries &amp; notifications)</span>
            </div>
            <pre className="bg-amber-100/70 rounded-lg p-2 font-mono text-[10px] overflow-x-auto">
{`-- Run BEFORE import:
ALTER TABLE public.room_leases DISABLE TRIGGER trg_room_leases_after_insert_noc;
ALTER TABLE public.room_leases DISABLE TRIGGER trg_notify_room_leases_after_insert;

-- Run AFTER import:
ALTER TABLE public.room_leases ENABLE TRIGGER trg_room_leases_after_insert_noc;
ALTER TABLE public.room_leases ENABLE TRIGGER trg_notify_room_leases_after_insert;`}
            </pre>
          </div>
        )}

        {/* Info banner for users_flats */}
        {isUsers && (
          <div className="p-2.5 rounded-xl bg-sky-50 border border-sky-200 text-[11px] text-sky-950">
            <strong>Note:</strong> Missing emails get a temporary placeholder (
            <code>flat&lt;no&gt;@kokanvaibhav.local</code>). Duplicate emails share 1{' '}
            <code>user_profiles</code> record and multiple <code>user_flats</code> rows.
          </div>
        )}

        {/* Options */}
        <div className="flex flex-wrap items-center gap-3 text-xs pt-1">
          <label className="inline-flex items-center gap-1.5 font-semibold text-slate-700">
            <span>Expected Sheet Rows:</span>
            <input
              type="number"
              value={expectedCount}
              onChange={(e) => setExpectedCount(e.target.value)}
              placeholder="optional"
              className="w-24 rounded-lg border border-slate-300 px-2 py-1 text-xs font-mono"
            />
          </label>

          {!isInv && !isLease && !isUsers && (
            <label className="inline-flex items-center gap-1.5 font-semibold text-slate-700 cursor-pointer">
              <input
                type="checkbox"
                checked={convertOnlineToUpi}
                onChange={(e) => setConvertOnlineToUpi(e.target.checked)}
              />
              <span>Convert Mode &quot;Online&quot; → &quot;UPI&quot; (keep &quot;Cash BL&quot;)</span>
            </label>
          )}
        </div>
      </div>

      {/* Input */}
      <div className="bg-white border border-slate-200 rounded-2xl p-3.5 space-y-2.5">
        <div className="flex flex-wrap items-center gap-2">
          <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-indigo-50 hover:bg-indigo-100 border border-indigo-200 text-indigo-700 text-xs font-extrabold cursor-pointer">
            <Upload className="w-3.5 h-3.5" />
            <span>Upload CSV / TSV / PIPE</span>
            <input
              type="file"
              accept=".csv,.tsv,.txt"
              onChange={handleFileUpload}
              className="hidden"
            />
          </label>

          <button
            type="button"
            onClick={() => runDryParse(rawText)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-extrabold cursor-pointer"
          >
            <FileSpreadsheet className="w-3.5 h-3.5" />
            <span>Dry-Run Preview</span>
          </button>

          {parsedRows.length > 0 && (
            <button
              type="button"
              onClick={exportIssuesCsv}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-amber-50 hover:bg-amber-100 border border-amber-200 text-amber-800 text-xs font-extrabold cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Export Issues CSV</span>
            </button>
          )}

          {rawText && (
            <button
              type="button"
              onClick={() => {
                setRawText('');
                setParsedRows([]);
                setExistingKeys(new Set());
                setConfirmedCheck(false);
                setProgress({ done: 0, total: 0, failed: 0 });
                setFailedDetails([]);
              }}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-rose-50 text-rose-700 text-xs font-bold cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>Clear</span>
            </button>
          )}
        </div>

        <textarea
          rows={5}
          value={rawText}
          onChange={(e) => setRawText(e.target.value)}
          placeholder={
            isInv
              ? 'Paste Google Sheet investments rows (Inv_ID, Inv_Type, Bank_Name, ...) here...'
              : isLease
              ? 'Paste Google Sheet room_leases rows (Record_ID, FLAT_No, Owner_Name, Start_Date, ...) here...'
              : isUsers
              ? 'Paste CSV rows (Username, Full_Name, Role, Status, Created_Date, FLAT_No, Mobile_No, Occupancy) here...'
              : 'Paste Google Sheet society_accounts rows (CSV, TSV, or | pipe-delimited with header row)...'
          }
          className="w-full rounded-xl border border-slate-300 p-2.5 text-[11px] font-mono focus:outline-none focus:border-indigo-500"
        />
      </div>

      {/* Dry-Run Summary & Confirmation Gate */}
      {parsedRows.length > 0 && (
        <div className="bg-white border border-slate-200 rounded-2xl p-3.5 space-y-3">
          <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-2 text-xs">
            <div className="p-2 rounded-xl bg-slate-50 border border-slate-200">
              <div className="text-[10px] text-slate-500 font-bold">Rows Parsed</div>
              <div
                className={`font-black ${
                  summary.countMatches ? 'text-emerald-700' : 'text-amber-700'
                }`}
              >
                {summary.total} {summary.expected !== null ? `/ ${summary.expected}` : ''}
              </div>
            </div>
            <div className="p-2 rounded-xl bg-emerald-50 border border-emerald-200">
              <div className="text-[10px] text-emerald-700 font-bold">Valid</div>
              <div className="font-black text-emerald-800">{summary.valid}</div>
            </div>
            <div className="p-2 rounded-xl bg-rose-50 border border-rose-200">
              <div className="text-[10px] text-rose-700 font-bold">Errors</div>
              <div className="font-black text-rose-800">{summary.invalid}</div>
            </div>
            <div className="p-2 rounded-xl bg-amber-50 border border-amber-200">
              <div className="text-[10px] text-amber-800 font-bold">Warnings</div>
              <div className="font-black text-amber-900">{summary.warningsCount}</div>
            </div>
            <div className="p-2 rounded-xl bg-violet-50 border border-violet-200">
              <div className="text-[10px] text-violet-700 font-bold">Dup (DB / File)</div>
              <div className="font-black text-violet-900">
                {summary.duplicateDb} / {summary.duplicateFile}
              </div>
            </div>

            {isInv ? (
              <>
                <div className="p-2 rounded-xl bg-sky-50 border border-sky-200">
                  <div className="text-[10px] text-sky-700 font-bold">Principal Sum</div>
                  <div className="font-black text-sky-900">
                    ₹{summary.principalSum.toLocaleString('en-IN')}
                  </div>
                </div>
                <div className="p-2 rounded-xl bg-emerald-50 border border-emerald-200">
                  <div className="text-[10px] text-emerald-700 font-bold">Maturity Sum</div>
                  <div className="font-black text-emerald-900">
                    ₹{summary.maturitySum.toLocaleString('en-IN')}
                  </div>
                </div>
              </>
            ) : isLease ? (
              <div className="p-2 rounded-xl bg-sky-50 border border-sky-200 col-span-2">
                <div className="text-[10px] text-sky-700 font-bold">Total NOC Amount</div>
                <div className="font-black text-sky-900">
                  ₹{summary.nocSum.toLocaleString('en-IN')}
                </div>
              </div>
            ) : isUsers ? (
              <div className="p-2 rounded-xl bg-sky-50 border border-sky-200 col-span-2">
                <div className="text-[10px] text-sky-700 font-bold">Active / Inactive</div>
                <div className="font-black text-sky-900">
                  {summary.activeUsers} Active / {summary.valid - summary.activeUsers} Inactive
                </div>
              </div>
            ) : (
              <>
                <div className="p-2 rounded-xl bg-sky-50 border border-sky-200">
                  <div className="text-[10px] text-sky-700 font-bold">Income Sum</div>
                  <div className="font-black text-sky-900">
                    ₹{summary.incomeSum.toLocaleString('en-IN')}
                  </div>
                  <div className="text-[9px] text-sky-700 font-semibold leading-tight mt-0.5">
                    Paid: ₹{summary.incomePaidSum.toLocaleString('en-IN')} | Pend: ₹
                    {summary.incomePendingSum.toLocaleString('en-IN')} | Req: ₹
                    {summary.incomeRequestedSum.toLocaleString('en-IN')}
                  </div>
                </div>
                <div className="p-2 rounded-xl bg-orange-50 border border-orange-200">
                  <div className="text-[10px] text-orange-700 font-bold">Expense Sum</div>
                  <div className="font-black text-orange-900">
                    ₹{summary.expenseSum.toLocaleString('en-IN')}
                  </div>
                </div>
              </>
            )}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-slate-100">
            <div className="flex flex-wrap items-center gap-3 text-xs">
              <label className="inline-flex items-center gap-1.5 font-bold text-slate-800 cursor-pointer">
                <input
                  type="checkbox"
                  checked={confirmedCheck}
                  onChange={(e) => setConfirmedCheck(e.target.checked)}
                />
                <span>
                  I checked row count, totals &amp; warnings
                  {isLease ? ' (and disabled triggers)' : ''} — allow DB import
                </span>
              </label>

              <label className="inline-flex items-center gap-1 text-[11px] text-rose-700 font-bold cursor-pointer">
                <input
                  type="checkbox"
                  checked={showErrorsOnly}
                  onChange={(e) => setShowErrorsOnly(e.target.checked)}
                />
                <span>Errors only</span>
              </label>

              <label className="inline-flex items-center gap-1 text-[11px] text-amber-800 font-bold cursor-pointer">
                <input
                  type="checkbox"
                  checked={showWarningsOnly}
                  onChange={(e) => setShowWarningsOnly(e.target.checked)}
                />
                <span>Warnings / Dups only</span>
              </label>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={importing || !confirmedCheck || validRows.length === 0}
                onClick={() => executeInsert(validRows.slice(0, 5), 'Test 5 Valid Rows')}
                className="px-3 py-1.5 rounded-xl bg-indigo-50 hover:bg-indigo-100 border border-indigo-200 disabled:opacity-50 text-indigo-700 text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <FlaskConical className="w-3.5 h-3.5" />
                <span>Test 5 Rows</span>
              </button>

              <button
                type="button"
                disabled={importing || !confirmedCheck || validRows.length === 0}
                onClick={() => executeInsert(validRows, 'Full Batch Import')}
                className="px-3.5 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Play className="w-3.5 h-3.5" />
                <span>
                  {importing
                    ? `Importing ${progress.done}/${progress.total}...`
                    : `Import ${validRows.length} Valid Rows`}
                </span>
              </button>
            </div>
          </div>

          {progress.total > 0 && (
            <div className="text-[11px] font-bold text-slate-700">
              Processed: {progress.done} | Failed Rows: {progress.failed} | Total: {progress.total}
            </div>
          )}

          {failedDetails.length > 0 && (
            <div className="bg-rose-50 border border-rose-200 rounded-xl p-2.5 text-[11px] text-rose-700 space-y-1">
              {failedDetails.map((msg, i) => (
                <div key={i} className="font-mono">
                  {msg}
                </div>
              ))}
            </div>
          )}

          <div className="overflow-x-auto border border-slate-200 rounded-xl">
            <table className="w-full text-left text-[11px] border-collapse">
              <thead className="bg-slate-50 border-b border-slate-200">
                {isInv ? (
                  <tr>
                    <th className="py-1.5 px-2 font-extrabold">Row</th>
                    <th className="py-1.5 px-2 font-extrabold">Status</th>
                    <th className="py-1.5 px-2 font-extrabold">Inv ID</th>
                    <th className="py-1.5 px-2 font-extrabold">Bank / Type</th>
                    <th className="py-1.5 px-2 font-extrabold">Principal</th>
                    <th className="py-1.5 px-2 font-extrabold">Maturity</th>
                    <th className="py-1.5 px-2 font-extrabold">Start → Maturity</th>
                    <th className="py-1.5 px-2 font-extrabold">Rate / Status</th>
                    <th className="py-1.5 px-2 font-extrabold">Name on FD</th>
                  </tr>
                ) : isLease ? (
                  <tr>
                    <th className="py-1.5 px-2 font-extrabold">Row</th>
                    <th className="py-1.5 px-2 font-extrabold">Status</th>
                    <th className="py-1.5 px-2 font-extrabold">Record Code</th>
                    <th className="py-1.5 px-2 font-extrabold">Flat</th>
                    <th className="py-1.5 px-2 font-extrabold">Owner / Tenant</th>
                    <th className="py-1.5 px-2 font-extrabold">Start → End</th>
                    <th className="py-1.5 px-2 font-extrabold">NOC / FY</th>
                    <th className="py-1.5 px-2 font-extrabold">Status / Pay</th>
                    <th className="py-1.5 px-2 font-extrabold">Updated By</th>
                  </tr>
                ) : isUsers ? (
                  <tr>
                    <th className="py-1.5 px-2 font-extrabold">Row</th>
                    <th className="py-1.5 px-2 font-extrabold">Status</th>
                    <th className="py-1.5 px-2 font-extrabold">Flat</th>
                    <th className="py-1.5 px-2 font-extrabold">Full Name</th>
                    <th className="py-1.5 px-2 font-extrabold">Email (Username)</th>
                    <th className="py-1.5 px-2 font-extrabold">Mobile</th>
                    <th className="py-1.5 px-2 font-extrabold">Role / Status</th>
                    <th className="py-1.5 px-2 font-extrabold">Occupancy</th>
                  </tr>
                ) : (
                  <tr>
                    <th className="py-1.5 px-2 font-extrabold">Row</th>
                    <th className="py-1.5 px-2 font-extrabold">Status</th>
                    <th className="py-1.5 px-2 font-extrabold">Legacy ID</th>
                    <th className="py-1.5 px-2 font-extrabold">Date</th>
                    <th className="py-1.5 px-2 font-extrabold">Type</th>
                    <th className="py-1.5 px-2 font-extrabold">Flat</th>
                    <th className="py-1.5 px-2 font-extrabold">Amount</th>
                    <th className="py-1.5 px-2 font-extrabold">Mode / Status</th>
                    <th className="py-1.5 px-2 font-extrabold">Updated By</th>
                  </tr>
                )}
              </thead>
              <tbody className="divide-y divide-slate-100">
                {visibleRows.map((r) => (
                  <tr
                    key={r.rowNo}
                    className={
                      r.errors.length > 0
                        ? 'bg-rose-50/70'
                        : r.dupDb || r.dupFile || r.warnings.length > 0
                        ? 'bg-amber-50/50'
                        : 'hover:bg-slate-50'
                    }
                  >
                    <td className="py-1.5 px-2 font-bold text-slate-500">#{r.rowNo}</td>
                    <td className="py-1.5 px-2 whitespace-nowrap">
                      {r.errors.length > 0 ? (
                        <span className="inline-flex items-center gap-1 text-rose-700 font-bold">
                          <AlertTriangle className="w-3 h-3" />
                          {r.errors.join(', ')}
                        </span>
                      ) : r.dupDb ? (
                        <span className="text-violet-700 font-extrabold">DUP IN DB</span>
                      ) : r.dupFile ? (
                        <span className="text-violet-700 font-extrabold">DUP IN FILE</span>
                      ) : r.warnings.length > 0 ? (
                        <span className="text-amber-800 font-bold">
                          {r.warnings.join(', ')}
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 text-emerald-700 font-extrabold">
                          <CheckCircle2 className="w-3 h-3" />
                          OK
                        </span>
                      )}
                    </td>

                    {isInv ? (
                      <>
                        <td className="py-1.5 px-2 font-mono text-[10px]">
                          {r.uniqueKey || '-'}
                        </td>
                        <td className="py-1.5 px-2">
                          {r.payload.bank_name} ({r.payload.inv_type})
                        </td>
                        <td className="py-1.5 px-2 font-bold">
                          {r.payload.principal_amount}
                        </td>
                        <td className="py-1.5 px-2 font-bold">
                          {r.payload.maturity_amount}
                        </td>
                        <td className="py-1.5 px-2 whitespace-nowrap">
                          {r.payload.start_date} → {r.payload.maturity_date}
                        </td>
                        <td className="py-1.5 px-2 whitespace-nowrap">
                          {r.payload.interest_rate}% / {r.payload.inv_status}
                        </td>
                        <td className="py-1.5 px-2 max-w-[160px] truncate">
                          {r.payload.name_on_fd}
                        </td>
                      </>
                    ) : isLease ? (
                      <>
                        <td className="py-1.5 px-2 font-mono text-[10px]">
                          {r.uniqueKey || '-'}
                        </td>
                        <td className="py-1.5 px-2 font-bold">{r.payload.flat_no}</td>
                        <td className="py-1.5 px-2 max-w-[180px] truncate">
                          {r.payload.owner_name || '-'}
                          {r.payload.rent_person_name
                            ? ` / ${r.payload.rent_person_name}`
                            : ''}
                        </td>
                        <td className="py-1.5 px-2 whitespace-nowrap">
                          {r.payload.start_date} → {r.payload.end_date}
                        </td>
                        <td className="py-1.5 px-2 whitespace-nowrap">
                          ₹{r.payload.noc_amount} / {r.payload.financial_year}
                        </td>
                        <td className="py-1.5 px-2 whitespace-nowrap">
                          {r.payload.status} / {r.payload.payment_status}
                        </td>
                        <td className="py-1.5 px-2 max-w-[160px] truncate">
                          {r.payload.updated_by || '-'}
                        </td>
                      </>
                    ) : isUsers ? (
                      <>
                        <td className="py-1.5 px-2 font-bold">{r.payload.flat_no}</td>
                        <td className="py-1.5 px-2 max-w-[180px] truncate">
                          {r.payload.full_name}
                        </td>
                        <td className="py-1.5 px-2 font-mono text-[10px] max-w-[190px] truncate">
                          {r.payload.email}
                        </td>
                        <td className="py-1.5 px-2 whitespace-nowrap">
                          {r.payload.mobile || '-'}
                        </td>
                        <td className="py-1.5 px-2 whitespace-nowrap">
                          {r.payload.global_role} / {r.payload.status}
                        </td>
                        <td className="py-1.5 px-2 whitespace-nowrap">
                          {r.payload.occupancy}
                        </td>
                      </>
                    ) : (
                      <>
                        <td className="py-1.5 px-2 font-mono text-[10px]">
                          {r.uniqueKey || '-'}
                        </td>
                        <td className="py-1.5 px-2 whitespace-nowrap">{r.payload.date}</td>
                        <td className="py-1.5 px-2">{r.payload.type}</td>
                        <td className="py-1.5 px-2">{r.payload.flat_no || '-'}</td>
                        <td className="py-1.5 px-2 font-bold">{r.payload.amount}</td>
                        <td className="py-1.5 px-2 whitespace-nowrap">
                          {r.payload.mode} / {r.payload.status}
                        </td>
                        <td className="py-1.5 px-2 max-w-[180px] truncate">
                          {r.payload.updated_by || '-'}
                        </td>
                      </>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
