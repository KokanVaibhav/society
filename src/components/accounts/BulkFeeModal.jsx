// src/components/accounts/BulkFeeModal.jsx
import React, { useState } from 'react';
import Swal from 'sweetalert2';
import { Layers, X } from 'lucide-react';
import { supabase } from '../../config/supabaseClient';
import { getSystemYear, getTodayIso } from '../../utils/accounts/accountsHelpers';
import { formatINR, toMarathiDigits } from '../../utils/formatters';
import { showError, showSuccess, showWarning } from '../../utils/alert';

export default function BulkFeeModal({
  open,
  onClose,
  entries,
  societyFlats,
  isMarathi,
  actorName,
  onCreated,
}) {
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState(() => ({
    category: 'Annual Fee',
    amount: '',
    year: getSystemYear(),
    date: getTodayIso(),
    description: '',
    skipDuplicates: true,
  }));

  if (!open) return null;

  const fmtNum = (val) => (isMarathi ? toMarathiDigits(val) : val);

  const handleSubmit = async (e) => {
    e.preventDefault();
    const numericAmt = Number(form.amount);
    const targetYear = Number(form.year) || Number(getSystemYear());
    const sysYearNum = Number(getSystemYear());

    if (!numericAmt || numericAmt <= 0 || !form.category.trim()) {
      showWarning(
        isMarathi ? 'माहिती अपूर्ण आहे' : 'Missing Fields',
        isMarathi ? 'कॅटेगरी आणि योग्य रक्कम टाका.' : 'Please enter category and valid amount.'
      );
      return;
    }

    let finalFlats = societyFlats;
    if (form.skipDuplicates) {
      const existingSet = new Set(
        entries
          .filter(
            (row) =>
              String(row.year) === String(targetYear) &&
              String(row.category || '').toLowerCase() === form.category.trim().toLowerCase() &&
              row.flat_no
          )
          .map((row) => String(row.flat_no).trim())
      );
      finalFlats = societyFlats.filter((fNo) => !existingSet.has(String(fNo).trim()));
    }

    if (finalFlats.length === 0) {
      showWarning(
        isMarathi ? 'सर्व नोंदी आधीच आहेत' : 'Already Created',
        isMarathi
          ? `${targetYear} साठी ${form.category} च्या सर्व रूम्सच्या नोंदी आधीच तयार आहेत.`
          : `Entries for ${form.category} (${targetYear}) already exist for all rooms.`
      );
      return;
    }

    const confirmRes = await Swal.fire({
      title: isMarathi ? 'Bulk नोंदी तयार करायच्या का?' : 'Confirm Bulk Creation?',
      text: isMarathi
        ? `${finalFlats.length} रूम्ससाठी "${form.category}" (${formatINR(numericAmt, { marathiDigits: true })} प्रत्येक) Pending स्टेटसमध्ये तयार होतील.`
        : `Create "${form.category}" (${formatINR(numericAmt)} each) as Pending for ${finalFlats.length} rooms?`,
      icon: 'question',
      showCancelButton: true,
      confirmButtonColor: '#4f46e5',
      cancelButtonColor: '#64748b',
      confirmButtonText: isMarathi ? 'हो, तयार करा' : 'Yes, Generate All',
      cancelButtonText: isMarathi ? 'रद्द करा' : 'Cancel',
    });

    if (!confirmRes.isConfirmed) return;

    setSaving(true);
    const nowIso = new Date().toISOString();

    const rowsToInsert = finalFlats.map((flatNo) => ({
      invoice_no: `${form.category.slice(0, 3).toUpperCase()}-${targetYear}-${flatNo}`,
      year: targetYear,
      payment_year: sysYearNum,
      type: 'Income',
      category: form.category.trim(),
      flat_no: String(flatNo),
      amount: numericAmt,
      date: form.date,
      status: 'Pending',
      mode: 'Pending',
      description:
        form.description.trim() || `${form.category.trim()} - ${targetYear} (Room ${flatNo})`,
      note: 'Bulk Generated',
      updated_date: nowIso,
      updated_by: actorName,
    }));

    const { error } = await supabase.from('society_accounts').insert(rowsToInsert);
    setSaving(false);

    if (error) {
      showError(isMarathi ? 'Bulk निर्मिती अयशस्वी' : 'Bulk Creation Failed', error.message);
      return;
    }

    showSuccess(
      isMarathi ? 'Bulk नोंदी तयार झाल्या!' : 'Bulk Entries Created!',
      isMarathi
        ? `${toMarathiDigits(rowsToInsert.length)} रूम्ससाठी Pending नोंदी जोडल्या गेल्या.`
        : `Created ${rowsToInsert.length} Pending entries.`
    );
    onClose();
    if (typeof onCreated === 'function') onCreated();
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-2xs flex items-center justify-center p-3">
      <form
        onSubmit={handleSubmit}
        className="w-full max-w-lg rounded-3xl bg-white border-2 border-amber-400 shadow-2xl overflow-hidden text-xs"
      >
        <div className="px-4 py-3 bg-gradient-to-r from-amber-500 to-orange-500 text-white flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Layers className="w-4 h-4" />
            <span className="text-sm font-extrabold">
              {isMarathi
                ? `Bulk फी (${fmtNum(societyFlats.length)} रूम्स • Pending)`
                : `Bulk Fee (${societyFlats.length} Rooms • Pending)`}
            </span>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1 rounded-full bg-white/20 hover:bg-white/30 text-white cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-4 space-y-2.5">
          <div className="grid grid-cols-2 gap-2">
            {['Annual Fee', 'Pujechi Fee'].map((preset) => (
              <button
                key={preset}
                type="button"
                onClick={() => setForm((b) => ({ ...b, category: preset }))}
                className={`py-1.5 px-3 rounded-xl font-extrabold border transition cursor-pointer ${
                  form.category === preset
                    ? 'bg-amber-500 border-amber-500 text-white'
                    : 'bg-slate-50 border-slate-200 text-slate-700 hover:bg-amber-50'
                }`}
              >
                {preset === 'Annual Fee'
                  ? isMarathi ? 'Annual Fee (वार्षिक)' : 'Annual Fee'
                  : isMarathi ? 'Pujechi Fee (पूजा)' : 'Pujechi Fee'}
              </button>
            ))}
          </div>

          <div className="grid grid-cols-3 gap-2">
            <div>
              <label className="block font-bold text-slate-700 mb-0.5">
                {isMarathi ? 'रक्कम (₹) *' : 'Amount (₹) *'}
              </label>
              <input
                type="number"
                step="any"
                value={form.amount}
                onChange={(e) => setForm((b) => ({ ...b, amount: e.target.value }))}
                placeholder="1500"
                className="w-full px-2.5 py-1.5 rounded-xl border border-slate-200 bg-slate-50/70 font-black tabular-nums"
              />
            </div>

            <div>
              <label className="block font-bold text-slate-700 mb-0.5">
                {isMarathi ? 'वर्ष *' : 'Year *'}
              </label>
              <input
                type="number"
                value={form.year}
                onChange={(e) => setForm((b) => ({ ...b, year: e.target.value }))}
                className="w-full px-2.5 py-1.5 rounded-xl border border-slate-200 bg-slate-50/70 font-bold"
              />
            </div>

            <div>
              <label className="block font-bold text-slate-700 mb-0.5">
                {isMarathi ? 'तारीख' : 'Date'}
              </label>
              <input
                type="date"
                value={form.date}
                onChange={(e) => setForm((b) => ({ ...b, date: e.target.value }))}
                className="w-full px-2.5 py-1.5 rounded-xl border border-slate-200 bg-slate-50/70"
              />
            </div>
          </div>

          <div>
            <label className="block font-bold text-slate-700 mb-0.5">
              {isMarathi ? 'तपशील (Description)' : 'Description (Optional)'}
            </label>
            <textarea
              rows={2}
              value={form.description}
              onChange={(e) => setForm((b) => ({ ...b, description: e.target.value }))}
              placeholder={isMarathi ? 'उदा. वार्षिक देखभाल / पूजा वर्गणी...' : 'e.g. Annual / Puja Fee...'}
              className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-slate-50/70 resize-none"
            />
          </div>

          <label className="flex items-center gap-2 text-[11px] text-slate-700 font-semibold cursor-pointer">
            <input
              type="checkbox"
              checked={form.skipDuplicates}
              onChange={(e) => setForm((b) => ({ ...b, skipDuplicates: e.target.checked }))}
              className="rounded border-slate-300 text-amber-600"
            />
            <span>
              {isMarathi
                ? 'या वर्षाची आधीच तयार असलेली रूम एंट्री वगळा'
                : 'Skip rooms already generated for this year'}
            </span>
          </label>

          <div className="flex justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={onClose}
              className="px-3.5 py-1.5 rounded-xl bg-slate-100 text-slate-700 font-bold cursor-pointer"
            >
              {isMarathi ? 'रद्द करा' : 'Cancel'}
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-4 py-1.5 rounded-xl bg-amber-500 hover:bg-amber-600 disabled:opacity-60 text-white font-extrabold cursor-pointer"
            >
              {saving
                ? isMarathi ? 'तयार होत आहे...' : 'Generating...'
                : isMarathi ? 'तयार करा' : 'Generate'}
            </button>
          </div>
        </div>
      </form>
    </div>
  );
}
