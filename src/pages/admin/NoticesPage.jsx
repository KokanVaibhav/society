// src/pages/admin/NoticesPage.jsx
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import Swal from 'sweetalert2';
import {
  BellRing,
  Calendar,
  Clock,
  Edit3,
  Globe,
  Lock,
  Mail,
  Plus,
  RefreshCw,
  Shield,
  Trash2,
  Users,
} from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { supabase } from '../../config/supabaseClient';
import { useAuth } from '../../context/AuthContext';
import { useLanguage } from '../../context/LanguageContext';
import { ROLES } from '../../config/modulePermissions';
import {
  NOTICE_TYPES,
  formatNoticeDate,
  getAudienceLabel,
  normalizeAudience,
  normalizeNoticeType,
  normalizeVisibility,
} from '../../utils/noticeHelpers';
import NoticeFormModal from '../../components/notices/NoticeFormModal';
import BatchEmailModal from '../../components/notices/BatchEmailModal';
import { showError, showSuccess } from '../../utils/alert';

export default function NoticesPage() {
  const { user, profile, activeRole } = useAuth();
  const { isMarathi } = useLanguage();
  const navigate = useNavigate();

  const isStaff = activeRole === ROLES.SUPERADMIN || activeRole === ROLES.ADMIN;
  const actorName = profile?.full_name || user?.email || activeRole || 'Member';

  const [notices, setNotices] = useState([]);
  const [directoryMembers, setDirectoryMembers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [sendingPushId, setSendingPushId] = useState('');

  // Filters
  const [typeFilter, setTypeFilter] = useState('ALL');
  const [audienceFilter, setAudienceFilter] = useState('ALL');
  const [visibilityFilter, setVisibilityFilter] = useState('ALL');

  // Modals
  const [formOpen, setFormOpen] = useState(false);
  const [editingNotice, setEditingNotice] = useState(null);
  const [emailModalNotice, setEmailModalNotice] = useState(null);

  const loadNotices = useCallback(async () => {
    setLoading(true);

    let query = supabase
      .from('notices')
      .select('*')
      .order('created_at', { ascending: false });

    if (!isStaff) {
      query = query.eq('is_active', true);
    }

    const { data, error } = await query;
    setLoading(false);

    if (error) {
      showError(
        isMarathi ? 'सूचना लोड झाल्या नाहीत' : 'Failed to load notices',
        error.message
      );
      return;
    }

    setNotices(Array.isArray(data) ? data : []);
  }, [isStaff, isMarathi]);

  const loadRecipients = useCallback(async () => {
    if (!isStaff) return;
    const { data } = await supabase
      .from('profiles')
      .select('id, full_name, email, flat_no, role, is_active')
      .neq('is_active', false);

    if (Array.isArray(data)) {
      setDirectoryMembers(data);
    }
  }, [isStaff]);

  useEffect(() => {
    loadNotices();
    loadRecipients();
  }, [loadNotices, loadRecipients]);

  const visibleNotices = useMemo(() => {
    return notices.filter((item) => {
      const normType = normalizeNoticeType(item.notice_type);
      const normAud = normalizeAudience(item.audience);
      const normVis = normalizeVisibility(item.visibility);

      if (!isStaff && normAud === 'COMMITTEE') {
        return false;
      }

      if (typeFilter !== 'ALL' && normType !== typeFilter) {
        return false;
      }

      if (audienceFilter !== 'ALL' && normAud !== audienceFilter) {
        return false;
      }

      if (isStaff && visibilityFilter !== 'ALL' && normVis !== visibilityFilter) {
        return false;
      }

      return true;
    });
  }, [notices, isStaff, typeFilter, audienceFilter, visibilityFilter]);

  const emailRecipientsForNotice = useMemo(() => {
    if (!emailModalNotice) return [];
    const normAud = normalizeAudience(emailModalNotice.audience);

    return directoryMembers
      .filter((m) => {
        if (!m.email) return false;
        if (normAud === 'COMMITTEE') {
          const r = String(m.role || '').toLowerCase();
          return r === 'admin' || r === 'superadmin' || r === 'committee';
        }
        return true;
      })
      .map((m) => ({
        email: m.email,
        flat_no: m.flat_no || '',
        name: m.full_name || '',
      }));
  }, [emailModalNotice, directoryMembers]);

  const handleOpenCreate = () => {
    setEditingNotice(null);
    setFormOpen(true);
  };

  const handleOpenEdit = (item) => {
    setEditingNotice(item);
    setFormOpen(true);
  };

  const handleDeleteNotice = async (item) => {
    const res = await Swal.fire({
      title: isMarathi ? 'सूचना डिलीट करायची का?' : 'Delete this notice?',
      text: item.title,
      icon: 'warning',
      showCancelButton: true,
      confirmButtonColor: '#e11d48',
      cancelButtonColor: '#64748b',
      confirmButtonText: isMarathi ? 'हो, डिलीट करा' : 'Yes, Delete',
      cancelButtonText: isMarathi ? 'रद्द करा' : 'Cancel',
    });

    if (!res.isConfirmed) return;

    const { error } = await supabase.from('notices').delete().eq('id', item.id);
    if (error) {
      showError(isMarathi ? 'डिलीट झाले नाही' : 'Delete failed', error.message);
      return;
    }

    showSuccess(isMarathi ? 'सूचना डिलीट झाली' : 'Notice deleted');
    loadNotices();
  };

  /**
   * Manual Push / Notification Trigger (only after Admin/Superadmin finalizes & clicks Send Push)
   */
  const handleSendNotification = async (item) => {
    const normAud = normalizeAudience(item.audience);
    const audText = getAudienceLabel(normAud, isMarathi);

    const res = await Swal.fire({
      title: isMarathi ? 'नोटिफिकेशन पाठवायचे का?' : 'Send Notification?',
      text: isMarathi
        ? `"${item.title}" ही सूचना ${audText} यांना पाठवली जाईल.`
        : `Send "${item.title}" notification to ${audText}?`,
      icon: 'question',
      showCancelButton: true,
      confirmButtonColor: '#4f46e5',
      cancelButtonColor: '#64748b',
      confirmButtonText: isMarathi ? 'हो, पाठवा' : 'Yes, Send',
      cancelButtonText: isMarathi ? 'रद्द करा' : 'Cancel',
    });

    if (!res.isConfirmed) return;

    setSendingPushId(item.id);
    try {
      const dueSuffix = item.due_date ? ` (Due: ${formatNoticeDate(item.due_date)})` : '';
      const notifTitle = `[${normalizeNoticeType(item.notice_type)}] ${item.title}`;
      const notifBody = `${item.body}${dueSuffix}`.slice(0, 450);

      if (normAud === 'COMMITTEE') {
        for (const roleName of ['admin', 'superadmin']) {
          const { error: nErr } = await supabase.from('notifications').insert({
            title: notifTitle,
            body: notifBody,
            category: 'notice',
            target_type: 'ROLE',
            target_value: roleName,
            route_to: '/notices',
          });
          if (nErr) throw nErr;
        }
      } else {
        const { error: nErr } = await supabase.from('notifications').insert({
          title: notifTitle,
          body: notifBody,
          category: 'notice',
          target_type: 'ALL',
          target_value: null,
          route_to: '/notices',
        });
        if (nErr) throw nErr;
      }

      const nextCount = (Number(item.push_sent_count) || 0) + 1;
      const { error: uErr } = await supabase
        .from('notices')
        .update({
          push_sent_count: nextCount,
          last_push_sent_at: new Date().toISOString(),
        })
        .eq('id', item.id);

      if (uErr) throw uErr;

      showSuccess(isMarathi ? 'नोटिफिकेशन पाठवले गेले!' : 'Notification sent!');
      loadNotices();
    } catch (err) {
      showError(
        isMarathi ? 'नोटिफिकेशन पाठवता आले नाही' : 'Failed to send notification',
        err?.message
      );
    } finally {
      setSendingPushId('');
    }
  };

  const typeBadgeStyle = (type) => {
    switch (normalizeNoticeType(type)) {
      case 'Alert':
        return 'bg-rose-100 text-rose-800 border-rose-200';
      case 'Events':
        return 'bg-amber-100 text-amber-900 border-amber-200';
      case 'Minutes':
        return 'bg-emerald-100 text-emerald-800 border-emerald-200';
      default:
        return 'bg-indigo-100 text-indigo-800 border-indigo-200';
    }
  };

  return (
    <div className="space-y-3">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-2 bg-white border border-slate-200/90 rounded-2xl px-4 py-2.5 shadow-2xs">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => navigate(-1)}
            className="p-2 rounded-xl border border-slate-200 text-slate-600 hover:bg-slate-50 cursor-pointer text-xs font-bold"
          >
            ←
          </button>
          <div>
            <h1 className="text-base sm:text-lg font-extrabold text-slate-900 leading-tight">
              {isMarathi ? 'सूचना फलक (Notices)' : 'Notices & Circulars'}
            </h1>
            <p className="text-[11px] text-slate-500">
              {isMarathi
                ? 'Notice • Alert • Events • Minutes'
                : 'Notice • Alert • Events • Minutes'}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={loadNotices}
            className="p-2 rounded-xl border border-slate-200 text-slate-700 hover:bg-slate-50 cursor-pointer"
            title={isMarathi ? 'रिफ्रेश करा' : 'Refresh'}
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
          </button>

          {isStaff && (
            <button
              type="button"
              onClick={handleOpenCreate}
              className="px-3.5 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-extrabold inline-flex items-center gap-1 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>{isMarathi ? '+ नवीन' : '+ New'}</span>
            </button>
          )}
        </div>
      </div>

      {/* Type Filter Pills + Audience & Visibility Filters */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
          <button
            type="button"
            onClick={() => setTypeFilter('ALL')}
            className={`px-3.5 py-1 rounded-full text-xs font-extrabold border shrink-0 cursor-pointer ${
              typeFilter === 'ALL'
                ? 'bg-indigo-600 text-white border-indigo-600'
                : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
            }`}
          >
            {isMarathi ? 'सर्व' : 'All'}
          </button>

          {NOTICE_TYPES.map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setTypeFilter(t.id)}
              className={`px-3.5 py-1 rounded-full text-xs font-extrabold border shrink-0 cursor-pointer ${
                typeFilter === t.id
                  ? 'bg-indigo-600 text-white border-indigo-600'
                  : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
              }`}
            >
              {t.id}
            </button>
          ))}
        </div>

        {isStaff && (
          <div className="flex items-center gap-2 flex-wrap">
            <select
              value={visibilityFilter}
              onChange={(e) => setVisibilityFilter(e.target.value)}
              className="px-3 py-1.5 rounded-xl border border-slate-200 bg-white text-xs font-bold text-slate-700 cursor-pointer"
            >
              <option value="ALL">{isMarathi ? 'सर्व दृश्यता' : 'All Visibility'}</option>
              <option value="public">{isMarathi ? 'पब्लिक वेबसाईट' : 'Public Website'}</option>
              <option value="internal">{isMarathi ? 'फक्त ॲपमध्ये' : 'App Only'}</option>
            </select>

            <select
              value={audienceFilter}
              onChange={(e) => setAudienceFilter(e.target.value)}
              className="px-3 py-1.5 rounded-xl border border-slate-200 bg-white text-xs font-bold text-slate-700 cursor-pointer"
            >
              <option value="ALL">{isMarathi ? 'सर्व गट' : 'All Audiences'}</option>
              <option value="ALL_RESIDENTS">
                {isMarathi ? 'सर्व रहिवासी' : 'All Residents'}
              </option>
              <option value="COMMITTEE">
                {isMarathi ? 'कमिटी सदस्य' : 'Committee Members'}
              </option>
            </select>
          </div>
        )}
      </div>

      {/* Notices Card List */}
      {loading ? (
        <div className="bg-white rounded-2xl border border-slate-200 p-6 text-center text-xs font-semibold text-slate-500">
          {isMarathi ? 'सूचना लोड होत आहेत...' : 'Loading notices...'}
        </div>
      ) : visibleNotices.length === 0 ? (
        <div className="bg-white rounded-2xl border border-slate-200 p-6 text-center text-xs font-semibold text-slate-500">
          {isMarathi ? 'कोणत्याही सूचना आढळल्या नाहीत.' : 'No notices found.'}
        </div>
      ) : (
        <div className="space-y-2.5">
          {visibleNotices.map((item) => {
            const normType = normalizeNoticeType(item.notice_type);
            const normAud = normalizeAudience(item.audience);
            const normVis = normalizeVisibility(item.visibility);
            const isPublic = normVis === 'public' && normAud !== 'COMMITTEE';
            const isCommitteeOnly = normAud === 'COMMITTEE';
            const isSendingPush = sendingPushId === item.id;

            return (
              <div
                key={item.id}
                className="bg-white rounded-2xl border border-slate-200/90 p-4 shadow-2xs space-y-2.5"
              >
                <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-2.5">
                  <div className="space-y-1 min-w-0 flex-1">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <span
                        className={`px-2 py-0.5 rounded-md border text-[10px] font-extrabold ${typeBadgeStyle(
                          normType
                        )}`}
                      >
                        {normType}
                      </span>

                      <span
                        className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-bold ${
                          isCommitteeOnly
                            ? 'bg-amber-50 text-amber-900 border border-amber-200'
                            : 'bg-slate-100 text-slate-700'
                        }`}
                      >
                        {isCommitteeOnly ? (
                          <Shield className="w-3 h-3" />
                        ) : (
                          <Users className="w-3 h-3" />
                        )}
                        <span>{getAudienceLabel(normAud, isMarathi)}</span>
                      </span>

                      {isStaff && (
                        <span
                          className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-extrabold border ${
                            isPublic
                              ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                              : 'bg-slate-50 text-slate-600 border-slate-200'
                          }`}
                        >
                          {isPublic ? (
                            <Globe className="w-3 h-3" />
                          ) : (
                            <Lock className="w-3 h-3" />
                          )}
                          <span>
                            {isPublic
                              ? isMarathi
                                ? 'पब्लिक वेबसाईट'
                                : 'Public'
                              : isMarathi
                              ? 'फक्त ॲप'
                              : 'App Only'}
                          </span>
                        </span>
                      )}

                      {item.event_date && (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-indigo-50 text-indigo-800 text-[10px] font-bold">
                          <Calendar className="w-3 h-3" />
                          <span>
                            {isMarathi ? 'कार्यक्रम:' : 'Event:'}{' '}
                            {formatNoticeDate(item.event_date)}
                            {item.event_time ? ` • ${item.event_time}` : ''}
                          </span>
                        </span>
                      )}

                      {item.due_date && (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-blue-50 text-blue-800 text-[10px] font-bold">
                          <Clock className="w-3 h-3" />
                          <span>
                            {isMarathi ? 'अंतिम तारीख:' : 'Due:'}{' '}
                            {formatNoticeDate(item.due_date)}
                          </span>
                        </span>
                      )}

                      {!item.is_active && (
                        <span className="px-2 py-0.5 rounded-md bg-slate-200 text-slate-700 text-[10px] font-extrabold">
                          {isMarathi ? 'ड्राफ्ट / निष्क्रिय' : 'Inactive'}
                        </span>
                      )}
                    </div>

                    <h2 className="text-sm sm:text-base font-extrabold text-slate-900 leading-snug">
                      {item.title}
                    </h2>
                  </div>

                  {isStaff && (
                    <div className="flex items-center gap-1.5 flex-wrap shrink-0">
                      <button
                        type="button"
                        disabled={isSendingPush}
                        onClick={() => handleSendNotification(item)}
                        className="px-3 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-extrabold inline-flex items-center gap-1 cursor-pointer disabled:opacity-60"
                        title={
                          isMarathi
                            ? 'अंतिम झाल्यावर नोटिफिकेशन पाठवा'
                            : 'Send notification after finalizing'
                        }
                      >
                        <BellRing className="w-3.5 h-3.5" />
                        <span>
                          {isSendingPush
                            ? isMarathi
                              ? 'पाठवत आहे...'
                              : 'Sending...'
                            : isMarathi
                            ? 'Notify'
                            : 'Notify'}
                        </span>
                      </button>

                      <button
                        type="button"
                        onClick={() => setEmailModalNotice(item)}
                        className="px-3 py-1.5 rounded-xl border border-amber-300 bg-amber-50 hover:bg-amber-100 text-amber-900 text-xs font-extrabold inline-flex items-center gap-1 cursor-pointer"
                        title={
                          isMarathi
                            ? '२४ ईमेलच्या बॅचमध्ये Gmail पाठवा'
                            : 'Send via Gmail in 24-email batches'
                        }
                      >
                        <Mail className="w-3.5 h-3.5" />
                        <span>{isMarathi ? 'Batch Email' : 'Batch Email'}</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => handleOpenEdit(item)}
                        className="p-1.5 rounded-xl bg-slate-100 hover:bg-indigo-50 text-slate-700 hover:text-indigo-700 cursor-pointer"
                        title={isMarathi ? 'एडिट' : 'Edit'}
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                      </button>

                      <button
                        type="button"
                        onClick={() => handleDeleteNotice(item)}
                        className="p-1.5 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-600 cursor-pointer"
                        title={isMarathi ? 'डिलीट' : 'Delete'}
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  )}
                </div>

                <p className="text-xs text-slate-700 whitespace-pre-line leading-relaxed">
                  {item.body}
                </p>

                <div className="flex flex-wrap items-center justify-between gap-2 text-[10px] text-slate-400 border-t border-slate-100 pt-2">
                  <div>
                    {isMarathi ? 'तयार:' : 'By:'} {item.created_by || '-'}
                    {item.updated_by
                      ? ` • ${isMarathi ? 'अपडेट:' : 'Upd:'} ${item.updated_by}`
                      : ''}
                  </div>

                  {isStaff && (
                    <div className="flex items-center gap-3 font-semibold text-slate-500">
                      <span>Push: {item.push_sent_count || 0}</span>
                      <span>Email: {item.email_sent_count || 0}</span>
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      <NoticeFormModal
        open={formOpen}
        onClose={() => setFormOpen(false)}
        onSaved={loadNotices}
        supabase={supabase}
        record={editingNotice}
        actorName={actorName}
        isMarathi={isMarathi}
      />

      <BatchEmailModal
        open={Boolean(emailModalNotice)}
        onClose={() => setEmailModalNotice(null)}
        notice={emailModalNotice}
        recipients={emailRecipientsForNotice}
        supabase={supabase}
        actorName={actorName}
        isMarathi={isMarathi}
        onSentUpdate={loadNotices}
      />
    </div>
  );
}
