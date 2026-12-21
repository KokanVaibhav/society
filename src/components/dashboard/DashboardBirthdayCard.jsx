// src/components/dashboard/DashboardBirthdayCard.jsx
import React, { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Cake, Check, Copy, Sparkles } from 'lucide-react';

export default function DashboardBirthdayCard({
  birthdays = [],
  isMarathi = false,
  fmtNum,
}) {
  const [copiedId, setCopiedId] = useState('');

  if (!Array.isArray(birthdays) || birthdays.length === 0) return null;

  const handleWish = async (person) => {
    const flatText = person.flatNo
      ? isMarathi
        ? ` (रूम ${fmtNum ? fmtNum(person.flatNo) : person.flatNo})`
        : ` (Flat ${person.flatNo})`
      : '';

    const message = isMarathi
      ? `🎂 वाढदिवसाच्या हार्दिक शुभेच्छा ${person.name}${flatText}! उत्तम आरोग्य आणि सुख-समृद्धी लाभो. — कोकण वैभव सोसायटी`
      : `🎂 Happy Birthday ${person.name}${flatText}! Wishing you joy and good health. — Kokan Vaibhav Society`;

    try {
      if (navigator?.clipboard?.writeText) {
        await navigator.clipboard.writeText(message);
        setCopiedId(person.id);
        window.setTimeout(() => setCopiedId(''), 1800);
      }
    } catch {
      // ignore clipboard restrictions
    }
  };

  return (
    <AnimatePresence>
      <motion.div
        initial={{ opacity: 0, y: 8, scale: 0.98 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        exit={{ opacity: 0, y: -6 }}
        transition={{ duration: 0.25 }}
        className="relative rounded-2xl sm:rounded-3xl bg-gradient-to-br from-rose-950 via-pink-900 to-amber-900 text-white p-3.5 sm:p-4 shadow-md border border-pink-300/25 overflow-hidden space-y-2.5"
      >
        <div className="flex items-center justify-between gap-2">
          <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-amber-300/20 border border-amber-200/35 text-amber-200 text-[10px] font-extrabold">
            <Cake className="w-3 h-3" />
            <span>
              {isMarathi ? 'आजचे वाढदिवस • खास शुभेच्छा' : 'BIRTHDAY SPOTLIGHT'}
            </span>
            <Sparkles className="w-3 h-3 text-amber-300" />
          </div>

          <span className="text-[10px] font-bold text-pink-200/90 tabular-nums">
            {fmtNum ? fmtNum(birthdays.length) : birthdays.length}{' '}
            {isMarathi ? 'जण' : 'today'}
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
          {birthdays.map((person) => {
            const isCopied = copiedId === person.id;

            return (
              <motion.div
                key={person.id}
                whileHover={{ y: -1 }}
                className="flex items-center justify-between gap-2 rounded-xl border border-white/15 bg-white/10 backdrop-blur-xs px-3 py-2"
              >
                <div className="min-w-0">
                  <div className="text-xs font-black text-white truncate">
                    {person.name}
                  </div>
                  <div className="text-[10px] text-pink-100/85 font-semibold truncate">
                    {person.tag}
                    {person.flatNo
                      ? ` • ${isMarathi ? 'रूम' : 'Flat'} ${
                          fmtNum ? fmtNum(person.flatNo) : person.flatNo
                        }`
                      : ''}
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => handleWish(person)}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-amber-400/25 hover:bg-amber-400/35 text-amber-100 text-[10px] font-extrabold shrink-0 cursor-pointer transition"
                  title={isMarathi ? 'शुभेच्छा कॉपी करा' : 'Copy wish'}
                >
                  {isCopied ? (
                    <>
                      <Check className="w-3 h-3 text-emerald-300" />
                      <span>{isMarathi ? 'कॉपी' : 'Copied'}</span>
                    </>
                  ) : (
                    <>
                      <Copy className="w-3 h-3" />
                      <span>🎂 {isMarathi ? 'शुभेच्छा' : 'Wish'}</span>
                    </>
                  )}
                </button>
              </motion.div>
            );
          })}
        </div>
      </motion.div>
    </AnimatePresence>
  );
}
