// src/components/common/AppLockModal.jsx
import React, { useState } from 'react';
import { Fingerprint, Lock, LogOut } from 'lucide-react';

export default function AppLockModal({
  open,
  isMarathi = false,
  userName = '',
  hasBiometric = false,
  onUnlockPin,
  onUnlockBiometric,
  onLogout,
}) {
  const [pin, setPin] = useState('');
  const [errorMsg, setErrorMsg] = useState('');
  const [busy, setBusy] = useState(false);

  if (!open) return null;

  const handleSubmit = async (e) => {
    e.preventDefault();
    setErrorMsg('');
    if (!/^\d{4}$/.test(pin)) {
      setErrorMsg(isMarathi ? 'कृपया ४ अंकी PIN टाका.' : 'Enter a 4-digit PIN.');
      return;
    }
    setBusy(true);
    const ok = await onUnlockPin?.(pin);
    setBusy(false);
    if (!ok) {
      setErrorMsg(isMarathi ? 'PIN चुकीचा आहे.' : 'Incorrect PIN.');
      setPin('');
    }
  };

  const handleBiometric = async () => {
    setErrorMsg('');
    setBusy(true);
    const ok = await onUnlockBiometric?.();
    setBusy(false);
    if (!ok) {
      setErrorMsg(
        isMarathi
          ? 'फिंगरप्रिंट पडताळणी झाली नाही; PIN वापरा.'
          : 'Fingerprint check failed; use your PIN.'
      );
    }
  };

  return (
    <div className="fixed inset-0 z-[100] bg-slate-950/85 backdrop-blur-md flex items-center justify-center p-4">
      <div className="w-full max-w-sm rounded-3xl bg-white border border-slate-200 shadow-2xl p-6 text-center space-y-4">
        <div className="w-14 h-14 rounded-2xl bg-indigo-600 text-white flex items-center justify-center mx-auto shadow-md">
          <Lock className="w-7 h-7" />
        </div>

        <div>
          <h2 className="text-lg font-extrabold text-slate-900">
            {isMarathi ? 'ॲप लॉक केले आहे' : 'App Locked'}
          </h2>
          {userName && <p className="text-xs text-slate-500 mt-0.5">{userName}</p>}
        </div>

        <form onSubmit={handleSubmit} className="space-y-3">
          <input
            type="password"
            inputMode="numeric"
            maxLength={4}
            autoFocus
            value={pin}
            onChange={(e) => setPin(e.target.value.replace(/\D/g, '').slice(0, 4))}
            placeholder="••••"
            className="w-full text-center tracking-[0.6em] text-2xl font-extrabold py-2.5 rounded-2xl border border-slate-300 bg-slate-50 focus:outline-none focus:ring-2 focus:ring-indigo-500"
          />

          {errorMsg && <p className="text-xs font-bold text-rose-600">{errorMsg}</p>}

          <button
            type="submit"
            disabled={busy}
            className="w-full py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 disabled:opacity-60 text-white text-sm font-extrabold cursor-pointer"
          >
            {busy
              ? isMarathi
                ? 'तपासत आहे...'
                : 'Verifying...'
              : isMarathi
              ? 'PIN ने उघडा'
              : 'Unlock with PIN'}
          </button>
        </form>

        {hasBiometric && (
          <button
            type="button"
            disabled={busy}
            onClick={handleBiometric}
            className="w-full inline-flex items-center justify-center gap-2 py-2.5 rounded-xl bg-emerald-50 hover:bg-emerald-100 text-emerald-800 text-xs font-extrabold cursor-pointer"
          >
            <Fingerprint className="w-4 h-4" />
            <span>{isMarathi ? 'फिंगरप्रिंट / बायोमेट्रिक' : 'Use Fingerprint / Biometric'}</span>
          </button>
        )}

        <button
          type="button"
          onClick={onLogout}
          className="inline-flex items-center justify-center gap-1.5 text-xs font-bold text-slate-500 hover:text-rose-600 cursor-pointer"
        >
          <LogOut className="w-3.5 h-3.5" />
          <span>{isMarathi ? 'दुसऱ्या खात्याने लॉगिन करा' : 'Sign in with another account'}</span>
        </button>
      </div>
    </div>
  );
}
