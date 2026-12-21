// src/components/dues/PendingDuesFloorSection.jsx
import React, { useState } from 'react';
import { ChevronDown, ChevronUp, MessageCircle } from 'lucide-react';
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
      typeof buildFlatWhatsAppMessage === 'function'
        ? buildFlatWhatsAppMessage(flatGroup, isMarathi)
        : '';
    const url = message
      ? `https://wa.me/${normalizedPhone}?text=${encodeURIComponent(message)}`
      : `https://wa.me/${normalizedPhone}`;
    window.open(url, '_blank', 'noopener,noreferrer');
    return;
  }

  openWhatsAppWithDues(flatGroup);
}

export default function PendingDuesFloorSection({ floorGroups = [] }) {
  const { isMarathi } = useLanguage();
  const fmtNum = (v) => (isMarathi ? toMarathiDigits(v) : String(v));
  const [expandedFloor, setExpandedFloor] = useState(
    floorGroups[0]?.floorLabel || null
  );

  if (floorGroups.length === 0) {
    return (
      <div className="bg-white rounded-xl border border-slate-200 p-6 text-center text-xs text-slate-400">
        {isMarathi ? 'मजल्यानुसार थकबाकी उपलब्ध नाही.' : 'No floor-wise pending dues.'}
      </div>
    );
  }

  return (
    <div className="space-y-2 text-xs">
      {floorGroups.map((fl) => {
        const isOpen = expandedFloor === fl.floorLabel;
        return (
          <div
            key={fl.floorLabel}
            className="bg-white rounded-xl border border-slate-200/90 overflow-hidden shadow-2xs"
          >
            <button
              type="button"
              onClick={() =>
                setExpandedFloor((prev) => (prev === fl.floorLabel ? null : fl.floorLabel))
              }
              className="w-full px-3.5 py-2.5 flex items-center justify-between gap-2 text-left hover:bg-slate-50 cursor-pointer"
            >
              <div className="flex items-center gap-2 min-w-0">
                <span className="font-black text-slate-900">{fl.floorLabel}</span>
                <span className="px-2 py-0.5 rounded-full bg-indigo-50 text-indigo-700 text-[10px] font-extrabold tabular-nums">
                  {fmtNum(fl.flatCount)} {isMarathi ? 'रूम' : 'Flats'}
                </span>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <span className="font-black text-rose-700 tabular-nums">
                  ₹{fmtNum(fl.totalPending.toLocaleString('en-IN'))}
                </span>
                {isOpen ? (
                  <ChevronUp className="w-4 h-4 text-slate-400" />
                ) : (
                  <ChevronDown className="w-4 h-4 text-slate-400" />
                )}
              </div>
            </button>

            {isOpen && (
              <div className="px-3.5 pb-3 pt-1 border-t border-slate-100 space-y-1.5">
                {fl.flats.map((fg) => {
                  const rawPhone =
                    fg.mobile || fg.phone || fg.ownerPhone || fg.owner_mobile || '';
                  const hasPhone = Boolean(normalizeWhatsAppPhone(rawPhone));

                  return (
                    <div
                      key={fg.flatNo}
                      className="flex items-center justify-between gap-2 py-1 px-2 rounded-lg bg-slate-50"
                    >
                      <div className="min-w-0">
                        <span className="font-extrabold text-slate-900">
                          {isMarathi ? 'रूम' : 'Flat'} {fmtNum(fg.flatNo)}
                        </span>
                        {fg.ownerName && (
                          <span className="text-slate-600 ml-1.5 truncate">
                            • {fg.ownerName}
                          </span>
                        )}
                        {rawPhone && (
                          <span className="text-slate-500 ml-1.5 tabular-nums text-[11px]">
                            ({fmtNum(rawPhone)})
                          </span>
                        )}
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        <span className="font-black text-slate-900 tabular-nums">
                          ₹{fmtNum(fg.totalPending.toLocaleString('en-IN'))}
                        </span>
                        <button
                          type="button"
                          onClick={() => handleOwnerWhatsAppClick(fg, isMarathi)}
                          className="p-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white cursor-pointer"
                          title={
                            hasPhone
                              ? isMarathi
                                ? `${rawPhone} वर थेट WhatsApp उघडा`
                                : `Open WhatsApp for ${rawPhone}`
                              : isMarathi
                              ? 'नंबर उपलब्ध नाही; सामान्य WhatsApp उघडा'
                              : 'No phone; open generic WhatsApp'
                          }
                        >
                          <MessageCircle className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}
