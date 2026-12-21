// src/components/dashboard/DashboardUniformCard.jsx
import React from 'react';
import { motion } from 'framer-motion';

export default function DashboardUniformCard({ item, fmtNum, onSelect }) {
  const Icon = item.icon;
  const formatCount = (val) => (fmtNum ? fmtNum(val) : String(val));

  return (
    <motion.button
      type="button"
      whileHover={{ y: -2 }}
      whileTap={{ scale: 0.98 }}
      onClick={(e) => {
        e.preventDefault();
        e.stopPropagation();
        onSelect?.(item);
      }}
      className={`group relative w-full h-[64px] sm:h-[72px] rounded-2xl border bg-gradient-to-br ${item.surface} ${item.border} px-2 sm:px-3 py-1.5 sm:py-2 shadow-2xs hover:shadow-md transition-all flex items-center gap-1.5 sm:gap-2.5 text-left cursor-pointer overflow-hidden`}
    >
      {item.badgeCount > 0 && (
        <span className="absolute top-1 right-1 sm:top-1.5 sm:right-1.5 min-w-[16px] sm:min-w-[18px] h-[16px] sm:h-[18px] px-1 rounded-full bg-rose-600 text-white text-[9px] sm:text-[10px] font-black tabular-nums flex items-center justify-center shadow-2xs">
          {formatCount(item.badgeCount)}
        </span>
      )}
      {!item.badgeCount && item.tag && (
        <span className="hidden sm:inline-flex absolute top-1.5 right-1.5 px-1.5 py-0.2 rounded-full bg-white/80 text-slate-600 text-[9px] font-extrabold border border-slate-200/70">
          {item.tag}
        </span>
      )}

      <div
        className={`w-7 h-7 sm:w-9 sm:h-9 rounded-lg sm:rounded-xl flex items-center justify-center shrink-0 ${item.iconBg} group-hover:scale-105 transition-transform`}
      >
        <Icon className="w-3.5 h-3.5 sm:w-5 sm:h-5" />
      </div>

      <div className="min-w-0 flex-1 pr-2 sm:pr-3">
        <div className="text-[10px] sm:text-xs font-extrabold text-slate-900 leading-tight truncate">
          {item.label}
        </div>
        {item.sub && (
          <div className="text-[9px] sm:text-[10px] font-semibold text-slate-500 leading-tight truncate mt-0.5">
            {item.sub}
          </div>
        )}
      </div>
    </motion.button>
  );
}
