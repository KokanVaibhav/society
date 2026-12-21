// src/components/dues/PendingDuesFlatSection.jsx
import React from 'react';
import { BellRing, Mail, MessageCircle } from 'lucide-react';
import { useLanguage } from '../../context/LanguageContext';
import { toMarathiDigits } from '../../utils/formatters';
import { buildFlatWhatsAppMessage, openWhatsAppWithDues } from '../../utils/pendingDuesHelpers';

function normalizeWhatsAppPhone(rawPhone = '') {
  const digits = String(rawPhone || '').replace(/\D/g, '');
  if (!digits) return '';
  if (digits.length === 10) return `91${digits}`;
  if (digits.startsWith('0') && digits.length === 11) return `91${digits.slice(1)}`;
  return digits;
}

function formatRelativeSent(isoDate, isMarathi, fmtNum) {
  if (!isoDate) {
    return isMarathi ? 'अजून पाठवलेला नाही' : 'Not sent yet';
  }
  const ts = new Date(isoDate).getTime();
  if (!Number.isFinite(ts)) {
    return isMarathi ? 'अजून पाठवलेला नाही' : 'Not sent yet';
  }

  const diffMs = Math.max(0, Date.now() - ts);
  const diffMins = Math.floor(diffMs / (1000 * 60));
  const diffHours = Math.floor(diffMs / (1000 * 60 * 60));
  const diffDays = Math.floor(diffMs / (1000 * 60 * 60 * 24));

  if (diffMins < 1) return isMarathi ? 'आत्ताच' : 'Just now';
  if (diffHours < 1) {
    return isMarathi ? `${fmtNum(diffMins)} मि. पूर्वी` : `${diffMins}m ago`;
  }

  const now = new Date();
  const target = new Date(ts);
  const sameDay =
    now.getFullYear() === target.getFullYear() &&
    now.getMonth() === target.getMonth() &&
    now.getDate() === target.getDate();

  if (sameDay) {
    const timeStr = target.toLocaleTimeString('en-IN', {
      hour: '2-digit',
      minute: '2-digit',
    });
    return isMarathi ? `आज (${fmtNum(timeStr)})` : `Today (${timeStr})`;
  }

  if (diffDays === 1) return isMarathi ? 'काल' : 'Yesterday';
  return isMarathi ? `${fmtNum(diffDays)} दिवसांपूर्वी` : `${diffDays} days ago`;
}

function handleOwnerWhatsAppClick(flatGroup, isMarathi) {
  const rawPhone =
    flatGroup?.mobile ||
    flatGroup?.phone ||
    flatGroup?.ownerPhone ||
    flatGroup?.owner_mobile ||
    '';
  const normalizedPhone = normalizeWhatsAppPhone(rawPhone);

  if (normalizedPhone) {
    const message =
      flatGroup?.whatsappMessage ||
      (typeof buildFlatWhatsAppMessage === 'function'
        ? buildFlatWhatsAppMessage(flatGroup, 'Kokan Vaibhav Society')
        : '');
    const url = message
      ? `https://wa.me/${normalizedPhone}?text=${encodeURIComponent(message)}`
      : `https://wa.me/${normalizedPhone}`;
    window.open(url, '_blank', 'noopener,noreferrer');
    return;
  }

  openWhatsAppWithDues(flatGroup);
}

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
      {flatGroups.map((fg) => {
        const hasPhone = Boolean(
          normalizeWhatsAppPhone(
            fg.mobile || fg.phone || fg.ownerPhone || fg.owner_mobile || ''
          )
        );
        const lastAppLabel = formatRelativeSent(fg.lastAppNotifiedAt, isMarathi, fmtNum);
        const lastEmailLabel = formatRelativeSent(fg.lastEmailSentAt, isMarathi, fmtNum);

        return (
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
                  onClick={() => handleOwnerWhatsAppClick(fg, isMarathi)}
                  title={
                    hasPhone
                      ? isMarathi
                        ? `${fg.mobile} वर थेट WhatsApp उघडा`
                        : `Open WhatsApp for ${fg.mobile}`
                      : isMarathi
                      ? 'नंबर उपलब्ध नाही; सामान्य WhatsApp उघडा'
                      : 'No phone; open generic WhatsApp'
                  }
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

            {/* Last App Notification & Email reminder history */}
            <div className="pt-1.5 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2 text-[10px] text-slate-500">
              <div className="flex flex-wrap items-center gap-2">
                <span className="px-2 py-0.5 rounded-md bg-indigo-50/80 text-indigo-800 font-semibold">
                  {isMarathi ? 'ॲप सूचना:' : 'App Alert:'} {lastAppLabel}
                </span>
                {isSuperadmin && (
                  <span className="px-2 py-0.5 rounded-md bg-slate-100 text-slate-700 font-semibold">
                    {isMarathi ? 'ईमेल:' : 'Email:'} {lastEmailLabel}
                  </span>
                )}
              </div>
            </div>
          </div>
        );
      })}
    </div>
  );
}
