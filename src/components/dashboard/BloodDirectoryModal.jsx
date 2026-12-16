// src/components/dashboard/BloodDirectoryModal.jsx
import React, { useMemo, useState } from 'react';
import { Droplets, MessageCircle, PhoneCall, Search, X } from 'lucide-react';
import { useLanguage } from '../../context/LanguageContext';
import { toMarathiDigits } from '../../utils/formatters';

const BLOOD_FILTERS = ['ALL', 'O+', 'A+', 'B+', 'AB+', 'O-', 'A-', 'B-', 'AB-'];

function sanitizeWhatsAppPhone(rawPhone) {
  const digits = String(rawPhone || '').replace(/\D/g, '');
  if (!digits) return '';
  if (digits.length === 10) return `91${digits}`;
  return digits;
}

export default function BloodDirectoryModal({
  open,
  onClose,
  records = [],
  loading = false,
}) {
  const { isMarathi, t } = useLanguage();
  const [bloodFilter, setBloodFilter] = useState('ALL');
  const [bloodSearch, setBloodSearch] = useState('');

  const filteredList = useMemo(() => {
    const q = bloodSearch.trim().toLowerCase();
    return records.filter((rec) => {
      if (!rec.bloodGroup && !rec.mobile) return false;
      const matchesBg = bloodFilter === 'ALL' || rec.bloodGroup === bloodFilter;
      const matchesText =
        !q ||
        rec.name.toLowerCase().includes(q) ||
        String(rec.flatNo).toLowerCase().includes(q) ||
        rec.bloodGroup.toLowerCase().includes(q);
      return matchesBg && matchesText;
    });
  }, [records, bloodFilter, bloodSearch]);

  if (!open) return null;

  const openWhatsApp = (mobile, messageText) => {
    const phone = sanitizeWhatsAppPhone(mobile);
    if (!phone) return;
    const url = `https://wa.me/${phone}?text=${encodeURIComponent(messageText)}`;
    window.open(url, '_blank', 'noopener,noreferrer');
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/50 flex items-center justify-center p-4">
      <div className="w-full max-w-lg rounded-3xl bg-white border border-slate-200 p-4 sm:p-5 shadow-2xl space-y-3 text-xs">
        <div className="flex items-center justify-between border-b border-slate-100 pb-2.5">
          <div className="flex items-center gap-2">
            <Droplets className="w-4 h-4 text-rose-600" />
            <span className="text-sm font-extrabold text-slate-900">
              {isMarathi ? 'रक्तगट, कॉल व WhatsApp' : 'Blood Group, Call & WhatsApp'}
            </span>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1 rounded-full bg-slate-100 text-slate-600 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="relative">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
          <input
            type="text"
            value={bloodSearch}
            onChange={(e) => setBloodSearch(e.target.value)}
            placeholder={
              isMarathi ? 'नाव किंवा रूम नंबर शोधा...' : 'Search name or flat no...'
            }
            className="w-full pl-9 pr-3 py-2 rounded-xl border border-slate-200 bg-slate-50/70 focus:outline-none focus:ring-2 focus:ring-indigo-500"
          />
        </div>

        <div className="flex gap-1.5 overflow-x-auto pb-1">
          {BLOOD_FILTERS.map((bg) => (
            <button
              key={bg}
              type="button"
              onClick={() => setBloodFilter(bg)}
              className={`px-2.5 py-1 rounded-lg font-extrabold whitespace-nowrap cursor-pointer ${
                bloodFilter === bg
                  ? 'bg-rose-600 text-white'
                  : 'bg-slate-100 text-slate-700 hover:bg-rose-50'
              }`}
            >
              {bg === 'ALL' ? (isMarathi ? 'सर्व' : 'All') : bg}
            </button>
          ))}
        </div>

        <div className="space-y-2 max-h-80 overflow-y-auto">
          {loading ? (
            <div className="py-6 text-center text-slate-500">
              {isMarathi ? 'यादी लोड होत आहे...' : 'Loading directory...'}
            </div>
          ) : filteredList.length === 0 ? (
            <div className="py-6 text-center text-slate-500">
              {isMarathi ? 'कोणतीही नोंद आढळली नाही.' : 'No matching contacts found.'}
            </div>
          ) : (
            filteredList.map((c) => {
              const flatText = c.flatNo
                ? isMarathi
                  ? toMarathiDigits(c.flatNo)
                  : c.flatNo
                : '-';
              const waMsg = isMarathi
                ? `नमस्कार ${c.name}, ${t('appName')} सोसायटीमधून आपत्कालीन रक्तगट (${c.bloodGroup || '-'}) संदर्भात संपर्क करत आहे.`
                : `Hello ${c.name}, reaching out from ${t('appName')} regarding blood group (${c.bloodGroup || '-'}) requirement.`;

              return (
                <div
                  key={c.key}
                  className="flex items-center justify-between gap-2 p-2.5 rounded-2xl bg-slate-50 border border-slate-200/70"
                >
                  <div className="min-w-0">
                    <div className="font-extrabold text-slate-900 truncate">
                      {c.name}{' '}
                      <span className="text-slate-400 font-semibold">
                        #{flatText} • {c.relation}
                      </span>
                    </div>
                    {c.mobile && (
                      <div className="text-[11px] text-slate-600 tabular-nums">
                        {c.mobile}
                      </div>
                    )}
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    {c.bloodGroup && (
                      <span className="px-2 py-1 rounded-lg bg-rose-100 text-rose-700 text-[11px] font-extrabold">
                        {c.bloodGroup}
                      </span>
                    )}
                    {c.mobile && (
                      <>
                        <a
                          href={`tel:${c.mobile}`}
                          className="p-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white"
                          title={isMarathi ? 'कॉल करा' : 'Call'}
                        >
                          <PhoneCall className="w-3.5 h-3.5" />
                        </a>
                        <button
                          type="button"
                          onClick={() => openWhatsApp(c.mobile, waMsg)}
                          className="p-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white cursor-pointer"
                          title={isMarathi ? 'WhatsApp मेसेज' : 'WhatsApp Message'}
                        >
                          <MessageCircle className="w-3.5 h-3.5" />
                        </button>
                      </>
                    )}
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
}
