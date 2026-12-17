// src/pages/public/DashboardHome.jsx
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import {
  Megaphone,
  Droplets,
  Users,
  ChevronRight,
  Car,
  UserCircle2,
  BookOpenCheck,
  AlertCircle,
  KeyRound,
  BookOpen,
  TrendingUp,
  Wallet,
  MessageSquareWarning,
  PhoneCall,
} from 'lucide-react';
import { supabase } from '../../config/supabaseClient';
import { useAuth } from '../../context/AuthContext';
import { useLanguage } from '../../context/LanguageContext';
import { usePermission } from '../../hooks/usePermission';
import { useSocietyDirectory } from '../../hooks/useSocietyDirectory';
import { formatINR, toMarathiDigits } from '../../utils/formatters';
import TenantSelfSubmitCard from '../../components/rent/TenantSelfSubmitCard';
import BloodDirectoryModal from '../../components/dashboard/BloodDirectoryModal';
import VehicleSearchModal from '../../components/dashboard/VehicleSearchModal';
import NotificationBell from '../../components/notifications/NotificationBell';

function buildFlatCandidates(rawFlat) {
  const clean = String(rawFlat || '').trim();
  if (!clean) return [];
  const num = Number(clean);
  if (Number.isNaN(num) || num <= 0) return [clean];
  const asNum = String(num);
  return Array.from(new Set([clean, asNum, asNum.padStart(3, '0')]));
}

function UniformCard({ item, fmtNum, onSelect }) {
  const Icon = item.icon;
  return (
    <motion.button
      type="button"
      whileHover={{ y: -2 }}
      whileTap={{ scale: 0.98 }}
      onClick={(e) => {
        e.preventDefault();
        e.stopPropagation();
        onSelect(item);
      }}
      className={`group relative w-full h-[64px] sm:h-[72px] rounded-2xl border bg-gradient-to-br ${item.surface} ${item.border} px-2 sm:px-3 py-1.5 sm:py-2 shadow-2xs hover:shadow-md transition-all flex items-center gap-1.5 sm:gap-2.5 text-left cursor-pointer overflow-hidden`}
    >
      {item.badgeCount > 0 && (
        <span className="absolute top-1 right-1 sm:top-1.5 sm:right-1.5 min-w-[16px] sm:min-w-[18px] h-[16px] sm:h-[18px] px-1 rounded-full bg-rose-600 text-white text-[9px] sm:text-[10px] font-black tabular-nums flex items-center justify-center shadow-2xs">
          {fmtNum(item.badgeCount)}
        </span>
      )}
      {!item.badgeCount && item.tag && (
        <span className="hidden sm:inline-flex absolute top-1.5 right-1.5 px-1.5 py-0.2 rounded-full bg-white/80 text-slate-600 text-[9px] font-extrabold border border-slate-200/70">
          {item.tag}
        </span>
      )}

      <div
        className={`w-7 h-7 sm:w-9 sm:h-9 rounded-lg sm:rounded-xl flex items-center justify-center shrink-0 ${item.iconBg} group-hover:scale-105 transition-transform`}
      >
        <Icon className="w-3.5 h-3.5 sm:w-5 sm:h-5" />
      </div>

      <div className="min-w-0 flex-1 pr-2 sm:pr-3">
        <div className="text-[10px] sm:text-xs font-extrabold text-slate-900 leading-tight truncate">
          {item.label}
        </div>
        {item.sub && (
          <div className="text-[9px] sm:text-[10px] font-semibold text-slate-500 leading-tight truncate mt-0.5">
            {item.sub}
          </div>
        )}
      </div>
    </motion.button>
  );
}

