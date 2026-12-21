// src/hooks/useAppLock.js
import { useCallback, useEffect, useState } from 'react';

const PIN_STORAGE_PREFIX = 'kv_app_lock_pin_hash_';
const ENABLED_STORAGE_PREFIX = 'kv_app_lock_enabled_';
const BIO_STORAGE_PREFIX = 'kv_app_lock_bio_cred_';
const UNLOCKED_SESSION_PREFIX = 'kv_app_lock_unlocked_';
const LAST_ACTIVE_PREFIX = 'kv_app_lock_last_active_';
const GRACE_MINUTES_PREFIX = 'kv_app_lock_grace_mins_';

const DEFAULT_GRACE_MINUTES = 5;

async function hashPin(pin, salt = '') {
  const input = `${salt}:${String(pin).trim()}`;
  if (typeof window !== 'undefined' && window.crypto?.subtle) {
    const enc = new TextEncoder().encode(input);
    const buf = await window.crypto.subtle.digest('SHA-256', enc);
    return Array.from(new Uint8Array(buf))
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('');
  }
  return btoa(input);
}

export function isBiometricSupported() {
  return (
    typeof window !== 'undefined' &&
    typeof window.PublicKeyCredential !== 'undefined' &&
    typeof navigator?.credentials?.create === 'function'
  );
}

