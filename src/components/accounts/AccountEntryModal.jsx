// src/components/accounts/AccountEntryModal.jsx
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AlertTriangle, Plus, RotateCcw, Tag, UserCheck, X } from 'lucide-react';
import { supabase } from '../../config/supabaseClient';
import {
  buildAccountEndpointOptions,
  buildBankAccountOptions,
  isTransferMode,
  normalizeBankCode,
  TRANSFER_MODES,
} from '../../utils/accounts/accountsHelpers';
import {
  TRANSFER_CATEGORIES,
  buildAutoEditReason,
  formatAdvanceShortCode,
  getOpenAdvanceOptions,
  getTransferModeLabel,
  inferTransferMode,
  isCashModeValue,
  normalizeInvoiceNo,
  normalizeTransactionRef,
  resolveFinalPaymentYear,
  toProperCase,
} from '../../utils/accounts/accountEntryFormHelpers';
import AccountEntryFdMaturity from './AccountEntryFdMaturity';
import AccountEntryAdvanceLink from './AccountEntryAdvanceLink';
import { showError, showSuccess, showWarning } from '../../utils/alert';

// [SECTION: TRANSFER MODE HELPERS START]
const CASH_TO_CASH_MODE = 'Cash to Cash';

function getAvailableTransferModes() {
  const base = Array.isArray(TRANSFER_MODES) ? TRANSFER_MODES : [];
  const hasCashToCash = base.some(
    (m) => String(m || '').trim().toLowerCase() === 'cash to cash'
  );
  return hasCashToCash ? base : [...base, CASH_TO_CASH_MODE];
}

function isCashToCashTransfer(fromAcc, toAcc, mode) {
  const f = String(fromAcc || '').trim().toUpperCase();
  const t = String(toAcc || '').trim().toUpperCase();
  const m = String(mode || '').trim().toLowerCase();
  return (f === 'CASH' && t === 'CASH') || m === 'cash to cash' || m === 'cash_to_cash';
}
// [SECTION: TRANSFER MODE HELPERS END]

