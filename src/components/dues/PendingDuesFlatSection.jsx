// src/components/dues/PendingDuesFlatSection.jsx
import React from 'react';
import { BellRing, Mail, MessageCircle } from 'lucide-react';
import { useLanguage } from '../../context/LanguageContext';
import { toMarathiDigits } from '../../utils/formatters';
import { openWhatsAppWithDues } from '../../utils/pendingDuesHelpers';

export default function PendingDuesFlatSection({
  flatGroups = [],
  onSendAppNotification,
  isSuperadmin = false,
  onSendSuperadminEmail,
}) {
  const { isMarathi } = useLanguage();
  const fmtNum = (v) => (isMarathi ? toMarathiDigits(v) : String(v));

  if (flatGroups.length === 0) {
    return (
      <div className="bg-white rounded-xl border border-slate-200 p-6 text-center text-xs text-slate-400">
        {isMarathi ? 'कोणतीही थकबाकी नोंद आढळली नाही.' : 'No pending dues found.'}
      </div>
    );
  }

  return (
    <div className="space-y-2 text-xs">
      {flatGroups.map((fg) => (
        <div
          key={fg.flatNo}
          className="bg-white rounded-xl border border-slate-200/90 p-3 shadow-2xs space-y-2"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="min-w-0">
              <div className="flex items-center gap-1.5 flex-wrap">
                <span className="px-2 py-0.5 rounded-lg bg-indigo-50 text-indigo-800 font-black">
                  {isMarathi ? 'रूम' : 'Flat'} {fmtNum(fg.flatNo)}
                </span>
                <span className="px-2 py-0.5 rounded-lg bg-slate-100 text-slate-600 text-[10px] font-bold">
                  {fg.floorLabel}
                </span>
                {fg.ownerName && (
                  <span className="font-extrabold text-slate-900 truncate">
                    {fg.ownerName}
                  </span>
                )}
                {fg.mobile && (
                  <span className="text-[11px] font-semibold text-slate-500 tabular-nums">
                    • {fmtNum(fg.mobile)}
                  </span>
                )}
              </div>
            </div>

            <div className="flex items-center gap-1.5 flex-wrap">
              <span className="px-2.5 py-1 rounded-lg bg-rose-50 text-rose-700 font-black tabular-nums">
                ₹{fmtNum(fg.totalPending.toLocaleString('en-IN'))}
              </span>

              <button
                type="button"
                onClick={() => openWhatsAppWithDues(fg)}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-extrabold cursor-pointer"
              >
                <MessageCircle className="w-3.5 h-3.5" />
                <span>WhatsApp</span>
              </button>

              <button
                type="button"
                onClick={() => onSendAppNotification?.(fg)}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-[11px] font-extrabold cursor-pointer"
              >
                <BellRing className="w-3.5 h-3.5" />
                <span>{isMarathi ? 'सूचना' : 'Notify'}</span>
              </button>

              {/* Superadmin-only manual email trigger (kept ready, never auto-sent) */}
              {isSuperadmin && typeof onSendSuperadminEmail === 'function' && (
                <button
                  type="button"
                  onClick={() => onSendSuperadminEmail(fg)}
                  title={isMarathi ? 'Superadmin ईमेल' : 'Superadmin Email'}
                  className="inline-flex items-center gap-1 px-2 py-1 rounded-lg border border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-700 text-[11px] font-bold cursor-pointer"
                >
                  <Mail className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">Email</span>
                </button>
              )}
            </div>
          </div>

          <div className="divide-y divide-slate-100 border-t border-slate-100 pt-1">
            {fg.items.map((it, i) => (
              <div
                key={it.id || `${fg.flatNo}-${i}`}
                className="py-1 flex items-center justify-between gap-2 text-[11px]"
              >
                <div className="min-w-0 flex items-center gap-1.5">
                  <span className="font-bold text-slate-800 truncate">{it.title}</span>
                  <span className="px-1.5 py-0.5 rounded bg-amber-50 text-amber-800 text-[10px] font-bold">
                    {it.status}
                  </span>
                </div>
                <span className="font-extrabold text-slate-900 tabular-nums shrink-0">
                  ₹{fmtNum(it.amount.toLocaleString('en-IN'))}
                </span>
              </div>
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}
