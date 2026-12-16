// src/pages/public/TenantHistoryPage.jsx
import React, { useCallback, useEffect, useState } from 'react';
import {
  Calendar,
  Car,
  ExternalLink,
  FileCheck2,
  History,
  Home,
  Phone,
  ShieldCheck,
  UserCheck,
} from 'lucide-react';
import { supabase } from '../../config/supabaseClient';
import { useAuth } from '../../context/AuthContext';
import { useLanguage } from '../../context/LanguageContext';
import { analyzeRentRecord, getActiveTenantVehicles } from '../../utils/rentHelpers';
import { formatINR, formatShortDate, toMarathiDigits } from '../../utils/formatters';

function buildFlatCandidates(rawFlat) {
  const clean = String(rawFlat || '').trim();
  if (!clean) return [];
  const num = Number(clean);
  if (Number.isNaN(num) || num <= 0) return [clean];
  const asNum = String(num);
  return Array.from(new Set([clean, asNum, asNum.padStart(3, '0')]));
}

export default function TenantHistoryPage() {
  const { profile, flats, activeFlat } = useAuth();
  const { isMarathi } = useLanguage();

  const [leases, setLeases] = useState([]);
  const [loading, setLoading] = useState(true);

  const loadLeases = useCallback(async () => {
    const candidates = Array.from(
      new Set([
        ...buildFlatCandidates(activeFlat),
        ...buildFlatCandidates(profile?.flat_no),
        ...(flats || []).flatMap((f) => buildFlatCandidates(f?.flat_no)),
      ])
    );

    if (candidates.length === 0) {
      setLeases([]);
      setLoading(false);
      return;
    }

    setLoading(true);
    const { data, error } = await supabase
      .from('room_leases')
      .select('*')
      .in('flat_no', candidates)
      .order('start_date', { ascending: false });

    setLoading(false);
    if (!error && Array.isArray(data)) {
      setLeases(data);
    } else {
      setLeases([]);
    }
  }, [activeFlat, profile?.flat_no, flats]);

  useEffect(() => {
    loadLeases();
  }, [loadLeases]);

  const fmtNum = (val) => (isMarathi ? toMarathiDigits(val) : val);

  const activeLeases = leases.filter((rec) => {
    const { isLeaseActive, isExpired } = analyzeRentRecord(rec);
    return isLeaseActive && !isExpired;
  });

  const pastLeases = leases.filter((rec) => {
    const { isLeaseActive, isExpired } = analyzeRentRecord(rec);
    return !isLeaseActive || isExpired;
  });

  const renderLeaseCard = (rec, isCurrent) => {
    const vehicles = isCurrent
      ? getActiveTenantVehicles(rec)
      : { twoWheeler: '', fourWheeler: '', isActiveTenant: false };

    const agreementDone =
      rec.agreement_submit === true ||
      rec.agreement_submit === 'Yes' ||
      Boolean(rec.agreement_file_link);
    const policeDone =
      rec.police_verification === true || rec.police_verification === 'Yes';

    return (
      <div
        key={rec.id}
        className={`rounded-2xl border p-4 space-y-2.5 text-xs ${
          isCurrent
            ? 'bg-white border-indigo-200 shadow-2xs'
            : 'bg-slate-50/80 border-slate-200'
        }`}
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 flex-wrap">
            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-xl bg-indigo-50 text-indigo-800 font-extrabold">
              <Home className="w-3.5 h-3.5" />
              {isMarathi ? 'खोली' : 'Flat'} {fmtNum(rec.flat_no)}
            </span>
            <span className="text-sm font-extrabold text-slate-900">
              {rec.rent_person_name || (isMarathi ? 'भाडेकरू नोंद बाकी' : 'Tenant Pending')}
            </span>
          </div>

          <span
            className={`px-2.5 py-0.5 rounded-full text-[11px] font-extrabold ${
              isCurrent
                ? 'bg-emerald-100 text-emerald-800'
                : 'bg-slate-200 text-slate-700'
            }`}
          >
            {isCurrent
              ? isMarathi
                ? 'सध्या सुरू (Active)'
                : 'Active Lease'
              : rec.status || (isMarathi ? 'संपलेले / मागील' : 'Past / Closed')}
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-slate-700">
          <div className="flex items-center gap-1.5">
            <Phone className="w-3.5 h-3.5 text-slate-400 shrink-0" />
            <span>
              {rec.rent_person_mobile
                ? fmtNum(rec.rent_person_mobile)
                : isMarathi
                ? 'मोबाईल उपलब्ध नाही'
                : 'No mobile'}
            </span>
          </div>

          <div className="flex items-center gap-1.5">
            <Calendar className="w-3.5 h-3.5 text-slate-400 shrink-0" />
            <span>
              {formatShortDate(rec.start_date, { marathi: isMarathi, marathiDigits: isMarathi })}{' '}
              →{' '}
              {formatShortDate(rec.end_date, { marathi: isMarathi, marathiDigits: isMarathi })}
            </span>
          </div>

          <div className="flex items-center gap-1.5">
            <FileCheck2 className="w-3.5 h-3.5 text-slate-400 shrink-0" />
            <span>
              {isMarathi ? 'करार:' : 'Agreement:'}{' '}
              <strong className={agreementDone ? 'text-emerald-700' : 'text-amber-700'}>
                {agreementDone
                  ? isMarathi
                    ? 'जमा'
                    : 'Submitted'
                  : isMarathi
                  ? 'बाकी'
                  : 'Pending'}
              </strong>
            </span>
          </div>

          <div className="flex items-center gap-1.5">
            <ShieldCheck className="w-3.5 h-3.5 text-slate-400 shrink-0" />
            <span>
              {isMarathi ? 'पोलीस व्हेरिफिकेशन:' : 'Police Verification:'}{' '}
              <strong className={policeDone ? 'text-emerald-700' : 'text-slate-600'}>
                {policeDone ? (isMarathi ? 'पूर्ण' : 'Done') : isMarathi ? 'बाकी' : 'Pending'}
              </strong>
            </span>
          </div>
        </div>

        {/* Active vehicles only */}
        {isCurrent && (vehicles.twoWheeler || vehicles.fourWheeler) && (
          <div className="flex flex-wrap items-center gap-2 pt-0.5">
            <span className="inline-flex items-center gap-1 text-[11px] font-bold text-slate-600">
              <Car className="w-3.5 h-3.5 text-violet-600" />
              {isMarathi ? 'सक्रिय वाहने:' : 'Active Vehicles:'}
            </span>
            {vehicles.twoWheeler && (
              <span className="px-2 py-0.5 rounded-md bg-indigo-100 text-indigo-800 text-[11px] font-extrabold">
                🚲 {vehicles.twoWheeler}
              </span>
            )}
            {vehicles.fourWheeler && (
              <span className="px-2 py-0.5 rounded-md bg-violet-100 text-violet-800 text-[11px] font-extrabold">
                🚗 {vehicles.fourWheeler}
              </span>
            )}
          </div>
        )}

        <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-slate-100 text-[11px]">
          <span className="text-slate-600 font-semibold">
            NOC: {formatINR(Number(rec.noc_amount) || 2000, { marathiDigits: isMarathi })} (
            {rec.payment_status || 'Pending'})
          </span>

          {rec.agreement_file_link && rec.agreement_file_link.startsWith('http') && (
            <a
              href={rec.agreement_file_link}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 font-bold text-indigo-600 hover:underline"
            >
              <span>{isMarathi ? 'करार पहा' : 'View Agreement'}</span>
              <ExternalLink className="w-3 h-3" />
            </a>
          )}
        </div>

        {rec.owner_remarks && (
          <div className="rounded-xl bg-amber-50 border border-amber-200/80 px-2.5 py-1.5 text-[11px] text-amber-950">
            <strong>{isMarathi ? 'तुमचा शेरा:' : 'Your Comment:'}</strong> {rec.owner_remarks}
          </div>
        )}
      </div>
    );
  };

  return (
    <div className="space-y-4">
      <div className="rounded-2xl bg-white border border-slate-200 p-4 shadow-2xs">
        <h1 className="text-base sm:text-lg font-extrabold text-slate-900">
          {isMarathi ? 'भाडेकरू माहिती व इतिहास' : 'Tenant Details & Lease History'}
        </h1>
        <p className="text-xs text-slate-500 mt-0.5">
          {isMarathi
            ? 'तुमच्या फ्लॅटशी संबंधित चालू भाडेकरू व मागील करार नोंदी.'
            : 'Current active tenant and historical lease records for your flat(s).'}
        </p>
      </div>

      {loading ? (
        <div className="rounded-2xl bg-white border border-slate-200 p-6 text-center text-xs text-slate-500">
          {isMarathi ? 'माहिती लोड होत आहे...' : 'Loading tenant history...'}
        </div>
      ) : leases.length === 0 ? (
        <div className="rounded-2xl bg-white border border-slate-200 p-6 text-center text-xs text-slate-500">
          {isMarathi
            ? 'तुमच्या फ्लॅटसाठी कोणतीही भाडेकरू नोंद आढळली नाही.'
            : 'No tenant or lease records found for your flat(s).'}
        </div>
      ) : (
        <>
          <section className="space-y-2.5">
            <div className="flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wider text-emerald-700 px-0.5">
              <UserCheck className="w-4 h-4" />
              <span>{isMarathi ? 'सध्याचा भाडेकरू' : 'Current Tenant'}</span>
            </div>
            {activeLeases.length > 0 ? (
              <div className="space-y-2.5">
                {activeLeases.map((rec) => renderLeaseCard(rec, true))}
              </div>
            ) : (
              <div className="rounded-2xl bg-white border border-slate-200 p-4 text-xs text-slate-500">
                {isMarathi
                  ? 'सध्या कोणताही सक्रिय भाडेकरू करार सुरू नाही.'
                  : 'No active lease currently running.'}
              </div>
            )}
          </section>

          <section className="space-y-2.5">
            <div className="flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wider text-slate-600 px-0.5">
              <History className="w-4 h-4" />
              <span>{isMarathi ? 'मागील भाडेकरू इतिहास' : 'Past Lease History'}</span>
            </div>
            {pastLeases.length > 0 ? (
              <div className="space-y-2.5">
                {pastLeases.map((rec) => renderLeaseCard(rec, false))}
              </div>
            ) : (
              <div className="rounded-2xl bg-white border border-slate-200 p-4 text-xs text-slate-500">
                {isMarathi ? 'मागील कोणताही रेकॉर्ड नाही.' : 'No past lease records.'}
              </div>
            )}
          </section>
        </>
      )}
    </div>
  );
}