export default function DashboardHome() {
  const { user, profile, flats, activeFlat, activeRole } = useAuth();
  const { isMarathi, t } = useLanguage();
  const { canView } = usePermission(activeRole);
  const navigate = useNavigate();
  const location = useLocation();

  const [directoryModalOpen, setDirectoryModalOpen] = useState(false);
  const [vehicleModalOpen, setVehicleModalOpen] = useState(false);
  const [latestNotification, setLatestNotification] = useState(null);
  const [noticeCount, setNoticeCount] = useState(0);

  const [pendingAmount, setPendingAmount] = useState(0);
  const [loadingPending, setLoadingPending] = useState(false);
  const [userLeases, setUserLeases] = useState([]);

  const { directoryRecords, loadingDirectory } = useSocietyDirectory({ isMarathi });

  const displayName = profile?.full_name || (isMarathi ? 'सभासद' : 'Member');
  const actorName = profile?.full_name || user?.email || 'Member';
  const flatBadge = activeFlat ? (isMarathi ? toMarathiDigits(activeFlat) : activeFlat) : '-';
  const fmtNum = (val) => (isMarathi ? toMarathiDigits(val) : String(val));

  useEffect(() => {
    let active = true;
    (async () => {
      const { data, count, error } = await supabase
        .from('notices')
        .select('id, title, created_at', { count: 'exact' })
        .order('created_at', { ascending: false })
        .limit(5);

      if (!active) return;
      if (!error && Array.isArray(data)) {
        setNoticeCount(typeof count === 'number' ? count : data.length);
        if (data.length > 0 && data[0]?.title) {
          setLatestNotification((prev) => prev || { title: data[0].title, route_to: '/notices' });
        }
      }
    })();

    return () => {
      active = false;
    };
  }, []);

  const loadMyFlatLeases = useCallback(async () => {
    const allFlatCandidates = Array.from(
      new Set([
        ...buildFlatCandidates(activeFlat),
        ...buildFlatCandidates(profile?.flat_no),
        ...(flats || []).flatMap((f) => buildFlatCandidates(f?.flat_no)),
      ])
    );

    if (allFlatCandidates.length === 0) {
      setUserLeases([]);
      return;
    }

    const { data, error } = await supabase
      .from('room_leases')
      .select('*')
      .in('flat_no', allFlatCandidates)
      .order('start_date', { ascending: false });

    setUserLeases(!error && Array.isArray(data) ? data : []);
  }, [activeFlat, profile?.flat_no, flats]);

  useEffect(() => {
    loadMyFlatLeases();
  }, [loadMyFlatLeases]);

  useEffect(() => {
    let active = true;
    (async () => {
      const targetFlats = activeFlat
        ? buildFlatCandidates(activeFlat)
        : Array.from(
            new Set((flats || []).flatMap((f) => buildFlatCandidates(f?.flat_no)))
          );

      if (targetFlats.length === 0) {
        if (active) setPendingAmount(0);
        return;
      }

      setLoadingPending(true);
      const { data, error } = await supabase
        .from('society_accounts')
        .select('amount')
        .eq('type', 'Income')
        .eq('status', 'Pending')
        .in('flat_no', targetFlats);

      if (!active) return;
      setLoadingPending(false);

      if (!error && Array.isArray(data)) {
        const sum = data.reduce((acc, row) => acc + (Number(row.amount) || 0), 0);
        setPendingAmount(sum);
      } else {
        setPendingAmount(0);
      }
    })();

    return () => {
      active = false;
    };
  }, [activeFlat, flats]);

  const isAdminUser =
    ['SUPERADMIN', 'ADMIN', 'TREASURER', 'COMMITTEE'].includes(
      String(activeRole || '').toUpperCase()
    ) ||
    canView('accounts') ||
    canView('pending_dues') ||
    canView('rent_noc') ||
    canView('cashbook') ||
    canView('investments');

  // 1. Management Cards in exact order: Accounts, Pending Dues, Rent & NOC, Cashbook, Investments
  const managementCards = useMemo(() => {
    if (!isAdminUser) return [];

    const list = [
      {
        id: 'mgmt_accounts',
        to: 'admin/accounts',
        label: t('accounts') || (isMarathi ? 'हिशोब' : 'Accounts'),
        sub: isMarathi ? 'जमा व खर्च नोंदी' : 'Income & Expense',
        icon: BookOpenCheck,
        surface: 'from-indigo-50/90 to-white',
        border: 'border-indigo-200/90 hover:border-indigo-400',
        iconBg: 'bg-indigo-600 text-white shadow-2xs',
        tag: 'Live',
      },
      {
        id: 'mgmt_pending_dues',
        to: 'admin/pending-dues',
        label: t('pendingDues') || (isMarathi ? 'थकबाकी' : 'Pending Dues'),
        sub: isMarathi ? 'बाकी देणी वसुली' : 'Dues & Collection',
        icon: AlertCircle,
        surface: 'from-rose-50/90 to-white',
        border: 'border-rose-200/90 hover:border-rose-400',
        iconBg: 'bg-rose-600 text-white shadow-2xs',
        badgeCount: pendingAmount > 0 ? 1 : 0,
      },
      {
        id: 'mgmt_rent_noc',
        to: 'admin/rent',
        label: t('rent') || (isMarathi ? 'भाडे व NOC' : 'Rent & NOC'),
        sub: isMarathi ? 'करार व NOC ट्रॅकर' : 'Leases & NOC Dues',
        icon: KeyRound,
        surface: 'from-amber-50/90 to-white',
        border: 'border-amber-200/90 hover:border-amber-400',
        iconBg: 'bg-amber-600 text-white shadow-2xs',
        tag: '11M',
      },
      {
        id: 'mgmt_cashbook',
        to: 'admin/cashbook',
        label: t('cashbook') || (isMarathi ? 'रोकड वही' : 'Cashbook'),
        sub: isMarathi ? 'रोख व ऑनलाईन लेजर' : 'Cash & Online Ledger',
        icon: BookOpen,
        surface: 'from-emerald-50/90 to-white',
        border: 'border-emerald-200/90 hover:border-emerald-400',
        iconBg: 'bg-emerald-600 text-white shadow-2xs',
        tag: 'Ledger',
      },
      {
        id: 'mgmt_investments',
        to: 'admin/investments',
        label: t('investments') || (isMarathi ? 'गुंतवणूक' : 'Investments'),
        sub: isMarathi ? 'FD व मुदत ठेवी' : 'FDs & Maturity',
        icon: TrendingUp,
        surface: 'from-sky-50/90 to-white',
        border: 'border-sky-200/90 hover:border-sky-400',
        iconBg: 'bg-sky-600 text-white shadow-2xs',
        tag: 'FD',
      },
    ];

    return list.filter((item) => {
      if (item.id === 'mgmt_accounts') return canView('accounts') || isAdminUser;
      if (item.id === 'mgmt_pending_dues') return canView('pending_dues') || isAdminUser;
      if (item.id === 'mgmt_rent_noc') return canView('rent_noc') || canView('rent') || isAdminUser;
      if (item.id === 'mgmt_cashbook') return canView('cashbook') || isAdminUser;
      if (item.id === 'mgmt_investments') return canView('investments') || isAdminUser;
      return true;
    });
  }, [isAdminUser, canView, isMarathi, t, pendingAmount]);

  // 2A. Public Cards - Member / Resident Services
  const memberServiceCards = useMemo(() => {
    const base = [
      {
        id: 'pub_profile',
        to: '/profile',
        label: t('profile'),
        sub: isMarathi ? 'माझे खाते व फ्लॅट' : 'Account & Flat Info',
        icon: UserCircle2,
        surface: 'from-teal-50/90 to-white',
        border: 'border-teal-200/90 hover:border-teal-400',
        iconBg: 'bg-teal-600 text-white',
        desktopOnly: false,
      },
      {
        id: 'pub_my_dues',
        to: '/my-dues',
        label: t('dues'),
        sub: isMarathi ? 'देणी व पावत्या' : 'Dues & Receipts',
        icon: Wallet,
        surface: 'from-indigo-50/90 to-white',
        border: 'border-indigo-200/90 hover:border-indigo-400',
        iconBg: 'bg-indigo-600 text-white',
        desktopOnly: true,
      },
      {
        id: 'pub_helpdesk',
        to: '/helpdesk',
        label: t('helpdesk'),
        sub: isMarathi ? 'तक्रार व मदत' : 'Support & Tickets',
        icon: MessageSquareWarning,
        surface: 'from-sky-50/90 to-white',
        border: 'border-sky-200/90 hover:border-sky-400',
        iconBg: 'bg-sky-600 text-white',
        desktopOnly: true,
      },
      {
        id: 'pub_notices',
        to: '/notices',
        label: t('notices'),
        sub: isMarathi ? 'ताज्या सूचना व परिपत्रक' : 'Society Circulars',
        icon: Megaphone,
        surface: 'from-amber-50/90 to-white',
        border: 'border-amber-200/90 hover:border-amber-400',
        iconBg: 'bg-amber-600 text-white',
        badgeCount: noticeCount,
        desktopOnly: false,
      },
    ];

    if (userLeases.length > 0) {
      base.push({
        id: 'pub_tenants',
        to: '/tenant-history',
        label: isMarathi ? 'भाडेकरू' : 'Tenants',
        sub: isMarathi ? 'करार व भाडेकरू नोंद' : 'Lease & Tenant Info',
        icon: Users,
        surface: 'from-emerald-50/90 to-white',
        border: 'border-emerald-200/90 hover:border-emerald-400',
        iconBg: 'bg-emerald-600 text-white',
        badgeCount: userLeases.length,
        desktopOnly: false,
      });
    }

    return base;
  }, [t, isMarathi, noticeCount, userLeases.length]);

  const mobileMemberCards = useMemo(
    () => memberServiceCards.filter((c) => !c.desktopOnly),
    [memberServiceCards]
  );

  // 2B. Public Cards - Common & Emergency Services (connected to /directory)
  const commonServiceCards = useMemo(() => {
    return [
      {
        id: 'pub_blood',
        action: () => setDirectoryModalOpen(true),
        label: isMarathi ? 'रक्तगट' : 'Blood Group',
        sub: isMarathi ? 'रक्तगट व कॉल' : 'Blood & Quick Call',
        icon: Droplets,
        surface: 'from-rose-50/90 to-white',
        border: 'border-rose-200/90 hover:border-rose-400',
        iconBg: 'bg-rose-600 text-white',
        tag: 'O+ / B+',
      },
      {
        id: 'pub_vehicle',
        action: () => setVehicleModalOpen(true),
        label: isMarathi ? 'वाहन शोध' : 'Vehicle Search',
        sub: isMarathi ? 'गाडी क्रमांक शोधा' : 'Search MH / Digits',
        icon: Car,
        surface: 'from-violet-50/90 to-white',
        border: 'border-violet-200/90 hover:border-violet-400',
        iconBg: 'bg-violet-600 text-white',
        tag: 'MH-XX',
      },
      {
        id: 'pub_directory',
        to: '/directory',
        label: isMarathi ? 'डिरेक्टरी' : 'Directory',
        sub: isMarathi ? 'कमिटी व सेवा संपर्क' : 'Committee & Services',
        icon: PhoneCall,
        surface: 'from-cyan-50/90 to-white',
        border: 'border-cyan-200/90 hover:border-cyan-400',
        iconBg: 'bg-cyan-600 text-white',
        tag: isMarathi ? 'संपर्क' : 'Contacts',
      },
    ];
  }, [isMarathi]);

  // 3. Quick Cards (Horizontal strip)
  const horizontalCards = [
    {
      id: 'h1',
      title: isMarathi ? 'जमा पावत्या व हिशोब' : 'Paid Receipts & History',
      sub: isMarathi ? 'जुने रेकॉर्ड पहा' : 'View past records',
      to: '/my-dues',
      badge: isMarathi ? 'पाहा' : 'Open',
    },
    {
      id: 'h2',
      title: isMarathi ? 'तातडीचे रक्तगट संपर्क' : 'Emergency Blood & Call',
      sub: isMarathi ? 'कॉल व WhatsApp करा' : 'Direct Call & WhatsApp',
      action: () => setDirectoryModalOpen(true),
      badge: 'O+ / B+',
    },
    {
      id: 'h3',
      title: isMarathi ? 'पार्किंग / गाडी नंबर शोधा' : 'Find Vehicle Owner',
      sub: isMarathi ? 'MH01 किंवा नंबरने शोधा' : 'Search by MH01 or digits',
      action: () => setVehicleModalOpen(true),
      badge: 'MH-XX',
    },
  ];

  const handleCardSelect = (item) => {
    if (typeof item.action === 'function') {
      item.action();
      return;
    }
    if (item.to) {
      navigate(item.to);
    }
  };

  const handleLatestStripClick = () => {
    if (latestNotification?.route_to) {
      navigate(latestNotification.route_to);
    } else {
      navigate('/notices');
    }
  };

  return (
    <div className="space-y-3 sm:space-y-4">
      {/* Top Bar: Greeting + Notification Bell */}
      <div className="flex items-center justify-between gap-2 bg-white border border-slate-200/90 rounded-2xl px-3.5 py-2.5 shadow-2xs relative">
        <div className="min-w-0">
          <div className="text-[11px] font-semibold text-indigo-600">
            {t('appName')} • {t('flatLabel')} {flatBadge}
          </div>
          <h1 className="text-sm sm:text-base font-extrabold text-slate-900 truncate">
            {t('welcomeUser', { name: displayName })}
          </h1>
        </div>

        <NotificationBell
          onNavigate={(route) => navigate(route)}
          onLatestChange={setLatestNotification}
        />
      </div>

      {/* Latest Notice / Alert Strip with Count Badge */}
      <button
        type="button"
        onClick={handleLatestStripClick}
        className="w-full text-left flex items-center justify-between gap-2 px-3 py-2 rounded-xl sm:rounded-2xl bg-gradient-to-r from-amber-50 to-orange-50/70 border border-amber-200/90 text-amber-950 hover:brightness-98 transition cursor-pointer"
      >
        <div className="flex items-center gap-2 min-w-0">
          <span className="px-2 py-0.5 rounded-full bg-amber-600 text-white text-[10px] font-extrabold shrink-0">
            {isMarathi ? 'ताजी सूचना' : 'LATEST'}
          </span>
          <span className="text-xs font-bold truncate">
            {latestNotification
              ? latestNotification.title
              : isMarathi
              ? 'नवीन सूचना पाहण्यासाठी क्लिक करा'
              : 'Tap to view society notices'}
          </span>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {noticeCount > 0 && (
            <span className="px-1.5 py-0.5 rounded-full bg-rose-600 text-white text-[10px] font-black tabular-nums">
              {fmtNum(noticeCount)}
            </span>
          )}
          <ChevronRight className="w-4 h-4 text-amber-700" />
        </div>
      </button>

      {/* Rent Entry Action Prompt: Tenant Info & Agreement Upload */}
      <TenantSelfSubmitCard
        leases={userLeases}
        actorName={actorName}
        onUpdated={loadMyFlatLeases}
      />

      {/* Live Pending Amount Card from society_accounts */}
      <motion.button
        type="button"
        whileTap={{ scale: 0.99 }}
        onClick={() => navigate('/my-dues')}
        className="w-full text-left rounded-2xl sm:rounded-3xl bg-gradient-to-r from-indigo-600 via-indigo-700 to-violet-700 text-white p-3.5 sm:p-4 shadow-md hover:shadow-lg transition cursor-pointer flex items-center justify-between gap-3"
      >
        <div>
          <div className="text-[11px] font-semibold text-indigo-100">
            {isMarathi
              ? 'थकबाकी (क्लिक करून भरा व जुने रेकॉर्ड पहा)'
              : 'Pending Dues (Tap to pay & view history)'}
          </div>
          <div className="text-2xl sm:text-3xl font-black tracking-tight tabular-nums mt-0.5">
            {loadingPending
              ? '...'
              : formatINR(pendingAmount, { marathiDigits: isMarathi })}
          </div>
        </div>
        <div className="px-3 py-1.5 rounded-xl bg-white/15 hover:bg-white/25 text-xs font-extrabold flex items-center gap-1 shrink-0">
          <span>{isMarathi ? 'पाहा / भरा' : 'View / Pay'}</span>
          <ChevronRight className="w-4 h-4" />
        </div>
      </motion.button>

      {/* SECTION 1: Management Cards */}
      {managementCards.length > 0 && (
        <section className="space-y-2">
          <div className="flex items-center justify-between px-0.5">
            <h2 className="text-xs font-extrabold text-slate-800 tracking-wide">
              {isMarathi ? 'व्यवस्थापन कार्ड्स (Management Cards)' : 'Management Cards'}
            </h2>
            <span className="text-[10px] font-bold text-indigo-600">
              {fmtNum(managementCards.length)}
            </span>
          </div>

          <div className="grid grid-cols-3 lg:grid-cols-5 gap-1.5 sm:gap-2">
            {managementCards.map((item) => (
              <UniformCard
                key={item.id}
                item={item}
                fmtNum={fmtNum}
                onSelect={handleCardSelect}
              />
            ))}
          </div>
        </section>
      )}

      {/* SECTION 2: Public Cards (Split into Member Services & Common/Emergency Services) */}
      <section className="space-y-2.5">
        <div className="flex items-center justify-between px-0.5">
          <h2 className="text-xs font-extrabold text-slate-800 tracking-wide">
            {isMarathi ? 'सार्वजनिक कार्ड्स (Public Cards)' : 'Public Cards'}
          </h2>
        </div>

        {/* 2A: Member / Resident Services */}
        <div className="space-y-1.5">
          <div className="text-[11px] font-bold text-slate-500 px-0.5">
            {isMarathi ? 'सभासद सेवा' : 'Member Services'}
          </div>

          {/* Mobile: 3 per row, excludes My Dues & Helpdesk already in Bottom Nav */}
          <div className="grid grid-cols-3 gap-1.5 md:hidden">
            {mobileMemberCards.map((item) => (
              <UniformCard
                key={item.id}
                item={item}
                fmtNum={fmtNum}
                onSelect={handleCardSelect}
              />
            ))}
          </div>

          {/* Desktop: includes My Dues & Helpdesk as well */}
          <div className="hidden md:grid md:grid-cols-3 lg:grid-cols-5 gap-2">
            {memberServiceCards.map((item) => (
              <UniformCard
                key={`d-${item.id}`}
                item={item}
                fmtNum={fmtNum}
                onSelect={handleCardSelect}
              />
            ))}
          </div>
        </div>

        {/* 2B: Common & Emergency Services */}
        <div className="space-y-1.5">
          <div className="text-[11px] font-bold text-slate-500 px-0.5">
            {isMarathi
              ? 'सामान्य व आपत्कालीन सेवा (Blood, Vehicle, Directory)'
              : 'Common & Emergency (Blood, Vehicle, Directory)'}
          </div>

          <div className="grid grid-cols-3 gap-1.5 sm:gap-2">
            {commonServiceCards.map((item) => (
              <UniformCard
                key={item.id}
                item={item}
                fmtNum={fmtNum}
                onSelect={handleCardSelect}
              />
            ))}
          </div>
        </div>
      </section>

      {/* SECTION 3: Quick Cards */}
      <section>
        <div className="text-xs font-extrabold text-slate-800 mb-2 px-0.5">
          {isMarathi ? 'जलद कार्ड्स (Quick Cards)' : 'Quick Cards'}
        </div>
        <div className="flex gap-2.5 overflow-x-auto no-scrollbar pb-1 snap-x">
          {horizontalCards.map((card) => (
            <motion.button
              key={card.id}
              type="button"
              whileHover={{ y: -2 }}
              whileTap={{ scale: 0.98 }}
              onClick={() => handleCardSelect(card)}
              className="min-w-[215px] sm:min-w-[245px] snap-start rounded-2xl bg-gradient-to-br from-white to-slate-50/80 border border-slate-200 p-3 shadow-2xs hover:border-indigo-300 hover:shadow-sm transition text-left flex flex-col justify-between gap-1.5 cursor-pointer shrink-0"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-extrabold text-slate-900 truncate">
                  {card.title}
                </span>
                <span className="px-2 py-0.5 rounded-full bg-indigo-50 text-indigo-700 text-[10px] font-extrabold shrink-0">
                  {card.badge}
                </span>
              </div>
              <span className="text-[11px] text-slate-500 truncate">{card.sub}</span>
            </motion.button>
          ))}
        </div>
      </section>

      <BloodDirectoryModal
        open={directoryModalOpen}
        onClose={() => setDirectoryModalOpen(false)}
        records={directoryRecords}
        loading={loadingDirectory}
      />

      <VehicleSearchModal
        open={vehicleModalOpen}
        onClose={() => setVehicleModalOpen(false)}
        records={directoryRecords}
        loading={loadingDirectory}
      />
    </div>
  );
}
