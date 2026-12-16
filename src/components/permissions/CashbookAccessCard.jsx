// src/components/permissions/CashbookAccessCard.jsx
import React, { useEffect, useState } from 'react';
import { CalendarClock, Save } from 'lucide-react';
import { supabase } from '../../config/supabaseClient';
import { toMarathiDigits } from '../../utils/formatters';
import { showError, showSuccess } from '../../utils/alert';

const DEFAULT_LOCK = {
  module_key: 'cashbook',
  is_enabled: false,
  allowed_year: new Date().getFullYear(),
  from_date: '',
  to_date: '',
  locked_message_mr: 'रोकड वही पाहण्याचा कालावधी संपला आहे.',
  locked_message_en: 'Cashbook access window has ended.',
};

export default function CashbookAccessCard({ isMarathi, isSuperadmin, actorName }) {
  const [lockRule, setLockRule] = useState(DEFAULT_LOCK);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    let active = true;
    (async () => {
      const { data, error } = await supabase
        .from('module_time_locks')
        .select('*')
        .eq('module_key', 'cashbook')
        .maybeSingle();

      if (!active || error || !data) return;
      setLockRule({
        module_key: 'cashbook',
        is_enabled: Boolean(data.is_enabled),
        allowed_year: data.allowed_year || new Date().getFullYear(),
        from_date: data.from_date ? String(data.from_date).slice(0, 10) : '',
        to_date: data.to_date ? String(data.to_date).slice(0, 10) : '',
        locked_message_mr: data.locked_message_mr || DEFAULT_LOCK.locked_message_mr,
        locked_message_en: data.locked_message_en || DEFAULT_LOCK.locked_message_en,
      });
    })();

    return () => {
      active = false;
    };
  }, []);

  const handleSaveLock = async (e) => {
    e.preventDefault();
    if (!isSuperadmin) {
      showError(
        isMarathi ? 'परवानगी नाही' : 'Permission Denied',
        isMarathi ? 'फक्त Superadmin हे बदलू शकतात.' : 'Only Superadmin can update time locks.'
      );
      return;
    }

    setSaving(true);
    const payload = {
      module_key: 'cashbook',
      is_enabled: Boolean(lockRule.is_enabled),
      allowed_year: Number(lockRule.allowed_year) || new Date().getFullYear(),
      from_date: lockRule.from_date || null,
      to_date: lockRule.to_date || null,
      locked_message_mr: lockRule.locked_message_mr.trim() || DEFAULT_LOCK.locked_message_mr,
      locked_message_en: lockRule.locked_message_en.trim() || DEFAULT_LOCK.locked_message_en,
      updated_at: new Date().toISOString(),
      updated_by: actorName || 'Superadmin',
    };

    const { error } = await supabase
      .from('module_time_locks')
      .upsert(payload, { onConflict: 'module_key' });

    setSaving(false);

    if (error) {
      showError(isMarathi ? 'सेव्ह झाले नाही' : 'Save Failed', error.message);
      return;
    }

    showSuccess(
      isMarathi ? 'Cashbook कालावधी लॉक सेव्ह झाला' : 'Cashbook Access Rule Saved'
    );
  };

  const fmtNum = (val) => (isMarathi ? toMarathiDigits(val) : val);

  return (
    <form
      onSubmit={handleSaveLock}
      className="bg-white rounded-2xl border border-slate-200 p-4 space-y-3 text-xs"
    >
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-2.5">
        <div className="flex items-center gap-2">
          <div className="w-8 h-8 rounded-xl bg-amber-50 text-amber-700 flex items-center justify-center">
            <CalendarClock className="w-4 h-4" />
          </div>
          <div>
            <h2 className="text-sm font-extrabold text-slate-900">
              {isMarathi
                ? 'रोकड वही (Cashbook) वर्ष व कालावधी लॉक'
                : 'Cashbook Year & Date Window'}
            </h2>
            <p className="text-[11px] text-slate-500">
              {isMarathi
                ? 'View-only सभासदांसाठी कोणत्या वर्षाची व कोणत्या तारखेपर्यंत रोकड वही दिसेल ते ठरवा (Superadmin व Edit युझर्सना कायम प्रवेश).'
                : 'Control year & From-To date window for view-only members (Superadmin & Edit users always have access).'}
            </p>
          </div>
        </div>

        <label className="inline-flex items-center gap-2 px-3 py-1.5 rounded-xl bg-slate-50 border border-slate-200 font-extrabold text-slate-800 cursor-pointer">
          <input
            type="checkbox"
            disabled={!isSuperadmin}
            checked={lockRule.is_enabled}
            onChange={(e) =>
              setLockRule((prev) => ({ ...prev, is_enabled: e.target.checked }))
            }
            className="rounded border-slate-300 text-indigo-600"
          />
          <span>
            {lockRule.is_enabled
              ? isMarathi ? 'लॉक नियम सुरू' : 'Lock Active'
              : isMarathi ? 'लॉक नियम बंद' : 'Lock Off'}
          </span>
        </label>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
        <div>
          <label className="block font-bold text-slate-700 mb-1">
            {isMarathi ? 'दाखवायचे वर्ष (Year)' : 'Allowed Year'}
          </label>
          <input
            type="number"
            disabled={!isSuperadmin}
            value={lockRule.allowed_year}
            onChange={(e) =>
              setLockRule((prev) => ({ ...prev, allowed_year: e.target.value }))
            }
            className="w-full px-3 py-1.5 rounded-xl border border-slate-200 bg-slate-50/70 font-bold disabled:opacity-60"
          />
          <span className="text-[10px] text-slate-400">
            {isMarathi ? `सध्या निवडलेले: ${fmtNum(lockRule.allowed_year)}` : `Selected: ${lockRule.allowed_year}`}
          </span>
        </div>

        <div>
          <label className="block font-bold text-slate-700 mb-1">
            {isMarathi ? 'केव्हापासून (From Date)' : 'From Date'}
          </label>
          <input
            type="date"
            disabled={!isSuperadmin}
            value={lockRule.from_date}
            onChange={(e) =>
              setLockRule((prev) => ({ ...prev, from_date: e.target.value }))
            }
            className="w-full px-3 py-1.5 rounded-xl border border-slate-200 bg-slate-50/70 disabled:opacity-60"
          />
        </div>

        <div>
          <label className="block font-bold text-slate-700 mb-1">
            {isMarathi ? 'केव्हापर्यंत (To Date)' : 'To Date'}
          </label>
          <input
            type="date"
            disabled={!isSuperadmin}
            value={lockRule.to_date}
            onChange={(e) =>
              setLockRule((prev) => ({ ...prev, to_date: e.target.value }))
            }
            className="w-full px-3 py-1.5 rounded-xl border border-slate-200 bg-slate-50/70 disabled:opacity-60"
          />
        </div>
      </div>

      {isSuperadmin && (
        <div className="flex justify-end pt-1">
          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-xl bg-amber-600 hover:bg-amber-700 disabled:opacity-60 text-white font-extrabold cursor-pointer"
          >
            <Save className="w-3.5 h-3.5" />
            <span>
              {saving
                ? isMarathi ? 'सेव्ह होत आहे...' : 'Saving...'
                : isMarathi ? 'कालावधी नियम सेव्ह करा' : 'Save Window Rule'}
            </span>
          </button>
        </div>
      )}
    </form>
  );
}