export function useAppLock(userId, defaultGraceMinutes = DEFAULT_GRACE_MINUTES) {
  const scopedId = userId || 'guest';
  const pinKey = `${PIN_STORAGE_PREFIX}${scopedId}`;
  const enabledKey = `${ENABLED_STORAGE_PREFIX}${scopedId}`;
  const bioKey = `${BIO_STORAGE_PREFIX}${scopedId}`;
  const unlockedKey = `${UNLOCKED_SESSION_PREFIX}${scopedId}`;
  const lastActiveKey = `${LAST_ACTIVE_PREFIX}${scopedId}`;
  const graceKey = `${GRACE_MINUTES_PREFIX}${scopedId}`;

  const [hasPin, setHasPin] = useState(false);
  const [isEnabled, setIsEnabled] = useState(false);
  const [hasBiometric, setHasBiometric] = useState(false);
  const [isLocked, setIsLocked] = useState(false);
  const [graceMinutes, setGraceMinutesState] = useState(defaultGraceMinutes);

  const readGraceMinutes = useCallback(() => {
    try {
      const raw = Number(localStorage.getItem(graceKey));
      if (Number.isFinite(raw) && raw >= 0) return raw;
    } catch {
      // ignore
    }
    return defaultGraceMinutes;
  }, [graceKey, defaultGraceMinutes]);

  const touchActivity = useCallback(() => {
    if (!userId) return;
    try {
      localStorage.setItem(lastActiveKey, String(Date.now()));
    } catch {
      // ignore
    }
  }, [userId, lastActiveKey]);

  const syncState = useCallback(() => {
    if (!userId) {
      setHasPin(false);
      setIsEnabled(false);
      setHasBiometric(false);
      setIsLocked(false);
      return;
    }

    try {
      const savedHash = localStorage.getItem(pinKey) || '';
      const enabled = localStorage.getItem(enabledKey) === 'true' && Boolean(savedHash);
      const bioCred = localStorage.getItem(bioKey) || '';
      const unlockedThisSession = sessionStorage.getItem(unlockedKey) === '1';
      const mins = readGraceMinutes();
      const lastActive = Number(localStorage.getItem(lastActiveKey) || 0);
      const expired =
        mins === 0 ? !unlockedThisSession : !lastActive || Date.now() - lastActive > mins * 60 * 1000;

      setGraceMinutesState(mins);
      setHasPin(Boolean(savedHash));
      setIsEnabled(enabled);
      setHasBiometric(Boolean(bioCred));
      setIsLocked(enabled && (!unlockedThisSession || expired));
    } catch {
      setHasPin(false);
      setIsEnabled(false);
      setHasBiometric(false);
      setIsLocked(false);
    }
  }, [userId, pinKey, enabledKey, bioKey, unlockedKey, lastActiveKey, readGraceMinutes]);

  useEffect(() => {
    syncState();
  }, [syncState]);

  // Track user activity & enforce grace/idle timeout
  useEffect(() => {
    if (!userId || !isEnabled) return;

    touchActivity();

    const events = ['pointerdown', 'keydown', 'touchstart', 'scroll'];
    const onActivity = () => touchActivity();
    events.forEach((ev) => window.addEventListener(ev, onActivity, { passive: true }));

    const handleVisibility = () => {
      if (document.visibilityState === 'hidden') {
        touchActivity();
        return;
      }

      const mins = readGraceMinutes();
      const lastActive = Number(localStorage.getItem(lastActiveKey) || 0);
      if (mins === 0 || !lastActive || Date.now() - lastActive > mins * 60 * 1000) {
        try {
          sessionStorage.removeItem(unlockedKey);
        } catch {
          // ignore
        }
        setIsLocked(true);
      } else {
        touchActivity();
      }
    };

    document.addEventListener('visibilitychange', handleVisibility);

    const intervalId = window.setInterval(() => {
      const mins = readGraceMinutes();
      if (mins === 0) return;
      const lastActive = Number(localStorage.getItem(lastActiveKey) || 0);
      if (lastActive && Date.now() - lastActive > mins * 60 * 1000) {
        try {
          sessionStorage.removeItem(unlockedKey);
        } catch {
          // ignore
        }
        setIsLocked(true);
      }
    }, 15000);

    return () => {
      events.forEach((ev) => window.removeEventListener(ev, onActivity));
      document.removeEventListener('visibilitychange', handleVisibility);
      window.clearInterval(intervalId);
    };
  }, [userId, isEnabled, lastActiveKey, unlockedKey, readGraceMinutes, touchActivity]);

  const setGraceMinutes = useCallback(
    (mins) => {
      const clean = Math.max(0, Number(mins) || 0);
      localStorage.setItem(graceKey, String(clean));
      setGraceMinutesState(clean);
      touchActivity();
    },
    [graceKey, touchActivity]
  );

  const setPin = useCallback(
    async (pin) => {
      const clean = String(pin || '').trim();
      if (!/^\d{4}$/.test(clean)) {
        return { ok: false, error: 'PIN must be 4 digits.' };
      }
      const digest = await hashPin(clean, scopedId);
      localStorage.setItem(pinKey, digest);
      localStorage.setItem(enabledKey, 'true');
      sessionStorage.setItem(unlockedKey, '1');
      touchActivity();
      setHasPin(true);
      setIsEnabled(true);
      setIsLocked(false);
      return { ok: true };
    },
    [scopedId, pinKey, enabledKey, unlockedKey, touchActivity]
  );

  const verifyPin = useCallback(
    async (pin) => {
      const clean = String(pin || '').trim();
      const savedHash = localStorage.getItem(pinKey) || '';
      if (!savedHash) return false;
      const digest = await hashPin(clean, scopedId);
      const match = digest === savedHash;
      if (match) {
        sessionStorage.setItem(unlockedKey, '1');
        touchActivity();
        setIsLocked(false);
      }
      return match;
    },
    [scopedId, pinKey, unlockedKey, touchActivity]
  );

  const setLockEnabled = useCallback(
    (enabled) => {
      if (enabled && !localStorage.getItem(pinKey)) return false;
      localStorage.setItem(enabledKey, enabled ? 'true' : 'false');
      if (!enabled) {
        sessionStorage.setItem(unlockedKey, '1');
        setIsLocked(false);
      } else {
        touchActivity();
      }
      setIsEnabled(enabled);
      return true;
    },
    [pinKey, enabledKey, unlockedKey, touchActivity]
  );

  const lockNow = useCallback(() => {
    if (!hasPin) return;
    localStorage.setItem(enabledKey, 'true');
    sessionStorage.removeItem(unlockedKey);
    setIsEnabled(true);
    setIsLocked(true);
  }, [hasPin, enabledKey, unlockedKey]);

  const clearPin = useCallback(() => {
    localStorage.removeItem(pinKey);
    localStorage.removeItem(enabledKey);
    localStorage.removeItem(bioKey);
    localStorage.removeItem(lastActiveKey);
    sessionStorage.removeItem(unlockedKey);
    setHasPin(false);
    setIsEnabled(false);
    setHasBiometric(false);
    setIsLocked(false);
  }, [pinKey, enabledKey, bioKey, lastActiveKey, unlockedKey]);

  const enrollBiometric = useCallback(async () => {
    if (!isBiometricSupported()) {
      return { ok: false, error: 'Biometric unlock is not supported on this device.' };
    }
    const challenge = crypto.getRandomValues(new Uint8Array(16));
    const userHandle = new TextEncoder().encode(scopedId);

    const credential = await navigator.credentials.create({
      publicKey: {
        challenge,
        rp: { name: 'Kokan Vaibhav Society' },
        user: {
          id: userHandle,
          name: scopedId,
          displayName: scopedId,
        },
        pubKeyCredParams: [{ type: 'public-key', alg: -7 }],
        authenticatorSelection: {
          authenticatorAttachment: 'platform',
          userVerification: 'required',
        },
        timeout: 60000,
      },
    });

    if (!credential) {
      return { ok: false, error: 'Biometric setup cancelled.' };
    }

    const credId = btoa(String.fromCharCode(...new Uint8Array(credential.rawId)));
    localStorage.setItem(bioKey, credId);
    setHasBiometric(true);
    return { ok: true };
  }, [scopedId, bioKey]);

  const verifyBiometric = useCallback(async () => {
    const credIdB64 = localStorage.getItem(bioKey);
    if (!credIdB64 || typeof navigator?.credentials?.get !== 'function') {
      return false;
    }
    try {
      const rawId = Uint8Array.from(atob(credIdB64), (c) => c.charCodeAt(0));
      const challenge = crypto.getRandomValues(new Uint8Array(16));
      const assertion = await navigator.credentials.get({
        publicKey: {
          challenge,
          allowCredentials: [{ type: 'public-key', id: rawId, transports: ['internal'] }],
          userVerification: 'required',
          timeout: 60000,
        },
      });
      if (assertion) {
        sessionStorage.setItem(unlockedKey, '1');
        touchActivity();
        setIsLocked(false);
        return true;
      }
      return false;
    } catch {
      return false;
    }
  }, [bioKey, unlockedKey, touchActivity]);

  return {
    hasPin,
    isEnabled,
    hasBiometric,
    isLocked,
    graceMinutes,
    setGraceMinutes,
    setPin,
    verifyPin,
    setLockEnabled,
    lockNow,
    clearPin,
    enrollBiometric,
    verifyBiometric,
  };
}
