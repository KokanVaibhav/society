// src/components/polls/PollCard.jsx
import React, { useMemo, useState } from 'react';
import {
  CheckCircle2,
  Clock,
  EyeOff,
  Lock,
  Printer,
  Shield,
  Trash2,
  Users,
  Vote,
} from 'lucide-react';
import {
  buildPollResults,
  formatPollDateTime,
  getPollAudienceLabel,
  isPollClosed,
  normalizePollAudience,
} from '../../utils/pollHelpers';

export default function PollCard({
  poll,
  options = [],
  votes = [],
  currentUserId,
  activeFlatNo = '',
  canManage = false,
  isSuperadmin = false,
  isMarathi = false,
  onVote,
  onClosePoll,
  onDeletePoll,
  onPrintPoll,
}) {
  const [submittingOptId, setSubmittingOptId] = useState('');

  const closed = isPollClosed(poll);
  const audience = normalizePollAudience(poll.audience);
  const isCommittee = audience === 'COMMITTEE';

  const { totalVotes, items } = useMemo(
    () => buildPollResults(options, votes),
    [options, votes]
  );

  const myVote = useMemo(() => {
    const cleanFlat = String(activeFlatNo || '').trim().toLowerCase();
    return votes.find((v) => {
      if (!isCommittee && cleanFlat && v.voter_flat_no) {
        return String(v.voter_flat_no).trim().toLowerCase() === cleanFlat;
      }
      return v.voter_user_id === currentUserId;
    });
  }, [votes, isCommittee, activeFlatNo, currentUserId]);

  const hasVoted = Boolean(myVote);
  const showResults = hasVoted || closed || canManage;

  const handleSelectOption = async (optionId) => {
    if (closed || hasVoted || submittingOptId) return;
    setSubmittingOptId(optionId);
    try {
      await onVote?.(poll, optionId);
    } finally {
      setSubmittingOptId('');
    }
  };

  const renderOptionsList = (compact = false) => (
    <div className={compact ? 'flex flex-wrap gap-1.5' : 'space-y-1'}>
      {items.map((opt) => {
        const isMyChoice = myVote?.option_id === opt.id;
        const isBusy = submittingOptId === opt.id;

        return (
          <button
            key={opt.id}
            type="button"
            disabled={closed || hasVoted || Boolean(submittingOptId)}
            onClick={() => handleSelectOption(opt.id)}
            className={`relative overflow-hidden rounded-lg border transition text-left ${
              compact ? 'px-2.5 py-1 text-[11px] flex-1 min-w-[110px]' : 'w-full px-2.5 py-1 text-xs'
            } ${
              isMyChoice
                ? 'border-indigo-500 bg-indigo-50/80'
                : 'border-slate-200 bg-slate-50/60'
            } ${
              !closed && !hasVoted
                ? 'hover:border-indigo-400 hover:bg-indigo-50/40 cursor-pointer'
                : 'cursor-default'
            }`}
          >
            {showResults && (
              <div
                className={`absolute inset-y-0 left-0 transition-all duration-300 ${
                  isMyChoice ? 'bg-indigo-200/55' : 'bg-slate-200/60'
                }`}
                style={{ width: `${opt.percent}%` }}
              />
            )}

            <div className="relative flex items-center justify-between gap-1.5">
              <span className="font-bold text-slate-800 truncate flex items-center gap-1">
                {isMyChoice && <CheckCircle2 className="w-3 h-3 text-indigo-600 shrink-0" />}
                <span className="truncate">
                  {isBusy ? (isMarathi ? '...' : '...') : opt.label}
                </span>
              </span>

              {showResults && (
                <span className="text-[10px] font-extrabold text-slate-700 shrink-0">
                  {opt.percent}% ({opt.count})
                </span>
              )}
            </div>
          </button>
        );
      })}
    </div>
  );

  return (
    <div className="bg-white rounded-xl border border-slate-200/90 px-3 py-2 shadow-2xs">
      <div className="hidden md:grid md:grid-cols-12 md:items-center md:gap-3">
        <div className="col-span-4 min-w-0">
          <div className="flex items-center gap-1 flex-wrap text-[10px] font-extrabold">
            <span
              className={`inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded border ${
                isCommittee
                  ? 'bg-amber-50 text-amber-900 border-amber-200'
                  : 'bg-indigo-50 text-indigo-800 border-indigo-200'
              }`}
            >
              {isCommittee ? <Shield className="w-2.5 h-2.5" /> : <Users className="w-2.5 h-2.5" />}
              <span>{getPollAudienceLabel(audience, isMarathi)}</span>
            </span>

            <span
              className={`px-1.5 py-0.5 rounded ${
                closed ? 'bg-slate-200 text-slate-700' : 'bg-emerald-50 text-emerald-700'
              }`}
            >
              {closed ? (isMarathi ? 'बंद' : 'Closed') : isMarathi ? 'सक्रिय' : 'Open'}
            </span>

            {poll.is_anonymous && (
              <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-slate-100 text-slate-600">
                <EyeOff className="w-2.5 h-2.5" />
                <span>{isMarathi ? 'गोपनीय' : 'Anon'}</span>
              </span>
            )}
          </div>
          <div className="text-xs font-extrabold text-slate-900 truncate mt-0.5">
            {poll.title}
          </div>
          {poll.description && (
            <div className="text-[10px] text-slate-500 truncate">{poll.description}</div>
          )}
        </div>

        <div className="col-span-5 min-w-0">{renderOptionsList(true)}</div>

        <div className="col-span-3 flex items-center justify-end gap-2 text-[10px] text-slate-500 font-semibold">
          <div className="text-right leading-tight">
            <div className="inline-flex items-center gap-1 text-slate-700 font-extrabold">
              <Vote className="w-3 h-3 text-indigo-500" />
              <span>
                {totalVotes} {isMarathi ? 'मते' : 'votes'}
              </span>
            </div>
            {poll.closes_at && (
              <div className="inline-flex items-center gap-0.5 text-[10px] text-slate-400">
                <Clock className="w-2.5 h-2.5" />
                <span>{formatPollDateTime(poll.closes_at)}</span>
              </div>
            )}
          </div>

          {(isSuperadmin || canManage) && (
            <div className="flex items-center gap-1 shrink-0">
              {isSuperadmin && (
                <button
                  type="button"
                  onClick={() => onPrintPoll?.(poll)}
                  className="p-1.5 rounded-lg bg-indigo-50 hover:bg-indigo-100 text-indigo-700 cursor-pointer"
                  title={isMarathi ? 'PDF प्रिंट' : 'Print PDF'}
                >
                  <Printer className="w-3.5 h-3.5" />
                </button>
              )}
              {!closed && (
                <button
                  type="button"
                  onClick={() => onClosePoll?.(poll)}
                  className="p-1.5 rounded-lg bg-slate-100 hover:bg-amber-50 text-slate-600 hover:text-amber-700 cursor-pointer"
                  title={isMarathi ? 'पोल बंद करा' : 'Close poll'}
                >
                  <Lock className="w-3.5 h-3.5" />
                </button>
              )}
              <button
                type="button"
                onClick={() => onDeletePoll?.(poll)}
                className="p-1.5 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-600 cursor-pointer"
                title={isMarathi ? 'डिलीट' : 'Delete'}
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            </div>
          )}
        </div>
      </div>

      <div className="md:hidden space-y-1.5">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <div className="flex items-center gap-1 flex-wrap text-[10px] font-extrabold">
              <span
                className={`px-1.5 py-0.5 rounded border ${
                  isCommittee
                    ? 'bg-amber-50 text-amber-900 border-amber-200'
                    : 'bg-indigo-50 text-indigo-800 border-indigo-200'
                }`}
              >
                {getPollAudienceLabel(audience, isMarathi)}
              </span>
              <span
                className={`px-1.5 py-0.5 rounded ${
                  closed ? 'bg-slate-200 text-slate-700' : 'bg-emerald-50 text-emerald-700'
                }`}
              >
                {closed ? (isMarathi ? 'बंद' : 'Closed') : isMarathi ? 'सक्रिय' : 'Open'}
              </span>
            </div>
            <div className="text-xs font-extrabold text-slate-900 truncate mt-0.5">
              {poll.title}
            </div>
          </div>

          {(isSuperadmin || canManage) && (
            <div className="flex items-center gap-1 shrink-0">
              {isSuperadmin && (
                <button
                  type="button"
                  onClick={() => onPrintPoll?.(poll)}
                  className="p-1 rounded-lg bg-indigo-50 text-indigo-700 cursor-pointer"
                  title={isMarathi ? 'PDF प्रिंट' : 'Print PDF'}
                >
                  <Printer className="w-3 h-3" />
                </button>
              )}
              {!closed && (
                <button
                  type="button"
                  onClick={() => onClosePoll?.(poll)}
                  className="p-1 rounded-lg bg-slate-100 text-slate-600 cursor-pointer"
                >
                  <Lock className="w-3 h-3" />
                </button>
              )}
              <button
                type="button"
                onClick={() => onDeletePoll?.(poll)}
                className="p-1 rounded-lg bg-rose-50 text-rose-600 cursor-pointer"
              >
                <Trash2 className="w-3 h-3" />
              </button>
            </div>
          )}
        </div>

        {renderOptionsList(false)}

        <div className="flex items-center justify-between text-[10px] text-slate-500 font-semibold pt-0.5">
          <span>
            {totalVotes} {isMarathi ? 'मते' : 'votes'}
            {hasVoted ? (isMarathi ? ' • मत दिले' : ' • Voted') : ''}
          </span>
          {poll.closes_at && <span>{formatPollDateTime(poll.closes_at)}</span>}
        </div>
      </div>
    </div>
  );
}
