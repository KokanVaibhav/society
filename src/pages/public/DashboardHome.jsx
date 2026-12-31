// src/pages/public/DashboardHome.jsx
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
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
  UserCheck,
} from 'lucide-react';
import { supabase } from '../../config/supabaseClient';
import { useAuth } from '../../context/AuthContext';
import { useLanguage } from '../../context/LanguageContext';
import { usePermission } from '../../hooks/usePermission';
import { useSocietyDirectory } from '../../hooks/useSocietyDirectory';
import { fetchAllSocietyAccounts } from '../../utils/accounts/accountsHelpers';
import { formatINR, toMarathiDigits } from '../../utils/formatters';
import { buildPollResults, isPollClosed, normalizePollAudience } from '../../utils/pollHelpers';
import { buildCustodyDataset, normalizeKey } from '../../utils/reports/custodyHelpers';
import { showError, showSuccess, showWarning } from '../../utils/alert';
import TenantSelfSubmitCard from '../../components/rent/TenantSelfSubmitCard';
import BloodDirectoryModal from '../../components/dashboard/BloodDirectoryModal';
import VehicleSearchModal from '../../components/dashboard/VehicleSearchModal';
import NotificationBell from '../../components/notifications/NotificationBell';
import DashboardPollCard from '../../components/dashboard/DashboardPollCard';
import DashboardBirthdayCard from '../../components/dashboard/DashboardBirthdayCard';
import DashboardUniformCard from '../../components/dashboard/DashboardUniformCard';

// [SECTION: HELPERS START]
function buildFlatCandidates(rawFlat) {
  const clean = String(rawFlat || '').trim();
  if (!clean) return [];
  const num = Number(clean);
  if (Number.isNaN(num) || num <= 0) return [clean];
  const asNum = String(num);
  return Array.from(new Set([clean, asNum, asNum.padStart(3, '0')]));
}

function getTodayMonthDay() {
  const now = new Date();
  const mm = String(now.getMonth() + 1).padStart(2, '0');
  const dd = String(now.getDate()).padStart(2, '0');
  return `${mm}-${dd}`;
}

function matchesTodayBirthday(dateStr, todayMd) {
  if (!dateStr) return false;
  const parts = String(dateStr).slice(0, 10).split('-');
  if (parts.length !== 3) return false;
  return `${parts[1]}-${parts[2]}` === todayMd;
}
// [SECTION: HELPERS END]

