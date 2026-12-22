// src/components/common/FlatSwitcher.jsx
import React, { useState } from 'react';
import { Building2, ChevronDown, Check, Layers } from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import { useAuth } from '../../context/AuthContext';
import { useLanguage } from '../../context/LanguageContext';

export default function FlatSwitcher() {
  const { flats, activeFlat, viewAllFlats, setActiveFlat, setViewAllFlats } = useAuth();
  const { t, isMarathi } = useLanguage();
  const [open, setOpen] = useState(false);

  if (!flats || flats.length === 0) return null;

  // Single flat: compact on mobile ("104"), full label on sm+ ("Flat No. 104")
  if (flats.length === 1) {
    return (
      <div
        title={`${t('flatLabel')} ${flats[0].flat_no}`}
        className="inline-flex items-center gap-1 px-2 sm:px-3 py-1.5 rounded-full bg-blue-50 text-blue-700 border border-blue-200 text-[11px] sm:text-xs font-bold shrink-0"
      >
        <Building2 className="w-3.5 h-3.5 shrink-0" />
        <span className="sm:hidden">{flats[0].flat_no}</span>
        <span className="hidden sm:inline">
          {t('flatLabel')} {flats[0].flat_no}
        </span>
      </div>
    );
  }

  return (
    <div className="relative shrink-0">
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        title={viewAllFlats ? (isMarathi ? 'सर्व फ्लॅट्स' : 'All Flats') : `${t('flatLabel')} ${activeFlat}`}
        className="inline-flex items-center gap-1 px-2 sm:px-3 py-1.5 rounded-full bg-blue-600 text-white hover:bg-blue-700 shadow-sm text-[11px] sm:text-xs font-bold transition cursor-pointer"
      >
        {viewAllFlats ? (
          <Layers className="w-3.5 h-3.5 shrink-0" />
        ) : (
          <Building2 className="w-3.5 h-3.5 shrink-0" />
        )}
        <span className="sm:hidden">
          {viewAllFlats ? (isMarathi ? 'सर्व' : 'All') : activeFlat}
        </span>
        <span className="hidden sm:inline">
          {viewAllFlats
            ? isMarathi
              ? 'सर्व फ्लॅट्स'
              : 'All Flats'
            : `${t('flatLabel')} ${activeFlat}`}
        </span>
        <ChevronDown
          className={`w-3.5 h-3.5 shrink-0 transition-transform ${open ? 'rotate-180' : ''}`}
        />
      </button>

      <AnimatePresence>
        {open && (
          <>
            <div
              className="fixed inset-0 z-30"
              onClick={() => setOpen(false)}
              aria-hidden="true"
            />
            <motion.div
              initial={{ opacity: 0, y: 6, scale: 0.96 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 6, scale: 0.96 }}
              transition={{ duration: 0.16 }}
              className="absolute right-0 mt-2 w-52 rounded-2xl bg-white shadow-xl border border-slate-200 py-1.5 z-40"
            >
              {/* All Flats option (shown only when user has 2+ flats) */}
              <button
                type="button"
                onClick={() => {
                  setViewAllFlats(true);
                  setOpen(false);
                }}
                className={`w-full px-3.5 py-2 text-left text-xs flex items-center justify-between hover:bg-slate-50 transition cursor-pointer border-b border-slate-100 mb-1 ${
                  viewAllFlats ? 'font-bold text-blue-700 bg-blue-50/60' : 'text-slate-700'
                }`}
              >
                <div className="flex items-center gap-2">
                  <Layers className="w-3.5 h-3.5 text-blue-600" />
                  <div>
                    <div>{isMarathi ? 'सर्व फ्लॅट्स' : 'All Flats'}</div>
                    <div className="text-[10px] text-slate-400">
                      {flats.map((f) => f.flat_no).join(', ')}
                    </div>
                  </div>
                </div>
                {viewAllFlats && <Check className="w-4 h-4 text-blue-600" />}
              </button>

              {flats.map((item) => {
                const isSelected = !viewAllFlats && item.flat_no === activeFlat;
                return (
                  <button
                    key={item.flat_no}
                    type="button"
                    onClick={() => {
                      setActiveFlat(item.flat_no);
                      setOpen(false);
                    }}
                    className={`w-full px-3.5 py-2 text-left text-xs flex items-center justify-between hover:bg-slate-50 transition cursor-pointer ${
                      isSelected ? 'font-bold text-blue-700 bg-blue-50/60' : 'text-slate-700'
                    }`}
                  >
                    <div>
                      <div>
                        {t('flatLabel')} {item.flat_no}
                      </div>
                      <div className="text-[10px] text-slate-400">{item.flat_role}</div>
                    </div>
                    {isSelected && <Check className="w-4 h-4 text-blue-600" />}
                  </button>
                );
              })}
            </motion.div>
          </>
        )}
      </AnimatePresence>
    </div>
  );
}
