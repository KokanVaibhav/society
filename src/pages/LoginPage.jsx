// src/pages/LoginPage.jsx
import React, { useEffect, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Lock, Unlock, Mail, KeyRound, Eye, EyeOff, Languages } from 'lucide-react';
import { supabase } from '../config/supabaseClient';
import { useLanguage } from '../context/LanguageContext';
import { showError } from '../utils/alert';

const SAVED_EMAIL_KEY = 'kv_saved_login_email';

function KokanHouseArtwork({ lockOpen, onActivate, onHoverChange }) {
  return (
    <div
      onClick={onActivate}
      onMouseEnter={() => onHoverChange(true)}
      onMouseLeave={() => onHoverChange(false)}
      role="button"
      tabIndex={0}
      onKeyDown={(e) => e.key === 'Enter' && onActivate()}
      className="relative w-64 sm:w-72 mx-auto cursor-pointer select-none group focus:outline-none"
    >
      <svg viewBox="0 0 320 230" className="w-full h-auto drop-shadow-xl">
        {/* Soft Sun & Hills */}
        <circle cx="265" cy="48" r="24" fill="#fbbf24" opacity="0.85" />
        <path
          d="M0 175 Q80 135 165 168 T320 155 L320 230 L0 230 Z"
          fill="#d97706"
          opacity="0.18"
        />
        {/* House Walls */}
        <rect
          x="65"
          y="102"
          width="190"
          height="92"
          rx="10"
          fill="#fff7ed"
          stroke="#9a3412"
          strokeWidth="3"
        />
        {/* Sloped Mangalore Tile Roof */}
        <path
          d="M40 108 L160 34 L280 108 Z"
          fill="#c2410c"
          stroke="#7c2d12"
          strokeWidth="3"
          strokeLinejoin="round"
        />
        {/* Windows */}
        <rect
          x="86"
          y="124"
          width="38"
          height="34"
          rx="5"
          fill="#fde68a"
          stroke="#9a3412"
          strokeWidth="2.5"
        />
        <rect
          x="196"
          y="124"
          width="38"
          height="34"
          rx="5"
          fill="#fde68a"
          stroke="#9a3412"
          strokeWidth="2.5"
        />
        {/* Wooden Door */}
        <rect
          x="138"
          y="122"
          width="44"
          height="72"
          rx="6"
          fill="#78350f"
          stroke="#451a03"
          strokeWidth="2.5"
        />
        {/* Ground */}
        <line
          x1="20"
          y1="194"
          x2="300"
          y2="194"
          stroke="#9a3412"
          strokeWidth="3"
          strokeLinecap="round"
        />
      </svg>

      {/* Interactive Lock on the House */}
      <motion.div
        animate={lockOpen ? { scale: 1.12, y: -4 } : { scale: [1, 1.05, 1] }}
        transition={
          lockOpen
            ? { type: 'spring', stiffness: 320 }
            : { repeat: Infinity, duration: 2.2 }
        }
        className={`absolute left-1/2 top-[58%] -translate-x-1/2 -translate-y-1/2 w-14 h-14 rounded-2xl flex items-center justify-center shadow-lg border-2 transition-colors ${
          lockOpen
            ? 'bg-emerald-600 border-emerald-200 text-white'
            : 'bg-amber-500 group-hover:bg-orange-600 border-white text-white'
        }`}
      >
        {lockOpen ? <Unlock className="w-7 h-7" /> : <Lock className="w-7 h-7" />}
      </motion.div>
    </div>
  );
}

