// src/pages/public/PollsPage.jsx
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import Swal from 'sweetalert2';
import { Plus, RefreshCw, Vote } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { supabase } from '../../config/supabaseClient';
import { useAuth } from '../../context/AuthContext';
import { useLanguage } from '../../context/LanguageContext';
import { ROLES } from '../../config/modulePermissions';
import { isPollClosed, normalizePollAudience } from '../../utils/pollHelpers';
import { printPollResultPdf } from '../../utils/pdfPrintUtils';
import PollCreateModal from '../../components/polls/PollCreateModal';
import PollCard from '../../components/polls/PollCard';
import { showError, showSuccess, showWarning } from '../../utils/alert';

export default function PollsPage() {
  const { user, profile, activeFlat, activeRole, permissions } = useAuth();
  const { isMarathi } = useLanguage();
  const navigate = useNavigate();

  const isSuperadmin =
    activeRole === ROLES.SUPERADMIN ||
    String(activeRole || '').toLowerCase() === 'superadmin';
  const memberType = String(profile?.member_type || '').toLowerCase();
  const isCommitteeMember = isSuperadmin || memberType === 'committee';

  const canManagePolls = useMemo(() => {
    if (isSuperadmin) return true;
    const perm = permissions?.polls;
    if (perm && typeof perm === 'object') {
      return Boolean(perm.can_edit);
    }
    return false;
  }, [isSuperadmin, permissions]);

  const [polls, setPolls] = useState([]);
  const [optionsByPoll, setOptionsByPoll] = useState({});
  const [votesByPoll, setVotesByPoll] = useState({});
  const [loading, setLoading] = useState(true);

  const [audienceFilter, setAudienceFilter] = useState('ALL');
  const [statusFilter, setStatusFilter] = useState('OPEN');
  const [createOpen, setCreateOpen] = useState(false);

  const loadPollsData = useCallback(async () => {
    setLoading(true);
    try {
      const { data: pollsData, error: pollsErr } = await supabase
        .from('polls')
        .select('*')
        .order('created_at', { ascending: false });

      if (pollsErr) throw pollsErr;

      const list = Array.isArray(pollsData) ? pollsData : [];
      setPolls(list);

      if (list.length === 0) {
        setOptionsByPoll({});
        setVotesByPoll({});
        setLoading(false);
        return;
      }

      const pollIds = list.map((p) => p.id);

      const [{ data: optsData, error: optsErr }, { data: votesData, error: votesErr }] =
        await Promise.all([
          supabase
            .from('poll_options')
            .select('*')
            .in('poll_id', pollIds)
            .order('sort_order', { ascending: true }),
          supabase.from('poll_votes').select('*').in('poll_id', pollIds),
        ]);

      if (optsErr) throw optsErr;
      if (votesErr) throw votesErr;

      const optMap = {};
      (optsData || []).forEach((o) => {
        if (!optMap[o.poll_id]) optMap[o.poll_id] = [];
        optMap[o.poll_id].push(o);
      });

      const voteMap = {};
      (votesData || []).forEach((v) => {
        if (!voteMap[v.poll_id]) voteMap[v.poll_id] = [];
        voteMap[v.poll_id].push(v);
      });

      setOptionsByPoll(optMap);
      setVotesByPoll(voteMap);
    } catch (err) {
      showError(
        isMarathi ? 'पोल्स लोड झाले नाहीत' : 'Failed to load polls',
        err?.message
      );
    } finally {
      setLoading(false);
    }
  }, [isMarathi]);

  useEffect(() => {
    loadPollsData();
  }, [loadPollsData]);

  const visiblePolls = useMemo(() => {
    return polls.filter((p) => {
      const aud = normalizePollAudience(p.audience);
      if (aud === 'COMMITTEE' && !isCommitteeMember) return false;
      if (audienceFilter !== 'ALL' && aud !== audienceFilter) return false;

      const closed = isPollClosed(p);
      if (statusFilter === 'OPEN' && closed) return false;
      if (statusFilter === 'CLOSED' && !closed) return false;
      return true;
    });
  }, [polls, isCommitteeMember, audienceFilter, statusFilter]);

  const handleVote = async (poll, optionId) => {
    if (!user?.id) {
      showWarning(
        isMarathi ? 'लॉगिन आवश्यक' : 'Login Required',
        isMarathi ? 'मत देण्यासाठी लॉगिन करा.' : 'Please log in to vote.'
      );
      return;
    }

    const isCommittee = normalizePollAudience(poll.audience) === 'COMMITTEE';
    const voterFlatNo = isCommittee ? null : activeFlat || null;

    if (!isCommittee && !voterFlatNo) {
      showWarning(
        isMarathi ? 'रूम नंबर सापडला नाही' : 'Flat Missing',
        isMarathi ? 'मतदानासाठी रूम/फ्लॅट मॅपिंग आवश्यक आहे.' : 'Active flat is required.'
      );
      return;
    }

    const { error } = await supabase.from('poll_votes').insert({
      poll_id: poll.id,
      option_id: optionId,
      voter_user_id: user.id,
      voter_flat_no: voterFlatNo,
    });

    if (error) {
      const isDuplicate =
        error.code === '23505' ||
        String(error.message || '').toLowerCase().includes('duplicate');

      showError(
        isDuplicate
          ? isMarathi
            ? 'या रूम/सदस्याचे मत आधीच नोंदवले आहे'
            : 'Already voted for this flat/member'
          : isMarathi
          ? 'मत नोंदवता आले नाही'
          : 'Vote failed',
        isDuplicate ? '' : error.message
      );
      return;
    }

    showSuccess(isMarathi ? 'तुमचे मत नोंदवले गेले!' : 'Vote recorded!');
    loadPollsData();
  };

  const handleClosePoll = async (poll) => {
    const res = await Swal.fire({
      title: isMarathi ? 'पोल बंद करायचा का?' : 'Close this poll?',
      text: poll.title,
      icon: 'question',
      showCancelButton: true,
      confirmButtonColor: '#4f46e5',
      cancelButtonColor: '#64748b',
      confirmButtonText: isMarathi ? 'हो, बंद करा' : 'Yes, Close',
      cancelButtonText: isMarathi ? 'रद्द करा' : 'Cancel',
    });

    if (!res.isConfirmed) return;

    const { error } = await supabase
      .from('polls')
      .update({ is_active: false })
      .eq('id', poll.id);

    if (error) {
      showError(isMarathi ? 'बंद झाले नाही' : 'Failed to close', error.message);
      return;
    }

    showSuccess(isMarathi ? 'पोल बंद केला' : 'Poll closed');
    loadPollsData();
  };

  const handleDeletePoll = async (poll) => {
    const res = await Swal.fire({
      title: isMarathi ? 'पोल डिलीट करायचा का?' : 'Delete this poll?',
      text: poll.title,
      icon: 'warning',
      showCancelButton: true,
      confirmButtonColor: '#e11d48',
      cancelButtonColor: '#64748b',
      confirmButtonText: isMarathi ? 'हो, डिलीट करा' : 'Yes, Delete',
      cancelButtonText: isMarathi ? 'रद्द करा' : 'Cancel',
    });

    if (!res.isConfirmed) return;

    const { error } = await supabase.from('polls').delete().eq('id', poll.id);
    if (error) {
      showError(isMarathi ? 'डिलीट झाले नाही' : 'Delete failed', error.message);
      return;
    }

    showSuccess(isMarathi ? 'पोल डिलीट केला' : 'Poll deleted');
    loadPollsData();
  };

  const handlePrintPoll = (poll) => {
    printPollResultPdf({
      poll,
      options: optionsByPoll[poll.id] || [],
      votes: votesByPoll[poll.id] || [],
      printedBy: profile?.full_name || user?.email || 'Superadmin',
      isMarathi,
    });
  };

  return (
    <div className="space-y-2.5">
      <div className="flex flex-wrap items-center justify-between gap-2 bg-white border border-slate-200/90 rounded-2xl px-3.5 py-2 shadow-2xs">
        <div className="flex items-center gap-2 min-w-0">
          <button
            type="button"
            onClick={() => navigate(-1)}
            className="p-1.5 rounded-xl border border-slate-200 text-slate-600 hover:bg-slate-50 cursor-pointer text-xs font-bold shrink-0"
          >
            ←
          </button>
          <div className="min-w-0">
            <h1 className="text-sm sm:text-base font-extrabold text-slate-900 leading-tight flex items-center gap-1.5 truncate">
              <Vote className="w-4 h-4 text-indigo-600 shrink-0" />
              <span>{isMarathi ? 'मतदान (Polls)' : 'Society Polls'}</span>
            </h1>
            <p className="text-[10px] text-slate-500 truncate">
              {isMarathi
                ? 'रहिवासी व कमिटी मते • १ रूम = १ मत'
                : 'Resident & Committee polls • 1 Flat = 1 Vote'}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={loadPollsData}
            className="p-1.5 rounded-xl border border-slate-200 text-slate-700 hover:bg-slate-50 cursor-pointer"
            title={isMarathi ? 'रिफ्रेश' : 'Refresh'}
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
          </button>

          {canManagePolls && (
            <button
              type="button"
              onClick={() => setCreateOpen(true)}
              className="px-3 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-extrabold inline-flex items-center gap-1 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>{isMarathi ? '+ नवीन' : '+ New'}</span>
            </button>
          )}
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1">
          {[
            { id: 'OPEN', mr: 'सक्रिय', en: 'Open' },
            { id: 'CLOSED', mr: 'बंद', en: 'Closed' },
            { id: 'ALL', mr: 'सर्व', en: 'All' },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setStatusFilter(tab.id)}
              className={`px-3 py-1 rounded-full text-xs font-extrabold border cursor-pointer ${
                statusFilter === tab.id
                  ? 'bg-indigo-600 text-white border-indigo-600'
                  : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
              }`}
            >
              {isMarathi ? tab.mr : tab.en}
            </button>
          ))}
        </div>

        {isCommitteeMember && (
          <select
            value={audienceFilter}
            onChange={(e) => setAudienceFilter(e.target.value)}
            className="px-2.5 py-1 rounded-xl border border-slate-200 bg-white text-xs font-bold text-slate-700 cursor-pointer"
          >
            <option value="ALL">{isMarathi ? 'सर्व गट' : 'All Audiences'}</option>
            <option value="ALL_RESIDENTS">
              {isMarathi ? 'सर्व रहिवासी' : 'All Residents'}
            </option>
            <option value="COMMITTEE">
              {isMarathi ? 'कमिटी सदस्य' : 'Committee'}
            </option>
          </select>
        )}
      </div>

      {loading ? (
        <div className="bg-white rounded-2xl border border-slate-200 p-5 text-center text-xs font-semibold text-slate-500">
          {isMarathi ? 'पोल्स लोड होत आहेत...' : 'Loading polls...'}
        </div>
      ) : visiblePolls.length === 0 ? (
        <div className="bg-white rounded-2xl border border-slate-200 p-5 text-center text-xs font-semibold text-slate-500">
          {isMarathi ? 'कोणतेही पोल्स आढळले नाहीत.' : 'No polls found.'}
        </div>
      ) : (
        <div className="space-y-2.5">
          {visiblePolls.map((poll) => (
            <PollCard
              key={poll.id}
              poll={poll}
              options={optionsByPoll[poll.id] || []}
              votes={votesByPoll[poll.id] || []}
              currentUserId={user?.id}
              activeFlatNo={activeFlat || ''}
              canManage={canManagePolls}
              isSuperadmin={isSuperadmin}
              isMarathi={isMarathi}
              onVote={handleVote}
              onClosePoll={handleClosePoll}
              onDeletePoll={handleDeletePoll}
              onPrintPoll={handlePrintPoll}
            />
          ))}
        </div>
      )}

      <PollCreateModal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        onSaved={loadPollsData}
        supabase={supabase}
        userId={user?.id}
        isMarathi={isMarathi}
      />
    </div>
  );
}
