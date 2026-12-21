// src/components/polls/PollCreateModal.jsx
import React, { useEffect, useState } from 'react';
import { Plus, Trash2, X } from 'lucide-react';
import {
  POLL_AUDIENCE_OPTIONS,
  normalizePollAudience,
} from '../../utils/pollHelpers';

export default function PollCreateModal({
  open,
  onClose,
  onSaved,
  supabase,
  userId,
  isMarathi = false,
}) {
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [audience, setAudience] = useState('ALL_RESIDENTS');
  const [closesAt, setClosesAt] = useState('');
  const [isAnonymous, setIsAnonymous] = useState(false);
  const [options, setOptions] = useState(['', '']);

  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  useEffect(() => {
    if (!open) return;
    setErrorMsg('');
    setTitle('');
    setDescription('');
    setAudience('ALL_RESIDENTS');
    setClosesAt('');
    setIsAnonymous(false);
    setOptions(['', '']);
  }, [open]);

  if (!open) return null;

  const handleOptionChange = (idx, value) => {
    setOptions((prev) => prev.map((opt, i) => (i === idx ? value : opt)));
  };

  const handleAddOption = () => {
    if (options.length >= 6) return;
    setOptions((prev) => [...prev, '']);
  };

  const handleRemoveOption = (idx) => {
    if (options.length <= 2) return;
    setOptions((prev) => prev.filter((_, i) => i !== idx));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setErrorMsg('');

    const cleanTitle = title.trim();
    const cleanOptions = options.map((o) => o.trim()).filter(Boolean);

    if (!cleanTitle) {
      setErrorMsg(
        isMarathi ? 'कृपया पोलचा प्रश्न (Title) टाका.' : 'Please enter a poll question.'
      );
      return;
    }

    if (cleanOptions.length < 2) {
      setErrorMsg(
        isMarathi ? 'किमान २ पर्याय देणे आवश्यक आहे.' : 'Please provide at least 2 options.'
      );
      return;
    }

    setSaving(true);
    try {
      const { data: pollRow, error: pollErr } = await supabase
        .from('polls')
        .insert({
          title: cleanTitle,
          description: description.trim() || null,
          audience: normalizePollAudience(audience),
          allow_multiple: false,
          is_anonymous: Boolean(isAnonymous),
          closes_at: closesAt ? new Date(closesAt).toISOString() : null,
          is_active: true,
          created_by: userId || null,
        })
        .select('id')
        .single();

      if (pollErr) throw pollErr;

      const optionPayload = cleanOptions.map((label, idx) => ({
        poll_id: pollRow.id,
        label,
        sort_order: idx + 1,
      }));

      const { error: optErr } = await supabase
        .from('poll_options')
        .insert(optionPayload);

      if (optErr) throw optErr;

      setSaving(false);
      onSaved?.();
      onClose?.();
    } catch (err) {
      setSaving(false);
      setErrorMsg(
        err?.message ||
          (isMarathi ? 'पोल सेव्ह करताना अडचण आली.' : 'Failed to create poll.')
      );
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/55 backdrop-blur-[1px] flex items-center justify-center p-2 sm:p-4">
      <div className="w-full max-w-xl bg-white rounded-2xl border border-slate-200 shadow-2xl flex flex-col overflow-hidden">
        {/* Compact Header */}
        <div className="flex items-center justify-between px-3.5 py-2 border-b border-slate-100 bg-slate-50/80 shrink-0">
          <div className="min-w-0">
            <h2 className="text-sm font-extrabold text-slate-900 leading-tight truncate">
              {isMarathi ? 'नवीन पोल तयार करा' : 'Create New Poll'}
            </h2>
            <p className="text-[10px] text-slate-500 truncate">
              {isMarathi
                ? 'रहिवाशांसाठी १ रूम = १ मत • कमिटीसाठी स्वतंत्र मत'
                : '1 Flat = 1 Vote for residents • Per member for committee'}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-200/70 cursor-pointer shrink-0"
            aria-label="Close"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form
          id="poll-create-form"
          onSubmit={handleSubmit}
          className="p-3 space-y-2 text-[11px]"
        >
          {errorMsg && (
            <div className="px-2.5 py-1.5 rounded-lg bg-rose-50 border border-rose-200 font-bold text-rose-700">
              {errorMsg}
            </div>
          )}

          {/* Section 1: Question & Details */}
          <div className="rounded-xl border border-slate-200/80 bg-slate-50/60 p-2 space-y-1.5">
            <div>
              <label className="block text-[10px] font-bold text-slate-600 mb-0.5">
                {isMarathi ? 'पोल प्रश्न (Question) *' : 'Poll Question *'}
              </label>
              <input
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder={
                  isMarathi
                    ? 'उदा. वार्षिक सर्वसाधारण सभेची तारीख कोणती ठेवायची?'
                    : 'e.g. Which date works best for the AGM?'
                }
                className="w-full rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs bg-white"
                required
              />
            </div>

            <div>
              <label className="block text-[10px] font-bold text-slate-600 mb-0.5">
                {isMarathi ? 'अतिरिक्त माहिती (Optional)' : 'Description (Optional)'}
              </label>
              <input
                type="text"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder={
                  isMarathi ? 'थोडक्यात संदर्भ किंवा सूचना...' : 'Brief context or note...'
                }
                className="w-full rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs bg-white"
              />
            </div>
          </div>

          {/* Section 2: Settings */}
          <div className="rounded-xl border border-slate-200/80 bg-slate-50/60 p-2 grid grid-cols-2 gap-1.5">
            <div className="min-w-0">
              <label className="block text-[10px] font-bold text-slate-600 mb-0.5">
                {isMarathi ? 'कोणासाठी (Audience) *' : 'Audience *'}
              </label>
              <select
                value={audience}
                onChange={(e) => setAudience(e.target.value)}
                className="w-full rounded-lg border border-slate-200 px-2 py-1.5 text-[11px] bg-white font-semibold"
              >
                {POLL_AUDIENCE_OPTIONS.map((a) => (
                  <option key={a.id} value={a.id}>
                    {isMarathi ? a.labelMr : a.labelEn}
                  </option>
                ))}
              </select>
            </div>

            <div className="min-w-0">
              <label className="block text-[10px] font-bold text-slate-600 mb-0.5 truncate">
                {isMarathi ? 'शेवटची तारीख/वेळ' : 'Closes At (Optional)'}
              </label>
              <input
                type="datetime-local"
                value={closesAt}
                onChange={(e) => setClosesAt(e.target.value)}
                className="w-full rounded-lg border border-slate-200 px-1.5 py-1 text-[11px] bg-white"
              />
            </div>
          </div>

          {/* Section 3: Options (2-col grid so it stays compact with zero scroll) */}
          <div className="rounded-xl border border-slate-200/80 bg-slate-50/60 p-2 space-y-1.5">
            <div className="flex items-center justify-between">
              <span className="text-[10px] font-bold text-slate-600">
                {isMarathi ? 'पर्याय (Options) *' : 'Options (Min 2, Max 6) *'}
              </span>
              {options.length < 6 && (
                <button
                  type="button"
                  onClick={handleAddOption}
                  className="inline-flex items-center gap-0.5 px-2 py-0.5 rounded-md bg-indigo-50 text-indigo-700 hover:bg-indigo-100 text-[10px] font-extrabold cursor-pointer"
                >
                  <Plus className="w-3 h-3" />
                  <span>{isMarathi ? 'पर्याय जोडा' : 'Add Option'}</span>
                </button>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
              {options.map((opt, idx) => (
                <div key={idx} className="flex items-center gap-1">
                  <input
                    type="text"
                    value={opt}
                    onChange={(e) => handleOptionChange(idx, e.target.value)}
                    placeholder={`${isMarathi ? 'पर्याय' : 'Option'} ${idx + 1}`}
                    className="w-full min-w-0 rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs bg-white"
                    required={idx < 2}
                  />
                  {options.length > 2 && (
                    <button
                      type="button"
                      onClick={() => handleRemoveOption(idx)}
                      className="p-1.5 rounded-lg text-rose-500 hover:bg-rose-50 cursor-pointer shrink-0"
                      title={isMarathi ? 'काढा' : 'Remove'}
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              ))}
            </div>
          </div>
        </form>

        {/* Pinned Compact Footer */}
        <div className="px-3.5 py-2 border-t border-slate-100 bg-slate-50/80 flex items-center justify-between gap-2 shrink-0">
          <label className="inline-flex items-center gap-1.5 text-[11px] font-bold text-slate-700 cursor-pointer">
            <input
              type="checkbox"
              checked={isAnonymous}
              onChange={(e) => setIsAnonymous(e.target.checked)}
              className="rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
            />
            <span>{isMarathi ? 'गोपनीय मतदान' : 'Anonymous'}</span>
          </label>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={onClose}
              className="px-3 py-1.5 rounded-xl border border-slate-200 bg-white text-xs font-bold text-slate-700 hover:bg-slate-50 cursor-pointer"
            >
              {isMarathi ? 'रद्द' : 'Cancel'}
            </button>
            <button
              type="submit"
              form="poll-create-form"
              disabled={saving}
              className="px-3.5 py-1.5 rounded-xl bg-indigo-600 text-white text-xs font-extrabold hover:bg-indigo-700 disabled:opacity-60 cursor-pointer"
            >
              {saving
                ? isMarathi
                  ? 'सेव्ह...'
                  : 'Saving...'
                : isMarathi
                ? 'पोल तयार करा'
                : 'Create Poll'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
