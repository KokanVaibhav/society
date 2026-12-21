// src/components/profile/ProfileSecurityTab.jsx
import React, { useState } from 'react';
import { Eye, EyeOff, Fingerprint, KeyRound, Lock } from 'lucide-react';
import { isBiometricSupported } from '../../hooks/useAppLock';

const GRACE_OPTIONS = [
  { value: 0, en: 'Immediate (0 min)', mr: 'लगेच (० मि.)' },
  { value: 2, en: '2 minutes', mr: '२ मिनिटे' },
  { value: 5, en: '5 minutes', mr: '५ मिनिटे' },
  { value: 10, en: '10 minutes', mr: '१० मिनिटे' },
];

export default function ProfileSecurityTab({
  isMarathi = false,
  newPassword,
  confirmPassword,
  revealPass,
  updatingPass,
  onChangeNewPassword,
  onChangeConfirmPassword,
  onToggleRevealPass,
  onUpdatePassword,
  hasPin,
  lockEnabled,
  hasBiometric,
  graceMinutes = 5,
  enrollingBio = false,
  onSetPin,
  onToggleLockEnabled,
  onChangeGraceMinutes,
  onEnrollBiometric,
  onClearPin,
}) {
  const [pinDraft, setPinDraft] = useState('');

  const handlePinSubmit = async () => {
    const ok = await onSetPin?.(pinDraft);
    if (ok) setPinDraft('');
  };

  return (
    <div className="space-y-3 max-w-md">
      {/* Password Form */}
      <form
        onSubmit={onUpdatePassword}
        className="bg-white rounded-2xl border border-slate-200 p-4 space-y-2.5 text-xs"
      >
        <div className="flex items-center gap-1.5 font-extrabold text-sm text-slate-900">
          <KeyRound className="w-4 h-4 text-rose-600" />
          <span>{isMarathi ? 'नवीन पासवर्ड सेट करा' : 'Set New Password'}</span>
        </div>

        <div className="relative">
          <input
            type={revealPass ? 'text' : 'password'}
            value={newPassword}
            onChange={(e) => onChangeNewPassword?.(e.target.value)}
            placeholder={isMarathi ? 'नवीन पासवर्ड' : 'New password'}
            className="w-full px-3 py-2 pr-9 rounded-xl border border-slate-200 bg-slate-50/70 focus:outline-none focus:ring-2 focus:ring-indigo-500"
          />
          <button
            type="button"
            onClick={onToggleRevealPass}
            className="absolute right-2.5 top-2.5 text-slate-500 cursor-pointer"
          >
            {revealPass ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
          </button>
        </div>

        <input
          type={revealPass ? 'text' : 'password'}
          value={confirmPassword}
          onChange={(e) => onChangeConfirmPassword?.(e.target.value)}
          placeholder={isMarathi ? 'पासवर्डची पुष्टी करा' : 'Confirm password'}
          className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-slate-50/70 focus:outline-none focus:ring-2 focus:ring-indigo-500"
        />

        <button
          type="submit"
          disabled={updatingPass}
          className="w-full py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 disabled:opacity-60 text-white font-extrabold cursor-pointer"
        >
          {updatingPass
            ? isMarathi
              ? 'अपडेट होत आहे...'
              : 'Updating...'
            : isMarathi
            ? 'अपडेट करा'
            : 'Update Password'}
        </button>
      </form>

      {/* App Lock (4-Digit PIN, Grace Timer & Biometric) */}
      <div className="bg-white rounded-2xl border border-slate-200 p-4 space-y-3 text-xs">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 font-extrabold text-sm text-slate-900">
            <Lock className="w-4 h-4 text-indigo-600" />
            <span>{isMarathi ? 'ॲप लॉक (४-अंकी PIN)' : 'App Lock (4-Digit PIN)'}</span>
          </div>

          {hasPin && (
            <button
              type="button"
              onClick={onToggleLockEnabled}
              className={`px-3 py-1 rounded-xl font-bold cursor-pointer ${
                lockEnabled
                  ? 'bg-emerald-100 text-emerald-800'
                  : 'bg-slate-100 text-slate-700'
              }`}
            >
              {lockEnabled ? (isMarathi ? 'चालू' : 'Enabled') : isMarathi ? 'बंद' : 'Disabled'}
            </button>
          )}
        </div>

        <div className="flex gap-2">
          <input
            type="password"
            inputMode="numeric"
            maxLength={4}
            value={pinDraft}
            onChange={(e) => setPinDraft(e.target.value.replace(/\D/g, '').slice(0, 4))}
            placeholder={isMarathi ? 'नवीन ४-अंकी PIN' : 'New 4-digit PIN'}
            className="flex-1 px-3 py-2 rounded-xl border border-slate-200 bg-slate-50/70 font-mono tracking-widest focus:outline-none focus:ring-2 focus:ring-indigo-500"
          />
          <button
            type="button"
            onClick={handlePinSubmit}
            className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-extrabold cursor-pointer shrink-0"
          >
            {isMarathi ? 'सेव्ह' : 'Set PIN'}
          </button>
        </div>

        {hasPin && (
          <div className="flex items-center justify-between gap-2 pt-0.5">
            <span className="text-[11px] font-bold text-slate-600">
              {isMarathi ? 'ऑटो-लॉक वेळ (Grace):' : 'Auto-lock grace:'}
            </span>
            <select
              value={graceMinutes}
              onChange={(e) => onChangeGraceMinutes?.(Number(e.target.value))}
              className="px-2.5 py-1 rounded-xl border border-slate-200 bg-slate-50 font-bold text-slate-800 cursor-pointer"
            >
              {GRACE_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {isMarathi ? opt.mr : opt.en}
                </option>
              ))}
            </select>
          </div>
        )}

        {hasPin && isBiometricSupported() && (
          <button
            type="button"
            disabled={enrollingBio}
            onClick={onEnrollBiometric}
            className="w-full inline-flex items-center justify-center gap-2 py-2 rounded-xl bg-emerald-50 hover:bg-emerald-100 text-emerald-800 font-bold cursor-pointer disabled:opacity-60"
          >
            <Fingerprint className="w-4 h-4" />
            <span>
              {enrollingBio
                ? isMarathi
                  ? 'जोडत आहे...'
                  : 'Enrolling...'
                : hasBiometric
                ? isMarathi
                  ? 'फिंगरप्रिंट अपडेट करा'
                  : 'Update Fingerprint'
                : isMarathi
                ? 'फिंगरप्रिंट / बायोमेट्रिक सुरू करा'
                : 'Enable Fingerprint / Biometric'}
            </span>
          </button>
        )}

        {hasPin && (
          <button
            type="button"
            onClick={onClearPin}
            className="text-[11px] font-bold text-rose-600 hover:underline cursor-pointer"
          >
            {isMarathi ? 'PIN काढून टाका' : 'Remove PIN'}
          </button>
        )}
      </div>
    </div>
  );
}