export default function LoginPage({ onLoginSuccess }) {
  const { lang, isMarathi, toggleLang, t } = useLanguage();
  const [doorOpen, setDoorOpen] = useState(false);
  const [email, setEmail] = useState(() => {
    try {
      return localStorage.getItem(SAVED_EMAIL_KEY) || '';
    } catch {
      return '';
    }
  });
  const [password, setPassword] = useState('');
  const [showPass, setShowPass] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  // If an email was already saved, open the form smoothly so user only types password
  useEffect(() => {
    if (email.trim()) {
      setDoorOpen(true);
    }
  }, []);

  const handleEmailChange = (val) => {
    setEmail(val);
    try {
      const trimmed = val.trim();
      if (trimmed) {
        localStorage.setItem(SAVED_EMAIL_KEY, trimmed);
      } else {
        localStorage.removeItem(SAVED_EMAIL_KEY);
      }
    } catch {
      // Ignore storage errors
    }
  };

  const handleLogin = async (e) => {
    e.preventDefault();
    const cleanEmail = email.trim().toLowerCase();

    if (!cleanEmail || !password) {
      showError(
        isMarathi ? 'माहिती अपूर्ण आहे' : 'Missing Details',
        isMarathi
          ? 'कृपया ईमेल/यूझरनेम आणि पासवर्ड टाका.'
          : 'Please enter email/username and password.'
      );
      return;
    }

    setSubmitting(true);
    const { data, error } = await supabase.auth.signInWithPassword({
      email: cleanEmail,
      password,
    });
    setSubmitting(false);

    if (error) {
      showError(isMarathi ? 'लॉगिन अयशस्वी' : 'Login Failed', error.message);
      return;
    }

    try {
      localStorage.setItem(SAVED_EMAIL_KEY, cleanEmail);
    } catch {
      // Ignore storage errors
    }

    setPassword('');
    if (typeof onLoginSuccess === 'function') {
      onLoginSuccess(data);
    }
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-amber-50 via-orange-50 to-emerald-50 flex flex-col items-center justify-center p-4 relative">
      <button
        type="button"
        onClick={toggleLang}
        className="absolute top-4 right-4 inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-white/90 hover:bg-white text-stone-800 border border-amber-200 shadow-xs text-xs font-bold transition cursor-pointer"
      >
        <Languages className="w-3.5 h-3.5 text-orange-600" />
        <span>{lang === 'mr' ? 'English' : 'मराठी'}</span>
      </button>

      <div className="w-full max-w-md rounded-3xl bg-white/90 backdrop-blur-md border border-amber-200/80 shadow-xl p-6 text-center">
        <h1 className="text-2xl font-extrabold text-stone-900">{t('appName')}</h1>
        <p className="text-xs text-stone-500 mt-0.5 mb-3">{t('appSubtitle')}</p>

        <KokanHouseArtwork
          lockOpen={doorOpen}
          onActivate={() => setDoorOpen((prev) => !prev)}
          onHoverChange={(hovered) => hovered && setDoorOpen(true)}
        />

        <p className="text-xs font-semibold text-orange-800 mt-2">
          {doorOpen
            ? isMarathi
              ? 'लॉक उघडले! खाली माहिती भरा'
              : 'Unlocked! Enter details below'
            : isMarathi
            ? 'लॉकवर क्लिक करा किंवा माऊस न्या'
            : 'Click or hover the lock to login'}
        </p>

        <AnimatePresence>
          {doorOpen && (
            <motion.form
              initial={{ opacity: 0, height: 0, y: -8 }}
              animate={{ opacity: 1, height: 'auto', y: 0 }}
              exit={{ opacity: 0, height: 0, y: -8 }}
              transition={{ duration: 0.28 }}
              onSubmit={handleLogin}
              className="overflow-hidden text-left space-y-3.5 mt-4 pt-4 border-t border-amber-100"
            >
              <div className="relative">
                <Mail className="w-4 h-4 text-stone-400 absolute left-3.5 top-3" />
                <input
                  type="text"
                  value={email}
                  onChange={(e) => handleEmailChange(e.target.value)}
                  placeholder={isMarathi ? 'ईमेल किंवा यूझरनेम' : 'Email or Username'}
                  autoComplete="email"
                  className="w-full pl-10 pr-3.5 py-2.5 rounded-xl border border-stone-200 bg-amber-50/30 text-sm focus:outline-none focus:ring-2 focus:ring-orange-500"
                />
              </div>
              <div className="relative">
                <KeyRound className="w-4 h-4 text-stone-400 absolute left-3.5 top-3" />
                <input
                  type={showPass ? 'text' : 'password'}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder={isMarathi ? 'पासवर्ड' : 'Password'}
                  autoComplete="current-password"
                  className="w-full pl-10 pr-10 py-2.5 rounded-xl border border-stone-200 bg-amber-50/30 text-sm focus:outline-none focus:ring-2 focus:ring-orange-500"
                />
                <button
                  type="button"
                  onClick={() => setShowPass((p) => !p)}
                  className="text-stone-400 hover:text-stone-600 absolute right-3 top-2.5 cursor-pointer"
                >
                  {showPass ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
              <button
                type="submit"
                disabled={submitting}
                className="w-full py-2.5 rounded-xl bg-orange-600 hover:bg-orange-700 disabled:opacity-60 text-white text-sm font-bold shadow-md shadow-orange-600/20 transition cursor-pointer"
              >
                {submitting
                  ? isMarathi
                    ? 'प्रवेश होत आहे...'
                    : 'Signing in...'
                  : isMarathi
                  ? 'लॉगिन करा'
                  : 'Login'}
              </button>
            </motion.form>
          )}
        </AnimatePresence>
      </div>
    </div>
  );
}
