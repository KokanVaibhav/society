// src/components/directory/DirectoryContactModal.jsx
import React, { useEffect, useState } from 'react';
import { PhoneCall, X } from 'lucide-react';
import { supabase } from '../../config/supabaseClient';
import { useLanguage } from '../../context/LanguageContext';
import { showError, showSuccess, showWarning } from '../../utils/alert';

const EMPTY_FORM = {
  id: null,
  category: 'utility',
  name: '',
  subtitle: '',
  phone: '',
  notes: '',
  sort_order: 50,
  is_active: true,
};

export default function DirectoryContactModal({
  open,
  onClose,
  initialContact = null,
  actorName = 'Superadmin',
  onSaved,
}) {
  const { isMarathi } = useLanguage();
  const [form, setForm] = useState(EMPTY_FORM);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    if (initialContact) {
      setForm({
        id: initialContact.id || null,
        category: initialContact.category || 'utility',
        name: initialContact.name || '',
        subtitle: initialContact.subtitle || '',
        phone: initialContact.phone || '',
        notes: initialContact.notes || '',
        sort_order: initialContact.sort_order ?? 50,
        is_active: initialContact.is_active !== false,
      });
    } else {
      setForm(EMPTY_FORM);
    }
  }, [open, initialContact]);

  if (!open) return null;

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!form.name.trim() || !form.phone.trim()) {
      showWarning(
        isMarathi ? 'माहिती अपूर्ण आहे' : 'Required Fields Missing',
        isMarathi ? 'नाव आणि फोन नंबर आवश्यक आहे.' : 'Name and phone number are required.'
      );
      return;
    }

    setSaving(true);
    const payload = {
      category: form.category || 'utility',
      name: form.name.trim(),
      subtitle: form.subtitle.trim() || null,
      phone: form.phone.trim(),
      notes: form.notes.trim() || null,
      sort_order: Number(form.sort_order) || 50,
      is_active: Boolean(form.is_active),
      updated_by: actorName,
      updated_date: new Date().toISOString(),
    };

    const query = form.id
      ? supabase.from('directory_contacts').update(payload).eq('id', form.id)
      : supabase.from('directory_contacts').insert(payload);

    const { error } = await query;
    setSaving(false);

    if (error) {
      showError(isMarathi ? 'सेव्ह झाले नाही' : 'Save failed', error.message);
      return;
    }

    showSuccess(
      isMarathi
        ? form.id
          ? 'संपर्क अपडेट झाला'
          : 'नवीन संपर्क जोडला गेला'
        : form.id
        ? 'Contact updated'
        : 'Contact added'
    );
    onSaved?.();
    onClose?.();
  };

  const labelCls = 'block text-[10px] font-bold text-slate-600 mb-0.5';
  const inputCls =
    'w-full px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white text-xs text-slate-900';

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-2xs flex items-center justify-center p-2.5">
      <form
        onSubmit={handleSubmit}
        className="w-full max-w-md rounded-2xl bg-white border border-slate-200 shadow-2xl overflow-hidden text-xs"
      >
        <div className="px-4 py-2.5 bg-slate-900 text-white flex items-center justify-between">
          <div className="flex items-center gap-2">
            <PhoneCall className="w-4 h-4 text-emerald-400" />
            <span className="font-extrabold">
              {form.id
                ? isMarathi
                  ? 'संपर्क संपादित करा'
                  : 'Edit Directory Contact'
                : isMarathi
                ? 'नवीन संपर्क जोडा'
                : 'Add Directory Contact'}
            </span>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1 rounded-full bg-white/15 hover:bg-white/25 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-3.5 space-y-2.5">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            <div>
              <label className={labelCls}>
                {isMarathi ? 'प्रकार' : 'Category'}
              </label>
              <select
                value={form.category}
                onChange={(e) => setForm((f) => ({ ...f, category: e.target.value }))}
                className={`${inputCls} font-bold`}
              >
                <option value="utility">
                  {isMarathi ? 'सेवा (Electrician / Plumber)' : 'Utility (Electrician / Plumber)'}
                </option>
                <option value="civic">
                  {isMarathi ? 'महापालिका / BEST / MHADA' : 'Civic (BEST / BMC / MHADA)'}
                </option>
                <option value="emergency">
                  {isMarathi ? 'आणीबाणी (Emergency)' : 'Emergency'}
                </option>
              </select>
            </div>

            <div>
              <label className={labelCls}>
                {isMarathi ? 'सेवा / पदनाम' : 'Service / Subtitle'}
              </label>
              <input
                type="text"
                value={form.subtitle}
                onChange={(e) => setForm((f) => ({ ...f, subtitle: e.target.value }))}
                placeholder="Electrician / Plumber / BEST / BMC"
                className={inputCls}
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            <div>
              <label className={labelCls}>
                {isMarathi ? 'नाव / विभाग *' : 'Name / Dept *'}
              </label>
              <input
                type="text"
                value={form.name}
                onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
                placeholder="Ramesh Sawant / BMC Ward"
                className={inputCls}
              />
            </div>

            <div>
              <label className={labelCls}>
                {isMarathi ? 'फोन / हेल्पलाइन नंबर *' : 'Phone / Helpline *'}
              </label>
              <input
                type="tel"
                value={form.phone}
                onChange={(e) => setForm((f) => ({ ...f, phone: e.target.value }))}
                placeholder="98XXXXXXXX / 1916"
                className={inputCls}
              />
            </div>
          </div>

          <div>
            <label className={labelCls}>
              {isMarathi ? 'टीप / उपलब्धता' : 'Notes / Availability'}
            </label>
            <input
              type="text"
              value={form.notes}
              onChange={(e) => setForm((f) => ({ ...f, notes: e.target.value }))}
              placeholder="e.g. Available 9 AM - 8 PM"
              className={inputCls}
            />
          </div>
        </div>

        <div className="px-4 py-2.5 bg-slate-50 border-t border-slate-200 flex justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="px-3 py-1.5 rounded-lg bg-white border border-slate-200 font-bold text-slate-700 cursor-pointer"
          >
            {isMarathi ? 'रद्द करा' : 'Cancel'}
          </button>
          <button
            type="submit"
            disabled={saving}
            className="px-4 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white font-extrabold disabled:opacity-60 cursor-pointer"
          >
            {saving
              ? isMarathi
                ? 'सेव्ह होत आहे...'
                : 'Saving...'
              : isMarathi
              ? 'जतन करा'
              : 'Save'}
          </button>
        </div>
      </form>
    </div>
  );
}
