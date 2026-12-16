// src/components/dashboard/VehicleSearchModal.jsx
import React, { useEffect, useMemo, useState } from 'react';
import { Car, MessageCircle, PhoneCall, Search, X } from 'lucide-react';
import { useLanguage } from '../../context/LanguageContext';
import { toMarathiDigits } from '../../utils/formatters';

function normalizeVehicle(str) {
  return String(str || '').replace(/[^a-zA-Z0-9]/g, '').toUpperCase();
}

function sanitizeWhatsAppPhone(rawPhone) {
  const digits = String(rawPhone || '').replace(/\D/g, '');
  if (!digits) return '';
  if (digits.length === 10) return `91${digits}`;
  return digits;
}

export default function VehicleSearchModal({
  open,
  onClose,
  records = [],
  loading = false,
}) {
  const { isMarathi, t } = useLanguage();
  const [vehicleQuery, setVehicleQuery] = useState('');

  useEffect(() => {
    if (open) setVehicleQuery('');
  }, [open]);

  const vehicleMatches = useMemo(() => {
    const qNorm = normalizeVehicle(vehicleQuery);
    const allWithVehicles = records.filter((r) => r.twoWheeler || r.fourWheeler);
    if (!qNorm) return allWithVehicles;

    return allWithVehicles.filter((r) => {
      const twoNorm = normalizeVehicle(r.twoWheeler);
      const fourNorm = normalizeVehicle(r.fourWheeler);
      return twoNorm.includes(qNorm) || fourNorm.includes(qNorm);
    });
  }, [records, vehicleQuery]);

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
            <Car className="w-4 h-4 text-violet-600" />
            <span className="text-sm font-extrabold text-slate-900">
              {isMarathi
                ? 'वाहन शोध (गाडी नंबर टाका)'
                : 'Vehicle Search (Enter Plate / Digits)'}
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
            autoFocus
            value={vehicleQuery}
            onChange={(e) => setVehicleQuery(e.target.value.toUpperCase())}
            placeholder={
              isMarathi ? 'उदा. MH01 किंवा 5654 टाका...' : 'e.g. MH01 or 5654...'
            }
            className="w-full pl-9 pr-3 py-2.5 rounded-xl border border-violet-200 bg-violet-50/40 font-bold uppercase focus:outline-none focus:ring-2 focus:ring-violet-500"
          />
        </div>

        <div className="space-y-2 max-h-80 overflow-y-auto">
          {loading ? (
            <div className="py-6 text-center text-slate-500">
              {isMarathi ? 'माहिती लोड होत आहे...' : 'Loading vehicles...'}
            </div>
          ) : vehicleMatches.length === 0 ? (
            <div className="py-6 text-center text-slate-500">
              {isMarathi ? 'या नंबरची गाडी सापडली नाही.' : 'No matching vehicle found.'}
            </div>
          ) : (
            vehicleMatches.map((v) => {
              const flatText = v.flatNo
                ? isMarathi
                  ? toMarathiDigits(v.flatNo)
                  : v.flatNo
                : '-';
              const vehiclesStr = [v.twoWheeler, v.fourWheeler]
                .filter(Boolean)
                .join(' / ');
              const waMsg = isMarathi
                ? `नमस्कार ${v.name}, ${t('appName')} सोसायटीमधून तुमच्या गाडी (${vehiclesStr}) संदर्भात संपर्क करत आहे.`
                : `Hello ${v.name}, reaching out from ${t('appName')} regarding your vehicle (${vehiclesStr}).`;

              return (
                <div
                  key={v.key}
                  className="flex items-center justify-between gap-2 p-2.5 rounded-2xl bg-slate-50 border border-slate-200/70"
                >
                  <div className="min-w-0 space-y-1">
                    <div className="font-extrabold text-slate-900 truncate">
                      {v.name}{' '}
                      <span className="text-slate-400 font-semibold">
                        #{flatText} • {v.relation}
                      </span>
                    </div>
                    <div className="flex flex-wrap gap-1.5 text-[11px] font-extrabold">
                      {v.twoWheeler && (
                        <span className="px-2 py-0.5 rounded-md bg-indigo-100 text-indigo-800">
                          🚲 {v.twoWheeler}
                        </span>
                      )}
                      {v.fourWheeler && (
                        <span className="px-2 py-0.5 rounded-md bg-violet-100 text-violet-800">
                          🚗 {v.fourWheeler}
                        </span>
                      )}
                    </div>
                  </div>

                  {v.mobile && (
                    <div className="flex items-center gap-1.5 shrink-0">
                      <a
                        href={`tel:${v.mobile}`}
                        className="p-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white"
                        title={isMarathi ? 'कॉल करा' : 'Call'}
                      >
                        <PhoneCall className="w-3.5 h-3.5" />
                      </a>
                      <button
                        type="button"
                        onClick={() => openWhatsApp(v.mobile, waMsg)}
                        className="p-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white cursor-pointer"
                        title={isMarathi ? 'WhatsApp मेसेज' : 'WhatsApp Message'}
                      >
                        <MessageCircle className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
}
