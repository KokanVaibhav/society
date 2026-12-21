// src/pages/PublicHomePage.jsx
import React, { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Building2,
  Sparkles,
  LogIn,
  Languages,
  ShieldCheck,
  FileText,
  Calendar,
  Clock,
  MapPin,
  ArrowUpRight,
  Ticket,
} from 'lucide-react';
import { supabase } from '../config/supabaseClient';
import { useLanguage } from '../context/LanguageContext';

const BASE_URL = import.meta.env.BASE_URL || '/';
const JAGEWALA_BABA_IMG = `${BASE_URL}jagewala-baba.png`;

function formatEventDate(dateStr) {
  if (!dateStr) return '';
  const d = new Date(`${String(dateStr).slice(0, 10)}T00:00:00`);
  if (Number.isNaN(d.getTime())) return String(dateStr);
  return d.toLocaleDateString('en-GB', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

export default function PublicHomePage({ onOpenLogin }) {
  const { lang, isMarathi, toggleLang, t } = useLanguage();
  const [imgFailed, setImgFailed] = useState(false);
  const [tilt, setTilt] = useState({ x: 0, y: 0 });
  const [publicNotices, setPublicNotices] = useState([]);
  const [activeEventForm, setActiveEventForm] = useState(null);

  useEffect(() => {
    let active = true;
    supabase
      .from('notices')
      .select('id, title, body, notice_type, event_date, event_time, created_at')
      .eq('is_active', true)
      .eq('visibility', 'public')
      .neq('audience', 'COMMITTEE')
      .order('event_date', { ascending: true, nullsFirst: false })
      .order('created_at', { ascending: false })
      .limit(6)
      .then(({ data, error }) => {
        if (!active || error || !Array.isArray(data)) return;
        setPublicNotices(data);
      });

    supabase
      .from('event_forms')
      .select('event_slug, title, rate_per_qty, event_date, is_public_open')
      .eq('is_public_open', true)
      .order('updated_at', { ascending: false })
      .limit(1)
      .maybeSingle()
      .then(({ data, error }) => {
        if (!active || error) return;
        setActiveEventForm(data || null);
      });

    return () => {
      active = false;
    };
  }, []);

  const spotlightEvent = useMemo(() => {
    if (!publicNotices.length) return null;
    return publicNotices.find((n) => n.event_date) || publicNotices[0];
  }, [publicNotices]);

  const otherPublicNotices = useMemo(() => {
    if (!spotlightEvent) return [];
    return publicNotices.filter((n) => n.id !== spotlightEvent.id).slice(0, 3);
  }, [publicNotices, spotlightEvent]);

  const handleMouseMove = (e) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const px = (e.clientX - rect.left) / rect.width - 0.5;
    const py = (e.clientY - rect.top) / rect.height - 0.5;
    setTilt({ x: (-py * 12).toFixed(1), y: (px * 14).toFixed(1) });
  };

  const resetTilt = () => setTilt({ x: 0, y: 0 });

  return (
    <div className="min-h-screen bg-[#070b14] text-slate-100 flex flex-col relative overflow-x-hidden selection:bg-amber-400/30 selection:text-amber-200">
      {/* Ambient 3D Glows */}
      <div className="pointer-events-none fixed inset-0 overflow-hidden">
        <div className="absolute -top-32 -left-24 w-[28rem] h-[28rem] rounded-full bg-indigo-600/20 blur-[120px]" />
        <div className="absolute top-1/3 -right-28 w-[26rem] h-[26rem] rounded-full bg-amber-500/15 blur-[130px]" />
        <div className="absolute bottom-0 left-1/3 w-[30rem] h-[22rem] rounded-full bg-violet-600/15 blur-[120px]" />
      </div>

      {/* Top Glass Header */}
      <header className="sticky top-0 z-30 border-b border-white/10 bg-[#070b14]/75 backdrop-blur-xl">
        <div className="max-w-6xl mx-auto px-4 h-16 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-2xl bg-gradient-to-br from-amber-400 via-orange-500 to-indigo-600 p-[1px] shadow-lg shadow-amber-500/20 shrink-0">
              <div className="w-full h-full rounded-[15px] bg-[#0c1222] flex items-center justify-center">
                <Building2 className="w-5 h-5 text-amber-300" />
              </div>
            </div>
            <div className="min-w-0">
              <div className="text-sm sm:text-base font-black tracking-tight text-white truncate">
                {t('appName') || 'कोकण वैभव सोसायटी'}
              </div>
              <div className="text-[11px] text-slate-400 flex items-center gap-1 truncate">
                <MapPin className="w-3 h-3 text-amber-400 shrink-0" />
                <span>
                  {isMarathi ? 'कोकण वैभव • डिजिटल प्रांगण' : 'Kokan Vaibhav • Digital Plaza'}
                </span>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={toggleLang}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-bold bg-white/5 hover:bg-white/10 border border-white/10 text-slate-200 transition cursor-pointer"
            >
              <Languages className="w-3.5 h-3.5 text-amber-300" />
              <span>{lang === 'mr' ? 'EN' : 'मर'}</span>
            </button>

            {onOpenLogin ? (
              <button
                type="button"
                onClick={onOpenLogin}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-gradient-to-r from-amber-400 to-orange-500 text-slate-950 text-xs font-black shadow-lg shadow-amber-500/25 hover:brightness-110 transition cursor-pointer"
              >
                <LogIn className="w-4 h-4" />
                <span>{isMarathi ? 'सभासद लॉगिन' : 'Member Login'}</span>
              </button>
            ) : (
              <Link
                to="/login"
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-gradient-to-r from-amber-400 to-orange-500 text-slate-950 text-xs font-black shadow-lg shadow-amber-500/25 hover:brightness-110 transition"
              >
                <LogIn className="w-4 h-4" />
                <span>{isMarathi ? 'सभासद लॉगिन' : 'Member Login'}</span>
              </Link>
            )}
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="relative z-10 flex-1 max-w-6xl w-full mx-auto px-4 py-8 sm:py-12 space-y-8">
        {/* 3D Hero Grid */}
        <section className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-center">
          {/* Left Copy */}
          <div className="lg:col-span-7 space-y-5">
            <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-amber-400/10 border border-amber-300/25 text-amber-300 text-xs font-bold">
              <Sparkles className="w-3.5 h-3.5" />
              <span>{isMarathi ? 'आगामी सण व जत्रा महोत्सव' : 'Upcoming Festival & Jatra'}</span>
            </div>

            <h1 className="text-3xl sm:text-5xl font-black tracking-tight leading-[1.1] text-white">
              {isMarathi ? (
                <>
                  आमची{' '}
                  <span className="bg-gradient-to-r from-amber-300 via-orange-300 to-indigo-300 bg-clip-text text-transparent">
                    कोकण वैभव
                  </span>
                  <br />
                  संस्कृती आणि ऐक्य
                </>
              ) : (
                <>
                  Welcome to{' '}
                  <span className="bg-gradient-to-r from-amber-300 via-orange-300 to-indigo-300 bg-clip-text text-transparent">
                    Kokan Vaibhav
                  </span>
                </>
              )}
            </h1>

            <p className="text-sm sm:text-base text-slate-300/90 max-w-xl leading-relaxed">
              {isMarathi
                ? 'रहिवासी आणि पाहुण्यांसाठी आमच्या सोसायटीचे डिजिटल प्रवेशद्वार. सण-उत्सव, जागेवाला बाबांचा आशीर्वाद आणि सभासदांसाठी खास पोर्टल.'
                : 'A shared digital showcase for residents and visitors—celebrating our traditions, Jagewala Baba, and upcoming festivities.'}
            </p>

            <div className="flex flex-wrap items-center gap-3 pt-1">
              {activeEventForm?.is_public_open && (
                <Link
                  to="/jatra-form"
                  className="inline-flex items-center gap-2 px-5 py-3 rounded-2xl bg-gradient-to-r from-amber-400 to-orange-500 text-slate-950 text-xs sm:text-sm font-black shadow-lg shadow-amber-500/25 hover:brightness-110 transition"
                >
                  <Ticket className="w-4 h-4" />
                  <span>
                    {isMarathi
                      ? `${activeEventForm.title || 'जत्रा'} नोंदणी फॉर्म`
                      : `${activeEventForm.title || 'Jatra'} Registration`}
                  </span>
                  <ArrowUpRight className="w-4 h-4" />
                </Link>
              )}

              <a
                href="#festival"
                className="inline-flex items-center gap-2 px-5 py-3 rounded-2xl bg-white/10 hover:bg-white/15 border border-white/15 text-white text-xs sm:text-sm font-extrabold backdrop-blur transition"
              >
                <Calendar className="w-4 h-4 text-amber-300" />
                <span>{isMarathi ? 'आगामी उत्सव पहा' : 'Explore Festival'}</span>
                <ArrowUpRight className="w-4 h-4 text-slate-300" />
              </a>
            </div>
          </div>

          {/* Right 3D Floating Jagewala Baba Card */}
          <div className="lg:col-span-5 [perspective:1200px]">
            <div
              onMouseMove={handleMouseMove}
              onMouseLeave={resetTilt}
              style={{
                transform: `rotateX(${tilt.x}deg) rotateY(${tilt.y}deg)`,
              }}
              className="relative rounded-[2rem] bg-gradient-to-b from-white/15 via-white/5 to-transparent p-[1.5px] shadow-[0_28px_80px_-20px_rgba(245,158,11,0.35)] transition-transform duration-200 ease-out"
            >
              <div className="rounded-[calc(2rem-1.5px)] bg-[#0d1426]/95 overflow-hidden border border-white/10">
                <div className="relative aspect-[4/4.3] w-full bg-gradient-to-b from-amber-500/15 via-indigo-950/60 to-[#090d18] flex items-center justify-center overflow-hidden">
                  {!imgFailed ? (
                    <img
                      src={JAGEWALA_BABA_IMG}
                      alt={isMarathi ? 'जागेवाला बाबा' : 'Jagewala Baba'}
                      onError={() => setImgFailed(true)}
                      className="w-full h-full object-cover object-center drop-shadow-[0_20px_35px_rgba(0,0,0,0.65)]"
                    />
                  ) : (
                    <div className="p-6 text-center space-y-2">
                      <Sparkles className="w-10 h-10 text-amber-300 mx-auto" />
                      <div className="text-sm font-extrabold text-amber-200">
                        {isMarathi ? 'जागेवाला बाबा' : 'Jagewala Baba'}
                      </div>
                      <p className="text-[11px] text-slate-400">public/jagewala-baba.png</p>
                    </div>
                  )}

                  <div className="absolute inset-x-0 bottom-0 h-28 bg-gradient-to-t from-[#0d1426] via-[#0d1426]/70 to-transparent" />
                  <div className="absolute bottom-4 inset-x-5 flex items-end justify-between gap-2">
                    <div>
                      <span className="inline-block px-2.5 py-0.5 rounded-full bg-amber-400/20 border border-amber-300/30 text-amber-200 text-[10px] font-extrabold tracking-wide uppercase">
                        {isMarathi ? 'ग्रामदैवत / श्रद्धास्थान' : 'Guardian Deity'}
                      </span>
                      <div className="text-lg sm:text-xl font-black text-white mt-1">
                        {isMarathi ? 'श्री जागेवाला बाबा' : 'Shri Jagewala Baba'}
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Upcoming Festival Showcase (Dynamic from Public Notices) */}
        <section
          id="festival"
          className="rounded-[2rem] border border-white/10 bg-white/[0.04] backdrop-blur-xl p-6 sm:p-8 grid grid-cols-1 md:grid-cols-3 gap-5 shadow-2xl"
        >
          <div className="md:col-span-2 space-y-2.5">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-[11px] font-extrabold uppercase tracking-widest text-amber-300">
                {isMarathi ? 'पुढील मोठा सोहळा' : 'Spotlight Event'}
              </span>
              {(activeEventForm?.event_date || spotlightEvent?.event_date) && (
                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-amber-400/15 border border-amber-300/25 text-amber-200 text-[11px] font-bold">
                  <Calendar className="w-3 h-3" />
                  {formatEventDate(activeEventForm?.event_date || spotlightEvent?.event_date)}
                </span>
              )}
              {spotlightEvent?.event_time && (
                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-indigo-400/15 border border-indigo-300/25 text-indigo-200 text-[11px] font-bold">
                  <Clock className="w-3 h-3" />
                  {spotlightEvent.event_time}
                </span>
              )}
            </div>

            <h2 className="text-xl sm:text-2xl font-black text-white">
              {activeEventForm?.title ||
                spotlightEvent?.title ||
                (isMarathi
                  ? 'जत्रा महोत्सव व सांस्कृतिक संध्या'
                  : 'Annual Jatra & Cultural Evening')}
            </h2>
            <p className="text-xs sm:text-sm text-slate-300 leading-relaxed whitespace-pre-line">
              {spotlightEvent?.body ||
                (isMarathi
                  ? 'महाप्रसाद, भजन, पारंपरिक खेळ आणि सोसायटीतील सर्व कुटुंबांचा सहभाग. अचूक वेळापत्रक लवकरच जाहीर होईल.'
                  : 'Community gathering, devotional music, traditional festivities, and schedules announced soon.')}
            </p>
          </div>

          <div className="rounded-2xl bg-gradient-to-br from-indigo-500/20 via-violet-500/10 to-amber-500/15 border border-white/10 p-4 flex flex-col justify-between gap-3">
            <div>
              <div className="text-[11px] text-slate-300 font-semibold">
                {activeEventForm?.is_public_open
                  ? isMarathi
                    ? `जत्रा नोंदणी सुरू • ₹${Number(activeEventForm.rate_per_qty || 0).toLocaleString('en-IN')}`
                    : `Jatra Registration Open • ₹${Number(activeEventForm.rate_per_qty || 0).toLocaleString('en-IN')}`
                  : isMarathi
                  ? 'नोंदणीकृत फ्लॅट मालकांसाठी'
                  : 'For Registered Flat Owners'}
              </div>
              <div className="text-sm font-black text-white mt-0.5">
                {activeEventForm?.is_public_open
                  ? isMarathi
                    ? 'ऑनलाइन फॉर्म भरा'
                    : 'Fill Registration Form'
                  : isMarathi
                  ? 'मतदान, देणी व सूचना'
                  : 'Polls, Dues & Notices'}
              </div>
            </div>

            {activeEventForm?.is_public_open ? (
              <Link
                to="/jatra-form"
                className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl bg-amber-400 text-slate-950 text-xs font-black hover:bg-amber-300 transition"
              >
                <span>{isMarathi ? 'जत्रा फॉर्म भरा' : 'Register for Jatra'}</span>
                <ArrowUpRight className="w-4 h-4" />
              </Link>
            ) : (
              <Link
                to="/login"
                className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl bg-white text-slate-950 text-xs font-black hover:bg-amber-200 transition"
              >
                <span>{isMarathi ? 'पोर्टलमध्ये जा' : 'Open Member Portal'}</span>
                <ArrowUpRight className="w-4 h-4" />
              </Link>
            )}
          </div>
        </section>

        {/* Additional Public Notices */}
        {otherPublicNotices.length > 0 && (
          <section className="space-y-3">
            <h3 className="text-sm font-extrabold uppercase tracking-wider text-slate-300">
              {isMarathi ? 'इतर सार्वजनिक सूचना' : 'More Public Announcements'}
            </h3>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5">
              {otherPublicNotices.map((n) => (
                <div
                  key={n.id}
                  className="rounded-2xl border border-white/10 bg-white/[0.04] p-4 space-y-1.5"
                >
                  <div className="flex items-center gap-2 text-[11px] text-amber-300 font-bold">
                    {n.event_date && (
                      <span>
                        {formatEventDate(n.event_date)}
                        {n.event_time ? ` • ${n.event_time}` : ''}
                      </span>
                    )}
                  </div>
                  <div className="text-sm font-extrabold text-white">{n.title}</div>
                  <p className="text-xs text-slate-300 line-clamp-3 whitespace-pre-line">{n.body}</p>
                </div>
              ))}
            </div>
          </section>
        )}
      </main>

      {/* Footer with Centered Developer Credit */}
      <footer className="relative z-10 border-t border-white/10 bg-[#070b14]/85 backdrop-blur-xl py-5 px-4">
        <div className="max-w-6xl mx-auto grid grid-cols-1 md:grid-cols-3 items-center gap-3 text-xs text-slate-400">
          <div className="text-center md:text-left font-medium">
            © कोकण वैभव सोसायटी • सर्व हक्क राखीव
          </div>

          <div className="text-center font-extrabold text-amber-300/95 tracking-wide">
            Developed by Sandesh Mahadik
          </div>

          <div className="flex items-center justify-center md:justify-end gap-4 font-semibold">
            <Link
              to="/privacy-policy"
              className="inline-flex items-center gap-1 hover:text-white transition"
            >
              <ShieldCheck className="w-3.5 h-3.5 text-indigo-300" />
              <span>Privacy</span>
            </Link>
            <Link
              to="/terms"
              className="inline-flex items-center gap-1 hover:text-white transition"
            >
              <FileText className="w-3.5 h-3.5 text-indigo-300" />
              <span>Terms</span>
            </Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
