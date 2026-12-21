// src/components/notices/NoticeFormModal.jsx
import React, { useEffect, useState } from 'react';
import { X } from 'lucide-react';
import {
  AUDIENCE_OPTIONS,
  NOTICE_TYPES,
  VISIBILITY_OPTIONS,
  normalizeAudience,
  normalizeNoticeType,
  normalizeVisibility,
} from '../../utils/noticeHelpers';

export default function NoticeFormModal({
  open,
  onClose,
  onSaved,
  supabase,
  record = null,
  actorName = 'Admin',
  isMarathi = false,
}) {
  const isEditing = Boolean(record?.id);

  const [noticeType, setNoticeType] = useState('Notice');
  const [audience, setAudience] = useState('ALL_RESIDENTS');
  const [visibility, setVisibility] = useState('internal');
  const [eventDate, setEventDate] = useState('');
  const [eventTime, setEventTime] = useState('');
  const [dueDate, setDueDate] = useState('');
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [isActive, setIsActive] = useState(true);

  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  useEffect(() => {
    if (!open) return;
    setErrorMsg('');

    if (record) {
      const nextAud = normalizeAudience(record.audience);
      setNoticeType(normalizeNoticeType(record.notice_type));
      setAudience(nextAud);
      setVisibility(nextAud === 'COMMITTEE' ? 'internal' : normalizeVisibility(record.visibility));
      setEventDate(record.event_date ? String(record.event_date).slice(0, 10) : '');
      setEventTime(record.event_time ? String(record.event_time) : '');
      setDueDate(record.due_date ? String(record.due_date).slice(0, 10) : '');
      setTitle(record.title || '');
      setBody(record.body || '');
      setIsActive(record.is_active !== false);
    } else {
      setNoticeType('Notice');
      setAudience('ALL_RESIDENTS');
      setVisibility('internal');
      setEventDate('');
      setEventTime('');
      setDueDate('');
      setTitle('');
      setBody('');
      setIsActive(true);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, record?.id]);

  if (!open) return null;

  const handleAudienceChange = (val) => {
    const nextAud = normalizeAudience(val);
    setAudience(nextAud);
    if (nextAud === 'COMMITTEE') {
      setVisibility('internal');
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setErrorMsg('');

    if (!title.trim()) {
      setErrorMsg(isMarathi ? 'कृपया शीर्षक (Title) टाका.' : 'Please enter a title.');
      return;
    }
    if (!body.trim()) {
      setErrorMsg(isMarathi ? 'कृपया सविस्तर मजकूर टाका.' : 'Please enter notice details.');
      return;
    }

    const cleanAudience = normalizeAudience(audience);
    const cleanVisibility =
      cleanAudience === 'COMMITTEE' ? 'internal' : normalizeVisibility(visibility);

    const nowIso = new Date().toISOString();
    const payload = {
      notice_type: normalizeNoticeType(noticeType),
      audience: cleanAudience,
      visibility: cleanVisibility,
      event_date: eventDate || null,
      event_time: eventTime.trim() || null,
      due_date: dueDate || null,
      title: title.trim(),
      body: body.trim(),
      is_active: Boolean(isActive),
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
        ? supabase.from('notices').update(payload).eq('id', record.id)
        : supabase.from('notices').insert(payload);

      const { error } = await query;
      if (error) throw error;

      setSaving(false);
      onSaved?.();
      onClose?.();
    } catch (err) {
      setSaving(false);
      setErrorMsg(err?.message || (isMarathi ? 'सेव्ह करताना अडचण आली.' : 'Failed to save notice.'));
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/55 backdrop-blur-[1px] flex items-center justify-center p-2 sm:p-4">
      <div className="w-full max-w-2xl max-h-[92dvh] bg-white rounded-2xl border border-slate-200 shadow-2xl flex flex-col overflow-hidden">
        {/* Compact Header */}
        <div className="flex items-center justify-between px-3.5 py-2 border-b border-slate-100 bg-slate-50/80 shrink-0">
          <div className="min-w-0">
            <h2 className="text-sm font-extrabold text-slate-900 leading-tight truncate">
              {isEditing
                ? isMarathi
                  ? 'सूचना संपादित करा'
                  : 'Edit Notice'
                : isMarathi
                ? 'नवीन सूचना तयार करा'
                : 'Create Notice'}
            </h2>
            <p className="text-[10px] text-slate-500 truncate">
              {isMarathi
                ? 'सेव्ह केल्यावर यादीतून Push व Batch Email पाठवा.'
                : 'Save first, then send Push & Batch Email.'}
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
          id="notice-form"
          onSubmit={handleSubmit}
          className="p-3 space-y-2 text-[11px] overflow-y-auto flex-1 min-w-0"
        >
          {errorMsg && (
            <div className="px-2.5 py-1.5 rounded-lg bg-rose-50 border border-rose-200 font-bold text-rose-700">
              {errorMsg}
            </div>
          )}

          {/* Section 1: Classification (2-col on mobile, 3-col on sm+) */}
          <div className="rounded-xl border border-slate-200/80 bg-slate-50/60 p-2 grid grid-cols-2 sm:grid-cols-3 gap-1.5">
            <div className="min-w-0">
              <label className="block text-[10px] font-bold text-slate-600 mb-0.5">
                {isMarathi ? 'प्रकार *' : 'Type *'}
              </label>
              <select
                value={noticeType}
                onChange={(e) => setNoticeType(e.target.value)}
                className="w-full min-w-0 rounded-lg border border-slate-200 px-2 py-1.5 text-[11px] bg-white font-semibold"
              >
                {NOTICE_TYPES.map((t) => (
                  <option key={t.id} value={t.id}>
                    {isMarathi ? t.labelMr : t.labelEn}
                  </option>
                ))}
              </select>
            </div>

            <div className="min-w-0">
              <label className="block text-[10px] font-bold text-slate-600 mb-0.5">
                {isMarathi ? 'कोणासाठी *' : 'Audience *'}
              </label>
              <select
                value={audience}
                onChange={(e) => handleAudienceChange(e.target.value)}
                className="w-full min-w-0 rounded-lg border border-slate-200 px-2 py-1.5 text-[11px] bg-white font-semibold"
              >
                {AUDIENCE_OPTIONS.map((a) => (
                  <option key={a.id} value={a.id}>
                    {isMarathi ? a.labelMr : a.labelEn}
                  </option>
                ))}
              </select>
            </div>

            <div className="col-span-2 sm:col-span-1 min-w-0">
              <label className="block text-[10px] font-bold text-slate-600 mb-0.5">
                {isMarathi ? 'कुठे दाखवायचे?' : 'Visibility'}
              </label>
              <select
                value={visibility}
                disabled={audience === 'COMMITTEE'}
                onChange={(e) => setVisibility(e.target.value)}
                className="w-full min-w-0 rounded-lg border border-slate-200 px-2 py-1.5 text-[11px] bg-white font-semibold disabled:bg-slate-100 disabled:text-slate-500"
              >
                {VISIBILITY_OPTIONS.map((v) => (
                  <option key={v.id} value={v.id}>
                    {isMarathi ? v.labelMr : v.labelEn}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Section 2: Schedule (compact 3-col on mobile too) */}
          <div className="rounded-xl border border-slate-200/80 bg-slate-50/60 p-2 grid grid-cols-3 gap-1.5">
            <div className="min-w-0">
              <label className="block text-[10px] font-bold text-slate-600 mb-0.5 truncate">
                {isMarathi ? 'कार्यक्रम तारीख' : 'Event Date'}
              </label>
              <input
                type="date"
                value={eventDate}
                onChange={(e) => setEventDate(e.target.value)}
                className="w-full min-w-0 rounded-lg border border-slate-200 px-1.5 py-1 text-[11px] bg-white"
              />
            </div>

            <div className="min-w-0">
              <label className="block text-[10px] font-bold text-slate-600 mb-0.5 truncate">
                {isMarathi ? 'वेळ' : 'Time'}
              </label>
              <input
                type="time"
                value={eventTime}
                onChange={(e) => setEventTime(e.target.value)}
                className="w-full min-w-0 rounded-lg border border-slate-200 px-1.5 py-1 text-[11px] bg-white"
              />
            </div>

            <div className="min-w-0">
              <label className="block text-[10px] font-bold text-slate-600 mb-0.5 truncate">
                {isMarathi ? 'अंतिम तारीख' : 'Due Date'}
              </label>
              <input
                type="date"
                value={dueDate}
                onChange={(e) => setDueDate(e.target.value)}
                className="w-full min-w-0 rounded-lg border border-slate-200 px-1.5 py-1 text-[11px] bg-white"
              />
            </div>
          </div>

          {/* Section 3: Content */}
          <div className="rounded-xl border border-slate-200/80 bg-slate-50/60 p-2 space-y-1.5">
            <div>
              <label className="block text-[10px] font-bold text-slate-600 mb-0.5">
                {isMarathi ? 'विषय / शीर्षक *' : 'Title *'}
              </label>
              <input
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder={
                  isMarathi
                    ? 'उदा. वार्षिक सर्वसाधारण सभा (AGM) सूचना'
                    : 'e.g. Annual General Body Meeting (AGM) Notice'
                }
                className="w-full min-w-0 rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs bg-white"
                required
              />
            </div>

            <div>
              <label className="block text-[10px] font-bold text-slate-600 mb-0.5">
                {isMarathi ? 'सविस्तर मजकूर *' : 'Details *'}
              </label>
              <textarea
                rows={3}
                value={body}
                onChange={(e) => setBody(e.target.value)}
                placeholder={
                  isMarathi
                    ? 'येथे संपूर्ण सूचना, ठिकाण किंवा तपशील लिहा...'
                    : 'Write full notice details, venue, or meeting minutes...'
                }
                className="w-full min-w-0 rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs bg-white leading-snug resize-none"
                required
              />
            </div>
          </div>
        </form>

        {/* Pinned Compact Footer */}
        <div className="px-3.5 py-2 border-t border-slate-100 bg-slate-50/80 flex items-center justify-between gap-2 shrink-0">
          <div className="flex items-center gap-2 min-w-0">
            <label className="inline-flex items-center gap-1.5 text-[11px] font-bold text-slate-700 cursor-pointer shrink-0">
              <input
                type="checkbox"
                checked={isActive}
                onChange={(e) => setIsActive(e.target.checked)}
                className="rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
              />
              <span>{isMarathi ? 'सक्रिय' : 'Active'}</span>
            </label>

            {visibility === 'public' && audience !== 'COMMITTEE' && (
              <span className="px-1.5 py-0.5 rounded bg-emerald-100 text-emerald-800 text-[10px] font-extrabold truncate">
                Public
              </span>
            )}
          </div>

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
              form="notice-form"
              disabled={saving}
              className="px-3.5 py-1.5 rounded-xl bg-indigo-600 text-white text-xs font-extrabold hover:bg-indigo-700 disabled:opacity-60 cursor-pointer"
            >
              {saving
                ? isMarathi
                  ? 'सेव्ह...'
                  : 'Saving...'
                : isMarathi
                ? 'सेव्ह करा'
                : 'Save Notice'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
