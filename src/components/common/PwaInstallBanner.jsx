// src/components/common/PwaInstallBanner.jsx
import React, { useEffect, useState } from 'react';
import { Download, Share, X } from 'lucide-react';
import { useLanguage } from '../../context/LanguageContext';

const DISMISS_KEY = 'kv_pwa_install_dismissed_at';
const ANDROID_COOLDOWN_MS = 1000 * 60 * 60 * 24 * 7; // 7 days
const IOS_COOLDOWN_MS = 1000 * 60 * 60 * 24; // 1 day

function isStandaloneMode() {
  if (typeof window === 'undefined') return false;
  return (
    window.matchMedia('(display-mode: standalone)').matches ||
    window.navigator.standalone === true
  );
}

function isIosDevice() {
  if (typeof window === 'undefined') return false;
  const ua = window.navigator.userAgent || '';
  const classicIos = /iPad|iPhone|iPod/.test(ua);
  const ipadOsDesktopMode =
    window.navigator.platform === 'MacIntel' && window.navigator.maxTouchPoints > 1;
  return classicIos || ipadOsDesktopMode;
}

function isIosSafari() {
  if (!isIosDevice()) return false;
  const ua = window.navigator.userAgent || '';
  const isWebkit = /WebKit/.test(ua);
  const isOtherIosBrowser = /CriOS|FxiOS|EdgiOS|OPiOS/.test(ua);
  return isWebkit && !isOtherIosBrowser;
}

export default function PwaInstallBanner() {
  const { isMarathi } = useLanguage();
  const [deferredPrompt, setDeferredPrompt] = useState(null);
  const [showIosGuide, setShowIosGuide] = useState(false);
  const [hidden, setHidden] = useState(true);
  const [iconSrc, setIconSrc] = useState('./pwa-192.png');

  useEffect(() => {
    if (isStandaloneMode()) {
      setHidden(true);
      return;
    }

    const iosSafari = isIosSafari();
    const lastDismissed = Number(localStorage.getItem(DISMISS_KEY) || 0);
    const cooldown = iosSafari ? IOS_COOLDOWN_MS : ANDROID_COOLDOWN_MS;
    const withinCooldown = Boolean(lastDismissed && Date.now() - lastDismissed < cooldown);

    const handleBeforeInstall = (e) => {
      e.preventDefault();
      setDeferredPrompt(e);
      if (!withinCooldown) {
        setHidden(false);
      }
    };

    const handleAppInstalled = () => {
      setDeferredPrompt(null);
      setShowIosGuide(false);
      setHidden(true);
      localStorage.removeItem(DISMISS_KEY);
    };

    window.addEventListener('beforeinstallprompt', handleBeforeInstall);
    window.addEventListener('appinstalled', handleAppInstalled);

    if (iosSafari && !withinCooldown) {
      setShowIosGuide(true);
      setHidden(false);
    }

    return () => {
      window.removeEventListener('beforeinstallprompt', handleBeforeInstall);
      window.removeEventListener('appinstalled', handleAppInstalled);
    };
  }, []);

  if (hidden || isStandaloneMode()) return null;
  if (!deferredPrompt && !showIosGuide) return null;

  const handleDismiss = () => {
    localStorage.setItem(DISMISS_KEY, String(Date.now()));
    setHidden(true);
  };

  const handleInstallClick = async () => {
    if (!deferredPrompt) return;
    deferredPrompt.prompt();
    const choice = await deferredPrompt.userChoice.catch(() => null);
    if (choice?.outcome === 'accepted') {
      setHidden(true);
      localStorage.removeItem(DISMISS_KEY);
    }
    setDeferredPrompt(null);
  };

  return (
    <div className="fixed bottom-16 sm:bottom-4 inset-x-3 sm:inset-x-auto sm:right-4 sm:w-96 z-40 rounded-2xl bg-slate-900 text-white border border-indigo-500/40 shadow-2xl p-3.5 text-xs">
      <div className="flex items-start justify-between gap-2.5">
        <div className="flex items-start gap-2.5 min-w-0">
          <img
            src={iconSrc}
            onError={() => {
              if (iconSrc !== './pwa-icon.svg') setIconSrc('./pwa-icon.svg');
            }}
            alt="KV"
            className="w-10 h-10 rounded-xl shrink-0 border border-white/15 bg-slate-800 object-cover"
          />
          <div className="min-w-0">
            <div className="font-extrabold text-sm text-white truncate">
              {isMarathi ? 'Kokan Vaibhav App इन्स्टॉल करा' : 'Install Kokan Vaibhav App'}
            </div>
            {deferredPrompt ? (
              <p className="text-[11px] text-slate-300 mt-0.5 leading-snug">
                {isMarathi
                  ? 'होम स्क्रीनवर ॲप जोडा आणि थेट एका टॅपमध्ये उघडा.'
                  : 'Add to your home screen for instant one-tap access.'}
              </p>
            ) : (
              <p className="text-[11px] text-slate-300 mt-0.5 leading-snug flex items-center gap-1 flex-wrap">
                {isMarathi ? (
                  <>
                    <span>iPhone वर</span>
                    <Share className="w-3.5 h-3.5 inline text-indigo-300" />
                    <span>Share → &quot;Add to Home Screen&quot; निवडा (नंतर Push अलर्ट सुरू करा).</span>
                  </>
                ) : (
                  <>
                    <span>Tap</span>
                    <Share className="w-3.5 h-3.5 inline text-indigo-300" />
                    <span>Share → &quot;Add to Home Screen&quot; (then enable Push).</span>
                  </>
                )}
              </p>
            )}
          </div>
        </div>

        <button
          type="button"
          onClick={handleDismiss}
          className="p-1 rounded-lg text-slate-400 hover:text-white hover:bg-white/10 cursor-pointer shrink-0"
          aria-label="Close"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {deferredPrompt && (
        <div className="mt-2.5 flex justify-end">
          <button
            type="button"
            onClick={handleInstallClick}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-indigo-500 hover:bg-indigo-400 text-white font-extrabold cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            <span>{isMarathi ? 'आता इन्स्टॉल करा' : 'Install Now'}</span>
          </button>
        </div>
      )}
    </div>
  );
}
