// src/components/accounts/AccountEntryModal.jsx
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Landmark, Plus, Tag, X } from 'lucide-react';
import { supabase } from '../../config/supabaseClient';
import {
  buildAccountEndpointOptions,
  buildBankAccountOptions,
  getSystemYear,
  isTransferMode,
  normalizeBankCode,
  TRANSFER_MODES,
} from '../../utils/accountsHelpers';
import { showError, showSuccess, showWarning } from '../../utils/alert';

const UPPER_ACRONYMS = new Set([
  'NOC',
  'FD',
  'SBI',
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

const TRANSFER_CATEGORIES = [
  'Cash Deposit to Bank',
  'Bank Withdrawal to Cash',
  'Bank to Bank Transfer',
  'Bank to Investment / FD',
  'Investment / FD to Bank',
];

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

function normalizeTransactionRef(ref = '') {
  return String(ref || '').trim().toUpperCase();
}

function isCashModeValue(mode = '') {
  const m = String(mode || '').trim().toLowerCase();
  return m === 'cash' || m === 'रोख';
}

function inferTransferMode(fromAcc = '', toAcc = '', fallback = 'Bank to Bank') {
  const from = String(fromAcc || '').trim().toUpperCase();
  const to = String(toAcc || '').trim().toUpperCase();
  if (!from || !to) return fallback;
  if (to === 'INVESTMENT_FD' && from !== 'INVESTMENT_FD') return 'Bank to Investment';
  if (from === 'INVESTMENT_FD' && to !== 'INVESTMENT_FD') return 'Investment to Bank';
  if (from === 'CASH' && to !== 'CASH') return 'Cash to Bank';
  if (to === 'CASH' && from !== 'CASH') return 'Bank to Cash';
  if (from !== 'CASH' && to !== 'CASH') return 'Bank to Bank';
  return fallback;
}

function getTransferModeLabel(mode) {
  if (mode === 'Cash to Bank') return 'Cash → Bank/UPI';
  if (mode === 'Bank to Cash') return 'Bank/UPI → Cash';
  if (mode === 'Bank to Investment') return 'Bank → Investment / FD';
  if (mode === 'Investment to Bank') return 'Investment / FD → Bank';
  return 'Bank → Bank';
}

function buildAutoEditReason(snapshot, current, isMarathi) {
  if (!snapshot || !current) return '';
  const changes = [];

  const oldAmt = Number(snapshot.amount) || 0;
  const newAmt = Number(current.amount) || 0;
  if (oldAmt !== newAmt) {
    changes.push(
      isMarathi
        ? `रक्कम: ₹${oldAmt.toLocaleString('en-IN')} → ₹${newAmt.toLocaleString('en-IN')}`
        : `Amount: ₹${oldAmt.toLocaleString('en-IN')} → ₹${newAmt.toLocaleString('en-IN')}`
    );
  }

  const oldMode = String(snapshot.mode || '').trim();
  const newMode = String(current.mode || '').trim();
  if (oldMode !== newMode) {
    changes.push(isMarathi ? `मोड: ${oldMode} → ${newMode}` : `Mode: ${oldMode} → ${newMode}`);
  }

  const oldStatus = String(snapshot.status || '').trim();
  const newStatus = String(current.status || '').trim();
  if (oldStatus !== newStatus) {
    changes.push(
      isMarathi ? `स्टेटस: ${oldStatus} → ${newStatus}` : `Status: ${oldStatus} → ${newStatus}`
    );
  }

  const oldCat = String(snapshot.category || '').trim();
  const newCat = String(current.category || '').trim();
  if (oldCat !== newCat) {
    changes.push(
      isMarathi ? `कॅटेगरी: ${oldCat} → ${newCat}` : `Category: ${oldCat} → ${newCat}`
    );
  }

  const oldDate = String(snapshot.date || '').trim();
  const newDate = String(current.date || '').trim();
  if (oldDate !== newDate) {
    changes.push(isMarathi ? `तारीख: ${oldDate} → ${newDate}` : `Date: ${oldDate} → ${newDate}`);
  }

  const oldFlat = String(snapshot.flat_no || '').trim();
  const newFlat = String(current.flat_no || '').trim();
  if (oldFlat !== newFlat) {
    changes.push(isMarathi ? `फ्लॅट: ${oldFlat || '-'} → ${newFlat || '-'}` : `Flat: ${oldFlat || '-'} → ${newFlat || '-'}`);
  }

  const oldFrom = String(snapshot.from_account || '').trim();
  const newFrom = String(current.from_account || '').trim();
  if (oldFrom !== newFrom) {
    changes.push(`From: ${oldFrom || '-'} → ${newFrom || '-'}`);
  }

  const oldTo = String(snapshot.to_account || '').trim();
  const newTo = String(current.to_account || '').trim();
  if (oldTo !== newTo) {
    changes.push(`To: ${oldTo || '-'} → ${newTo || '-'}`);
  }

  const oldInv = normalizeInvoiceNo(snapshot.invoice_no);
  const newInv = normalizeInvoiceNo(current.invoice_no);
  if (oldInv !== newInv) {
    changes.push(isMarathi ? 'पावती बदलली' : 'Invoice updated');
  }

  const oldRef = normalizeTransactionRef(snapshot.transaction_ref);
  const newRef = normalizeTransactionRef(current.transaction_ref);
  if (oldRef !== newRef) {
    changes.push(isMarathi ? 'Txn Ref बदलला' : 'Txn Ref updated');
  }

  // Only flag that description/note changed; do not dump long text
  const oldDesc = String(snapshot.description || '').trim();
  const newDesc = String(current.description || '').trim();
  if (oldDesc !== newDesc) {
    changes.push(isMarathi ? 'तपशील (Description) बदलला' : 'Description updated');
  }

  const oldNote = String(snapshot.note || '').trim();
  const newNote = String(current.note || '').trim();
  if (oldNote !== newNote) {
    changes.push(isMarathi ? 'टीप (Note) बदलली' : 'Note updated');
  }

  return changes.join(' | ');
}

export default function AccountEntryModal({
  open,
  onClose,
  initialForm,
  categoriesByType,
  onAddCustomCategory,
  societyFlats = [],
  bankAccounts = [],
  isMarathi,
  isSuperadmin,
  actorName,
  actorId = null,
  onSaved,
}) {
  const [form, setForm] = useState(initialForm);
  const [saving, setSaving] = useState(false);
  const [creatingCategory, setCreatingCategory] = useState(false);
  const [newCategoryDraft, setNewCategoryDraft] = useState('');
  const [editReason, setEditReason] = useState('');

  const [customBanks, setCustomBanks] = useState([]);
  const [addingBankTarget, setAddingBankTarget] = useState(null);
  const [newBankDraft, setNewBankDraft] = useState('');

  const [fdMaturityMode, setFdMaturityMode] = useState(false);
  const [fdCreditAmount, setFdCreditAmount] = useState('');
  const [fdPrincipalAmount, setFdPrincipalAmount] = useState('');
  const [fdBankAccount, setFdBankAccount] = useState('POST_SAVINGS');

  const wasOpenRef = useRef(false);
  const initialSnapshotRef = useRef(null);
  const reasonDirtyRef = useRef(false);

  const bankAccountsKey = useMemo(
    () =>
      (Array.isArray(bankAccounts) ? bankAccounts : [])
        .map((b) => (typeof b === 'string' ? b : b?.code || b?.account_key || b?.name || ''))
        .join('|'),
    [bankAccounts]
  );

  const bankOptions = useMemo(
    () => buildBankAccountOptions([...bankAccounts, ...customBanks]),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [bankAccountsKey, customBanks]
  );

  const endpointOptions = useMemo(
    () => buildAccountEndpointOptions([...bankAccounts, ...customBanks]),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [bankAccountsKey, customBanks]
  );

  useEffect(() => {
    if (open && !wasOpenRef.current) {
      const isNew = !initialForm?.id;
      const nextMode = initialForm?.mode || 'UPI';
      const nextFrom =
        normalizeBankCode(initialForm?.from_account) ||
        initialForm?.from_account ||
        (initialForm?.type === 'Transfer'
          ? 'CASH'
          : initialForm?.type === 'Expense' && !isCashModeValue(nextMode)
          ? 'SARASWAT_BANK'
          : '');
      const nextTo =
        normalizeBankCode(initialForm?.to_account) ||
        initialForm?.to_account ||
        (initialForm?.type === 'Transfer'
          ? 'SARASWAT_BANK'
          : initialForm?.type === 'Income' && !isCashModeValue(nextMode)
          ? 'SARASWAT_BANK'
          : '');

      const prepared = isNew
        ? {
            ...initialForm,
            mode:
              initialForm?.type === 'Transfer'
                ? inferTransferMode(nextFrom, nextTo, 'Cash to Bank')
                : nextMode,
            transaction_ref: initialForm?.transaction_ref || '',
            from_account: nextFrom,
            to_account: nextTo,
            status: 'Pending',
          }
        : {
            ...initialForm,
            transaction_ref: initialForm?.transaction_ref || '',
            from_account: nextFrom,
            to_account: nextTo,
          };

      setForm(prepared);
      initialSnapshotRef.current = isNew ? null : { ...prepared };
      reasonDirtyRef.current = false;
      setCreatingCategory(false);
      setNewCategoryDraft('');
      setAddingBankTarget(null);
      setNewBankDraft('');
      setEditReason('');
      setFdMaturityMode(false);
      setFdCreditAmount('');
      setFdPrincipalAmount('');
      setFdBankAccount('POST_SAVINGS');
    }
    wasOpenRef.current = open;
  }, [open, initialForm]);

  useEffect(() => {
    if (!open || !form?.id || !initialSnapshotRef.current || reasonDirtyRef.current) return;
    const autoReason = buildAutoEditReason(initialSnapshotRef.current, form, isMarathi);
    setEditReason(autoReason);
  }, [open, form, isMarathi]);

  if (!open || !form) return null;

  const isEditing = Boolean(form.id);
  const isTransfer = String(form.type || '').toLowerCase() === 'transfer';
  const isIncome = form.type === 'Income';
  const canUseFdPreset = !isEditing && isIncome && !isTransfer;
  const isCashSelected = isCashModeValue(form.mode);
  const activeCategories = isTransfer
    ? TRANSFER_CATEGORIES
    : categoriesByType?.[form.type] || [];

  const fdCreditNum = Math.max(0, Number(fdCreditAmount) || 0);
  const fdPrincipalNum = Math.max(0, Number(fdPrincipalAmount) || 0);
  const fdInterestNum = Math.max(0, Math.round((fdCreditNum - fdPrincipalNum) * 100) / 100);

  const handleTypeSwitch = (nextType) => {
    setFdMaturityMode(false);
    setCreatingCategory(false);
    setNewCategoryDraft('');
    setAddingBankTarget(null);
    setNewBankDraft('');

    if (nextType === 'Transfer') {
      const nextFrom = form.from_account || 'CASH';
      const nextTo = form.to_account || 'SARASWAT_BANK';
      setForm((f) => ({
        ...f,
        type: 'Transfer',
        category: TRANSFER_CATEGORIES.includes(f.category)
          ? f.category
          : TRANSFER_CATEGORIES[0],
        from_account: nextFrom,
        to_account: nextTo,
        mode: inferTransferMode(nextFrom, nextTo, isTransferMode(f.mode) ? f.mode : 'Cash to Bank'),
        status: 'Paid',
        flat_no: '',
      }));
      return;
    }

    const list = categoriesByType?.[nextType] || [];
    const nextMode = isTransferMode(form.mode) ? 'UPI' : form.mode;
    setForm((f) => ({
      ...f,
      type: nextType,
      category: list.includes(f.category) ? f.category : list[0] || '',
      mode: nextMode,
      from_account:
        nextType === 'Expense' && !isCashModeValue(nextMode)
          ? f.from_account || 'SARASWAT_BANK'
          : '',
      to_account:
        nextType === 'Income' && !isCashModeValue(nextMode)
          ? f.to_account || 'SARASWAT_BANK'
          : '',
    }));
  };

  const handleTransferAccountChange = (field, value) => {
    setForm((f) => {
      const nextFrom = field === 'from_account' ? value : f.from_account;
      const nextTo = field === 'to_account' ? value : f.to_account;
      return {
        ...f,
        [field]: value,
        mode: inferTransferMode(nextFrom, nextTo, f.mode),
      };
    });
  };

  const handleModeChange = (nextMode) => {
    const cash = isCashModeValue(nextMode);
    setForm((f) => ({
      ...f,
      mode: nextMode,
      from_account:
        f.type === 'Expense' ? (cash ? '' : f.from_account || 'SARASWAT_BANK') : f.from_account,
      to_account:
        f.type === 'Income' ? (cash ? '' : f.to_account || 'SARASWAT_BANK') : f.to_account,
    }));
  };

  const handleAddCustomBank = (target) => {
    const cleanLabel = String(newBankDraft || '').trim();
    const code = normalizeBankCode(cleanLabel);
    if (!code) {
      showWarning(
        isMarathi ? 'बँकेचे नाव टाका' : 'Enter Bank Name',
        isMarathi ? 'कृपया नवीन बँकेचे नाव भरा.' : 'Please enter a new bank name.'
      );
      return;
    }

    setCustomBanks((prev) => [
      ...prev.filter((b) => b.code !== code),
      { code, name: toProperCase(cleanLabel) || code },
    ]);

    if (target === 'from') handleTransferAccountChange('from_account', code);
    else if (target === 'to') handleTransferAccountChange('to_account', code);
    else if (target === 'income_to') setForm((f) => ({ ...f, to_account: code }));
    else if (target === 'expense_from') setForm((f) => ({ ...f, from_account: code }));

    setNewBankDraft('');
    setAddingBankTarget(null);
  };

  const handleCreateCategory = () => {
    const clean = toProperCase(newCategoryDraft);
    if (!clean) {
      showWarning(
        isMarathi ? 'कॅटेगरीचे नाव टाका' : 'Enter Category Name',
        isMarathi ? 'कृपया नवीन कॅटेगरीचे नाव भरा.' : 'Please type a category name.'
      );
      return;
    }
    if (!isTransfer && typeof onAddCustomCategory === 'function') {
      onAddCustomCategory(form.type, clean);
    }
    setForm((f) => ({ ...f, category: clean }));
    setNewCategoryDraft('');
    setCreatingCategory(false);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();

    if (canUseFdPreset && fdMaturityMode) {
      if (fdCreditNum <= 0) {
        showWarning(
          isMarathi ? 'पासबुक जमा रक्कम टाका' : 'Enter Passbook Credit',
          isMarathi ? 'कृपया एकूण जमा रक्कम भरा.' : 'Please enter total passbook credit.'
        );
        return;
      }
      if (fdPrincipalNum > fdCreditNum) {
        showWarning(
          isMarathi ? 'मुद्दल जास्त आहे' : 'Principal Exceeds Credit',
          isMarathi
            ? 'मुद्दल हे एकूण पासबुक जमेपेक्षा जास्त असू शकत नाही.'
            : 'Principal cannot exceed passbook credit.'
        );
        return;
      }

      const sysYearNum = Number(getSystemYear());
      const finalPaymentYear = isSuperadmin
        ? Number(form.payment_year) || sysYearNum
        : sysYearNum;
      const refTag =
        normalizeTransactionRef(form.transaction_ref) || `FD-MAT-${Math.round(fdCreditNum)}`;
      const slipNo = normalizeInvoiceNo(form.invoice_no) || null;
      const targetBank = normalizeBankCode(fdBankAccount) || 'POST_SAVINGS';
      const baseNote = [toProperCase(form.note), `FD Settlement Ref: ${refTag}`]
        .filter(Boolean)
        .join(' | ');

      const rowsToInsert = [];
      if (fdInterestNum > 0) {
        rowsToInsert.push({
          invoice_no: slipNo,
          transaction_ref: refTag,
          year: Number(form.year) || sysYearNum,
          payment_year: finalPaymentYear,
          type: 'Income',
          category: 'Interest',
          flat_no: null,
          from_account: null,
          to_account: targetBank,
          amount: fdInterestNum,
          date: form.date,
          status: 'Paid',
          mode: 'Bank',
          description:
            toProperCase(form.description) ||
            `FD Maturity Interest (Credit ₹${fdCreditNum} - Principal ₹${fdPrincipalNum})`,
          note: baseNote,
          created_by: actorName,
          created_by_id: actorId,
        });
      }
      if (fdPrincipalNum > 0) {
        rowsToInsert.push({
          invoice_no: slipNo,
          transaction_ref: refTag,
          year: Number(form.year) || sysYearNum,
          payment_year: finalPaymentYear,
          type: 'Transfer',
          category: 'Investment / FD to Bank',
          flat_no: null,
          from_account: 'INVESTMENT_FD',
          to_account: targetBank,
          amount: fdPrincipalNum,
          date: form.date,
          status: 'Paid',
          mode: 'Investment to Bank',
          description:
            toProperCase(form.description) ||
            `FD Maturity Principal Return (Credit ₹${fdCreditNum})`,
          note: baseNote,
          created_by: actorName,
          created_by_id: actorId,
        });
      }

      if (rowsToInsert.length === 0) return;

      setSaving(true);
      const { error } = await supabase.from('society_accounts').insert(rowsToInsert);
      setSaving(false);

      if (error) {
        showError(isMarathi ? 'FD सेटलमेंट सेव्ह झाले नाही' : 'Save Failed', error.message);
        return;
      }

      showSuccess(
        isMarathi
          ? `${rowsToInsert.length} FD नोंदी सेव्ह झाल्या`
          : `${rowsToInsert.length} FD entries saved`
      );
      onClose();
      if (typeof onSaved === 'function') onSaved();
      return;
    }

    const numericAmount = Number(form.amount);
    if (!numericAmount || numericAmount <= 0 || !String(form.category || '').trim()) {
      showWarning(
        isMarathi ? 'माहिती अपूर्ण आहे' : 'Missing Details',
        isMarathi ? 'कॅटेगरी आणि योग्य रक्कम आवश्यक आहे.' : 'Category and valid amount are required.'
      );
      return;
    }

    if (isTransfer && form.from_account && form.to_account && form.from_account === form.to_account) {
      showWarning(
        isMarathi ? 'खाती वेगळी निवडा' : 'Select Different Accounts',
        isMarathi ? 'From Account आणि To Account सारखे असू शकत नाहीत.' : 'Accounts must differ.'
      );
      return;
    }

    const cleanReason = editReason.trim();
    if (isEditing && cleanReason.length < 5) {
      showWarning(
        isMarathi ? 'बदलाचे कारण आवश्यक आहे' : 'Edit Reason Required',
        isMarathi ? 'किमान ५ अक्षरांचे कारण लिहा.' : 'Min 5 characters required.'
      );
      return;
    }

    const sysYearNum = Number(getSystemYear());
    const finalPaymentYear = isSuperadmin
      ? Number(form.payment_year) || sysYearNum
      : sysYearNum;

    const resolvedFromAccount = isTransfer
      ? form.from_account || null
      : !isIncome && !isCashSelected
      ? form.from_account || 'SARASWAT_BANK'
      : null;

    const resolvedToAccount = isTransfer
      ? form.to_account || null
      : isIncome && !isCashSelected
      ? form.to_account || 'SARASWAT_BANK'
      : null;

    const resolvedMode = isTransfer
      ? form.mode || inferTransferMode(resolvedFromAccount, resolvedToAccount, 'Bank to Bank')
      : form.mode;

    setSaving(true);
    const payload = {
      invoice_no: normalizeInvoiceNo(form.invoice_no) || null,
      transaction_ref: normalizeTransactionRef(form.transaction_ref) || null,
      year: Number(form.year) || sysYearNum,
      payment_year: finalPaymentYear,
      type: form.type,
      category: toProperCase(form.category),
      flat_no: isTransfer ? null : String(form.flat_no || '').trim() || null,
      from_account: resolvedFromAccount,
      to_account: resolvedToAccount,
      amount: numericAmount,
      date: form.date,
      status: isTransfer ? 'Paid' : form.status || 'Pending',
      mode: resolvedMode,
      description: toProperCase(form.description) || null,
      note: toProperCase(form.note) || null,
      updated_date: new Date().toISOString(),
      updated_by: actorName,
      last_edit_reason: isEditing ? cleanReason : null,
    };

    if (!isEditing) {
      payload.created_by = actorName;
      payload.created_by_id = actorId;
    }

    const query = isEditing
      ? supabase.from('society_accounts').update(payload).eq('id', form.id)
      : supabase.from('society_accounts').insert(payload);

    const { error } = await query;
    setSaving(false);

    if (error) {
      showError(isMarathi ? 'नोंद सेव्ह झाली नाही' : 'Save Failed', error.message);
      return;
    }

    showSuccess(isMarathi ? 'हिशोब नोंद सेव्ह झाली' : 'Entry Saved');
    onClose();
    if (typeof onSaved === 'function') onSaved();
  };

  const activeFdPreset = canUseFdPreset && fdMaturityMode;

  const headerTone = activeFdPreset
    ? 'bg-gradient-to-r from-amber-600 to-orange-600'
    : isTransfer
    ? 'bg-gradient-to-r from-sky-600 to-indigo-600'
    : isIncome
    ? 'bg-gradient-to-r from-emerald-600 to-teal-600'
    : 'bg-gradient-to-r from-rose-600 to-red-600';

  const shellTone = activeFdPreset
    ? 'bg-amber-50 border-amber-400'
    : isTransfer
    ? 'bg-sky-50 border-sky-400'
    : isIncome
    ? 'bg-emerald-50 border-emerald-400'
    : 'bg-rose-50 border-rose-400';

  const submitTone = activeFdPreset
    ? 'bg-amber-600 hover:bg-amber-700'
    : isTransfer
    ? 'bg-sky-600 hover:bg-sky-700'
    : isIncome
    ? 'bg-emerald-600 hover:bg-emerald-700'
    : 'bg-rose-600 hover:bg-rose-700';

  const renderCustomBankInput = (target) => (
    <div className="flex gap-1 mt-1.5">
      <input
        type="text"
        autoFocus
        value={newBankDraft}
        onChange={(e) => setNewBankDraft(e.target.value)}
        placeholder={isMarathi ? 'उदा. HDFC / ICICI / BOM...' : 'e.g. HDFC / ICICI / BOM...'}
        className="flex-1 px-2.5 py-1 rounded-xl border border-slate-300 bg-white focus:outline-none"
      />
      <button
        type="button"
        onClick={() => handleAddCustomBank(target)}
        className="px-2.5 py-1 rounded-xl bg-indigo-600 text-white font-extrabold cursor-pointer"
      >
        {isMarathi ? 'जोडा' : 'Add'}
      </button>
      <button
        type="button"
        onClick={() => {
          setAddingBankTarget(null);
          setNewBankDraft('');
        }}
        className="px-2 py-1 rounded-xl bg-slate-200 text-slate-700 font-bold cursor-pointer"
      >
        ✕
      </button>
    </div>
  );

  return (
    <div
      onMouseDown={onClose}
      className="fixed inset-0 z-[90] bg-slate-950/60 flex items-center justify-center p-2.5 sm:p-4"
    >
      <form
        onSubmit={handleSubmit}
        onMouseDown={(e) => e.stopPropagation()}
        className={`w-full max-w-3xl max-h-[92vh] rounded-3xl border-2 shadow-2xl overflow-hidden text-xs flex flex-col ${shellTone}`}
      >
        <div className={`px-4 py-2.5 flex items-center justify-between text-white shrink-0 ${headerTone}`}>
          <span className="text-sm font-extrabold">
            {isEditing
              ? isMarathi ? 'नोंद एडिट' : 'Edit Entry'
              : activeFdPreset
              ? isMarathi ? 'FD मॅच्युरिटी सेटलमेंट (2 नोंदी)' : 'FD Maturity Settlement (2 Rows)'
              : isTransfer
              ? isMarathi ? 'नवीन ट्रान्सफर' : 'New Transfer'
              : isIncome
              ? isMarathi ? 'नवीन जमा (Income)' : 'New Income'
              : isMarathi ? 'नवीन खर्च (Expense)' : 'New Expense'}
          </span>

          <div className="flex items-center gap-2">
            <div className="inline-flex rounded-xl bg-white/95 p-0.5 text-[11px]">
              <button
                type="button"
                onClick={() => handleTypeSwitch('Income')}
                className={`px-2.5 py-0.5 rounded-lg font-extrabold cursor-pointer ${
                  isIncome && !activeFdPreset ? 'bg-emerald-600 text-white' : 'text-slate-700'
                }`}
              >
                + Income
              </button>
              <button
                type="button"
                onClick={() => handleTypeSwitch('Expense')}
                className={`px-2.5 py-0.5 rounded-lg font-extrabold cursor-pointer ${
                  !isIncome && !isTransfer && !activeFdPreset ? 'bg-rose-600 text-white' : 'text-slate-700'
                }`}
              >
                - Expense
              </button>
              <button
                type="button"
                onClick={() => handleTypeSwitch('Transfer')}
                className={`px-2.5 py-0.5 rounded-lg font-extrabold cursor-pointer ${
                  isTransfer && !activeFdPreset ? 'bg-sky-600 text-white' : 'text-slate-700'
                }`}
              >
                ⇄ Transfer
              </button>
            </div>

            <button
              type="button"
              onClick={onClose}
              className="p-1 rounded-full bg-white/20 hover:bg-white/30 text-white cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="p-3 sm:p-4 space-y-2.5 bg-white overflow-y-auto flex-1">
          {canUseFdPreset && (
            <div className="flex items-center justify-between gap-2 px-3 py-2 rounded-2xl border border-amber-200 bg-amber-50/70">
              <label className="inline-flex items-center gap-2 font-extrabold text-amber-950 cursor-pointer">
                <input
                  type="checkbox"
                  checked={fdMaturityMode}
                  onChange={(e) => setFdMaturityMode(e.target.checked)}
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
          )}

          {activeFdPreset ? (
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
                    onChange={(e) => setFdCreditAmount(e.target.value)}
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
                    onChange={(e) => setFdPrincipalAmount(e.target.value)}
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
                    onChange={(e) => setFdBankAccount(e.target.value)}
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
          ) : (
            <div className="p-3 rounded-2xl border border-slate-200 bg-slate-50/70 grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="font-bold text-slate-700">Category *</label>
                  {!isTransfer && (
                    <button
                      type="button"
                      onClick={() => setCreatingCategory((c) => !c)}
                      className="inline-flex items-center gap-0.5 text-[11px] font-extrabold text-indigo-700 cursor-pointer"
                    >
                      <Tag className="w-3 h-3" />
                      <span>{creatingCategory ? 'List' : '+ New'}</span>
                    </button>
                  )}
                </div>
                {creatingCategory ? (
                  <div className="flex gap-1">
                    <input
                      type="text"
                      value={newCategoryDraft}
                      onChange={(e) => setNewCategoryDraft(e.target.value)}
                      className="flex-1 px-2.5 py-1.5 rounded-xl border border-slate-300 bg-white"
                    />
                    <button
                      type="button"
                      onClick={handleCreateCategory}
                      className="px-2.5 py-1.5 rounded-xl bg-indigo-600 text-white font-extrabold cursor-pointer"
                    >
                      Add
                    </button>
                  </div>
                ) : (
                  <select
                    value={form.category}
                    onChange={(e) => setForm((f) => ({ ...f, category: e.target.value }))}
                    className="w-full px-2.5 py-1.5 rounded-xl border border-slate-200 bg-white font-bold"
                  >
                    {activeCategories.map((cat) => (
                      <option key={cat} value={cat}>
                        {toProperCase(cat)}
                      </option>
                    ))}
                  </select>
                )}
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">Amount (₹) *</label>
                <input
                  type="number"
                  step="any"
                  value={form.amount}
                  onChange={(e) => setForm((f) => ({ ...f, amount: e.target.value }))}
                  className="w-full px-2.5 py-1.5 rounded-xl border border-slate-300 bg-white font-black tabular-nums"
                />
              </div>

              {isTransfer && (
                <>
                  <div>
                    <div className="flex items-center justify-between mb-1">
                      <label className="font-bold text-sky-900">From Account *</label>
                      <button
                        type="button"
                        onClick={() => setAddingBankTarget((t) => (t === 'from' ? null : 'from'))}
                        className="inline-flex items-center gap-0.5 text-[11px] font-extrabold text-indigo-700 cursor-pointer"
                      >
                        <Plus className="w-3 h-3" />
                        <span>New Bank</span>
                      </button>
                    </div>
                    <select
                      value={form.from_account || 'CASH'}
                      onChange={(e) => handleTransferAccountChange('from_account', e.target.value)}
                      className="w-full px-2.5 py-1.5 rounded-xl border border-sky-300 bg-white font-bold"
                    >
                      {endpointOptions.map((ep) => (
                        <option key={ep.value} value={ep.value}>
                          {isMarathi ? ep.mr : ep.en}
                        </option>
                      ))}
                    </select>
                    {addingBankTarget === 'from' && renderCustomBankInput('from')}
                  </div>

                  <div>
                    <div className="flex items-center justify-between mb-1">
                      <label className="font-bold text-sky-900">To Account *</label>
                      <button
                        type="button"
                        onClick={() => setAddingBankTarget((t) => (t === 'to' ? null : 'to'))}
                        className="inline-flex items-center gap-0.5 text-[11px] font-extrabold text-indigo-700 cursor-pointer"
                      >
                        <Plus className="w-3 h-3" />
                        <span>New Bank</span>
                      </button>
                    </div>
                    <select
                      value={form.to_account || 'SARASWAT_BANK'}
                      onChange={(e) => handleTransferAccountChange('to_account', e.target.value)}
                      className="w-full px-2.5 py-1.5 rounded-xl border border-sky-300 bg-white font-bold"
                    >
                      {endpointOptions.map((ep) => (
                        <option key={ep.value} value={ep.value}>
                          {isMarathi ? ep.mr : ep.en}
                        </option>
                      ))}
                    </select>
                    {addingBankTarget === 'to' && renderCustomBankInput('to')}
                  </div>
                </>
              )}

              {!isTransfer && isIncome && !isCashSelected && (
                <div className="sm:col-span-2">
                  <div className="flex items-center justify-between mb-1">
                    <label className="font-bold text-emerald-900">Deposited To Bank Account</label>
                    <button
                      type="button"
                      onClick={() =>
                        setAddingBankTarget((t) => (t === 'income_to' ? null : 'income_to'))
                      }
                      className="inline-flex items-center gap-0.5 text-[11px] font-extrabold text-indigo-700 cursor-pointer"
                    >
                      <Plus className="w-3 h-3" />
                      <span>New Bank</span>
                    </button>
                  </div>
                  <select
                    value={form.to_account || 'SARASWAT_BANK'}
                    onChange={(e) => setForm((f) => ({ ...f, to_account: e.target.value }))}
                    className="w-full px-2.5 py-1.5 rounded-xl border border-emerald-300 bg-white font-bold"
                  >
                    {bankOptions.map((bank) => (
                      <option key={bank.value} value={bank.value}>
                        {isMarathi ? bank.mr : bank.en}
                      </option>
                    ))}
                  </select>
                  {addingBankTarget === 'income_to' && renderCustomBankInput('income_to')}
                </div>
              )}

              {!isTransfer && !isIncome && !isCashSelected && (
                <div className="sm:col-span-2">
                  <div className="flex items-center justify-between mb-1">
                    <label className="font-bold text-rose-900">Paid From Bank Account</label>
                    <button
                      type="button"
                      onClick={() =>
                        setAddingBankTarget((t) => (t === 'expense_from' ? null : 'expense_from'))
                      }
                      className="inline-flex items-center gap-0.5 text-[11px] font-extrabold text-indigo-700 cursor-pointer"
                    >
                      <Plus className="w-3 h-3" />
                      <span>New Bank</span>
                    </button>
                  </div>
                  <select
                    value={form.from_account || 'SARASWAT_BANK'}
                    onChange={(e) => setForm((f) => ({ ...f, from_account: e.target.value }))}
                    className="w-full px-2.5 py-1.5 rounded-xl border border-rose-300 bg-white font-bold"
                  >
                    {bankOptions.map((bank) => (
                      <option key={bank.value} value={bank.value}>
                        {isMarathi ? bank.mr : bank.en}
                      </option>
                    ))}
                  </select>
                  {addingBankTarget === 'expense_from' && renderCustomBankInput('expense_from')}
                </div>
              )}
            </div>
          )}

          <div className="p-3 rounded-2xl border border-slate-200 bg-slate-50/70 grid grid-cols-2 sm:grid-cols-4 gap-2">
            <div>
              <label className="block font-bold text-slate-700 mb-0.5">Date</label>
              <input
                type="date"
                value={form.date}
                onChange={(e) => setForm((f) => ({ ...f, date: e.target.value }))}
                className="w-full px-2 py-1.5 rounded-xl border border-slate-200 bg-white"
              />
            </div>

            {!isTransfer && !activeFdPreset && (
              <div>
                <label className="block font-bold text-slate-700 mb-0.5">Flat</label>
                <input
                  type="text"
                  list="society-rooms-datalist"
                  value={form.flat_no}
                  onChange={(e) => setForm((f) => ({ ...f, flat_no: e.target.value }))}
                  className="w-full px-2 py-1.5 rounded-xl border border-slate-200 bg-white"
                />
                <datalist id="society-rooms-datalist">
                  {societyFlats.map((rm) => (
                    <option key={rm} value={rm} />
                  ))}
                </datalist>
              </div>
            )}

            <div>
              <label className="block font-bold text-slate-700 mb-0.5">Invoice / Slip</label>
              <input
                type="text"
                value={form.invoice_no}
                onChange={(e) => setForm((f) => ({ ...f, invoice_no: e.target.value.toUpperCase() }))}
                className="w-full px-2 py-1.5 rounded-xl border border-slate-200 bg-white uppercase"
              />
            </div>

            <div>
              <label className="block font-bold text-slate-700 mb-0.5">Txn Ref</label>
              <input
                type="text"
                value={form.transaction_ref || ''}
                onChange={(e) =>
                  setForm((f) => ({ ...f, transaction_ref: e.target.value.toUpperCase() }))
                }
                className="w-full px-2 py-1.5 rounded-xl border border-slate-200 bg-white uppercase"
              />
            </div>

            <div>
              <label className="block font-bold text-slate-700 mb-0.5">Year</label>
              <input
                type="number"
                value={form.year}
                onChange={(e) => setForm((f) => ({ ...f, year: e.target.value }))}
                className="w-full px-2 py-1.5 rounded-xl border border-slate-200 bg-white"
              />
            </div>

            <div>
              <label className="block font-bold text-slate-700 mb-0.5">Pay Yr</label>
              <input
                type="number"
                value={form.payment_year}
                disabled={!isSuperadmin}
                onChange={(e) => setForm((f) => ({ ...f, payment_year: e.target.value }))}
                className="w-full px-2 py-1.5 rounded-xl border border-slate-200 bg-slate-100"
              />
            </div>

            <div>
              <label className="block font-bold text-slate-700 mb-0.5">
                {isTransfer ? 'Direction' : 'Mode'}
              </label>
              {isTransfer ? (
                <select
                  value={form.mode}
                  onChange={(e) => handleModeChange(e.target.value)}
                  className="w-full px-2 py-1.5 rounded-xl border border-sky-300 bg-white font-bold"
                >
                  {TRANSFER_MODES.map((m) => (
                    <option key={m} value={m}>
                      {getTransferModeLabel(m)}
                    </option>
                  ))}
                </select>
              ) : (
                <select
                  value={form.mode}
                  onChange={(e) => handleModeChange(e.target.value)}
                  className="w-full px-2 py-1.5 rounded-xl border border-slate-200 bg-white"
                >
                  <option value="UPI">UPI</option>
                  <option value="Cash">Cash</option>
                  <option value="Bank">Bank</option>
                  <option value="Cheque">Cheque</option>
                </select>
              )}
            </div>

            <div>
              <label className="block font-bold text-slate-700 mb-0.5">Status</label>
              <select
                value={isTransfer || activeFdPreset ? 'Paid' : form.status}
                disabled={isTransfer || activeFdPreset}
                onChange={(e) => setForm((f) => ({ ...f, status: e.target.value }))}
                className="w-full px-2 py-1.5 rounded-xl border border-slate-200 bg-white disabled:bg-slate-100"
              >
                <option value="Pending">Pending</option>
                <option value="Requested">Requested</option>
                <option value="Paid">Paid</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block font-bold text-slate-700 mb-1">Description</label>
              <textarea
                rows={2}
                value={form.description}
                onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white"
              />
            </div>
            <div>
              <label className="block font-bold text-slate-700 mb-1">Note</label>
              <textarea
                rows={2}
                value={form.note}
                onChange={(e) => setForm((f) => ({ ...f, note: e.target.value }))}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white"
              />
            </div>
          </div>

          {isEditing && (
            <div className="p-3 rounded-2xl border border-amber-300 bg-amber-50">
              <label className="block font-bold text-amber-900 mb-1">
                {isMarathi ? 'बदलाचे कारण (Auto-drafted) *' : 'Edit Reason (Auto-drafted) *'}
              </label>
              <input
                type="text"
                value={editReason}
                onChange={(e) => {
                  reasonDirtyRef.current = true;
                  setEditReason(e.target.value);
                }}
                placeholder={
                  isMarathi
                    ? 'बदललेले फील्ड्स येथे येतील...'
                    : 'Changed fields appear here...'
                }
                className="w-full px-3 py-1.5 rounded-xl border border-amber-300 bg-white"
              />
            </div>
          )}
        </div>

        <div className="px-4 py-2.5 bg-slate-50 border-t border-slate-200 flex justify-end gap-2 shrink-0">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-1.5 rounded-xl bg-white border border-slate-200 text-slate-700 font-bold cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={saving}
            className={`px-5 py-1.5 rounded-xl text-white font-extrabold disabled:opacity-60 cursor-pointer ${submitTone}`}
          >
            {saving ? 'Saving...' : isEditing ? 'Update Entry' : 'Save Entry'}
          </button>
        </div>
      </form>
    </div>
  );
}
