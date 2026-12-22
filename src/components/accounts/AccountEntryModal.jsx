// src/components/accounts/AccountEntryModal.jsx
import React, { useEffect, useState } from 'react';
import { Tag, X } from 'lucide-react';
import { supabase } from '../../config/supabaseClient';
import { getSystemYear } from '../../utils/accountsHelpers';
import { showError, showSuccess, showWarning } from '../../utils/alert';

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

const TRANSFER_CATEGORIES = [
  'Cash Deposit to Bank',
  'Bank Withdrawal to Cash',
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

export default function AccountEntryModal({
  open,
  onClose,
  initialForm,
  categoriesByType,
  onAddCustomCategory,
  societyFlats,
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

  useEffect(() => {
    if (open) {
      const isNew = !initialForm?.id;
      setForm(
        isNew
          ? {
              ...initialForm,
              transaction_ref: initialForm?.transaction_ref || '',
              status: 'Pending',
            }
          : {
              ...initialForm,
              transaction_ref: initialForm?.transaction_ref || '',
            }
      );
      setCreatingCategory(false);
      setNewCategoryDraft('');
      setEditReason('');
    }
  }, [open, initialForm]);

  if (!open) return null;

  const isEditing = Boolean(form.id);
  const isTransfer = String(form.type || '').toLowerCase() === 'transfer';
  const isIncome = form.type === 'Income';
  const activeCategories = isTransfer
    ? TRANSFER_CATEGORIES
    : categoriesByType[form.type] || [];

  const handleTypeSwitch = (nextType) => {
    setCreatingCategory(false);
    setNewCategoryDraft('');

    if (nextType === 'Transfer') {
      setForm((f) => ({
        ...f,
        type: 'Transfer',
        category: TRANSFER_CATEGORIES.includes(f.category)
          ? f.category
          : TRANSFER_CATEGORIES[0],
        mode: f.mode === 'Bank to Cash' ? 'Bank to Cash' : 'Cash to Bank',
        status: 'Paid',
        flat_no: '',
      }));
      return;
    }

    const list = categoriesByType[nextType] || [];
    setForm((f) => ({
      ...f,
      type: nextType,
      category: list.includes(f.category) ? f.category : list[0] || '',
      mode:
        f.mode === 'Cash to Bank' || f.mode === 'Bank to Cash' ? 'UPI' : f.mode,
    }));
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
    const numericAmount = Number(form.amount);
    if (!numericAmount || numericAmount <= 0 || !String(form.category || '').trim()) {
      showWarning(
        isMarathi ? 'माहिती अपूर्ण आहे' : 'Missing Details',
        isMarathi
          ? 'कॅटेगरी आणि योग्य रक्कम आवश्यक आहे.'
          : 'Category and valid amount are required.'
      );
      return;
    }

    const cleanReason = editReason.trim();
    if (isEditing && cleanReason.length < 5) {
      showWarning(
        isMarathi ? 'बदलाचे कारण आवश्यक आहे' : 'Edit Reason Required',
        isMarathi
          ? 'नोंद अपडेट करण्यासाठी कृपया किमान ५ अक्षरांचे कारण लिहा.'
          : 'Please enter a reason (min 5 characters) to update this entry.'
      );
      return;
    }

    const sysYearNum = Number(getSystemYear());
    const finalPaymentYear = isSuperadmin
      ? Number(form.payment_year) || sysYearNum
      : sysYearNum;

    setSaving(true);
    const payload = {
      invoice_no: normalizeInvoiceNo(form.invoice_no) || null,
      transaction_ref: normalizeTransactionRef(form.transaction_ref) || null,
      year: Number(form.year) || sysYearNum,
      payment_year: finalPaymentYear,
      type: form.type,
      category: toProperCase(form.category),
      flat_no: isTransfer ? null : String(form.flat_no || '').trim() || null,
      amount: numericAmount,
      date: form.date,
      status: isTransfer ? 'Paid' : form.status || 'Pending',
      mode: form.mode,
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

    showSuccess(
      isMarathi
        ? isEditing
          ? 'हिशोब नोंद अपडेट झाली'
          : 'हिशोब नोंद सेव्ह झाली'
        : isEditing
        ? 'Entry Updated'
        : 'Entry Saved'
    );
    onClose();
    if (typeof onSaved === 'function') onSaved();
  };

  const headerTone = isTransfer
    ? 'bg-gradient-to-r from-sky-600 to-indigo-600'
    : isIncome
    ? 'bg-gradient-to-r from-emerald-600 to-teal-600'
    : 'bg-gradient-to-r from-rose-600 to-red-600';

  const shellTone = isTransfer
    ? 'bg-sky-50/40 border-sky-400'
    : isIncome
    ? 'bg-emerald-50/40 border-emerald-400'
    : 'bg-rose-50/40 border-rose-400';

  const boxTone = isTransfer
    ? 'bg-sky-50/70 border-sky-200'
    : isIncome
    ? 'bg-emerald-50/70 border-emerald-200'
    : 'bg-rose-50/70 border-rose-200';

  const submitTone = isTransfer
    ? 'bg-sky-600 hover:bg-sky-700'
    : isIncome
    ? 'bg-emerald-600 hover:bg-emerald-700'
    : 'bg-rose-600 hover:bg-rose-700';

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-2xs flex items-center justify-center p-2.5 sm:p-4">
      <form
        onSubmit={handleSubmit}
        className={`w-full max-w-3xl rounded-3xl border-2 shadow-2xl overflow-hidden text-xs transition-colors duration-200 ${shellTone}`}
      >
        <div
          className={`px-4 py-2.5 flex items-center justify-between text-white transition-colors ${headerTone}`}
        >
          <span className="text-sm font-extrabold">
            {isEditing
              ? isTransfer
                ? isMarathi
                  ? 'ट्रान्सफर एडिट'
                  : 'Edit Transfer'
                : isIncome
                ? isMarathi
                  ? 'जमा (Income) एडिट'
                  : 'Edit Income'
                : isMarathi
                ? 'खर्च (Expense) एडिट'
                : 'Edit Expense'
              : isTransfer
              ? isMarathi
                ? 'नवीन ट्रान्सफर (Cash ↔ Bank)'
                : 'New Transfer (Cash ↔ Bank)'
              : isIncome
              ? isMarathi
                ? 'नवीन जमा (Income)'
                : 'New Income'
              : isMarathi
              ? 'नवीन खर्च (Expense)'
              : 'New Expense'}
          </span>

          <div className="flex items-center gap-2">
            <div className="inline-flex rounded-xl bg-white/95 p-0.5 text-[11px]">
              <button
                type="button"
                onClick={() => handleTypeSwitch('Income')}
                className={`px-2.5 py-0.5 rounded-lg font-extrabold cursor-pointer ${
                  isIncome ? 'bg-emerald-600 text-white' : 'text-slate-700'
                }`}
              >
                + Income
              </button>
              <button
                type="button"
                onClick={() => handleTypeSwitch('Expense')}
                className={`px-2.5 py-0.5 rounded-lg font-extrabold cursor-pointer ${
                  !isIncome && !isTransfer ? 'bg-rose-600 text-white' : 'text-slate-700'
                }`}
              >
                - Expense
              </button>
              <button
                type="button"
                onClick={() => handleTypeSwitch('Transfer')}
                className={`px-2.5 py-0.5 rounded-lg font-extrabold cursor-pointer ${
                  isTransfer ? 'bg-sky-600 text-white' : 'text-slate-700'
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

        <div className="p-3 sm:p-4 space-y-2.5 bg-white/95">
          <div
            className={`p-2.5 sm:p-3 rounded-2xl border grid grid-cols-1 sm:grid-cols-2 gap-2.5 ${boxTone}`}
          >
            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="font-bold text-slate-700">
                  {isMarathi ? 'कॅटेगरी *' : 'Category *'}
                </label>
                {!isTransfer && (
                  <button
                    type="button"
                    onClick={() => {
                      setCreatingCategory((c) => !c);
                      setNewCategoryDraft('');
                    }}
                    className={`inline-flex items-center gap-0.5 text-[11px] font-extrabold cursor-pointer ${
                      isIncome ? 'text-emerald-700' : 'text-rose-700'
                    }`}
                  >
                    <Tag className="w-3 h-3" />
                    <span>
                      {creatingCategory
                        ? isMarathi
                          ? 'यादी'
                          : 'List'
                        : isMarathi
                        ? '+ नवीन'
                        : '+ New'}
                    </span>
                  </button>
                )}
              </div>

              {creatingCategory ? (
                <div className="flex gap-1">
                  <input
                    type="text"
                    autoFocus
                    value={newCategoryDraft}
                    onChange={(e) => setNewCategoryDraft(e.target.value)}
                    placeholder={isMarathi ? 'नवीन कॅटेगरी...' : 'New category...'}
                    className="flex-1 px-2.5 py-1.5 rounded-xl border border-slate-300 bg-white focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={handleCreateCategory}
                    className={`px-2.5 py-1.5 rounded-xl text-white font-extrabold cursor-pointer ${
                      isIncome ? 'bg-emerald-600' : 'bg-rose-600'
                    }`}
                  >
                    {isMarathi ? 'जोडा' : 'Add'}
                  </button>
                </div>
              ) : (
                <select
                  value={form.category}
                  onChange={(e) => setForm((f) => ({ ...f, category: e.target.value }))}
                  className="w-full px-2.5 py-1.5 rounded-xl border border-slate-200 bg-white font-bold text-slate-800 cursor-pointer"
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
              <label className="block font-bold text-slate-700 mb-1">
                {isMarathi ? 'रक्कम (₹) *' : 'Amount (₹) *'}
              </label>
              <input
                type="number"
                step="any"
                value={form.amount}
                onChange={(e) => setForm((f) => ({ ...f, amount: e.target.value }))}
                placeholder="0"
                className={`w-full px-2.5 py-1.5 rounded-xl border bg-white text-sm font-black tabular-nums focus:outline-none ${
                  isTransfer
                    ? 'border-sky-300 text-sky-800 focus:ring-2 focus:ring-sky-500'
                    : isIncome
                    ? 'border-emerald-300 text-emerald-800 focus:ring-2 focus:ring-emerald-500'
                    : 'border-rose-300 text-rose-800 focus:ring-2 focus:ring-rose-500'
                }`}
              />
            </div>
          </div>

          <div className="p-2.5 sm:p-3 rounded-2xl border border-slate-200 bg-slate-50/70 grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-2">
            <div className="col-span-1 sm:col-span-2 lg:col-span-1">
              <label className="block font-bold text-slate-700 mb-0.5">
                {isMarathi ? 'तारीख' : 'Date'}
              </label>
              <input
                type="date"
                value={form.date}
                onChange={(e) => setForm((f) => ({ ...f, date: e.target.value }))}
                className="w-full px-2 py-1.5 rounded-xl border border-slate-200 bg-white"
              />
            </div>

            {!isTransfer && (
              <div>
                <label className="block font-bold text-slate-700 mb-0.5">
                  {isMarathi ? 'फ्लॅट नं.' : 'Flat'}
                </label>
                <input
                  type="text"
                  list="society-rooms-datalist"
                  value={form.flat_no}
                  onChange={(e) => setForm((f) => ({ ...f, flat_no: e.target.value }))}
                  placeholder="1 / 101"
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
              <label className="block font-bold text-slate-700 mb-0.5">
                {isMarathi ? 'पावती / स्लिप' : 'Invoice / Slip'}
              </label>
              <input
                type="text"
                value={form.invoice_no}
                onChange={(e) =>
                  setForm((f) => ({ ...f, invoice_no: e.target.value.toUpperCase() }))
                }
                placeholder={isTransfer ? 'SLIP-01' : 'INV-01'}
                className="w-full px-2 py-1.5 rounded-xl border border-slate-200 bg-white uppercase"
              />
            </div>

            <div className={isTransfer ? 'col-span-2 sm:col-span-2 lg:col-span-2' : 'col-span-2 sm:col-span-2 lg:col-span-1'}>
              <label className="block font-bold text-slate-700 mb-0.5">
                {isMarathi ? 'Txn ID / Ref' : 'Txn Ref'}
              </label>
              <input
                type="text"
                value={form.transaction_ref || ''}
                onChange={(e) =>
                  setForm((f) => ({
                    ...f,
                    transaction_ref: e.target.value.toUpperCase(),
                  }))
                }
                placeholder="UTR / Ref No."
                className="w-full px-2 py-1.5 rounded-xl border border-slate-200 bg-white uppercase font-semibold"
              />
            </div>

            <div>
              <label className="block font-bold text-slate-700 mb-0.5">
                {isMarathi ? 'वर्ष' : 'Year'}
              </label>
              <input
                type="number"
                value={form.year}
                onChange={(e) => setForm((f) => ({ ...f, year: e.target.value }))}
                className="w-full px-2 py-1.5 rounded-xl border border-slate-200 bg-white font-semibold"
              />
            </div>

            <div>
              <label className="block font-bold text-slate-700 mb-0.5">
                {isMarathi ? 'पेमेंट वर्ष' : 'Pay Yr'}
              </label>
              <input
                type="number"
                value={form.payment_year}
                disabled={!isSuperadmin}
                onChange={(e) => setForm((f) => ({ ...f, payment_year: e.target.value }))}
                className={`w-full px-2 py-1.5 rounded-xl border font-bold ${
                  isSuperadmin
                    ? 'border-indigo-300 bg-white text-slate-900'
                    : 'border-slate-200 bg-slate-100 text-slate-500 cursor-not-allowed'
                }`}
              />
            </div>

            <div>
              <label className="block font-bold text-slate-700 mb-0.5">
                {isTransfer ? (isMarathi ? 'दिशा' : 'Direction') : isMarathi ? 'मोड' : 'Mode'}
              </label>
              {isTransfer ? (
                <select
                  value={form.mode}
                  onChange={(e) => setForm((f) => ({ ...f, mode: e.target.value }))}
                  className="w-full px-2 py-1.5 rounded-xl border border-sky-300 bg-white font-bold text-sky-900"
                >
                  <option value="Cash to Bank">Cash → Bank/UPI</option>
                  <option value="Bank to Cash">Bank/UPI → Cash</option>
                </select>
              ) : (
                <select
                  value={form.mode}
                  onChange={(e) => setForm((f) => ({ ...f, mode: e.target.value }))}
                  className="w-full px-2 py-1.5 rounded-xl border border-slate-200 bg-white font-semibold"
                >
                  <option value="UPI">UPI</option>
                  <option value="Cash">Cash</option>
                  <option value="Bank">Bank</option>
                  <option value="Cheque">Cheque</option>
                </select>
              )}
            </div>

            <div>
              <label className="block font-bold text-slate-700 mb-0.5">
                {isMarathi ? 'स्टेटस' : 'Status'}
              </label>
              <select
                value={isTransfer ? 'Paid' : form.status}
                disabled={isTransfer}
                onChange={(e) => setForm((f) => ({ ...f, status: e.target.value }))}
                className="w-full px-2 py-1.5 rounded-xl border border-slate-200 bg-white font-semibold disabled:bg-slate-100"
              >
                <option value="Pending">Pending</option>
                <option value="Requested">Requested</option>
                <option value="Paid">Paid</option>
              </select>
            </div>
          </div>

          <div className="p-2.5 sm:p-3 rounded-2xl border border-slate-200 bg-slate-50/70 grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block font-bold text-slate-700 mb-1">
                {isMarathi ? 'सविस्तर तपशील (Description)' : 'Description'}
              </label>
              <textarea
                rows={2}
                value={form.description}
                onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))}
                placeholder={
                  isTransfer
                    ? isMarathi
                      ? 'उदा. बँक डिपॉझिट स्लिप क्र. व जमा केलेले कलेक्शन...'
                      : 'e.g. Deposit slip no. & collections deposited...'
                    : isMarathi
                    ? 'व्यवहाराचा पूर्ण तपशील येथे लिहा...'
                    : 'Write full transaction description here...'
                }
                className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white resize-y min-h-[56px] focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />
            </div>

            <div>
              <label className="block font-bold text-slate-700 mb-1">
                {isMarathi ? 'अतिरिक्त टीप (Note)' : 'Note'}
              </label>
              <textarea
                rows={2}
                value={form.note}
                onChange={(e) => setForm((f) => ({ ...f, note: e.target.value }))}
                placeholder={
                  isMarathi
                    ? 'अतिरिक्त टीप किंवा संदर्भ येथे लिहा...'
                    : 'Write extra note or reference here...'
                }
                className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white resize-y min-h-[56px] focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />
            </div>
          </div>

          {isEditing && (
            <div className="p-2.5 sm:p-3 rounded-2xl border border-amber-300 bg-amber-50/70">
              <label className="block font-bold text-amber-900 mb-1">
                {isMarathi
                  ? 'बदलाचे कारण (Edit Reason - अनिवार्य) *'
                  : 'Reason for Edit (Required) *'}
              </label>
              <input
                type="text"
                value={editReason}
                onChange={(e) => setEditReason(e.target.value)}
                placeholder={
                  isMarathi
                    ? 'उदा. रक्कम / तारीख / मोड चुकून भरला गेला होता...'
                    : 'e.g. Corrected amount / date / payment mode...'
                }
                className="w-full px-3 py-1.5 rounded-xl border border-amber-300 bg-white text-slate-900 focus:outline-none focus:ring-2 focus:ring-amber-500"
              />
            </div>
          )}
        </div>

        <div className="px-4 py-2.5 bg-slate-50 border-t border-slate-200 flex justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-1.5 rounded-xl bg-white border border-slate-200 text-slate-700 font-bold cursor-pointer"
          >
            {isMarathi ? 'रद्द करा' : 'Cancel'}
          </button>
          <button
            type="submit"
            disabled={saving}
            className={`px-5 py-1.5 rounded-xl text-white font-extrabold disabled:opacity-60 shadow-xs cursor-pointer transition ${submitTone}`}
          >
            {saving
              ? isMarathi
                ? 'सेव्ह होत आहे...'
                : 'Saving...'
              : isEditing
              ? isMarathi
                ? 'अपडेट करा'
                : 'Update Entry'
              : isTransfer
              ? isMarathi
                ? 'ट्रान्सफर सेव्ह करा'
                : 'Save Transfer'
              : isIncome
              ? isMarathi
                ? 'जमा सेव्ह करा'
                : 'Save Income'
              : isMarathi
              ? 'खर्च सेव्ह करा'
              : 'Save Expense'}
          </button>
        </div>
      </form>
    </div>
  );
}
