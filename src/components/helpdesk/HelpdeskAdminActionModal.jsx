// src/components/helpdesk/HelpdeskAdminActionModal.jsx
import React, { useEffect, useState } from 'react';
import { ShieldCheck, X } from 'lucide-react';
import { supabase } from '../../config/supabaseClient';
import { useLanguage } from '../../context/LanguageContext';
import { getStatusesForType } from '../../utils/helpdeskHelpers';
import { showError, showSuccess } from '../../utils/alert';

export default function HelpdeskAdminActionModal({
  open,
  onClose,
  ticket = null,
  actorName = 'Admin',
  onUpdated,
}) {
  const { isMarathi } = useLanguage();
  const [status, setStatus] = useState('Open');
  const [adminNote, setAdminNote] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open || !ticket) return;
    setStatus(ticket.status || 'Open');
    setAdminNote(ticket.admin_note || ticket.admin_reply || '');
  }, [open, ticket]);

  if (!open || !ticket) return null;

  const notePreview = ticket.member_note || ticket.description || '';
  const availableStatuses = getStatusesForType(ticket.type);

  const handleSave = async (e) => {
    e.preventDefault();
    setSaving(true);

    const nowIso = new Date().toISOString();
    const cleanNote = adminNote.trim() || null;

    const { error } = await supabase
      .from('helpdesk_tickets')
      .update({
        status,
        admin_note: cleanNote,
        updated_by: actorName,
        updated_date: nowIso,
      })
      .eq('id', ticket.id);

    if (error) {
      setSaving(false);
      showError(isMarathi ? 'अपडेट झाले नाही' : 'Update failed', error.message);
      return;
    }

    const cleanFlat = String(ticket.flat_no || '').trim();
    if (cleanFlat) {
      const codeLabel = ticket.ticket_code || ticket.category_label || 'Ticket';
      const title = isMarathi
        ? `हेल्पडेस्क अपडेट (${codeLabel}) — ${status}`
        : `Helpdesk Update (${codeLabel}) — ${status}`;

      const body = cleanNote
        ? isMarathi
          ? `स्थिती: ${status} | उत्तर: ${cleanNote}`
          : `Status: ${status} | Reply: ${cleanNote}`
        : isMarathi
        ? `तुमच्या तिकीटची स्थिती '${status}' अशी बदलली आहे.`
        : `Your ticket status has been updated to '${status}'.`;

      await supabase.from('notifications').insert({
        title,
        body,
        category: 'helpdesk',
        target_type: 'FLAT',
        target_value: cleanFlat,
        route_to: '/helpdesk',
        reference_key: `helpdesk_${ticket.id}_${Date.now()}`,
      });
    }

    setSaving(false);
    showSuccess(
      isMarathi ? 'स्टेटस व उत्तर अपडेट झाले' : 'Status & reply updated'
    );
    onUpdated?.();
    onClose?.();
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-2xs flex items-center justify-center p-2.5">
      <form
        onSubmit={handleSave}
        className="w-full max-w-md rounded-2xl bg-white border border-slate-200 shadow-2xl overflow-hidden text-xs"
      >
        <div className="px-4 py-2.5 bg-slate-900 text-white flex items-center justify-between">
          <div className="flex items-center gap-2 min-w-0">
            <ShieldCheck className="w-4 h-4 text-emerald-400 shrink-0" />
            <span className="font-extrabold truncate">
              {ticket.ticket_code} • {isMarathi ? 'प्रशासकीय कार्यवाही' : 'Admin Action'}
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
          <div className="rounded-xl bg-slate-50 border border-slate-200/80 p-2.5 space-y-0.5">
            <div className="font-extrabold text-slate-900">{ticket.category_label}</div>
            <div className="text-[11px] text-slate-600 whitespace-pre-line">{notePreview}</div>
          </div>

          <div>
            <label className="block text-[11px] font-bold text-slate-600 mb-1">
              {isMarathi ? 'स्थिती बदला (Status)' : 'Change Status'}
            </label>
            <select
              value={status}
              onChange={(e) => setStatus(e.target.value)}
              className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white font-bold"
            >
              {availableStatuses.map((st) => (
                <option key={st} value={st}>
                  {st}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-[11px] font-bold text-slate-600 mb-1">
              {isMarathi ? 'उत्तर / रिव्हर्ट (Reply / Remarks)' : 'Reply / Revert Message'}
            </label>
            <textarea
              rows={3}
              value={adminNote}
              onChange={(e) => setAdminNote(e.target.value)}
              placeholder={
                isMarathi ? 'सभासदाला द्यायचे उत्तर लिहा...' : 'Write your response to the member...'
              }
              className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white"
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
            className="px-4 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-extrabold disabled:opacity-60 cursor-pointer"
          >
            {saving
              ? isMarathi ? 'अपडेट होत आहे...' : 'Updating...'
              : isMarathi ? 'अपडेट करा' : 'Update'}
          </button>
        </div>
      </form>
    </div>
  );
}