export default function DashboardHome() {
  // [SECTION: AUTH & STATE START]
  const { user, profile, flats, activeFlat, activeRole } = useAuth();
  const { isMarathi, t } = useLanguage();
  const { canView } = usePermission(activeRole);
  const navigate = useNavigate();

  const [directoryModalOpen, setDirectoryModalOpen] = useState(false);
  const [vehicleModalOpen, setVehicleModalOpen] = useState(false);
  const [latestNotification, setLatestNotification] = useState(null);
  const [noticeCount, setNoticeCount] = useState(0);

  const [pendingAmount, setPendingAmount] = useState(0);
  const [loadingPending, setLoadingPending] = useState(false);
  const [userLeases, setUserLeases] = useState([]);

  const [myCashInHand, setMyCashInHand] = useState(null);
  const [advanceSummary, setAdvanceSummary] = useState(null);

  const [activePoll, setActivePoll] = useState(null);
  const [pollOptions, setPollOptions] = useState([]);
  const [pollVotes, setPollVotes] = useState([]);
  const [votingOptId, setVotingOptId] = useState('');
  const [birthdaysToday, setBirthdaysToday] = useState([]);

  const { directoryRecords, loadingDirectory } = useSocietyDirectory({ isMarathi });

  const displayName = profile?.full_name || (isMarathi ? 'सभासद' : 'Member');
  const actorName = profile?.full_name || user?.email || 'Member';
  const flatBadge = activeFlat ? (isMarathi ? toMarathiDigits(activeFlat) : activeFlat) : '-';
  const fmtNum = (val) => (isMarathi ? toMarathiDigits(val) : String(val));

  const roleUpper = String(activeRole || '').toUpperCase();
  const isCommitteeMember =
    roleUpper === 'SUPERADMIN' ||
    String(profile?.member_type || '').toLowerCase() === 'committee';

  const canSeeCashInHand =
    roleUpper === 'SUPERADMIN' || canView('accounts') || canView('cashbook');
  // [SECTION: AUTH & STATE END]

  // [SECTION: NOTICES, POLLS, BIRTHDAYS & LEASES START]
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

  const loadActivePoll = useCallback(async () => {
    const { data: pollsData, error } = await supabase
      .from('polls')
      .select('*')
      .eq('is_active', true)
      .order('created_at', { ascending: false })
      .limit(5);

    if (error || !Array.isArray(pollsData) || pollsData.length === 0) {
      setActivePoll(null);
      setPollOptions([]);
      setPollVotes([]);
      return;
    }

    const eligible = pollsData.find((p) => {
      if (isPollClosed(p)) return false;
      const aud = normalizePollAudience(p.audience);
      return aud === 'ALL_RESIDENTS' || isCommitteeMember;
    });

    if (!eligible) {
      setActivePoll(null);
      setPollOptions([]);
      setPollVotes([]);
      return;
    }

    setActivePoll(eligible);

    const [{ data: opts }, { data: votes }] = await Promise.all([
      supabase
        .from('poll_options')
        .select('*')
        .eq('poll_id', eligible.id)
        .order('sort_order', { ascending: true }),
      supabase.from('poll_votes').select('*').eq('poll_id', eligible.id),
    ]);

    setPollOptions(Array.isArray(opts) ? opts : []);
    setPollVotes(Array.isArray(votes) ? votes : []);
  }, [isCommitteeMember]);

  useEffect(() => {
    loadActivePoll();
  }, [loadActivePoll]);

  useEffect(() => {
    let active = true;
    const todayMd = getTodayMonthDay();

    (async () => {
      const [{ data: profilesData }, { data: familyData }, { data: flatsData }] =
        await Promise.all([
          supabase.from('user_profiles').select('id, full_name, birth_date, status'),
          supabase.from('family_members').select('id, user_id, flat_no, name, dob, status'),
          supabase.from('user_flats').select('user_id, flat_no, is_primary'),
        ]);

      if (!active) return;

      const flatByUser = new Map();
      (flatsData || []).forEach((f) => {
        if (!flatByUser.has(f.user_id) || f.is_primary) {
          flatByUser.set(f.user_id, f.flat_no);
        }
      });

      const list = [];
      (profilesData || []).forEach((p) => {
        if (String(p.status || '').toLowerCase() === 'deleted') return;
        if (matchesTodayBirthday(p.birth_date, todayMd)) {
          list.push({
            id: `u-${p.id}`,
            name: p.full_name || (isMarathi ? 'सभासद' : 'Member'),
            flatNo: flatByUser.get(p.id) || '',
            tag: isMarathi ? 'मुख्य' : 'Member',
          });
        }
      });

      (familyData || []).forEach((m) => {
        if (String(m.status || '').toLowerCase() === 'deleted') return;
        if (matchesTodayBirthday(m.dob, todayMd)) {
          list.push({
            id: `f-${m.id}`,
            name: m.name || (isMarathi ? 'कुटुंब सदस्य' : 'Family'),
            flatNo: m.flat_no || flatByUser.get(m.user_id) || '',
            tag: isMarathi ? 'कुटुंब' : 'Family',
          });
        }
      });

      setBirthdaysToday(list);
    })();

    return () => {
      active = false;
    };
  }, [isMarathi]);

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
        : Array.from(new Set((flats || []).flatMap((f) => buildFlatCandidates(f?.flat_no))));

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
  // [SECTION: NOTICES, POLLS, BIRTHDAYS & LEASES END]

  // [SECTION: CASH IN HAND & OPEN ADVANCE SUMMARY START]
  useEffect(() => {
    if (!user?.id) {
      setMyCashInHand(null);
      setAdvanceSummary(null);
      return;
    }

    let active = true;
    const currentYr = String(new Date().getFullYear());

    (async () => {
      const [{ data: accRows, error: accErr }, { data: balRows }, { data: profRows }] =
        await Promise.all([
          fetchAllSocietyAccounts(),
          supabase.from('opening_balances').select('*').order('fiscal_year', { ascending: false }),
          supabase.from('user_profiles').select('id, email, full_name'),
        ]);

      if (!active) return;

      if (accErr || !Array.isArray(accRows)) {
        setMyCashInHand(null);
        setAdvanceSummary(null);
        return;
      }

      const profilesByEmail = {};
      const profilesById = {};
      (profRows || []).forEach((p) => {
        const name = String(p.full_name || '').trim();
        if (p.email && name) profilesByEmail[normalizeKey(p.email)] = name;
        if (p.id && name) profilesById[String(p.id)] = name;
      });

      // Open Advance: सर्व वर्षांतील शिल्लक मोजण्यासाठी paymentYearFilter = 'ALL'
      const { advanceLedger } = buildCustodyDataset({
        records: accRows,
        openingRows: Array.isArray(balRows) ? balRows : [],
        yearFilter: 'ALL',
        paymentYearFilter: 'ALL',
        statusFilter: 'ALL',
        profilesByEmail,
        profilesById,
      });

      const uidStr = String(user.id);
      const myHolder = (advanceLedger?.holders || []).find(
        (h) => String(h.userId) === uidStr
      );

      if (canSeeCashInHand) {
        const totalOpen = Number(advanceLedger?.totals?.totalBalance || 0);
        const cashOpen = Number(advanceLedger?.totals?.cashBalance || 0);
        const bankOpen = Number(advanceLedger?.totals?.bankBalance || 0);
        setAdvanceSummary(
          totalOpen !== 0 || cashOpen !== 0 || bankOpen !== 0
            ? { mode: 'admin', totalBalance: totalOpen, cashBalance: cashOpen, bankBalance: bankOpen }
            : null
        );
      } else if (myHolder) {
        const totalOpen = Number(myHolder.totalBalance || 0);
        const cashOpen = Number(myHolder.cash?.balance || 0);
        const bankOpen = Number(myHolder.bank?.balance || 0);
        setAdvanceSummary(
          totalOpen !== 0 || cashOpen !== 0 || bankOpen !== 0
            ? { mode: 'member', totalBalance: totalOpen, cashBalance: cashOpen, bankBalance: bankOpen }
            : null
        );
      } else {
        setAdvanceSummary(null);
      }

      if (!canSeeCashInHand) {
        setMyCashInHand(null);
        return;
      }

      const { custodyRows } = buildCustodyDataset({
        records: accRows,
        openingRows: Array.isArray(balRows) ? balRows : [],
        yearFilter: 'ALL',
        paymentYearFilter: currentYr,
        statusFilter: 'ALL',
        profilesByEmail,
        profilesById,
      });

      const emailKey = normalizeKey(user?.email || profile?.email);
      const idKey = normalizeKey(user?.id);
      const nameKey = normalizeKey(profile?.full_name);

      const matched = custodyRows.find((r) => {
        const k = normalizeKey(r.userKey);
        const u = normalizeKey(r.user);
        if (idKey && k === idKey) return true;
        if (emailKey && k === emailKey) return true;
        if (nameKey && (u === nameKey || k === nameKey)) return true;
        return false;
      });

      const amount = Number(matched?.cashInHand || 0);
      setMyCashInHand(amount !== 0 ? amount : null);
    })();

    return () => {
      active = false;
    };
  }, [canSeeCashInHand, user?.id, user?.email, profile?.email, profile?.full_name]);
  // [SECTION: CASH IN HAND & OPEN ADVANCE SUMMARY END]

  // [SECTION: POLL & CARDS START]
  const myPollVote = useMemo(() => {
    if (!activePoll) return null;
    const isCommittee = normalizePollAudience(activePoll.audience) === 'COMMITTEE';
    const cleanFlat = String(activeFlat || '').trim().toLowerCase();

    return pollVotes.find((v) => {
      if (!isCommittee && cleanFlat && v.voter_flat_no) {
        return String(v.voter_flat_no).trim().toLowerCase() === cleanFlat;
      }
      return v.voter_user_id === user?.id;
    });
  }, [activePoll, pollVotes, activeFlat, user?.id]);

  const pollResults = useMemo(
    () => buildPollResults(pollOptions, pollVotes),
    [pollOptions, pollVotes]
  );

  const handleDashboardVote = async (optionId) => {
    if (!activePoll || !user?.id || isPollClosed(activePoll) || votingOptId) return;

    const isCommittee = normalizePollAudience(activePoll.audience) === 'COMMITTEE';
    const voterFlatNo = isCommittee ? null : activeFlat || null;

    if (!isCommittee && !voterFlatNo) {
      showWarning(
        isMarathi ? 'रूम नंबर सापडला नाही' : 'Flat Missing',
        isMarathi ? 'मतदानासाठी रूम/फ्लॅट मॅपिंग आवश्यक आहे.' : 'Active flat is required.'
      );
      return;
    }

    setVotingOptId(optionId);
    try {
      if (myPollVote?.id) {
        if (myPollVote.option_id === optionId) return;
        const { data, error } = await supabase
          .from('poll_votes')
          .update({ option_id: optionId })
          .eq('id', myPollVote.id)
          .select('id, option_id')
          .single();
        if (error) throw error;
        if (!data) throw new Error('Vote update blocked by policy');
        showSuccess(isMarathi ? 'तुमचे मत बदलले गेले!' : 'Vote updated!');
      } else {
        const { error } = await supabase.from('poll_votes').insert({
          poll_id: activePoll.id,
          option_id: optionId,
          voter_user_id: user.id,
          voter_flat_no: voterFlatNo,
        });
        if (error) throw error;
        showSuccess(isMarathi ? 'तुमचे मत नोंदवले गेले!' : 'Vote recorded!');
      }
      await loadActivePoll();
    } catch (err) {
      showError(isMarathi ? 'मत नोंदवता आले नाही' : 'Vote failed', err?.message);
    } finally {
      setVotingOptId('');
    }
  };

  const isAdminUser =
    ['SUPERADMIN', 'ADMIN', 'TREASURER', 'COMMITTEE'].includes(roleUpper) ||
    canView('accounts') ||
    canView('pending_dues') ||
    canView('rent_noc') ||
    canView('cashbook') ||
    canView('investments');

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

  const commonServiceCards = useMemo(
    () => [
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
    ],
    [isMarathi]
  );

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
    if (typeof item.action === 'function') return item.action();
    if (item.to) navigate(item.to);
  };

  const showCashBanner = canSeeCashInHand && myCashInHand !== null;
  const showAdvanceBanner = advanceSummary !== null;
  const summaryGridCols =
    showCashBanner && showAdvanceBanner
      ? 'grid-cols-1 md:grid-cols-3'
      : showCashBanner || showAdvanceBanner
      ? 'grid-cols-1 md:grid-cols-2'
      : 'grid-cols-1';
  // [SECTION: POLL & CARDS END]

  return (
    <div className="space-y-3 sm:space-y-4">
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

      <button
        type="button"
        onClick={() => navigate(latestNotification?.route_to || '/notices')}
        className="w-full text-left flex items-center justify-between gap-2 px-3 py-2 rounded-xl sm:rounded-2xl bg-gradient-to-r from-amber-50 to-orange-50/70 border border-amber-200/90 text-amber-950 hover:brightness-98 transition cursor-pointer"
      >
        <div className="flex items-center gap-2 min-w-0">
          <span className="px-2 py-0.5 rounded-full bg-amber-600 text-white text-[10px] font-extrabold shrink-0">
            {isMarathi ? 'ताजी सूचना' : 'LATEST'}
          </span>
          <span className="text-xs font-bold truncate">
            {latestNotification?.title ||
              (isMarathi ? 'नवीन सूचना पाहण्यासाठी क्लिक करा' : 'Tap to view society notices')}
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

      <DashboardBirthdayCard birthdays={birthdaysToday} isMarathi={isMarathi} fmtNum={fmtNum} />

      <DashboardPollCard
        poll={activePoll}
        results={pollResults}
        myVote={myPollVote}
        votingOptId={votingOptId}
        isMarathi={isMarathi}
        fmtNum={fmtNum}
        onVote={handleDashboardVote}
        onOpenAll={() => navigate('/polls')}
      />

      <TenantSelfSubmitCard
        leases={userLeases}
        actorName={actorName}
        onUpdated={loadMyFlatLeases}
      />

      {/* [SECTION: SUMMARY CARDS START] */}
      <div className={`grid gap-2.5 ${summaryGridCols}`}>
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
              {loadingPending ? '...' : formatINR(pendingAmount, { marathiDigits: isMarathi })}
            </div>
          </div>
          <div className="px-3 py-1.5 rounded-xl bg-white/15 hover:bg-white/25 text-xs font-extrabold flex items-center gap-1 shrink-0">
            <span>{isMarathi ? 'पाहा / भरा' : 'View / Pay'}</span>
            <ChevronRight className="w-4 h-4" />
          </div>
        </motion.button>

        {showCashBanner && (
          <motion.button
            type="button"
            whileTap={{ scale: 0.99 }}
            onClick={() => navigate('/admin/accounts')}
            className={`w-full text-left rounded-2xl sm:rounded-3xl text-white p-3.5 sm:p-4 shadow-md hover:shadow-lg transition cursor-pointer flex items-center justify-between gap-3 ${
              myCashInHand < 0
                ? 'bg-gradient-to-r from-rose-600 via-rose-700 to-amber-700'
                : 'bg-gradient-to-r from-amber-600 via-amber-700 to-orange-700'
            }`}
          >
            <div>
              <div className="text-[11px] font-semibold text-amber-100 flex items-center gap-1.5">
                <Wallet className="w-3.5 h-3.5 shrink-0" />
                <span>
                  {isMarathi
                    ? 'तुमचा रोख ताबा (Cash in Hand)'
                    : 'Your Cash in Hand'}
                </span>
              </div>
              <div className="text-2xl sm:text-3xl font-black tracking-tight tabular-nums mt-0.5">
                {formatINR(myCashInHand, { marathiDigits: isMarathi })}
              </div>
            </div>
            <div className="px-3 py-1.5 rounded-xl bg-white/15 hover:bg-white/25 text-xs font-extrabold flex items-center gap-1 shrink-0">
              <span>{isMarathi ? 'हिशोब' : 'Accounts'}</span>
              <ChevronRight className="w-4 h-4" />
            </div>
          </motion.button>
        )}

        {showAdvanceBanner && (
          <motion.button
            type="button"
            whileTap={{ scale: 0.99 }}
            // DashboardHome_2.jsx — Advance card onClick
            onClick={() => navigate('/admin/accounts?tab=advances', { state: { tab: 'advances' } })}
            className="w-full text-left rounded-2xl sm:rounded-3xl bg-gradient-to-r from-sky-600 via-sky-700 to-indigo-700 text-white p-3.5 sm:p-4 shadow-md hover:shadow-lg transition cursor-pointer flex items-center justify-between gap-3"
          >
            <div className="min-w-0">
              <div className="text-[11px] font-semibold text-sky-100 flex items-center gap-1.5">
                <UserCheck className="w-3.5 h-3.5 shrink-0" />
                <span className="truncate">
                  {advanceSummary.mode === 'admin'
                    ? isMarathi
                      ? 'एकूण Open Advance (Cash + Bank)'
                      : 'Total Open Advance (Cash + Bank)'
                    : isMarathi
                    ? 'तुमचा Open Advance'
                    : 'Your Open Advance'}
                </span>
              </div>
              <div className="text-2xl sm:text-3xl font-black tracking-tight tabular-nums mt-0.5">
                {formatINR(advanceSummary.totalBalance, { marathiDigits: isMarathi })}
              </div>
              <div className="text-[10px] text-sky-100/90 tabular-nums mt-0.5">
                Cash: {formatINR(advanceSummary.cashBalance, { marathiDigits: isMarathi })} • Bank:{' '}
                {formatINR(advanceSummary.bankBalance, { marathiDigits: isMarathi })}
              </div>
            </div>
            <div className="px-3 py-1.5 rounded-xl bg-white/15 hover:bg-white/25 text-xs font-extrabold flex items-center gap-1 shrink-0">
              <span>{isMarathi ? 'अ‍ॅडव्हान्स' : 'Advances'}</span>
              <ChevronRight className="w-4 h-4" />
            </div>
          </motion.button>
        )}
      </div>
      {/* [SECTION: SUMMARY CARDS END] */}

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
              <DashboardUniformCard
                key={item.id}
                item={item}
                fmtNum={fmtNum}
                onSelect={handleCardSelect}
              />
            ))}
          </div>
        </section>
      )}

      <section className="space-y-2.5">
        <div className="flex items-center justify-between px-0.5">
          <h2 className="text-xs font-extrabold text-slate-800 tracking-wide">
            {isMarathi ? 'सार्वजनिक कार्ड्स (Public Cards)' : 'Public Cards'}
          </h2>
        </div>

        <div className="space-y-1.5">
          <div className="text-[11px] font-bold text-slate-500 px-0.5">
            {isMarathi ? 'सभासद सेवा' : 'Member Services'}
          </div>
          <div className="grid grid-cols-3 gap-1.5 md:hidden">
            {mobileMemberCards.map((item) => (
              <DashboardUniformCard
                key={item.id}
                item={item}
                fmtNum={fmtNum}
                onSelect={handleCardSelect}
              />
            ))}
          </div>
          <div className="hidden md:grid md:grid-cols-3 lg:grid-cols-5 gap-2">
            {memberServiceCards.map((item) => (
              <DashboardUniformCard
                key={`d-${item.id}`}
                item={item}
                fmtNum={fmtNum}
                onSelect={handleCardSelect}
              />
            ))}
          </div>
        </div>

        <div className="space-y-1.5">
          <div className="text-[11px] font-bold text-slate-500 px-0.5">
            {isMarathi
              ? 'सामान्य व आपत्कालीन सेवा (Blood, Vehicle, Directory)'
              : 'Common & Emergency (Blood, Vehicle, Directory)'}
          </div>
          <div className="grid grid-cols-3 gap-1.5 sm:gap-2">
            {commonServiceCards.map((item) => (
              <DashboardUniformCard
                key={item.id}
                item={item}
                fmtNum={fmtNum}
                onSelect={handleCardSelect}
              />
            ))}
          </div>
        </div>
      </section>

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
