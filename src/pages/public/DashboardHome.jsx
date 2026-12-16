// src/pages/public/DashboardHome.jsx
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import {
  Wallet,
  Megaphone,
  Droplets,
  MessageSquareWarning,
  FileText,
  Users,
  ChevronRight,
  Car,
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

export default function DashboardHome() {
  const { user, profile, flats, activeFlat, activeRole } = useAuth();
  const { isMarathi, t } = useLanguage();
  const { canView } = usePermission(activeRole);
  const navigate = useNavigate();

  const [directoryModalOpen, setDirectoryModalOpen] = useState(false);
  const [vehicleModalOpen, setVehicleModalOpen] = useState(false);
  const [latestNotification, setLatestNotification] = useState(null);

  const [pendingAmount, setPendingAmount] = useState(0);
  const [loadingPending, setLoadingPending] = useState(false);
  const [userLeases, setUserLeases] = useState([]);

  const { directoryRecords, loadingDirectory } = useSocietyDirectory({ isMarathi });

  const displayName = profile?.full_name || (isMarathi ? 'सभासद' : 'Member');
  const actorName = profile?.full_name || user?.email || 'Member';
  const flatBadge = activeFlat ? (isMarathi ? toMarathiDigits(activeFlat) : activeFlat) : '-';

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

  const compactTiles = useMemo(() => {
    const base = [
      {
        id: 'dues',
        module: 'my_dues',
        to: '/my-dues',
        label: t('dues'),
        icon: Wallet,
        tone: 'bg-indigo-50 text-indigo-700 border-indigo-200',
      },
      {
        id: 'blood',
        module: 'directory',
        action: () => setDirectoryModalOpen(true),
        label: isMarathi ? 'ब्लड व फोन' : 'Blood & Call',
        icon: Droplets,
        tone: 'bg-rose-50 text-rose-700 border-rose-200',
      },
      {
        id: 'vehicle',
        module: 'directory',
        action: () => setVehicleModalOpen(true),
        label: isMarathi ? 'वाहन शोध' : 'Vehicle Search',
        icon: Car,
        tone: 'bg-violet-50 text-violet-700 border-violet-200',
      },
      {
        id: 'notices',
        module: 'notices',
        to: '/notices',
        label: t('notices'),
        icon: Megaphone,
        tone: 'bg-amber-50 text-amber-800 border-amber-200',
      },
      {
        id: 'helpdesk',
        module: 'helpdesk',
        to: '/helpdesk',
        label: t('helpdesk'),
        icon: MessageSquareWarning,
        tone: 'bg-sky-50 text-sky-700 border-sky-200',
      },
      {
        id: 'profile',
        module: 'profile',
        to: '/profile',
        label: t('profile'),
        icon: FileText,
        tone: 'bg-teal-50 text-teal-700 border-teal-200',
      },
    ].filter((item) => canView(item.module));

    if (userLeases.length > 0) {
      base.push({
        id: 'tenant_history',
        to: '/tenant-history',
        label: isMarathi ? 'भाडेकरू' : 'Tenants',
        icon: Users,
        tone: 'bg-emerald-50 text-emerald-700 border-emerald-200',
      });
    }

    return base;
  }, [canView, isMarathi, t, userLeases.length]);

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

  const handleLatestStripClick = () => {
    if (latestNotification?.route_to) {
      navigate(latestNotification.route_to);
    } else {
      navigate('/notices');
    }
  };

  return (
    <div className="space-y-4">
      {/* Top Bar: Greeting + Notification Bell */}
      <div className="flex items-center justify-between gap-2 bg-white border border-slate-200/90 rounded-2xl px-4 py-3 shadow-2xs relative">
        <div className="min-w-0">
          <div className="text-xs font-semibold text-indigo-600">
            {t('appName')} • {t('flatLabel')} {flatBadge}
          </div>
          <h1 className="text-base sm:text-lg font-extrabold text-slate-900 truncate">
            {t('welcomeUser', { name: displayName })}
          </h1>
        </div>

        <NotificationBell
          onNavigate={(route) => navigate(route)}
          onLatestChange={setLatestNotification}
        />
      </div>

      {/* Latest Notice / Alert Strip */}
      <button
        type="button"
        onClick={handleLatestStripClick}
        className="w-full text-left flex items-center justify-between gap-2 px-3.5 py-2.5 rounded-2xl bg-amber-50 border border-amber-200/80 text-amber-950 hover:bg-amber-100/70 transition cursor-pointer"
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
        <ChevronRight className="w-4 h-4 shrink-0 text-amber-700" />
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
        className="w-full text-left rounded-3xl bg-gradient-to-r from-indigo-600 via-indigo-700 to-violet-700 text-white p-4 sm:p-5 shadow-md hover:shadow-lg transition cursor-pointer flex items-center justify-between gap-3"
      >
        <div>
          <div className="text-xs font-semibold text-indigo-100">
            {isMarathi
              ? 'थकबाकी (क्लिक करून भरा व जुने रेकॉर्ड पहा)'
              : 'Pending Dues (Tap to pay & view history)'}
          </div>
          <div className="text-3xl sm:text-4xl font-black tracking-tight tabular-nums mt-1">
            {loadingPending
              ? '...'
              : formatINR(pendingAmount, { marathiDigits: isMarathi })}
          </div>
        </div>
        <div className="px-3.5 py-2 rounded-2xl bg-white/15 hover:bg-white/25 text-xs font-extrabold flex items-center gap-1 shrink-0">
          <span>{isMarathi ? 'पाहा / भरा' : 'View / Pay'}</span>
          <ChevronRight className="w-4 h-4" />
        </div>
      </motion.button>

      {/* Compact Mobile-First Icon Tiles */}
      <div className="grid grid-cols-3 sm:grid-cols-4 gap-2.5">
        {compactTiles.map((tile) => {
          const Icon = tile.icon;
          const content = (
            <div
              className={`flex flex-col items-center justify-center text-center gap-1.5 p-3 rounded-2xl border ${tile.tone} hover:brightness-98 transition h-full`}
            >
              <Icon className="w-5 h-5 shrink-0" />
              <span className="text-[11px] font-extrabold leading-tight line-clamp-1">
                {tile.label}
              </span>
            </div>
          );

          if (tile.action) {
            return (
              <button
                key={tile.id}
                type="button"
                onClick={tile.action}
                className="cursor-pointer"
              >
                {content}
              </button>
            );
          }
          return (
            <Link key={tile.id} to={tile.to}>
              {content}
            </Link>
          );
        })}
      </div>

      {/* Horizontal Scrolling Cards */}
      <div>
        <div className="text-xs font-extrabold text-slate-600 mb-2 px-0.5">
          {isMarathi ? 'जलद कार्ड्स' : 'Quick Cards'}
        </div>
        <div className="flex gap-3 overflow-x-auto pb-2 snap-x">
          {horizontalCards.map((card) => {
            const body = (
              <div className="min-w-[220px] sm:min-w-[250px] snap-start rounded-2xl bg-white border border-slate-200 p-3.5 shadow-2xs hover:border-indigo-300 transition flex flex-col justify-between gap-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-extrabold text-slate-900">
                    {card.title}
                  </span>
                  <span className="px-2 py-0.5 rounded-full bg-indigo-50 text-indigo-700 text-[10px] font-bold">
                    {card.badge}
                  </span>
                </div>
                <span className="text-[11px] text-slate-500">{card.sub}</span>
              </div>
            );

            if (card.action) {
              return (
                <button
                  key={card.id}
                  type="button"
                  onClick={card.action}
                  className="text-left cursor-pointer shrink-0"
                >
                  {body}
                </button>
              );
            }
            return (
              <Link key={card.id} to={card.to} className="shrink-0">
                {body}
              </Link>
            );
          })}
        </div>
      </div>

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
