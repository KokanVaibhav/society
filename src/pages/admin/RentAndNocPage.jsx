// src/pages/admin/RentAndNocPage.jsx
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  KeyRound,
  Plus,
  Search,
  CalendarClock,
  AlertCircle,
  CheckCircle2,
  Clock,
  FileText,
  ShieldCheck,
  MessageCircle,
  Pencil,
  UserCheck,
  ExternalLink,
  Eye,
  X,
  ZoomIn,
  ZoomOut,
  RotateCcw,
} from 'lucide-react';
import { supabase } from '../../config/supabaseClient';
import { useAuth } from '../../context/AuthContext';
import { useLanguage } from '../../context/LanguageContext';
import { analyzeRentRecord } from '../../utils/rentHelpers';
import RentEntryModal from '../../components/rent/RentEntryModal';
import {
  buildWhatsAppUrl,
  formatINR,
  formatShortDate,
  toMarathiDigits,
} from '../../utils/formatters';
import { showError, showSuccess } from '../../utils/alert';

const CHIP_FILTERS = [
  { key: 'ALL', mr: 'सर्व', en: 'All' },
  { key: 'ACTIVE', mr: 'Active', en: 'Active' },
  { key: 'PAID', mr: 'Paid', en: 'Paid' },
  { key: 'UNPAID', mr: 'Pending / Unpaid', en: 'Pending / Unpaid' },
  { key: 'EXPIRING', mr: '⏳ संपणारे', en: '⏳ Expiring' },
  { key: 'MISSING', mr: 'माहिती अपूर्ण', en: 'Missing Info' },
];

function getDriveFileId(url = '') {
  const str = String(url || '').trim();
  if (!str) return '';
  const dMatch = str.match(/\/d\/([a-zA-Z0-9_-]{10,})/);
  if (dMatch) return dMatch[1];
  const idMatch = str.match(/[?&]id=([a-zA-Z0-9_-]{10,})/);
  if (idMatch) return idMatch[1];
  return '';
}

function getEmbedUrl(rawUrl = '') {
  const str = String(rawUrl || '').trim();
  if (!str) return { url: '', type: 'none' };

  const driveId = getDriveFileId(str);
  if (driveId) {
    return {
      url: `https://drive.google.com/file/d/${driveId}/preview`,
      type: 'drive',
    };
  }

  const lower = str.toLowerCase();
  if (/\.(png|jpe?g|webp|gif)(\?.*)?$/.test(lower)) {
    return { url: str, type: 'image' };
  }

  return { url: str, type: 'iframe' };
}

