// src/components/investments/InvestmentFormModal.jsx
import React, { useEffect, useState } from 'react';
import {
  Building2,
  CalendarRange,
  IndianRupee,
  UserCheck,
  X,
} from 'lucide-react';
import { generateNextInvId, normalizeStatus } from '../../utils/investmentHelpers';

const INV_TYPES = ['FD', 'RD', 'MIS', 'Bond', 'Mutual Fund', 'Other'];
const STATUS_OPTIONS = ['ACTIVE', 'IN-PROCESS', 'CLOSED'];

function parseReminderInput(raw) {
  if (Array.isArray(raw)) {
    return raw.map((n) => Number(n)).filter((n) => !Number.isNaN(n) && n >= 0);
  }
  const parts = String(raw || '15, 7, 1')
    .split(',')
    .map((s) => Number(s.trim()))
    .filter((n) => !Number.isNaN(n) && n >= 0);
  return parts.length > 0 ? Array.from(new Set(parts)).sort((a, b) => b - a) : [15, 7, 1];
}

export default function InvestmentFormModal({
  open,
  onClose,
  onSaved,
  supabase,
  record = null,
  existingRecords = [],
  actorName = 'Admin',
  isMarathi = false,
}) {
  const isEditing = Boolean(record?.id);

  const [invId, setInvId] = useState('');
  const [invType, setInvType] = useState('FD');
  const [bankName, setBankName] = useState('');
  const [fdReceiptNo, setFdReceiptNo] = useState('');
  const [principalAmount, setPrincipalAmount] = useState('');
  const [maturityAmount, setMaturityAmount] = useState('');
  const [interestRate, setInterestRate] = useState('');
  const [startDate, setStartDate] = useState('');
  const [maturityDate, setMaturityDate] = useState('');
  const [invStatus, setInvStatus] = useState('ACTIVE');
  const [reminderDaysText, setReminderDaysText] = useState('15, 7, 1');
  const [nameOnFd, setNameOnFd] = useState('');
  const [nominiesOnFd, setNominiesOnFd] = useState('');
  const [invNote, setInvNote] = useState('');

  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  useEffect(() => {
    if (!open) return;
    setErrorMsg('');

    if (record) {
      setInvId(record.inv_id || generateNextInvId(existingRecords));
      setInvType(record.inv_type || 'FD');
      setBankName(record.bank_name || '');
      setFdReceiptNo(record.fd_receipt_no || '');
      setPrincipalAmount(
        record.principal_amount !== undefined && record.principal_amount !== null
          ? String(record.principal_amount)
          : ''
      );
      setMaturityAmount(
        record.maturity_amount !== undefined && record.maturity_amount !== null
          ? String(record.maturity_amount)
          : ''
      );
      setInterestRate(
        record.interest_rate !== undefined && record.interest_rate !== null
          ? String(record.interest_rate)
          : ''
      );
      setStartDate(record.start_date ? String(record.start_date).slice(0, 10) : '');
      setMaturityDate(record.maturity_date ? String(record.maturity_date).slice(0, 10) : '');
      setInvStatus(normalizeStatus(record.inv_status));
      setReminderDaysText(
        Array.isArray(record.reminder_days) && record.reminder_days.length > 0
          ? record.reminder_days.join(', ')
          : '15, 7, 1'
      );
      setNameOnFd(record.name_on_fd || '');
      setNominiesOnFd(record.nominies_on_fd || '');
      setInvNote(record.inv_note || '');
    } else {
      const todayIso = new Date().toISOString().slice(0, 10);
      setInvId(generateNextInvId(existingRecords));
      setInvType('FD');
      setBankName('');
      setFdReceiptNo('');
      setPrincipalAmount('');
      setMaturityAmount('');
      setInterestRate('');
      setStartDate(todayIso);
      setMaturityDate('');
      setInvStatus('ACTIVE');
      setReminderDaysText('15, 7, 1');
      setNameOnFd('');
      setNominiesOnFd('');
      setInvNote('');
    }
  }, [open, record, existingRecords]);

  if (!open) return null;

  const handleSubmit = async (e) => {
    e.preventDefault();
    setErrorMsg('');

    if (!bankName.trim()) {
      setErrorMsg(isMarathi ? 'बँक किंवा संस्थेचे नाव टाका.' : 'Please enter bank or institution name.');
      return;
    }
    if (!nameOnFd.trim()) {
      setErrorMsg(isMarathi ? 'गुंतवणूकदाराचे नाव टाका.' : 'Please enter holder name.');
      return;
    }
    if (!startDate || !maturityDate) {
      setErrorMsg(isMarathi ? 'ठेव तारीख व देय तारीख टाका.' : 'Please enter start date and maturity date.');
      return;
    }

    const nowIso = new Date().toISOString();
    const payload = {
      inv_id: invId.trim() || generateNextInvId(existingRecords),
      inv_type: invType,
      bank_name: bankName.trim(),
      fd_receipt_no: fdReceiptNo.trim() || null,
      principal_amount: Number(principalAmount) || 0,
      maturity_amount: Number(maturityAmount) || 0,
      interest_rate: Number(interestRate) || 0,
      start_date: startDate,
      maturity_date: maturityDate,
      inv_status: normalizeStatus(invStatus),
      reminder_days: parseReminderInput(reminderDaysText),
      name_on_fd: nameOnFd.trim(),
      nominies_on_fd: nominiesOnFd.trim() || null,
      inv_note: invNote.trim() || null,
      updated_by: actorName,
      updated_at: nowIso,
    };

    if (!isEditing) {
      payload.created_by = actorName;
      payload.created_at = nowIso;
    }

    setSaving(true);
    try {
      const query = isEditing
        ? supabase.from('investments').update(payload).eq('id', record.id)
        : supabase.from('investments').insert(payload);

      const { error } = await query;
      if (error) throw error;

      setSaving(false);
      onSaved?.();
      onClose?.();
    } catch (err) {
      setSaving(false);
      setErrorMsg(err?.message || (isMarathi ? 'सेव्ह करताना अडचण आली.' : 'Failed to save investment.'));
    }
  };

  const labelCls = 'block text-[11px] font-bold text-slate-600 mb-0.5';
  const inputCls =
    'w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs sm:text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-500/40 focus:border-indigo-500';

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-[1px] flex items-center justify-center p-2 sm:p-4">
      <div className="w-full max-w-2xl bg-white rounded-2xl sm:rounded-3xl border border-slate-200 shadow-xl overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between px-3.5 py-2.5 sm:px-5 sm:py-3 border-b border-slate-100 bg-slate-50/60">
          <div className="min-w-0">
            <h2 className="text-sm sm:text-base font-extrabold text-slate-900 truncate">
              {isEditing
                ? isMarathi
                  ? 'गुंतवणूक अद्यतनित करा'
                  : 'Edit Investment'
                : isMarathi
                ? 'नवीन गुंतवणूक जोडा'
                : 'Add Investment'}
            </h2>
            <p className="text-[10px] sm:text-[11px] text-slate-500 truncate">
              {isMarathi ? `कर्ता: ${actorName}` : `By: ${actorName}`}
              {isEditing && record?.updated_by ? ` • ${isMarathi ? 'बदल:' : 'Upd:'} ${record.updated_by}` : ''}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-200/70 cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-2.5 sm:p-4 space-y-2 sm:space-y-2.5">
          {errorMsg && (
            <div className="px-3 py-1.5 rounded-xl bg-rose-50 border border-rose-200 text-[11px] font-bold text-rose-700">
              {errorMsg}
            </div>
          )}

          {/* Section 1: Bank & Plan Details */}
          <div className="rounded-xl border border-slate-200/80 bg-slate-50/50 p-2 sm:p-2.5 space-y-2">
            <div className="flex items-center gap-1.5 text-[11px] font-extrabold text-indigo-700">
              <Building2 className="w-3.5 h-3.5" />
              <span>{isMarathi ? '१. बँक व ठेव तपशील' : '1. Bank & Plan Details'}</span>
            </div>

            <div className="grid grid-cols-3 gap-2">
              <div>
                <label className={labelCls}>{isMarathi ? 'Inv क्र.' : 'Inv ID'}</label>
                <input
                  type="text"
                  value={invId}
                  onChange={(e) => setInvId(e.target.value)}
                  className={inputCls}
                  required
                />
              </div>

              <div>
                <label className={labelCls}>{isMarathi ? 'प्रकार' : 'Type'}</label>
                <select
                  value={invType}
                  onChange={(e) => setInvType(e.target.value)}
                  className={inputCls}
                >
                  {INV_TYPES.map((t) => (
                    <option key={t} value={t}>
                      {t}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className={labelCls}>{isMarathi ? 'स्थिती' : 'Status'}</label>
                <select
                  value={invStatus}
                  onChange={(e) => setInvStatus(e.target.value)}
                  className={inputCls}
                >
                  {STATUS_OPTIONS.map((st) => (
                    <option key={st} value={st}>
                      {st}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <div>
                <label className={labelCls}>
                  {isMarathi ? 'बँक / संस्था *' : 'Bank / Institution *'}
                </label>
                <input
                  type="text"
                  value={bankName}
                  onChange={(e) => setBankName(e.target.value)}
                  placeholder="Saraswat Bank / Post Office"
                  className={inputCls}
                  required
                />
              </div>

              <div>
                <label className={labelCls}>
                  {isMarathi ? 'पावती / खाते क्र.' : 'Receipt / Account No'}
                </label>
                <input
                  type="text"
                  value={fdReceiptNo}
                  onChange={(e) => setFdReceiptNo(e.target.value)}
                  placeholder="FD-12345"
                  className={inputCls}
                />
              </div>
            </div>
          </div>

          {/* Section 2: Amounts, Interest, Reminder & Dates */}
          <div className="rounded-xl border border-slate-200/80 bg-slate-50/50 p-2 sm:p-2.5 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 text-[11px] font-extrabold text-emerald-700">
                <IndianRupee className="w-3.5 h-3.5" />
                <span>{isMarathi ? '२. रक्कम, व्याज व मुदत' : '2. Amounts, Rate & Dates'}</span>
              </div>
              <span className="hidden sm:inline-flex items-center gap-1 text-[10px] text-slate-400">
                <CalendarRange className="w-3 h-3" />
                {isMarathi ? 'ठेव व देय तारीख' : 'Start & Maturity'}
              </span>
            </div>

            {/* Principal & Maturity side-by-side on mobile too */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              <div>
                <label className={labelCls}>
                  {isMarathi ? 'मुद्दल (₹) *' : 'Principal (₹) *'}
                </label>
                <input
                  type="number"
                  step="any"
                  value={principalAmount}
                  onChange={(e) => setPrincipalAmount(e.target.value)}
                  placeholder="100000"
                  className={inputCls}
                  required
                />
              </div>

              <div>
                <label className={labelCls}>
                  {isMarathi ? 'परतावा (₹)' : 'Maturity (₹)'}
                </label>
                <input
                  type="number"
                  step="any"
                  value={maturityAmount}
                  onChange={(e) => setMaturityAmount(e.target.value)}
                  placeholder="114000"
                  className={inputCls}
                />
              </div>

              {/* Interest Rate & Reminder Days side-by-side */}
              <div>
                <label className={labelCls}>
                  {isMarathi ? 'व्याजदर (%)' : 'Rate (%)'}
                </label>
                <input
                  type="number"
                  step="any"
                  value={interestRate}
                  onChange={(e) => setInterestRate(e.target.value)}
                  placeholder="7.25"
                  className={inputCls}
                />
              </div>

              <div>
                <label className={labelCls}>
                  {isMarathi ? 'रिमाइंडर दिवस' : 'Reminder Days'}
                </label>
                <input
                  type="text"
                  value={reminderDaysText}
                  onChange={(e) => setReminderDaysText(e.target.value)}
                  placeholder="15, 7, 1"
                  className={inputCls}
                />
              </div>
            </div>

            {/* Start Date & Maturity Date side-by-side on mobile & desktop */}
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className={labelCls}>
                  {isMarathi ? 'ठेव तारीख *' : 'Start Date *'}
                </label>
                <input
                  type="date"
                  value={startDate}
                  onChange={(e) => setStartDate(e.target.value)}
                  className={inputCls}
                  required
                />
              </div>

              <div>
                <label className={labelCls}>
                  {isMarathi ? 'देय तारीख *' : 'Maturity Date *'}
                </label>
                <input
                  type="date"
                  value={maturityDate}
                  onChange={(e) => setMaturityDate(e.target.value)}
                  className={inputCls}
                  required
                />
              </div>
            </div>
          </div>

          {/* Section 3: Holder, Nominee & Note */}
          <div className="rounded-xl border border-slate-200/80 bg-slate-50/50 p-2 sm:p-2.5 space-y-2">
            <div className="flex items-center gap-1.5 text-[11px] font-extrabold text-blue-700">
              <UserCheck className="w-3.5 h-3.5" />
              <span>{isMarathi ? '३. गुंतवणूकदार व नोंद' : '3. Holder & Note'}</span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <div>
                <label className={labelCls}>
                  {isMarathi ? 'गुंतवणूकदार *' : 'Holder Name *'}
                </label>
                <input
                  type="text"
                  value={nameOnFd}
                  onChange={(e) => setNameOnFd(e.target.value)}
                  placeholder="Sunil Patil / Prashant Kadam"
                  className={inputCls}
                  required
                />
              </div>

              <div>
                <label className={labelCls}>
                  {isMarathi ? 'वारसदार' : 'Nominees'}
                </label>
                <input
                  type="text"
                  value={nominiesOnFd}
                  onChange={(e) => setNominiesOnFd(e.target.value)}
                  placeholder="Nominee name"
                  className={inputCls}
                />
              </div>
            </div>

            <div>
              <label className={labelCls}>{isMarathi ? 'नोंद' : 'Note'}</label>
              <input
                type="text"
                value={invNote}
                onChange={(e) => setInvNote(e.target.value)}
                placeholder={
                  isMarathi ? 'शाखा, व्याज भरणा तपशील इ.' : 'Branch, interest payout details, etc.'
                }
                className={inputCls}
              />
            </div>
          </div>

          {/* Footer Buttons */}
          <div className="flex items-center justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={onClose}
              className="px-3.5 py-1.5 rounded-lg border border-slate-200 text-xs font-bold text-slate-700 hover:bg-slate-50 cursor-pointer"
            >
              {isMarathi ? 'रद्द करा' : 'Cancel'}
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-4 py-1.5 rounded-lg bg-indigo-600 text-white text-xs font-extrabold hover:bg-indigo-700 disabled:opacity-60 cursor-pointer"
            >
              {saving
                ? isMarathi
                  ? 'सेव्ह होत आहे...'
                  : 'Saving...'
                : isMarathi
                ? 'सेव्ह करा'
                : 'Save'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

