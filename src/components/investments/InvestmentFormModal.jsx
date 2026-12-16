// src/components/investments/InvestmentFormModal.jsx
import React, { useEffect, useState } from 'react';
import { X } from 'lucide-react';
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

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-[1px] flex items-center justify-center p-3 sm:p-4 overflow-y-auto">
      <div className="w-full max-w-2xl bg-white rounded-3xl border border-slate-200 shadow-xl overflow-hidden my-auto">
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-100">
          <div>
            <h2 className="text-base sm:text-lg font-extrabold text-slate-900">
              {isEditing
                ? isMarathi
                  ? 'गुंतवणूक अद्यतनित करा (Edit)'
                  : 'Edit Investment'
                : isMarathi
                ? 'नवीन गुंतवणूक जोडा'
                : 'Add New Investment'}
            </h2>
            <p className="text-xs text-slate-500">
              {isMarathi
                ? `नोंद / बदल करणारे: ${actorName}`
                : `Recorded / Updated by: ${actorName}`}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-xl text-slate-500 hover:bg-slate-100 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 space-y-4 max-h-[80vh] overflow-y-auto">
          {errorMsg && (
            <div className="p-3 rounded-2xl bg-rose-50 border border-rose-200 text-xs font-bold text-rose-700">
              {errorMsg}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                {isMarathi ? 'गुंतवणूक क्र. (Inv ID)' : 'Investment ID'}
              </label>
              <input
                type="text"
                value={invId}
                onChange={(e) => setInvId(e.target.value)}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                required
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                {isMarathi ? 'प्रकार (Inv Type)' : 'Type'}
              </label>
              <select
                value={invType}
                onChange={(e) => setInvType(e.target.value)}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm bg-white"
              >
                {INV_TYPES.map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                {isMarathi ? 'स्थिती (Status)' : 'Status'}
              </label>
              <select
                value={invStatus}
                onChange={(e) => setInvStatus(e.target.value)}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm bg-white"
              >
                {STATUS_OPTIONS.map((st) => (
                  <option key={st} value={st}>
                    {st}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                {isMarathi ? 'बँक / संस्था *' : 'Bank / Institution *'}
              </label>
              <input
                type="text"
                value={bankName}
                onChange={(e) => setBankName(e.target.value)}
                placeholder="Saraswat Bank / Post Office"
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                required
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                {isMarathi ? 'पावती / खाते क्र. (FD Receipt No)' : 'Receipt / Account No'}
              </label>
              <input
                type="text"
                value={fdReceiptNo}
                onChange={(e) => setFdReceiptNo(e.target.value)}
                placeholder="FD-12345"
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                {isMarathi ? 'मुद्दल (Principal ₹) *' : 'Principal (₹) *'}
              </label>
              <input
                type="number"
                step="any"
                value={principalAmount}
                onChange={(e) => setPrincipalAmount(e.target.value)}
                placeholder="100000"
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                required
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                {isMarathi ? 'परतावा (Maturity ₹)' : 'Maturity Amount (₹)'}
              </label>
              <input
                type="number"
                step="any"
                value={maturityAmount}
                onChange={(e) => setMaturityAmount(e.target.value)}
                placeholder="114000"
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                {isMarathi ? 'व्याजदर (%)' : 'Interest Rate (%)'}
              </label>
              <input
                type="number"
                step="any"
                value={interestRate}
                onChange={(e) => setInterestRate(e.target.value)}
                placeholder="7.25"
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                {isMarathi ? 'ठेव तारीख (Start Date) *' : 'Start Date *'}
              </label>
              <input
                type="date"
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                required
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                {isMarathi ? 'देय तारीख (Maturity Date) *' : 'Maturity Date *'}
              </label>
              <input
                type="date"
                value={maturityDate}
                onChange={(e) => setMaturityDate(e.target.value)}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                required
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                {isMarathi ? 'रिमाइंडर दिवस' : 'Reminder Days'}
              </label>
              <input
                type="text"
                value={reminderDaysText}
                onChange={(e) => setReminderDaysText(e.target.value)}
                placeholder="15, 7, 1"
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                {isMarathi ? 'गुंतवणूकदार (Name on FD) *' : 'Holder Name *'}
              </label>
              <input
                type="text"
                value={nameOnFd}
                onChange={(e) => setNameOnFd(e.target.value)}
                placeholder="Sunil Patil / Prashant Kadam"
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                required
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                {isMarathi ? 'वारसदार (Nominees)' : 'Nominees'}
              </label>
              <input
                type="text"
                value={nominiesOnFd}
                onChange={(e) => setNominiesOnFd(e.target.value)}
                placeholder="Nominee name"
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">
              {isMarathi ? 'नोंद (Note)' : 'Note'}
            </label>
            <textarea
              rows={2}
              value={invNote}
              onChange={(e) => setInvNote(e.target.value)}
              placeholder={isMarathi ? 'शाखा, व्याज भरणा तपशील इ.' : 'Branch, interest payout details, etc.'}
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
            />
          </div>

          {isEditing && (
            <div className="rounded-2xl bg-slate-50 border border-slate-200/80 px-3.5 py-2.5 text-[11px] text-slate-600 flex flex-wrap gap-x-6 gap-y-1">
              <span>
                <strong>{isMarathi ? 'तयार केले (Created By):' : 'Created By:'}</strong>{' '}
                {record.created_by || '-'}
              </span>
              <span>
                <strong>{isMarathi ? 'शेवटचा बदल (Updated By):' : 'Updated By:'}</strong>{' '}
                {record.updated_by || '-'}
              </span>
            </div>
          )}

          <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-xl border border-slate-200 text-xs font-bold text-slate-700 hover:bg-slate-50 cursor-pointer"
            >
              {isMarathi ? 'रद्द करा' : 'Cancel'}
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-5 py-2 rounded-xl bg-indigo-600 text-white text-xs font-extrabold hover:bg-indigo-700 disabled:opacity-60 cursor-pointer"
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
