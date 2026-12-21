// src/components/dashboard/DashboardPollCard.jsx
import React from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { CheckCircle2, ChevronRight, Vote } from 'lucide-react';

export default function DashboardPollCard({
  poll,
  results,
  myVote,
  votingOptId,
  isMarathi = false,
  fmtNum,
  onVote,
  onOpenAll,
}) {
  if (!poll) return null;

  return (
    <AnimatePresence>
      <motion.div
        initial={{ opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        exit={{ opacity: 0, y: -6 }}
        transition={{ duration: 0.25 }}
        className="relative rounded-2xl sm:rounded-3xl bg-gradient-to-br from-indigo-950 via-slate-900 to-violet-950 text-white p-3.5 sm:p-4 shadow-md border border-indigo-400/25 overflow-hidden space-y-2.5"
      >
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0 space-y-0.5">
            <div className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full bg-amber-400/20 border border-amber-300/30 text-amber-200 text-[10px] font-extrabold">
              <Vote className="w-3 h-3" />
              <span>{isMarathi ? 'सक्रिय मतदान (बदलता येईल)' : 'LIVE POLL • EDITABLE'}</span>
            </div>
            <h2 className="text-sm sm:text-base font-black text-white leading-snug">
              {poll.title}
            </h2>
          </div>

          <button
            type="button"
            onClick={onOpenAll}
            className="text-[11px] font-extrabold text-indigo-200 hover:text-white inline-flex items-center gap-0.5 shrink-0 cursor-pointer"
          >
            <span>{isMarathi ? 'सर्व' : 'All'}</span>
            <ChevronRight className="w-3.5 h-3.5" />
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
          {(results?.items || []).map((opt) => {
            const isSelected = myVote?.option_id === opt.id;
            const isBusy = votingOptId === opt.id;

            return (
              <motion.button
                key={opt.id}
                type="button"
                whileTap={{ scale: 0.98 }}
                disabled={Boolean(votingOptId)}
                onClick={() => onVote?.(opt.id)}
                className={`relative overflow-hidden rounded-xl border px-3 py-2 text-left text-xs transition cursor-pointer ${
                  isSelected
                    ? 'border-amber-300 bg-white/15'
                    : 'border-white/15 bg-white/5 hover:bg-white/10'
                }`}
              >
                <motion.div
                  initial={{ width: 0 }}
                  animate={{ width: `${opt.percent}%` }}
                  transition={{ duration: 0.4 }}
                  className={`absolute inset-y-0 left-0 ${
                    isSelected ? 'bg-amber-400/30' : 'bg-indigo-400/20'
                  }`}
                />
                <div className="relative flex items-center justify-between gap-2">
                  <span className="font-extrabold text-white truncate flex items-center gap-1.5">
                    {isSelected && (
                      <CheckCircle2 className="w-3.5 h-3.5 text-amber-300 shrink-0" />
                    )}
                    <span className="truncate">{isBusy ? '...' : opt.label}</span>
                  </span>
                  <span className="text-[11px] font-black text-amber-200 shrink-0 tabular-nums">
                    {opt.percent}% ({fmtNum ? fmtNum(opt.count) : opt.count})
                  </span>
                </div>
              </motion.button>
            );
          })}
        </div>

        <div className="flex items-center justify-between text-[10px] text-indigo-200/80 font-semibold">
          <span>
            {fmtNum ? fmtNum(results?.totalVotes || 0) : results?.totalVotes || 0}{' '}
            {isMarathi ? 'एकूण मते' : 'total votes'}
          </span>
          <span>
            {myVote
              ? isMarathi
                ? 'मत दिले आहे — पर्याय दाबून बदलू शकता'
                : 'Voted — tap another option to change'
              : isMarathi
              ? 'मत देण्यासाठी पर्याय निवडा'
              : 'Tap an option to vote'}
          </span>
        </div>
      </motion.div>
    </AnimatePresence>
  );
}
