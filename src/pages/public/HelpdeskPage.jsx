// src/pages/public/HelpdeskPage.jsx
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  MessageSquareWarning,
  Plus,
  Search,
  Eye,
  ShieldCheck,
  RefreshCw,
  Info,
  X,
  Ban,
} from 'lucide-react';
import { supabase } from '../../config/supabaseClient';
import { useAuth } from '../../context/AuthContext';
import { useLanguage } from '../../context/LanguageContext';
import { usePermission } from '../../hooks/usePermission';
import { isSuperadminRole } from '../../utils/accessControlHelpers';
import {
  HELPDESK_TYPES,
  getStatusBadgeClass,
} from '../../utils/helpdeskHelpers';
import HelpdeskEntryModal from '../../components/helpdesk/HelpdeskEntryModal';
import HelpdeskAdminActionModal from '../../components/helpdesk/HelpdeskAdminActionModal';
import HelpdeskDocViewerModal from '../../components/helpdesk/HelpdeskDocViewerModal';
import { formatShortDate, toMarathiDigits } from '../../utils/formatters';
import { showError, showSuccess } from '../../utils/alert';

export default function HelpdeskPage() {
  const { user, profile, flats, activeFlat, activeRole } = useAuth();
  const { isMarathi, t } = useLanguage();
  const { canView, canEdit, canApprove } = usePermission(activeRole);

  const isSuperadmin =
    isSuperadminRole(activeRole) || isSuperadminRole(profile?.global_role);

  const normalizedRole = String(activeRole || '').trim().toUpperCase();

  // DB-driven `approve` permission (plus Superadmin/Admin) enables full Helpdesk management
  // for custom roles (e.g. helpdesk_handler) without hardcoding role names.
  const canManageHelpdesk =
    isSuperadmin ||
    Boolean(canApprove('helpdesk')) ||
    ['ADMIN', 'SUPERADMIN'].includes(normalizedRole);

  const canCreateTicket =
    isSuperadmin || canManageHelpdesk || Boolean(canEdit('helpdesk'));

  const canViewHelpdesk =
    isSuperadmin || canManageHelpdesk || canCreateTicket || Boolean(canView('helpdesk'));

  const actorName = profile?.full_name || user?.email || 'Member';
  const fmtNum = (val) => (isMarathi ? toMarathiDigits(val) : String(val));

  const userFlats = useMemo(() => {
    const list = (Array.isArray(flats) ? flats : [])
      .map((f) => String(f?.flat_no || '').trim())
      .filter(Boolean);
    if (list.length > 0) return Array.from(new Set(list));
    const fallback = String(activeFlat || profile?.flat_no || '').trim();
    return fallback ? [fallback] : [];
  }, [flats, activeFlat, profile?.flat_no]);

  const hasMultipleFlats = userFlats.length > 1;

  const [tickets, setTickets] = useState([]);
  const [loading, setLoading] = useState(false);
  const [cancellingId, setCancellingId] = useState(null);

  const [search, setSearch] = useState('');
  const [typeFilter, setTypeFilter] = useState('ALL');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [flatFilter, setFlatFilter] = useState('ALL');

  const [modalType, setModalType] = useState(null);
  const [activeTicket, setActiveTicket] = useState(null);
  const [viewingDoc, setViewingDoc] = useState(null);
  const [expandedNoteId, setExpandedNoteId] = useState(null);

  useEffect(() => {
    if (!hasMultipleFlats) {
      setFlatFilter('ALL');
    }
  }, [hasMultipleFlats]);

  const loadTickets = useCallback(async () => {
    if (!canViewHelpdesk) {
      setTickets([]);
      return;
    }

    setLoading(true);
    let query = supabase
      .from('helpdesk_tickets')
      .select('*')
      .neq('delete_status', 'Deleted')
      .order('created_date', { ascending: false });

    if (!canManageHelpdesk) {
      if (user?.id && userFlats.length > 0) {
        const quotedFlats = userFlats.map((f) => `"${f.replace(/"/g, '')}"`).join(',');
        query = query.or(`user_id.eq.${user.id},flat_no.in.(${quotedFlats})`);
      } else if (user?.id) {
        query = query.eq('user_id', user.id);
      } else if (userFlats.length > 0) {
        query = query.in('flat_no', userFlats);
      }
    }

    const { data, error } = await query;
    setLoading(false);

    if (error) {
      showError(isMarathi ? 'यादी लोड झाली नाही' : 'Failed to load tickets', error.message);
      return;
    }
    setTickets(Array.isArray(data) ? data : []);
  }, [canViewHelpdesk, canManageHelpdesk, user?.id, userFlats, isMarathi]);

  useEffect(() => {
    loadTickets();
  }, [loadTickets]);

  const handleCancelTicket = async (ticket) => {
    if (!ticket?.id || cancellingId) return;
    if (canManageHelpdesk) return;
    if (ticket.status !== 'Open') return;
    if (ticket.user_id && ticket.user_id !== user?.id) return;

    setCancellingId(ticket.id);

    const { error } = await supabase
      .from('helpdesk_tickets')
      .update({
        status: 'Cancelled',
        updated_by: actorName,
        updated_date: new Date().toISOString(),
      })
      .eq('id', ticket.id);

    setCancellingId(null);

    if (error) {
      showError(isMarathi ? 'तिकीट रद्द झाले नाही' : 'Failed to cancel ticket', error.message);
      return;
    }

    showSuccess(isMarathi ? 'तिकीट रद्द केले गेले' : 'Ticket cancelled');
    loadTickets();
  };

  const availableFlatsForFilter = useMemo(() => {
    if (canManageHelpdesk) {
      const set = new Set(userFlats);
      tickets.forEach((tk) => {
        const fn = String(tk.flat_no || '').trim();
        if (fn) set.add(fn);
      });
      return Array.from(set).sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));
    }
    return userFlats;
  }, [canManageHelpdesk, userFlats, tickets]);

  const scopedTickets = useMemo(() => {
    if (canManageHelpdesk) {
      if (flatFilter === 'ALL') return tickets;
      return tickets.filter((tk) => String(tk.flat_no || '').trim() === flatFilter);
    }

    if (hasMultipleFlats) {
      if (flatFilter === 'ALL') return tickets;
      return tickets.filter((tk) => String(tk.flat_no || '').trim() === flatFilter);
    }

    if (userFlats.length === 1) {
      const singleFlat = userFlats[0];
      return tickets.filter(
        (tk) =>
          String(tk.flat_no || '').trim() === singleFlat ||
          (!tk.flat_no && tk.user_id === user?.id)
      );
    }

    return tickets;
  }, [canManageHelpdesk, hasMultipleFlats, flatFilter, tickets, userFlats, user?.id]);

  const summary = useMemo(() => {
    let openCount = 0;
    let requestCount = 0;
    let complaintCount = 0;
    let closedCount = 0;

    scopedTickets.forEach((tk) => {
      if (tk.status === 'Open' || tk.status === 'In-Progress') openCount += 1;
      if (['Closed', 'Cancelled', 'Resolved', 'Approved'].includes(tk.status)) closedCount += 1;
      if (tk.type === HELPDESK_TYPES.REQUEST) requestCount += 1;
      if (tk.type === HELPDESK_TYPES.COMPLAINT) complaintCount += 1;
    });

    return { openCount, requestCount, complaintCount, closedCount };
  }, [scopedTickets]);

  const filteredTickets = useMemo(() => {
    const q = search.trim().toLowerCase();
    return scopedTickets.filter((tk) => {
      if (typeFilter !== 'ALL' && tk.type !== typeFilter) return false;
      if (statusFilter !== 'ALL' && tk.status !== statusFilter) return false;
      if (!q) return true;

      const noteText = tk.member_note || tk.description || '';
      return (
        String(tk.ticket_code || '').toLowerCase().includes(q) ||
        String(tk.flat_no || '').toLowerCase().includes(q) ||
        String(tk.category_label || '').toLowerCase().includes(q) ||
        String(tk.subject || '').toLowerCase().includes(q) ||
        String(noteText).toLowerCase().includes(q) ||
        String(tk.created_by || '').toLowerCase().includes(q)
      );
    });
  }, [scopedTickets, search, typeFilter, statusFilter]);

  if (!canViewHelpdesk) {
    return (
      <div className="bg-white rounded-2xl border border-slate-200 p-6 text-center text-xs font-bold text-slate-600">
        {isMarathi
          ? 'हेल्पडेस्क पाहण्याची परवानगी नाही.'
          : 'You do not have permission to view Helpdesk.'}
      </div>
    );
  }

  const entryModalFlat =
    hasMultipleFlats && flatFilter !== 'ALL'
      ? flatFilter
      : activeFlat || userFlats[0] || profile?.flat_no || '';

  return (
    <div className="space-y-2 sm:space-y-2.5 text-xs">
      {/* Compact Single-Row Header with Direct Request & Complaint Buttons */}
      <div className="bg-white rounded-xl sm:rounded-2xl border border-slate-200 px-2.5 py-1.5 sm:px-3.5 sm:py-2 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <MessageSquareWarning className="w-4 h-4 text-indigo-600 shrink-0" />
          <h1 className="text-sm sm:text-base font-extrabold text-slate-900 truncate">
            {t('helpdesk') || (isMarathi ? 'हेल्पडेस्क' : 'Helpdesk')}
          </h1>
          <span className="px-1.5 py-0.5 rounded-full bg-slate-100 text-slate-700 text-[10px] font-extrabold tabular-nums">
            {fmtNum(filteredTickets.length)}
          </span>
        </div>

        <div className="flex items-center gap-1 sm:gap-1.5 shrink-0">
          <button
            type="button"
            onClick={loadTickets}
            className="p-1.5 rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50 cursor-pointer"
            title={isMarathi ? 'रिफ्रेश' : 'Refresh'}
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          </button>

          {canCreateTicket && (
            <>
              <button
                type="button"
                onClick={() => setModalType(HELPDESK_TYPES.REQUEST)}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg sm:rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-[11px] sm:text-xs font-extrabold cursor-pointer whitespace-nowrap"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>{isMarathi ? 'विनंती' : 'Request'}</span>
              </button>

              <button
                type="button"
                onClick={() => setModalType(HELPDESK_TYPES.COMPLAINT)}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg sm:rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-[11px] sm:text-xs font-extrabold cursor-pointer whitespace-nowrap"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>{isMarathi ? 'तक्रार' : 'Complaint'}</span>
              </button>
            </>
          )}
        </div>
      </div>

      {/* Horizontal Summary Cards (No Scrollbar on Mobile, 4-col Grid on Desktop) */}
      <div className="flex sm:grid sm:grid-cols-4 gap-2 overflow-x-auto no-scrollbar snap-x snap-mandatory pb-0.5 sm:pb-0">
        <button
          type="button"
          onClick={() => {
            setTypeFilter('ALL');
            setStatusFilter((prev) => (prev === 'Open' ? 'ALL' : 'Open'));
          }}
          className="snap-start shrink-0 sm:shrink min-w-[125px] sm:min-w-0 text-left px-2.5 py-1.5 rounded-xl border border-amber-200 bg-amber-50/70 cursor-pointer"
        >
          <div className="text-[10px] font-extrabold text-amber-800">
            {isMarathi ? 'सुरू (Open)' : 'Open / Active'}
          </div>
          <div className="text-base font-black text-slate-900 tabular-nums">
            {fmtNum(summary.openCount)}
          </div>
        </button>

        <button
          type="button"
          onClick={() => setTypeFilter((p) => (p === 'Request' ? 'ALL' : 'Request'))}
          className="snap-start shrink-0 sm:shrink min-w-[125px] sm:min-w-0 text-left px-2.5 py-1.5 rounded-xl border border-indigo-200 bg-indigo-50/70 cursor-pointer"
        >
          <div className="text-[10px] font-extrabold text-indigo-700">
            {isMarathi ? 'विनंत्या (Requests)' : 'Requests'}
          </div>
          <div className="text-base font-black text-slate-900 tabular-nums">
            {fmtNum(summary.requestCount)}
          </div>
        </button>

        <button
          type="button"
          onClick={() => setTypeFilter((p) => (p === 'Complaint' ? 'ALL' : 'Complaint'))}
          className="snap-start shrink-0 sm:shrink min-w-[125px] sm:min-w-0 text-left px-2.5 py-1.5 rounded-xl border border-rose-200 bg-rose-50/70 cursor-pointer"
        >
          <div className="text-[10px] font-extrabold text-rose-700">
            {isMarathi ? 'तक्रारी (Complaints)' : 'Complaints'}
          </div>
          <div className="text-base font-black text-slate-900 tabular-nums">
            {fmtNum(summary.complaintCount)}
          </div>
        </button>

        <button
          type="button"
          onClick={() => setStatusFilter((p) => (p === 'Closed' ? 'ALL' : 'Closed'))}
          className="snap-start shrink-0 sm:shrink min-w-[125px] sm:min-w-0 text-left px-2.5 py-1.5 rounded-xl border border-emerald-200 bg-emerald-50/70 cursor-pointer"
        >
          <div className="text-[10px] font-extrabold text-emerald-700">
            {isMarathi ? 'मंजूर / बंद' : 'Approved / Closed'}
          </div>
          <div className="text-base font-black text-slate-900 tabular-nums">
            {fmtNum(summary.closedCount)}
          </div>
        </button>
      </div>

      {/* Filters */}
      <div
        className={`bg-white rounded-xl border border-slate-200 p-2 grid grid-cols-2 ${
          canManageHelpdesk || hasMultipleFlats ? 'sm:grid-cols-5' : 'sm:grid-cols-4'
        } gap-1.5`}
      >
        <div className="relative col-span-2">
          <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={
              isMarathi ? 'कोड, खोली, विषय किंवा तपशील शोधा...' : 'Search code, flat, category...'
            }
            className="w-full pl-8 pr-2.5 py-1 rounded-lg border border-slate-200 bg-slate-50"
          />
        </div>

        {(canManageHelpdesk || hasMultipleFlats) && (
          <select
            value={flatFilter}
            onChange={(e) => setFlatFilter(e.target.value)}
            className="px-2 py-1 rounded-lg border border-slate-200 bg-slate-50 font-bold"
          >
            <option value="ALL">
              {canManageHelpdesk
                ? isMarathi ? 'सर्व फ्लॅट्स' : 'All Flats'
                : isMarathi ? 'माझे सर्व फ्लॅट्स' : 'All My Flats'}
            </option>
            {availableFlatsForFilter.map((fn) => (
              <option key={fn} value={fn}>
                {isMarathi ? `रूम ${fmtNum(fn)}` : `Flat ${fn}`}
              </option>
            ))}
          </select>
        )}

        <select
          value={typeFilter}
          onChange={(e) => setTypeFilter(e.target.value)}
          className="px-2 py-1 rounded-lg border border-slate-200 bg-slate-50 font-bold"
        >
          <option value="ALL">{isMarathi ? 'सर्व प्रकार' : 'All Types'}</option>
          <option value="Request">{isMarathi ? 'विनंती' : 'Request'}</option>
          <option value="Complaint">{isMarathi ? 'तक्रार' : 'Complaint'}</option>
        </select>

        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="px-2 py-1 rounded-lg border border-slate-200 bg-slate-50 font-bold"
        >
          <option value="ALL">{isMarathi ? 'सर्व स्टेटस' : 'All Status'}</option>
          <option value="Open">Open</option>
          <option value="In-Progress">In-Progress</option>
          <option value="Approved">Approved</option>
          <option value="Resolved">Resolved</option>
          <option value="Closed">Closed</option>
          <option value="Cancelled">Cancelled</option>
          <option value="Rejected">Rejected</option>
        </select>
      </div>

      {/* Ticket List: Slim row on Desktop, compact card on Mobile */}
      <div className="space-y-2 md:space-y-1">
        {loading ? (
          <div className="bg-white rounded-xl border border-slate-200 p-5 text-center text-slate-500">
            {isMarathi ? 'लोड होत आहे...' : 'Loading...'}
          </div>
        ) : filteredTickets.length === 0 ? (
          <div className="bg-white rounded-xl border border-slate-200 p-5 text-center text-slate-400">
            {isMarathi ? 'कोणतीही नोंद आढळली नाही.' : 'No tickets found.'}
          </div>
        ) : (
          filteredTickets.map((tk) => {
            const isComp = tk.type === HELPDESK_TYPES.COMPLAINT;
            const noteText = tk.member_note || tk.description || '';
            const replyText = tk.admin_note || tk.admin_reply || '';
            const docLink = tk.doc_url || tk.attachment_url || '';
            const isNoteExpanded = expandedNoteId === tk.id;
            const canUserCancelOpen =
              !canManageHelpdesk &&
              tk.status === 'Open' &&
              (!tk.user_id || tk.user_id === user?.id);

            return (
              <div
                key={tk.id}
                className="bg-white rounded-xl border border-slate-200/90 px-3 py-2 flex flex-col md:flex-row md:items-center justify-between gap-2 shadow-2xs"
              >
                <div className="min-w-0 flex-1 space-y-0.5">
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <span
                      className={`px-1.5 py-0.5 rounded text-[10px] font-extrabold ${
                        isComp ? 'bg-rose-50 text-rose-700' : 'bg-indigo-50 text-indigo-700'
                      }`}
                    >
                      {tk.type}
                    </span>
                    <span className="font-extrabold text-slate-900">{tk.category_label}</span>
                    {tk.subject && tk.subject !== tk.category_label && (
                      <span className="text-[11px] font-bold text-slate-700">
                        • {tk.subject}
                      </span>
                    )}
                    {tk.flat_no && (
                      <span className="px-1.5 py-0.5 rounded bg-slate-100 text-slate-700 text-[10px] font-bold">
                        {isMarathi ? 'रूम' : 'Rm'} {fmtNum(tk.flat_no)}
                      </span>
                    )}
                    <span className="text-[10px] text-slate-400 font-semibold">
                      {tk.ticket_code} •{' '}
                      {formatShortDate(tk.created_date, {
                        marathi: isMarathi,
                        marathiDigits: isMarathi,
                      })}
                    </span>
                  </div>

                  {/* Single-line preview + `i` icon for hover/tap full formatted note */}
                  <div className="relative flex items-center gap-1.5 text-[11px] text-slate-700">
                    <span className="truncate flex-1">
                      {noteText.replace(/\n+/g, ' • ')}
                    </span>

                    {noteText && (
                      <div className="relative group shrink-0">
                        <button
                          type="button"
                          onClick={() =>
                            setExpandedNoteId((prev) => (prev === tk.id ? null : tk.id))
                          }
                          className="p-0.5 rounded-full text-slate-400 hover:text-indigo-600 hover:bg-indigo-50 cursor-pointer"
                          title={isMarathi ? 'पूर्ण तपशील पहा' : 'View full note'}
                        >
                          <Info className="w-3.5 h-3.5" />
                        </button>

                        {/* Desktop Hover Tooltip */}
                        <div className="hidden md:group-hover:block fixed sm:absolute z-30 right-0 mt-1 w-80 max-w-[85vw] rounded-xl bg-slate-900 text-white p-2.5 shadow-xl text-[11px] whitespace-pre-line pointer-events-none">
                          {noteText}
                        </div>
                      </div>
                    )}
                  </div>

                  {/* Mobile / Click Expanded Note Box */}
                  {isNoteExpanded && noteText && (
                    <div className="rounded-lg bg-slate-50 border border-slate-200 px-2.5 py-1.5 text-[11px] text-slate-800 whitespace-pre-line flex items-start justify-between gap-2">
                      <span className="flex-1">{noteText}</span>
                      <button
                        type="button"
                        onClick={() => setExpandedNoteId(null)}
                        className="text-slate-400 hover:text-slate-700 cursor-pointer shrink-0"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  )}

                  {(tk.from_date || tk.to_date) && (
                    <div className="text-[10px] font-semibold text-slate-500">
                      {isMarathi ? 'कालावधी:' : 'Period:'} {tk.from_date || '-'} → {tk.to_date || '-'}
                    </div>
                  )}

                  {tk.meta?.store_room_label && (
                    <div className="text-[10px] font-bold text-indigo-700">
                      Room: {tk.meta.store_room_label}
                    </div>
                  )}

                  {(tk.old_name || tk.new_name) && (
                    <div className="text-[10px] font-bold text-emerald-700">
                      {tk.old_name ? `${tk.old_name} → ` : ''}
                      {tk.new_name || ''}
                    </div>
                  )}

                  {replyText && (
                    <div className="text-[10px] text-emerald-800 bg-emerald-50 border border-emerald-200/70 rounded-lg px-2 py-1 mt-1 whitespace-pre-line">
                      <strong>{isMarathi ? 'उत्तर:' : 'Reply:'}</strong> {replyText}
                    </div>
                  )}
                </div>

                <div className="flex items-center justify-between md:justify-end gap-2 shrink-0 border-t md:border-t-0 pt-1.5 md:pt-0 border-slate-100">
                  <span
                    className={`px-2 py-0.5 rounded-full border text-[10px] font-extrabold ${getStatusBadgeClass(
                      tk.status
                    )}`}
                  >
                    {tk.status}
                  </span>

                  {docLink && canManageHelpdesk && (
                    <button
                      type="button"
                      onClick={() =>
                        setViewingDoc({
                          url: docLink,
                          title: `${tk.ticket_code} • ${tk.category_label}`,
                        })
                      }
                      className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-sky-50 hover:bg-sky-100 text-sky-800 text-[10px] font-bold cursor-pointer"
                    >
                      <Eye className="w-3 h-3" />
                      <span>{isMarathi ? 'पहा' : 'View'}</span>
                    </button>
                  )}

                  {canUserCancelOpen && (
                    <button
                      type="button"
                      disabled={cancellingId === tk.id}
                      onClick={() => handleCancelTicket(tk)}
                      className="inline-flex items-center gap-1 px-2 py-1 rounded-lg border border-rose-200 bg-rose-50 hover:bg-rose-100 text-rose-700 text-[10px] font-extrabold disabled:opacity-60 cursor-pointer"
                    >
                      <Ban className="w-3 h-3" />
                      <span>
                        {cancellingId === tk.id
                          ? isMarathi ? 'रद्द होत आहे...' : 'Cancelling...'
                          : isMarathi ? 'रद्द करा' : 'Cancel'}
                      </span>
                    </button>
                  )}

                  {canManageHelpdesk && (
                    <button
                      type="button"
                      onClick={() => setActiveTicket(tk)}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-[10px] font-extrabold cursor-pointer"
                    >
                      <ShieldCheck className="w-3 h-3" />
                      <span>{isMarathi ? 'कार्यवाही' : 'Action'}</span>
                    </button>
                  )}
                </div>
              </div>
            );
          })
        )}
      </div>

      <HelpdeskEntryModal
        key={modalType || 'closed'}
        open={Boolean(modalType)}
        initialType={modalType || HELPDESK_TYPES.REQUEST}
        onClose={() => setModalType(null)}
        flatNo={entryModalFlat}
        actorName={actorName}
        userId={user?.id || null}
        onSaved={loadTickets}
      />

      <HelpdeskAdminActionModal
        open={Boolean(activeTicket)}
        onClose={() => setActiveTicket(null)}
        ticket={activeTicket}
        actorName={actorName}
        onUpdated={loadTickets}
      />

      <HelpdeskDocViewerModal
        open={Boolean(viewingDoc)}
        onClose={() => setViewingDoc(null)}
        docUrl={viewingDoc?.url || ''}
        title={viewingDoc?.title || ''}
      />
    </div>
  );
}