export default function AccountEntryModal({
  open,
  onClose,
  initialForm,
  categoriesByType,
  onAddCustomCategory,
  societyFlats = [],
  bankAccounts = [],
  assignableUsers = [],
  activeAdvances = [],
  isMarathi,
  isSuperadmin,
  isAdminScoped = false,
  actorName,
  actorId = null,
  onSaved,
}) {
  // [SECTION: STATE & REFS START]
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

  const [advanceMode, setAdvanceMode] = useState(false);
  const [memberReturnMode, setMemberReturnMode] = useState(false);

  const wasOpenRef = useRef(false);
  const initialSnapshotRef = useRef(null);
  const reasonDirtyRef = useRef(false);
  const warnedNoAdvanceRef = useRef(false);
  // [SECTION: STATE & REFS END]

  // [SECTION: OPTIONS & MEMOS START]
  const hasAdminAccess = Boolean(isSuperadmin || isAdminScoped);
  const isRestrictedMember = !hasAdminAccess;

  const transferModeOptions = useMemo(() => getAvailableTransferModes(), []);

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

  const userNameById = useMemo(() => {
    const map = new Map();
    (Array.isArray(assignableUsers) ? assignableUsers : []).forEach((u) => {
      if (u?.id) map.set(String(u.id), u.full_name || u.email || String(u.id));
    });
    return map;
  }, [assignableUsers]);

  const memberOpenAdvances = useMemo(() => {
    if (!actorId) return [];
    return getOpenAdvanceOptions(activeAdvances, actorId);
  }, [activeAdvances, actorId]);

  const memberTotalOpenAdvance = useMemo(
    () =>
      Math.round(
        memberOpenAdvances.reduce((s, a) => s + (Number(a.remainingAmount) || 0), 0) * 100
      ) / 100,
    [memberOpenAdvances]
  );

  const eligibleAdvances = useMemo(() => {
    if (isRestrictedMember) {
      return memberOpenAdvances.map((item) => item.raw).filter(Boolean);
    }
    const list = Array.isArray(activeAdvances) ? activeAdvances : [];
    if (!form?.assigned_to_user_id) return list;
    return list.filter(
      (adv) => String(adv.assigned_to_user_id || '') === String(form.assigned_to_user_id)
    );
  }, [isRestrictedMember, memberOpenAdvances, activeAdvances, form?.assigned_to_user_id]);

  const selectedMemberAdvance = useMemo(() => {
    if (!isRestrictedMember) return null;
    const pid = String(form?.parent_advance_id || '').trim();
    if (pid) {
      return memberOpenAdvances.find((a) => String(a.id) === pid) || null;
    }
    return memberOpenAdvances[0] || null;
  }, [isRestrictedMember, form?.parent_advance_id, memberOpenAdvances]);
  // [SECTION: OPTIONS & MEMOS END]

  // [SECTION: MODAL INIT & AUTO EDIT REASON EFFECTS START]
  useEffect(() => {
    if (open && !wasOpenRef.current) {
      const isNew = !initialForm?.id;
      const baseType = isRestrictedMember ? 'Expense' : initialForm?.type || 'Income';
      const nextMode = initialForm?.mode || (isRestrictedMember ? 'Cash' : 'UPI');
      const nextFrom =
        normalizeBankCode(initialForm?.from_account) ||
        initialForm?.from_account ||
        (baseType === 'Transfer'
          ? 'CASH'
          : baseType === 'Expense' && !isCashModeValue(nextMode) && !isRestrictedMember
          ? 'SARASWAT_BANK'
          : '');
      const nextTo =
        normalizeBankCode(initialForm?.to_account) ||
        initialForm?.to_account ||
        (baseType === 'Transfer'
          ? 'SARASWAT_BANK'
          : baseType === 'Income' && !isCashModeValue(nextMode)
          ? 'SARASWAT_BANK'
          : '');

      const isExistingAdvance =
        baseType === 'Transfer' &&
        (String(initialForm?.to_account || '').toUpperCase() === 'MEMBER_ADVANCE' ||
          String(initialForm?.category || '').toLowerCase().includes('advance'));

      const firstMemberAdvId = isRestrictedMember ? memberOpenAdvances[0]?.id || '' : '';

      const prepared = isNew
        ? {
            ...initialForm,
            type: baseType,
            mode:
              baseType === 'Transfer'
                ? inferTransferMode(nextFrom, nextTo, 'Cash to Bank')
                : nextMode,
            transaction_ref: initialForm?.transaction_ref || '',
            from_account: nextFrom,
            to_account: nextTo,
            assigned_to_user_id: isRestrictedMember
              ? actorId || ''
              : initialForm?.assigned_to_user_id || '',
            parent_advance_id: isRestrictedMember
              ? initialForm?.parent_advance_id || firstMemberAdvId
              : initialForm?.parent_advance_id || '',
            status: isRestrictedMember ? 'Requested' : 'Pending',
          }
        : {
            ...initialForm,
            transaction_ref: initialForm?.transaction_ref || '',
            from_account: nextFrom,
            to_account: nextTo,
            assigned_to_user_id: initialForm?.assigned_to_user_id || '',
            parent_advance_id: initialForm?.parent_advance_id || '',
          };

      setForm(prepared);
      initialSnapshotRef.current = isNew ? null : { ...prepared };
      reasonDirtyRef.current = false;
      warnedNoAdvanceRef.current = false;
      setCreatingCategory(false);
      setNewCategoryDraft('');
      setAddingBankTarget(null);
      setNewBankDraft('');
      setEditReason('');
      setFdMaturityMode(false);
      setFdCreditAmount('');
      setFdPrincipalAmount('');
      setFdBankAccount('POST_SAVINGS');
      setAdvanceMode(Boolean(isExistingAdvance) && hasAdminAccess);
      setMemberReturnMode(false);

      if (isNew && isRestrictedMember && memberTotalOpenAdvance <= 0 && !warnedNoAdvanceRef.current) {
        warnedNoAdvanceRef.current = true;
        showWarning(
          isMarathi ? 'Advance शिल्लक नाही' : 'No Advance Balance',
          isMarathi
            ? 'तुमच्याकडे Open Advance शिल्लक नाही. Admin कडून Advance मिळाल्याशिवाय नवीन नोंद करता येणार नाही.'
            : 'You have no open advance balance. You cannot create an entry until an advance is assigned.'
        );
      }
    }
    wasOpenRef.current = open;
  }, [
    open,
    initialForm,
    isRestrictedMember,
    hasAdminAccess,
    actorId,
    memberOpenAdvances,
    memberTotalOpenAdvance,
    isMarathi,
  ]);

  useEffect(() => {
    if (!open || !form?.id || !initialSnapshotRef.current || reasonDirtyRef.current) return;
    setEditReason(buildAutoEditReason(initialSnapshotRef.current, form, isMarathi));
  }, [open, form, isMarathi]);
  // [SECTION: MODAL INIT & AUTO EDIT REASON EFFECTS END]

  if (!open || !form) return null;

  // [SECTION: DERIVED FLAGS START]
  const isEditing = Boolean(form.id);
  const isTransfer = String(form.type || '').toLowerCase() === 'transfer';
  const isIncome = form.type === 'Income';
  const canUseFdPreset = !isEditing && isIncome && !isTransfer && hasAdminAccess;
  const canUseAdvancePreset = !isEditing && isTransfer && hasAdminAccess;
  const canUseMemberReturn =
    !isEditing && isRestrictedMember && memberOpenAdvances.length > 0;
  const isCashSelected = isCashModeValue(form.mode);
  const isLinkedAdvanceExpense =
    !isTransfer && !isIncome && Boolean(String(form.parent_advance_id || '').trim());
  const activeCategories = isTransfer
    ? TRANSFER_CATEGORIES
    : categoriesByType?.[form.type] || [];

  const isAdvanceCategory =
    isTransfer &&
    hasAdminAccess &&
    String(form.category || '').toLowerCase().includes('advance') &&
    !String(form.category || '').toLowerCase().includes('return');
  const showMembersInToAccount = isTransfer && (advanceMode || isAdvanceCategory);
  const hasAssignableUsers = Array.isArray(assignableUsers) && assignableUsers.length > 0;

  const memberBlockedNoBalance =
    !isEditing && isRestrictedMember && memberTotalOpenAdvance <= 0;

  const fdCreditNum = Math.max(0, Number(fdCreditAmount) || 0);
  const fdPrincipalNum = Math.max(0, Number(fdPrincipalAmount) || 0);
  const fdInterestNum = Math.max(0, Math.round((fdCreditNum - fdPrincipalNum) * 100) / 100);
  // [SECTION: DERIVED FLAGS END]

  // [SECTION: HANDLERS START]
  const handleToggleMemberReturnMode = (enabled) => {
    setMemberReturnMode(enabled);
    if (enabled) {
      const firstAdv = memberOpenAdvances[0]?.raw;
      const advIsCash = firstAdv
        ? isCashModeValue(firstAdv.mode) ||
          String(firstAdv.from_account || '').toUpperCase() === 'CASH'
        : true;
      const returnBank =
        firstAdv && !advIsCash ? firstAdv.from_account || 'SARASWAT_BANK' : 'CASH';

      setForm((f) => ({
        ...f,
        type: 'Transfer',
        category: 'Advance Return / Settlement',
        from_account: 'MEMBER_ADVANCE',
        to_account: returnBank,
        mode: advIsCash ? CASH_TO_CASH_MODE : 'Bank to Bank',
        assigned_to_user_id: actorId || '',
        parent_advance_id: firstAdv?.id || '',
        status: 'Requested',
        flat_no: '',
      }));
    } else {
      const list = categoriesByType?.Expense || [];
      setForm((f) => ({
        ...f,
        type: 'Expense',
        category: list.includes(f.category) ? f.category : list[0] || 'Misc Expense',
        from_account: '',
        to_account: '',
        mode: 'Cash',
        assigned_to_user_id: actorId || '',
        status: 'Requested',
      }));
    }
  };

  const handleToggleAdvanceMode = (enabled) => {
    setAdvanceMode(enabled);
    if (enabled) {
      const nextFrom =
        form.from_account === 'MEMBER_ADVANCE' ? 'CASH' : form.from_account || 'CASH';
      setForm((f) => ({
        ...f,
        type: 'Transfer',
        category: 'Member Advance / Imprest',
        from_account: nextFrom,
        to_account: 'MEMBER_ADVANCE',
        mode: inferTransferMode(nextFrom, 'MEMBER_ADVANCE', 'Cash to Bank'),
        parent_advance_id: '',
        status: 'Paid',
        flat_no: '',
      }));
    } else {
      setForm((f) => ({
        ...f,
        to_account: f.to_account === 'MEMBER_ADVANCE' ? 'SARASWAT_BANK' : f.to_account,
        assigned_to_user_id: '',
        category:
          f.category === 'Member Advance / Imprest' ? TRANSFER_CATEGORIES[0] : f.category,
      }));
    }
  };

  const handleCategoryChange = (nextCat) => {
    const isAdv =
      isTransfer &&
      hasAdminAccess &&
      String(nextCat || '').toLowerCase().includes('advance') &&
      !String(nextCat || '').toLowerCase().includes('return');
    if (isTransfer) {
      setAdvanceMode(isAdv);
    }
    setForm((f) => ({
      ...f,
      category: nextCat,
      to_account: isAdv
        ? 'MEMBER_ADVANCE'
        : f.to_account === 'MEMBER_ADVANCE'
        ? 'SARASWAT_BANK'
        : f.to_account,
      assigned_to_user_id: isAdv ? f.assigned_to_user_id : isRestrictedMember ? actorId || '' : '',
    }));
  };

  const handleSelectLinkedAdvance = (advanceId) => {
    const selected = (Array.isArray(activeAdvances) ? activeAdvances : []).find(
      (a) => String(a.id) === String(advanceId)
    );
    if (!selected) {
      setForm((f) => ({
        ...f,
        parent_advance_id: '',
        from_account:
          f.type === 'Expense' && f.from_account === 'MEMBER_ADVANCE' ? '' : f.from_account,
      }));
      return;
    }

    const advIsCash =
      isCashModeValue(selected.mode) ||
      String(selected.from_account || '').toUpperCase() === 'CASH';

    setForm((f) => ({
      ...f,
      parent_advance_id: selected.id,
      assigned_to_user_id: selected.assigned_to_user_id || f.assigned_to_user_id,
      transaction_ref: selected.transaction_ref || f.transaction_ref,
      mode:
        f.type === 'Expense'
          ? advIsCash
            ? 'Cash'
            : 'UPI'
          : f.type === 'Transfer' && advIsCash
          ? CASH_TO_CASH_MODE
          : f.mode,
      from_account: f.type === 'Expense' || f.type === 'Transfer' ? 'MEMBER_ADVANCE' : f.from_account,
      to_account:
        f.type === 'Transfer'
          ? advIsCash
            ? 'CASH'
            : selected.from_account || 'SARASWAT_BANK'
          : f.to_account,
    }));
  };

  const handleTypeSwitch = (nextType) => {
    if (isRestrictedMember && nextType !== 'Expense') return;

    setFdMaturityMode(false);
    setMemberReturnMode(false);
    setCreatingCategory(false);
    setNewCategoryDraft('');
    setAddingBankTarget(null);
    setNewBankDraft('');

    if (nextType === 'Transfer') {
      const nextFrom = form.from_account || 'CASH';
      const nextTo = advanceMode ? 'MEMBER_ADVANCE' : form.to_account || 'SARASWAT_BANK';
      setForm((f) => ({
        ...f,
        type: 'Transfer',
        category: advanceMode
          ? 'Member Advance / Imprest'
          : TRANSFER_CATEGORIES.includes(f.category)
          ? f.category
          : TRANSFER_CATEGORIES[0],
        from_account: nextFrom,
        to_account: nextTo,
        mode: isCashToCashTransfer(nextFrom, nextTo, f.mode)
          ? CASH_TO_CASH_MODE
          : inferTransferMode(nextFrom, nextTo, isTransferMode(f.mode) ? f.mode : 'Cash to Bank'),
        status: 'Paid',
        flat_no: '',
      }));
      return;
    }

    setAdvanceMode(false);
    const list = categoriesByType?.[nextType] || [];
    const nextMode = isTransferMode(form.mode) ? 'UPI' : form.mode;
    setForm((f) => ({
      ...f,
      type: nextType,
      category: list.includes(f.category) ? f.category : list[0] || '',
      mode: nextMode,
      assigned_to_user_id: isRestrictedMember ? actorId || '' : '',
      from_account:
        nextType === 'Expense' && !isCashModeValue(nextMode) && !f.parent_advance_id
          ? f.from_account && f.from_account !== 'MEMBER_ADVANCE'
            ? f.from_account
            : 'SARASWAT_BANK'
          : f.parent_advance_id
          ? 'MEMBER_ADVANCE'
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
      const nextMode = isCashToCashTransfer(nextFrom, nextTo, f.mode)
        ? CASH_TO_CASH_MODE
        : inferTransferMode(nextFrom, nextTo, f.mode);
      return {
        ...f,
        [field]: value,
        mode: nextMode,
      };
    });
  };

  const handleModeChange = (nextMode) => {
    const isC2C = String(nextMode || '').trim().toLowerCase() === 'cash to cash';
    if (isTransfer && isC2C) {
      setForm((f) => ({
        ...f,
        mode: CASH_TO_CASH_MODE,
        from_account: memberReturnMode ? 'MEMBER_ADVANCE' : 'CASH',
        to_account: 'CASH',
      }));
      return;
    }

    const cash = isCashModeValue(nextMode);
    setForm((f) => ({
      ...f,
      mode: nextMode,
      from_account:
        f.type === 'Expense'
          ? f.parent_advance_id
            ? 'MEMBER_ADVANCE'
            : cash || isRestrictedMember
            ? ''
            : f.from_account || 'SARASWAT_BANK'
          : f.from_account,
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
  // [SECTION: HANDLERS END]

  // [SECTION: SUBMIT HANDLER START]
  const handleSubmit = async (e) => {
    e.preventDefault();

    if (memberBlockedNoBalance) {
      showError(
        isMarathi ? 'नोंद करता येणार नाही' : 'Entry Blocked',
        isMarathi
          ? 'तुमच्याकडे Open Advance शिल्लक नाही. Admin कडून Advance मिळाल्याशिवाय नोंद करता येणार नाही.'
          : 'No open advance balance available. Entry is blocked.'
      );
      return;
    }

    const finalPaymentYear = resolveFinalPaymentYear(form, isSuperadmin);
    const yearNum = Number(form.year) || finalPaymentYear;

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
          year: yearNum,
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
          year: yearNum,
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

    if (!isEditing && isRestrictedMember && selectedMemberAdvance) {
      const rem = Number(selectedMemberAdvance.remainingAmount) || 0;
      if (numericAmount > rem) {
        showError(
          isMarathi ? 'रक्कम Advance शिल्लकीपेक्षा जास्त आहे' : 'Amount Exceeds Advance Balance',
          isMarathi
            ? `उपलब्ध Advance शिल्लक ₹${rem.toLocaleString('en-IN')} आहे. त्यापेक्षा जास्त रकमेची नोंद करता येणार नाही.`
            : `Available advance balance is ₹${rem.toLocaleString('en-IN')}. Entry blocked.`
        );
        return;
      }
    }

    const isC2C = isCashToCashTransfer(form.from_account, form.to_account, form.mode);
    if (
      isTransfer &&
      !showMembersInToAccount &&
      !isC2C &&
      form.from_account &&
      form.to_account &&
      form.from_account === form.to_account
    ) {
      showWarning(
        isMarathi ? 'खाती वेगळी निवडा' : 'Select Different Accounts',
        isMarathi ? 'From Account आणि To Account सारखे असू शकत नाहीत.' : 'Accounts must differ.'
      );
      return;
    }

    if (showMembersInToAccount && !String(form.assigned_to_user_id || '').trim()) {
      showWarning(
        isMarathi ? 'सभासद निवडा' : 'Select Member',
        isMarathi
          ? 'To Account मध्ये ज्या सभासदाला Advance दिला त्याचे नाव निवडा.'
          : 'Please select a member in To Account.'
      );
      return;
    }

    if (isRestrictedMember && memberReturnMode && !String(form.parent_advance_id || '').trim()) {
      showWarning(
        isMarathi ? 'Advance निवडा' : 'Select Advance',
        isMarathi ? 'परताव्यासाठी तुमचा Open Advance निवडा.' : 'Select your open advance to return.'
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

    const effectiveType = isRestrictedMember && !memberReturnMode ? 'Expense' : form.type;
    const effectiveIsTransfer = String(effectiveType || '').toLowerCase() === 'transfer';
    const effectiveIsIncome = effectiveType === 'Income';

    const allowedParentIds = new Set(memberOpenAdvances.map((item) => String(item.id)));
    const rawParentId = String(form.parent_advance_id || '').trim();
    const resolvedParentAdvanceId = isRestrictedMember
      ? rawParentId && allowedParentIds.has(rawParentId)
        ? rawParentId
        : null
      : rawParentId || null;

    const resolvedFromAccount = effectiveIsTransfer
      ? form.from_account || null
      : !effectiveIsIncome
      ? resolvedParentAdvanceId
        ? 'MEMBER_ADVANCE'
        : isCashSelected || isRestrictedMember
        ? null
        : form.from_account || 'SARASWAT_BANK'
      : null;

    const resolvedToAccount = effectiveIsTransfer
      ? showMembersInToAccount
        ? 'MEMBER_ADVANCE'
        : form.to_account || null
      : effectiveIsIncome && !isCashSelected
      ? form.to_account || 'SARASWAT_BANK'
      : null;

    const resolvedMode = effectiveIsTransfer
      ? isCashToCashTransfer(resolvedFromAccount, resolvedToAccount, form.mode)
        ? CASH_TO_CASH_MODE
        : form.mode || inferTransferMode(resolvedFromAccount, resolvedToAccount, 'Bank to Bank')
      : form.mode;

    const resolvedStatus = isRestrictedMember
      ? form.status === 'Pending'
        ? 'Pending'
        : 'Requested'
      : effectiveIsTransfer
      ? 'Paid'
      : form.status || 'Pending';

    const resolvedAssignee = isRestrictedMember
      ? actorId || null
      : String(form.assigned_to_user_id || '').trim() || null;

    setSaving(true);
    const payload = {
      invoice_no: normalizeInvoiceNo(form.invoice_no) || null,
      transaction_ref: normalizeTransactionRef(form.transaction_ref) || null,
      year: yearNum,
      payment_year: finalPaymentYear,
      type: effectiveType,
      category: memberReturnMode
        ? 'Advance Return / Settlement'
        : toProperCase(form.category),
      flat_no: effectiveIsTransfer ? null : String(form.flat_no || '').trim() || null,
      from_account: resolvedFromAccount,
      to_account: resolvedToAccount,
      assigned_to_user_id: resolvedAssignee,
      parent_advance_id: resolvedParentAdvanceId,
      amount: numericAmount,
      date: form.date,
      status: resolvedStatus,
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
  // [SECTION: SUBMIT HANDLER END]

  // [SECTION: UI TONES & HELPERS START]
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
  // [SECTION: UI TONES & HELPERS END]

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
        {/* [SECTION: MODAL HEADER START] */}
        <div className={`px-4 py-2.5 flex items-center justify-between text-white shrink-0 ${headerTone}`}>
          <span className="text-sm font-extrabold">
            {isEditing
              ? isMarathi ? 'नोंद एडिट' : 'Edit Entry'
              : activeFdPreset
              ? isMarathi ? 'FD मॅच्युरिटी सेटलमेंट (2 नोंदी)' : 'FD Maturity Settlement (2 Rows)'
              : memberReturnMode
              ? isMarathi ? 'Advance परतावा (Requested)' : 'Return Advance (Requested)'
              : showMembersInToAccount
              ? isMarathi ? 'नवीन अ‍ॅडव्हान्स / Imprest' : 'New Member Advance'
              : isTransfer
              ? isMarathi ? 'नवीन ट्रान्सफर' : 'New Transfer'
              : isIncome
              ? isMarathi ? 'नवीन जमा (Income)' : 'New Income'
              : isMarathi ? 'नवीन खर्च (Expense)' : 'New Expense'}
          </span>

          <div className="flex items-center gap-2">
            {hasAdminAccess ? (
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
            ) : (
              <span className="px-2.5 py-0.5 rounded-xl bg-white/20 text-[11px] font-extrabold">
                {memberReturnMode ? 'Return Advance' : '- Expense Only'}
              </span>
            )}

            <button
              type="button"
              onClick={onClose}
              className="p-1 rounded-full bg-white/20 hover:bg-white/30 text-white cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>
        {/* [SECTION: MODAL HEADER END] */}

        {/* [SECTION: MODAL BODY START] */}
        <div className="p-3 sm:p-4 space-y-2.5 bg-white overflow-y-auto flex-1">
          {memberBlockedNoBalance && (
            <div className="flex items-center gap-2 px-3 py-2.5 rounded-2xl border border-rose-300 bg-rose-50 text-rose-950 text-xs font-extrabold">
              <AlertTriangle className="w-4 h-4 text-rose-700 shrink-0" />
              <span>
                {isMarathi
                  ? 'तुमच्याकडे Open Advance शिल्लक नाही (₹0). Admin कडून Advance मिळाल्याशिवाय नोंद करता येणार नाही.'
                  : 'No open advance balance available (₹0). Entry creation is blocked.'}
              </span>
            </div>
          )}

          {canUseFdPreset && (
            <AccountEntryFdMaturity
              enabled={fdMaturityMode}
              onToggle={setFdMaturityMode}
              fdCreditAmount={fdCreditAmount}
              onCreditChange={setFdCreditAmount}
              fdPrincipalAmount={fdPrincipalAmount}
              onPrincipalChange={setFdPrincipalAmount}
              fdBankAccount={fdBankAccount}
              onBankChange={setFdBankAccount}
              bankOptions={bankOptions}
              fdInterestNum={fdInterestNum}
              fdPrincipalNum={fdPrincipalNum}
              isMarathi={isMarathi}
            />
          )}

          {canUseMemberReturn && (
            <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 rounded-2xl border border-sky-200 bg-sky-50/80">
              <label className="inline-flex items-center gap-2 font-extrabold text-sky-950 cursor-pointer">
                <input
                  type="checkbox"
                  checked={memberReturnMode}
                  onChange={(e) => handleToggleMemberReturnMode(e.target.checked)}
                  className="rounded border-sky-400 text-sky-600"
                />
                <RotateCcw className="w-3.5 h-3.5 text-sky-700" />
                <span>
                  {isMarathi
                    ? 'उरलेला Advance परत करा (Return Advance)'
                    : 'Return Remaining Advance'}
                </span>
              </label>
              <span className="text-[11px] font-bold text-sky-700">
                {isMarathi ? 'Admin मंजुरी लागेल' : 'Requires Admin approval'}
              </span>
            </div>
          )}

          {!activeFdPreset && (
            <div className="p-3 rounded-2xl border border-slate-200 bg-slate-50/70 grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <div className="sm:col-span-2 space-y-2">
                <AccountEntryAdvanceLink
                  canUseAdvancePreset={canUseAdvancePreset}
                  advanceMode={advanceMode}
                  onToggleAdvanceMode={handleToggleAdvanceMode}
                  isTransfer={isTransfer}
                  isIncome={isIncome}
                  eligibleAdvances={eligibleAdvances}
                  parentAdvanceId={form.parent_advance_id}
                  onSelectLinkedAdvance={handleSelectLinkedAdvance}
                  userNameById={userNameById}
                  activeAdvances={activeAdvances}
                  entryMode={form.mode}
                  isMarathi={isMarathi}
                />
              </div>

              {memberReturnMode ? (
                <div>
                  <label className="block font-bold text-sky-900 mb-1">
                    {isMarathi ? 'कोणता Advance परत करत आहात? *' : 'Select Open Advance *'}
                  </label>
                  <select
                    value={form.parent_advance_id || ''}
                    onChange={(e) => handleSelectLinkedAdvance(e.target.value)}
                    className="w-full px-2.5 py-1.5 rounded-xl border border-sky-300 bg-white font-bold"
                  >
                    {memberOpenAdvances.map((adv) => (
                      <option key={adv.id} value={adv.id}>
                        {formatAdvanceShortCode(adv.id)} • Bal ₹
                        {Number(adv.remainingAmount || 0).toLocaleString('en-IN')} ({adv.mode})
                      </option>
                    ))}
                  </select>
                </div>
              ) : (
                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="font-bold text-slate-700">Category *</label>
                    {!isTransfer && hasAdminAccess && (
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
                      onChange={(e) => handleCategoryChange(e.target.value)}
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
              )}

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
                      {hasAdminAccess && (
                        <button
                          type="button"
                          onClick={() => setAddingBankTarget((t) => (t === 'from' ? null : 'from'))}
                          className="inline-flex items-center gap-0.5 text-[11px] font-extrabold text-indigo-700 cursor-pointer"
                        >
                          <Plus className="w-3 h-3" />
                          <span>New Bank</span>
                        </button>
                      )}
                    </div>
                    <select
                      value={form.from_account || 'CASH'}
                      disabled={memberReturnMode}
                      onChange={(e) => handleTransferAccountChange('from_account', e.target.value)}
                      className="w-full px-2.5 py-1.5 rounded-xl border border-sky-300 bg-white font-bold disabled:bg-slate-100"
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
                      <label className="font-bold text-sky-900">
                        {showMembersInToAccount
                          ? isMarathi
                            ? 'To Account (Member निवडा) *'
                            : 'To Account (Select Member) *'
                          : 'To Account *'}
                      </label>
                      {!showMembersInToAccount && hasAdminAccess && (
                        <button
                          type="button"
                          onClick={() => setAddingBankTarget((t) => (t === 'to' ? null : 'to'))}
                          className="inline-flex items-center gap-0.5 text-[11px] font-extrabold text-indigo-700 cursor-pointer"
                        >
                          <Plus className="w-3 h-3" />
                          <span>New Bank</span>
                        </button>
                      )}
                    </div>

                    {showMembersInToAccount ? (
                      hasAssignableUsers ? (
                        <select
                          value={form.assigned_to_user_id || ''}
                          onChange={(e) =>
                            setForm((f) => ({
                              ...f,
                              assigned_to_user_id: e.target.value,
                              to_account: 'MEMBER_ADVANCE',
                            }))
                          }
                          className="w-full px-2.5 py-1.5 rounded-xl border border-indigo-300 bg-white font-bold"
                        >
                          <option value="">
                            {isMarathi ? '— Member निवडा —' : '— Select Member —'}
                          </option>
                          {assignableUsers.map((u) => (
                            <option key={u.id} value={u.id}>
                              {u.full_name || u.email}
                            </option>
                          ))}
                        </select>
                      ) : (
                        <div className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl border border-amber-300 bg-amber-50 text-amber-950 text-[11px] font-bold">
                          <AlertTriangle className="w-3.5 h-3.5 text-amber-700 shrink-0" />
                          <span>
                            {isMarathi
                              ? 'Accounts permission असलेले users नाहीत.'
                              : 'No users with Accounts permissions.'}
                          </span>
                        </div>
                      )
                    ) : (
                      <>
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
                      </>
                    )}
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

              {!isTransfer && !isIncome && isLinkedAdvanceExpense && (
                <div className="sm:col-span-2 flex items-center gap-2 px-3 py-2 rounded-xl border border-indigo-200 bg-indigo-50/70 text-indigo-950 text-[11px] font-bold">
                  <UserCheck className="w-4 h-4 text-indigo-700 shrink-0" />
                  <span>
                    {isMarathi
                      ? 'हा खर्च तुमच्या Advance मधून वजा होईल — सोसायटीच्या बँक खात्यातून पुन्हा वजा होणार नाही.'
                      : 'Paid from Member Advance — will not be deducted again from society bank account.'}
                  </span>
                </div>
              )}

              {!isTransfer && !isIncome && !isCashSelected && !isLinkedAdvanceExpense && hasAdminAccess && (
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

          {/* [SECTION: DATE, REF, YEAR, MODE, STATUS START] */}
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
                  {transferModeOptions.map((m) => (
                    <option key={m} value={m}>
                      {m === CASH_TO_CASH_MODE ? 'Cash → Cash' : getTransferModeLabel(m)}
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
                value={
                  isRestrictedMember
                    ? form.status === 'Pending'
                      ? 'Pending'
                      : 'Requested'
                    : isTransfer || activeFdPreset
                    ? 'Paid'
                    : form.status
                }
                disabled={isRestrictedMember || isTransfer || activeFdPreset}
                onChange={(e) => setForm((f) => ({ ...f, status: e.target.value }))}
                className="w-full px-2 py-1.5 rounded-xl border border-slate-200 bg-white disabled:bg-slate-100"
              >
                <option value="Pending">Pending</option>
                <option value="Requested">Requested</option>
                <option value="Paid">Paid</option>
              </select>
            </div>
          </div>
          {/* [SECTION: DATE, REF, YEAR, MODE, STATUS END] */}

          {/* [SECTION: DESCRIPTION, NOTE & EDIT REASON START] */}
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
          {/* [SECTION: DESCRIPTION, NOTE & EDIT REASON END] */}
        </div>
        {/* [SECTION: MODAL BODY END] */}

        {/* [SECTION: MODAL FOOTER START] */}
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
            disabled={saving || memberBlockedNoBalance}
            className={`px-5 py-1.5 rounded-xl text-white font-extrabold disabled:opacity-60 cursor-pointer ${submitTone}`}
          >
            {saving ? 'Saving...' : isEditing ? 'Update Entry' : 'Save Entry'}
          </button>
        </div>
        {/* [SECTION: MODAL FOOTER END] */}
      </form>
    </div>
  );
}
