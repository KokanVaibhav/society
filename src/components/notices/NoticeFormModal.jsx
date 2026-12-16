// src/components/notices/NoticeFormModal.jsx
import React, { useEffect, useState } from 'react';
import { X } from 'lucide-react';
import {
  AUDIENCE_OPTIONS,
  NOTICE_TYPES,
  normalizeAudience,
  normalizeNoticeType,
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
      setNoticeType(normalizeNoticeType(record.notice_type));
      setAudience(normalizeAudience(record.audience));
      setEventDate(record.event_date ? String(record.event_date).slice(0, 10) : '');
      setEventTime(record.event_time ? String(record.event_time) : '');
      setDueDate(record.due_date ? String(record.due_date).slice(0, 10) : '');
      setTitle(record.title || '');
      setBody(record.body || '');
      setIsActive(record.is_active !== false);
    } else {
      setNoticeType('Notice');
      setAudience('ALL_RESIDENTS');
      setEventDate('');
      setEventTime('');
      setDueDate('');
      setTitle('');
      setBody('');
      setIsActive(true);
    }
  }, [open, record]);

  if (!open) return null;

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

    const nowIso = new Date().toISOString();
    const payload = {
      notice_type: normalizeNoticeType(noticeType),
      audience: normalizeAudience(audience),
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
    <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-[1px] flex items-center justify-center p-3 sm:p-4 overflow-y-auto">
      <div className="w-full max-w-2xl bg-white rounded-3xl border border-slate-200 shadow-xl overflow-hidden my-auto">
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-100">
          <div>
            <h2 className="text-base sm:text-lg font-extrabold text-slate-900">
              {isEditing
                ? isMarathi
                  ? 'सूचना संपादित करा (Edit Notice)'
                  : 'Edit Notice'
                : isMarathi
                ? 'नवीन सूचना तयार करा'
                : 'Create Notice'}
            </h2>
            <p className="text-xs text-slate-500">
              {isMarathi
                ? 'सेव्ह केल्यानंतर तुम्ही खात्री करून Push व Batch Email पाठवू शकता.'
                : 'Save first, review/edit if needed, then send Push & Batch Email from the list.'}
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

        <form onSubmit={handleSubmit} className="p-5 space-y-4 max-h-[82vh] overflow-y-auto">
          {errorMsg && (
            <div className="p-3 rounded-2xl bg-rose-50 border border-rose-200 text-xs font-bold text-rose-700">
              {errorMsg}
            </div>
          )}

          {/* Type & Audience */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                {isMarathi ? 'प्रकार (Type) *' : 'Notice Type *'}
              </label>
              <select
                value={noticeType}
                onChange={(e) => setNoticeType(e.target.value)}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm bg-white font-semibold"
              >
                {NOTICE_TYPES.map((t) => (
                  <option key={t.id} value={t.id}>
                    {isMarathi ? t.labelMr : t.labelEn}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                {isMarathi ? 'कोणासाठी (Audience) *' : 'Target Audience *'}
              </label>
              <select
                value={audience}
                onChange={(e) => setAudience(e.target.value)}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm bg-white font-semibold"
              >
                {AUDIENCE_OPTIONS.map((a) => (
                  <option key={a.id} value={a.id}>
                    {isMarathi ? a.labelMr : a.labelEn}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Meeting/Event Date, Meeting/Event Time, Expiry/Due Date */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                {isMarathi ? 'मीटिंग / कार्यक्रम तारीख' : 'Meeting / Event Date'}
              </label>
              <input
                type="date"
                value={eventDate}
                onChange={(e) => setEventDate(e.target.value)}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                {isMarathi ? 'वेळ (Time)' : 'Time'}
              </label>
              <input
                type="time"
                value={eventTime}
                onChange={(e) => setEventTime(e.target.value)}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                {isMarathi ? 'समाप्ती तारीख (Expiry / Due Date)' : 'Expiry / Due Date'}
              </label>
              <input
                type="date"
                value={dueDate}
                onChange={(e) => setDueDate(e.target.value)}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">
              {isMarathi ? 'विषय / शीर्षक (Title) *' : 'Title *'}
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
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
              required
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">
              {isMarathi ? 'सविस्तर मजकूर (Description) *' : 'Details *'}
            </label>
            <textarea
              rows={5}
              value={body}
              onChange={(e) => setBody(e.target.value)}
              placeholder={
                isMarathi
                  ? 'येथे संपूर्ण सूचना, ठिकाण किंवा इतिवृत्ताचा तपशील लिहा...'
                  : 'Write full notice details, venue, or meeting minutes...'
              }
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm leading-relaxed"
              required
            />
          </div>

          <div className="flex items-center justify-between flex-wrap gap-2 pt-1">
            <label className="inline-flex items-center gap-2 text-xs font-bold text-slate-700 cursor-pointer">
              <input
                type="checkbox"
                checked={isActive}
                onChange={(e) => setIsActive(e.target.checked)}
                className="rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
              />
              <span>
                {isMarathi
                  ? 'रहिवाशांना नोटीस बोर्डवर सक्रिय दाखवा'
                  : 'Visible on member Notice Board'}
              </span>
            </label>

            {isEditing && (
              <span className="text-[11px] text-slate-400">
                {isMarathi ? 'तयार:' : 'By:'} {record.created_by || '-'} •{' '}
                {isMarathi ? 'अपडेट:' : 'Upd:'} {record.updated_by || '-'}
              </span>
            )}
          </div>

          <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-100">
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
                ? 'सेव्ह करा (Save)'
                : 'Save Notice'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