export default function RentAndNocPage() {
  const { user, profile, activeRole } = useAuth();
  const { isMarathi, t } = useLanguage();

  const actorName = profile?.full_name || user?.email || activeRole || 'Admin';

  const [leases, setLeases] = useState([]);
  const [accounts, setAccounts] = useState([]);
  const [flats, setFlats] = useState([]);
  const [profiles, setProfiles] = useState([]);
  const [loading, setLoading] = useState(false);

  const [search, setSearch] = useState('');
  const [yearFilter, setYearFilter] = useState('ALL');
  const [chipFilter, setChipFilter] = useState('ALL');

  const [modalOpen, setModalOpen] = useState(false);
  const [editingRecord, setEditingRecord] = useState(null);
  const [markingPaidId, setMarkingPaidId] = useState(null);

  const [previewDoc, setPreviewDoc] = useState(null); // { url, title }
  const [zoom, setZoom] = useState(1);

  const loadRentData = useCallback(async () => {
    setLoading(true);
    const [
      { data: leaseRows, error: leaseErr },
      { data: accRows },
      { data: flatRows },
      { data: profRows },
    ] = await Promise.all([
      supabase
        .from('room_leases')
        .select('*')
        .order('created_at', { ascending: false }),
      supabase
        .from('society_accounts')
        .select('*')
        .eq('category', 'NOC Charges')
        .neq('status', 'Deleted'),
      supabase.from('user_flats').select('*'),
      supabase.from('user_profiles').select('id, full_name, mobile, email, status'),
    ]);

    setLoading(false);

    if (leaseErr) {
      showError(
        isMarathi ? 'भाडेकरू यादी लोड झाली नाही' : 'Failed to load rent records',
        leaseErr.message
      );
      return;
    }

    setLeases(Array.isArray(leaseRows) ? leaseRows : []);
    setAccounts(Array.isArray(accRows) ? accRows : []);
    setFlats(Array.isArray(flatRows) ? flatRows : []);
    setProfiles(Array.isArray(profRows) ? profRows : []);
  }, [isMarathi]);

  useEffect(() => {
    loadRentData();
  }, [loadRentData]);

  const flatOptions = useMemo(() => {
    const profileMap = {};
    profiles.forEach((p) => {
      profileMap[p.id] = p.full_name || '';
    });

    const seen = new Map();
    flats.forEach((f) => {
      const fNo = String(f.flat_no || '').trim();
      if (!fNo) return;
      if (!seen.has(fNo)) {
        seen.set(fNo, {
          flatNo: fNo,
          ownerName: profileMap[f.user_id] || '',
        });
      }
    });

    return Array.from(seen.values()).sort((a, b) =>
      String(a.flatNo).localeCompare(String(b.flatNo), undefined, { numeric: true })
    );
  }, [flats, profiles]);

  const nocAccountByLease = useMemo(() => {
    const map = {};
    leases.forEach((lease) => {
      const code = String(lease.record_code || '').trim();
      const flatNo = String(lease.flat_no || '').trim();

      const exactMatch =
        code &&
        accounts.find(
          (a) =>
            String(a.note || '').includes(code) ||
            String(a.description || '').includes(code)
        );

      const fallbackMatch =
        !exactMatch &&
        accounts.find(
          (a) =>
            String(a.flat_no || '').trim() === flatNo &&
            a.status === 'Pending'
        );

      map[lease.id] = exactMatch || fallbackMatch || null;
    });
    return map;
  }, [leases, accounts]);

  const enrichedLeases = useMemo(() => {
    return leases.map((rec) => {
      const analysis = analyzeRentRecord(rec, 30);
      const linkedAcc = nocAccountByLease[rec.id];
      const isPaid =
        linkedAcc?.status === 'Paid' ||
        String(rec.payment_status || '').toLowerCase() === 'paid';

      return {
        ...rec,
        ...analysis,
        linkedAcc,
        isPaid,
      };
    });
  }, [leases, nocAccountByLease]);

  const availableYears = useMemo(() => {
    const yrs = new Set();
    enrichedLeases.forEach((r) => {
      if (r.financial_year) {
        String(r.financial_year)
          .split(',')
          .map((y) => y.trim())
          .filter(Boolean)
          .forEach((y) => yrs.add(y));
      }
    });
    return Array.from(yrs).sort((a, b) => Number(b) - Number(a));
  }, [enrichedLeases]);

  const metrics = useMemo(() => {
    const activeFlats = enrichedLeases.filter((r) => r.isLeaseActive);
    const expiringSoon = enrichedLeases.filter((r) => r.isExpiringSoon);
    const missingInfo = enrichedLeases.filter((r) => r.isMissingInfo);
    const paidRows = enrichedLeases.filter((r) => r.isPaid);
    const unpaidRows = enrichedLeases.filter((r) => !r.isPaid && r.isLeaseActive);

    const collectedAmt = paidRows.reduce(
      (sum, r) => sum + (Number(r.linkedAcc?.amount || r.noc_amount) || 0),
      0
    );
    const pendingAmt = unpaidRows.reduce(
      (sum, r) => sum + (Number(r.linkedAcc?.amount || r.noc_amount) || 0),
      0
    );

    return {
      activeCount: activeFlats.length,
      expiringCount: expiringSoon.length,
      missingCount: missingInfo.length,
      paidCount: paidRows.length,
      unpaidCount: unpaidRows.length,
      collectedAmt,
      pendingAmt,
    };
  }, [enrichedLeases]);

  const filteredLeases = useMemo(() => {
    const q = search.trim().toLowerCase();
    return enrichedLeases.filter((r) => {
      const matchesYear =
        yearFilter === 'ALL' ||
        String(r.financial_year || '').includes(String(yearFilter));

      let matchesChip = true;
      if (chipFilter === 'ACTIVE') matchesChip = r.isLeaseActive;
      else if (chipFilter === 'PAID') matchesChip = r.isPaid;
      else if (chipFilter === 'UNPAID') matchesChip = !r.isPaid;
      else if (chipFilter === 'EXPIRING') matchesChip = r.isExpiringSoon;
      else if (chipFilter === 'MISSING') matchesChip = r.isMissingInfo;

      const matchesQuery =
        !q ||
        String(r.flat_no || '').toLowerCase().includes(q) ||
        String(r.owner_name || '').toLowerCase().includes(q) ||
        String(r.rent_person_name || '').toLowerCase().includes(q) ||
        String(r.record_code || '').toLowerCase().includes(q);

      return matchesYear && matchesChip && matchesQuery;
    });
  }, [enrichedLeases, yearFilter, chipFilter, search]);

  const handleMarkNocPaid = async (rec) => {
    if (rec.isPaid || markingPaidId === rec.id) return;
    setMarkingPaidId(rec.id);

    const todayStr = new Date().toISOString().slice(0, 10);
    const payYear = new Date().getFullYear();

    if (rec.linkedAcc?.id) {
      const { error: accErr } = await supabase
        .from('society_accounts')
        .update({
          status: 'Paid',
          mode: rec.linkedAcc.mode === 'Pending' ? 'Cash' : rec.linkedAcc.mode,
          payment_year: payYear,
          date: rec.linkedAcc.date || todayStr,
        })
        .eq('id', rec.linkedAcc.id);

      if (accErr) {
        setMarkingPaidId(null);
        showError(isMarathi ? 'NOC जमा झाले नाही' : 'Failed to mark NOC paid', accErr.message);
        return;
      }
    } else {
      const { error: insErr } = await supabase.from('society_accounts').insert({
        date: todayStr,
        year: Number(String(rec.financial_year || payYear).split(',')[0]) || payYear,
        payment_year: payYear,
        flat_no: String(rec.flat_no || '').trim(),
        type: 'Income',
        category: 'NOC Charges',
        amount: Number(rec.noc_amount) || 2000,
        mode: 'Cash',
        status: 'Paid',
        description: `Rent NOC Paid - ${rec.rent_person_name || rec.owner_name || ''}`.trim(),
        note: `Rent Record ${rec.record_code || ''}`.trim(),
        created_by: actorName,
      });

      if (insErr) {
        setMarkingPaidId(null);
        showError(isMarathi ? 'NOC जमा झाले नाही' : 'Failed to record NOC paid', insErr.message);
        return;
      }
    }

    const { error: leaseErr } = await supabase
      .from('room_leases')
      .update({
        payment_status: 'Paid',
        updated_by: actorName,
        updated_on: new Date().toISOString(),
      })
      .eq('id', rec.id);

    setMarkingPaidId(null);

    if (leaseErr) {
      showError(isMarathi ? 'स्टेटस अपडेट झाला नाही' : 'Lease status update failed', leaseErr.message);
      return;
    }

    showSuccess(
      isMarathi ? 'NOC जमा (Paid) नोंद झाली' : 'NOC Marked as Paid',
      isMarathi
        ? 'हिशोब व रोकड वहीत (Cashbook) जमा झाली आहे.'
        : 'Reflected in Accounts & Cashbook.'
    );
    loadRentData();
  };

  const handleReminderWhatsApp = (rec) => {
    const endLabel = formatShortDate(rec.end_date, {
      marathi: isMarathi,
      marathiDigits: isMarathi,
    });
    const msg = isMarathi
      ? `नमस्कार ${rec.owner_name || 'सभासद'}, खोली क्र. ${fmtNum(
          rec.flat_no
        )} च्या भाडेकरू कराराची मुदत ${endLabel} रोजी संपत आहे / NOC किंवा करार दस्तऐवज बाकी असल्यास कृपया अद्ययावत करा.`
      : `Hello ${rec.owner_name || 'Member'}, rental agreement for Flat ${
          rec.flat_no
        } ends on ${endLabel}. Please renew or submit pending NOC/agreement details.`;

    const url = buildWhatsAppUrl(rec.rent_person_mobile || '', msg);
    window.open(url, '_blank', 'noopener,noreferrer');
  };

  const fmtAmt = (v) => formatINR(v, { marathiDigits: isMarathi });
  const fmtNum = (v) => (isMarathi ? toMarathiDigits(v) : v);

  const openAgreementPreview = (rec) => {
    if (!rec?.agreement_file_link) return;
    setZoom(1);
    setPreviewDoc({
      url: rec.agreement_file_link,
      title: `${isMarathi ? 'करार प्रत' : 'Agreement'} • ${isMarathi ? 'खोली' : 'Flat'} ${fmtNum(rec.flat_no)}${rec.rent_person_name ? ` • ${rec.rent_person_name}` : ''}`,
    });
  };

  const embedInfo = previewDoc ? getEmbedUrl(previewDoc.url) : null;

  return (
    <div className="space-y-2 sm:space-y-2.5 text-xs">
      {/* Compact Top Bar: Single row on Mobile & Desktop */}
      <div className="bg-white rounded-xl sm:rounded-2xl border border-slate-200 px-2.5 py-1.5 sm:px-3.5 sm:py-2 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <div className="w-7 h-7 sm:w-8 sm:h-8 rounded-lg sm:rounded-xl bg-indigo-50 text-indigo-600 flex items-center justify-center shrink-0">
            <KeyRound className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <h1 className="text-sm sm:text-base font-extrabold text-slate-900 leading-tight truncate">
              {t('rent')}
            </h1>
            <p className="hidden sm:block text-[10px] text-slate-500 leading-tight truncate">
              {isMarathi
                ? '११-महिन्यांचे करार, NOC थकबाकी व घरमालक भाडेकरू माहिती ट्रॅकिंग'
                : '11-month leases, NOC dues & owner-submitted tenant records'}
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => {
            setEditingRecord(null);
            setModalOpen(true);
          }}
          className="inline-flex items-center gap-1 px-2.5 py-1.5 sm:px-3.5 sm:py-1.5 rounded-lg sm:rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-[11px] sm:text-xs font-extrabold shadow-2xs cursor-pointer shrink-0 whitespace-nowrap"
        >
          <Plus className="w-3.5 h-3.5" />
          <span>{isMarathi ? 'नवीन नोंद' : 'New Entry'}</span>
        </button>
      </div>

      {/* Search + Year Filter */}
      <div className="grid grid-cols-3 sm:grid-cols-4 gap-1.5 sm:gap-2">
        <div className="col-span-2 sm:col-span-3 relative">
          <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={
              isMarathi
                ? 'फ्लॅट नं., घरमालक किंवा भाडेकरू शोधा...'
                : 'Search flat no., owner or tenant...'
            }
            className="w-full pl-8 pr-2.5 py-1.5 rounded-lg sm:rounded-xl border border-slate-200 bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
          />
        </div>

        <div>
          <select
            value={yearFilter}
            onChange={(e) => setYearFilter(e.target.value)}
            className="w-full px-2 py-1.5 rounded-lg sm:rounded-xl border border-slate-200 bg-white font-bold text-slate-800 cursor-pointer"
          >
            <option value="ALL">{isMarathi ? 'सर्व वर्षे' : 'All Years'}</option>
            {availableYears.map((yr) => (
              <option key={yr} value={yr}>
                {fmtNum(yr)}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Compact Summary Cards */}
      <div className="flex sm:grid sm:grid-cols-5 gap-2 overflow-x-auto no-scrollbar snap-x snap-mandatory pb-0.5 sm:pb-0">
        <div className="min-w-[126px] sm:min-w-0 snap-start shrink-0 sm:shrink rounded-xl bg-indigo-50/80 border-t-4 border-indigo-600 px-2.5 py-1.5">
          <div className="text-[9px] font-extrabold text-slate-500 uppercase truncate">
            {isMarathi ? 'भाडेकरू खोल्या' : 'Active Flats'}
          </div>
          <div className="flex items-baseline gap-1 mt-0.5">
            <span className="text-base sm:text-lg font-black text-slate-900 tabular-nums leading-none">
              {fmtNum(metrics.activeCount)}
            </span>
            <span className="text-[9px] text-slate-500">Flats</span>
          </div>
          <div className="text-[9px] font-bold text-indigo-700 mt-0.5 truncate">● Active</div>
        </div>

        <div className="min-w-[126px] sm:min-w-0 snap-start shrink-0 sm:shrink rounded-xl bg-orange-50/80 border-t-4 border-orange-500 px-2.5 py-1.5">
          <div className="text-[9px] font-extrabold text-slate-500 uppercase truncate">
            {isMarathi ? 'लवकरच संपणारे' : 'Expiring Soon'}
          </div>
          <div className="flex items-baseline gap-1 mt-0.5">
            <span className="text-base sm:text-lg font-black text-rose-600 tabular-nums leading-none">
              {fmtNum(metrics.expiringCount)}
            </span>
            <span className="text-[9px] text-slate-500">Flats</span>
          </div>
          <div className="text-[9px] font-bold text-orange-700 mt-0.5 truncate">
            {isMarathi ? 'नूतनीकरण' : 'Renewal'}
          </div>
        </div>

        <div className="min-w-[126px] sm:min-w-0 snap-start shrink-0 sm:shrink rounded-xl bg-purple-50/80 border-t-4 border-purple-600 px-2.5 py-1.5">
          <div className="text-[9px] font-extrabold text-slate-500 uppercase truncate">
            {isMarathi ? 'माहिती अपूर्ण' : 'Missing Info'}
          </div>
          <div className="flex items-baseline gap-1 mt-0.5">
            <span className="text-base sm:text-lg font-black text-purple-700 tabular-nums leading-none">
              {fmtNum(metrics.missingCount)}
            </span>
            <span className="text-[9px] text-slate-500">Flats</span>
          </div>
          <div className="text-[9px] font-bold text-purple-700 mt-0.5 truncate">
            {isMarathi ? 'अपूर्ण प्रोफाइल' : 'Incomplete'}
          </div>
        </div>

        <div className="min-w-[136px] sm:min-w-0 snap-start shrink-0 sm:shrink rounded-xl bg-emerald-50/80 border-t-4 border-emerald-600 px-2.5 py-1.5">
          <div className="text-[9px] font-extrabold text-slate-500 uppercase truncate">
            {isMarathi ? 'NOC जमा खोल्या' : 'NOC Paid'}
          </div>
          <div className="flex items-baseline gap-1 mt-0.5">
            <span className="text-base sm:text-lg font-black text-emerald-700 tabular-nums leading-none">
              {fmtNum(metrics.paidCount)}
            </span>
            <span className="text-[9px] text-slate-500">Flats</span>
          </div>
          <div className="text-[9px] font-extrabold text-emerald-800 mt-0.5 tabular-nums truncate">
            {fmtAmt(metrics.collectedAmt)} {isMarathi ? 'जमा' : 'Collected'}
          </div>
        </div>

        <div className="min-w-[136px] sm:min-w-0 snap-start shrink-0 sm:shrink rounded-xl bg-rose-50/80 border-t-4 border-rose-600 px-2.5 py-1.5">
          <div className="text-[9px] font-extrabold text-slate-500 uppercase truncate">
            {isMarathi ? 'NOC थकीत खोल्या' : 'NOC Pending'}
          </div>
          <div className="flex items-baseline gap-1 mt-0.5">
            <span className="text-base sm:text-lg font-black text-rose-600 tabular-nums leading-none">
              {fmtNum(metrics.unpaidCount)}
            </span>
            <span className="text-[9px] text-slate-500">Flats</span>
          </div>
          <div className="text-[9px] font-extrabold text-rose-700 mt-0.5 tabular-nums truncate">
            {fmtAmt(metrics.pendingAmt)} {isMarathi ? 'बाकी' : 'Pending'}
          </div>
        </div>
      </div>

      {/* Filter Chips */}
      <div className="flex gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
        {CHIP_FILTERS.map((cf) => (
          <button
            key={cf.key}
            type="button"
            onClick={() => setChipFilter(cf.key)}
            className={`px-2.5 py-1 rounded-full text-[11px] font-bold whitespace-nowrap transition cursor-pointer ${
              chipFilter === cf.key
                ? 'bg-indigo-600 text-white shadow-2xs'
                : 'bg-white text-slate-700 border border-slate-200 hover:bg-slate-50'
            }`}
          >
            {isMarathi ? cf.mr : cf.en}
          </button>
        ))}
      </div>

      {/* Rent Records List */}
      <div className="bg-white rounded-xl sm:rounded-2xl border border-slate-200 divide-y divide-slate-100">
        {loading ? (
          <div className="p-6 text-center text-slate-500">{t('loading')}</div>
        ) : filteredLeases.length === 0 ? (
          <div className="p-6 text-center text-slate-400">{t('noData')}</div>
        ) : (
          filteredLeases.map((rec) => {
            const hasAgreement =
              rec.agreement_submit === true ||
              rec.agreement_submit === 'Yes' ||
              Boolean(rec.agreement_file_link);
            const hasPolice =
              rec.police_verification === true || rec.police_verification === 'Yes';

            return (
              <div
                key={rec.id}
                className="p-3 sm:px-4 sm:py-3 flex flex-col lg:flex-row lg:items-center justify-between gap-2.5"
              >
                {/* Left: Flat, Owner, Tenant, Period & Docs */}
                <div className="space-y-1 min-w-0">
                  <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
                    <span className="text-sm font-black text-slate-900">
                      {isMarathi ? 'खोली' : 'Flat'} {fmtNum(rec.flat_no)}
                    </span>

                    <span className="px-2 py-0.5 rounded-md bg-slate-100 text-slate-700 font-bold text-[10px]">
                      {fmtNum(rec.financial_year)}
                    </span>

                    <span
                      className={`px-2 py-0.5 rounded-full font-extrabold text-[10px] ${
                        rec.status === 'Active'
                          ? 'bg-emerald-50 text-emerald-700'
                          : 'bg-slate-100 text-slate-600'
                      }`}
                    >
                      {rec.status || 'Active'}
                    </span>

                    {rec.isExpiringSoon && (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-orange-100 text-orange-800 font-extrabold text-[10px]">
                        <Clock className="w-3 h-3" />
                        {rec.daysLeft === 0
                          ? isMarathi
                            ? 'आज संपत आहे'
                            : 'Expires today'
                          : isMarathi
                          ? `${fmtNum(rec.daysLeft)} दिवस बाकी`
                          : `${rec.daysLeft}d left`}
                      </span>
                    )}

                    {rec.isExpired && (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-rose-100 text-rose-800 font-extrabold text-[10px]">
                        <AlertCircle className="w-3 h-3" />
                        {isMarathi ? 'मुदत संपली' : 'Expired'}
                      </span>
                    )}
                  </div>

                  <div className="text-slate-700 font-semibold flex flex-wrap items-center gap-x-3 gap-y-0.5">
                    <span>
                      {isMarathi ? 'मालक:' : 'Owner:'}{' '}
                      <strong className="text-slate-900">{rec.owner_name || '-'}</strong>
                    </span>
                    <span>
                      {isMarathi ? 'भाडेकरू:' : 'Tenant:'}{' '}
                      <strong className="text-indigo-900">
                        {rec.rent_person_name || (isMarathi ? 'अपूर्ण' : 'Pending')}
                      </strong>
                      {rec.rent_person_mobile ? ` (${rec.rent_person_mobile})` : ''}
                    </span>
                  </div>

                  <div className="flex flex-wrap items-center gap-2.5 sm:gap-3 text-[11px] text-slate-500">
                    <span className="inline-flex items-center gap-1 font-semibold text-slate-700">
                      <CalendarClock className="w-3.5 h-3.5 text-indigo-600" />
                      {formatShortDate(rec.start_date, {
                        marathi: isMarathi,
                        marathiDigits: isMarathi,
                      })}{' '}
                      →{' '}
                      {formatShortDate(rec.end_date, {
                        marathi: isMarathi,
                        marathiDigits: isMarathi,
                      })}
                    </span>

                    <span
                      className={`inline-flex items-center gap-1 font-bold ${
                        hasAgreement ? 'text-emerald-700' : 'text-rose-600'
                      }`}
                    >
                      <FileText className="w-3 h-3" />
                      Agreement {hasAgreement ? '✓' : '✕'}
                    </span>

                    <span
                      className={`inline-flex items-center gap-1 font-bold ${
                        hasPolice ? 'text-emerald-700' : 'text-rose-600'
                      }`}
                    >
                      <ShieldCheck className="w-3 h-3" />
                      Police {hasPolice ? '✓' : '✕'}
                    </span>

                    {rec.owner_confirmation === 'Submitted' && (
                      <span className="inline-flex items-center gap-1 text-emerald-700 font-bold">
                        <UserCheck className="w-3 h-3" />
                        {isMarathi ? 'मालकाने भरले' : 'Owner Submitted'}
                      </span>
                    )}

                    {rec.agreement_file_link && rec.agreement_file_link.startsWith('http') && (
                      <button
                        type="button"
                        onClick={() => openAgreementPreview(rec)}
                        className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-indigo-50 hover:bg-indigo-100 text-indigo-700 font-extrabold cursor-pointer transition"
                      >
                        <Eye className="w-3 h-3" />
                        <span>{isMarathi ? 'करार प्रत' : 'Doc'}</span>
                      </button>
                    )}
                  </div>

                  {(rec.admin_remarks || rec.owner_remarks) && (
                    <div className="text-[11px] text-slate-500">
                      {rec.admin_remarks && <span>• {rec.admin_remarks} </span>}
                      {rec.owner_remarks && (
                        <span className="text-amber-800">• {rec.owner_remarks}</span>
                      )}
                    </div>
                  )}
                </div>

                {/* Right: NOC Status, Pay Action, Reminder & Edit */}
                <div className="flex flex-wrap items-center gap-1.5 sm:gap-2 shrink-0">
                  <div className="text-right mr-1">
                    <div className="text-xs font-black text-slate-900 tabular-nums">
                      NOC: {fmtAmt(rec.noc_amount || 2000)}
                    </div>
                    <span
                      className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-extrabold ${
                        rec.isPaid
                          ? 'bg-emerald-50 text-emerald-700'
                          : 'bg-amber-50 text-amber-800'
                      }`}
                    >
                      <CheckCircle2 className="w-3 h-3" />
                      {rec.isPaid
                        ? isMarathi
                          ? 'जमा (Paid)'
                          : 'Paid'
                        : isMarathi
                        ? 'थकीत (Pending)'
                        : 'Pending'}
                    </span>
                  </div>

                  {!rec.isPaid && (
                    <button
                      type="button"
                      disabled={markingPaidId === rec.id}
                      onClick={() => handleMarkNocPaid(rec)}
                      className="px-2.5 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white font-extrabold cursor-pointer"
                    >
                      {markingPaidId === rec.id
                        ? '...'
                        : isMarathi
                        ? 'NOC जमा करा'
                        : 'Mark Paid'}
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => handleReminderWhatsApp(rec)}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-emerald-50 hover:bg-emerald-100 text-emerald-800 font-bold cursor-pointer"
                    title={isMarathi ? 'WhatsApp रिमाइंडर' : 'Send WhatsApp Reminder'}
                  >
                    <MessageCircle className="w-3.5 h-3.5" />
                    <span>{isMarathi ? 'रिमाइंडर' : 'Remind'}</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setEditingRecord(rec);
                      setModalOpen(true);
                    }}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-slate-100 hover:bg-indigo-50 text-slate-700 hover:text-indigo-700 font-bold cursor-pointer"
                  >
                    <Pencil className="w-3.5 h-3.5" />
                    <span>{isMarathi ? 'एडिट' : 'Edit'}</span>
                  </button>
                </div>
              </div>
            );
          })
        )}
      </div>

      {/* Add / Edit Rent Modal */}
      <RentEntryModal
        open={modalOpen}
        onClose={() => {
          setModalOpen(false);
          setEditingRecord(null);
        }}
        editingRecord={editingRecord}
        flatOptions={flatOptions}
        actorName={actorName}
        onSaved={loadRentData}
      />

      {/* In-App Agreement Preview Modal */}
      {previewDoc && embedInfo && (
        <div className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-2xs flex items-center justify-center p-2.5 sm:p-4">
          <div className="w-full max-w-4xl h-[88vh] rounded-2xl bg-white shadow-2xl border border-slate-300 flex flex-col overflow-hidden">
            <div className="px-3.5 py-2.5 bg-slate-900 text-white flex flex-wrap items-center justify-between gap-2 text-xs">
              <div className="font-extrabold truncate flex-1 min-w-0">
                {previewDoc.title}
              </div>

              <div className="flex items-center gap-1.5 shrink-0">
                {embedInfo.type === 'image' && (
                  <>
                    <button
                      type="button"
                      onClick={() => setZoom((z) => Math.max(0.5, Number((z - 0.25).toFixed(2))))}
                      className="p-1.5 rounded-lg bg-white/15 hover:bg-white/25 cursor-pointer"
                      title="Zoom Out"
                    >
                      <ZoomOut className="w-3.5 h-3.5" />
                    </button>
                    <span className="px-1.5 text-[11px] font-bold tabular-nums">
                      {Math.round(zoom * 100)}%
                    </span>
                    <button
                      type="button"
                      onClick={() => setZoom((z) => Math.min(3, Number((z + 0.25).toFixed(2))))}
                      className="p-1.5 rounded-lg bg-white/15 hover:bg-white/25 cursor-pointer"
                      title="Zoom In"
                    >
                      <ZoomIn className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setZoom(1)}
                      className="p-1.5 rounded-lg bg-white/15 hover:bg-white/25 cursor-pointer"
                      title="Reset Zoom"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                    </button>
                  </>
                )}

                <a
                  href={previewDoc.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white font-bold"
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">
                    {isMarathi ? 'नवीन टॅब' : 'Open'}
                  </span>
                </a>

                <button
                  type="button"
                  onClick={() => setPreviewDoc(null)}
                  className="p-1.5 rounded-lg bg-white/15 hover:bg-rose-600 cursor-pointer"
                  title={isMarathi ? 'बंद करा' : 'Close'}
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div className="flex-1 bg-slate-100 overflow-auto flex items-center justify-center">
              {embedInfo.type === 'image' ? (
                <div className="p-4 overflow-auto w-full h-full flex items-start justify-center">
                  <img
                    src={embedInfo.url}
                    alt={previewDoc.title}
                    style={{
                      transform: `scale(${zoom})`,
                      transformOrigin: 'top center',
                    }}
                    className="max-w-full rounded-lg shadow transition-transform duration-150"
                  />
                </div>
              ) : (
                <iframe
                  src={embedInfo.url}
                  title={previewDoc.title}
                  className="w-full h-full border-0 bg-white"
                  allow="autoplay"
                />
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
