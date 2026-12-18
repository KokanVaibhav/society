// src/pages/public/MyDuesPage.jsx
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Printer,
  CheckCircle2,
  Clock,
  Hourglass,
  Wallet,
  Building2,
  QrCode,
  ReceiptText,
  AlertCircle,
  KeyRound,
  CalendarCheck2,
  Sparkles,
  Layers,
} from 'lucide-react';
import { supabase } from '../../config/supabaseClient';
import { useAuth } from '../../context/AuthContext';
import { useLanguage } from '../../context/LanguageContext';
import MyDuesUpiPaymentModal from '../../components/dues/MyDuesUpiPaymentModal';
import MyDuesReceiptModal from '../../components/dues/MyDuesReceiptModal';
import { formatINR, formatShortDate, toMarathiDigits } from '../../utils/formatters';
import { printMyDuesStatement } from '../../utils/pdfPrintUtils';
import { showError } from '../../utils/alert';

function isCashMode(mode) {
  return String(mode || '').trim().toLowerCase() === 'cash';
}

function extractRejectReason(note) {
  if (!note) return '';
  const match = String(note).match(/Rejected:\s*([^|]+)/i);
  return match ? match[1].trim() : '';
}

function getCategoryIcon(category = '') {
  const c = String(category || '').toLowerCase();
  if (c.includes('noc') || c.includes('rent')) return KeyRound;
  if (c.includes('annual') || c.includes('maintenance')) return CalendarCheck2;
  if (c.includes('puja') || c.includes('puje') || c.includes('jatra') || c.includes('festival')) {
    return Sparkles;
  }
  return ReceiptText;
}

function expandFlatCandidates(flatList = []) {
  const set = new Set();
  flatList.forEach((raw) => {
    const clean = String(raw || '').trim();
    if (!clean) return;
    set.add(clean);
    const num = Number(clean);
    if (!Number.isNaN(num)) {
      const s = String(num);
      set.add(s);
      set.add(s.padStart(3, '0'));
    }
  });
  return Array.from(set);
}

export default function MyDuesPage() {
  const { user, profile, activeFlat, viewAllFlats, flats } = useAuth();
  const { isMarathi, t } = useLanguage();

  const actorName = profile?.full_name || user?.email || 'Member';

  const [records, setRecords] = useState([]);
  const [loading, setLoading] = useState(false);

  const [statusFilter, setStatusFilter] = useState('All'); // 'All' | 'Pending' | 'Requested' | 'Paid'
  const [categoryFilter, setCategoryFilter] = useState('ALL');
  const [yearFilter, setYearFilter] = useState('ALL');

  const [payModal, setPayModal] = useState(null);
  const [activeReceipt, setActiveReceipt] = useState(null);

  const userFlats = useMemo(() => {
    const list = (Array.isArray(flats) ? flats : [])
      .map((f) => String(f?.flat_no || '').trim())
      .filter(Boolean);
    if (list.length > 0) return Array.from(new Set(list));
    const fallback = String(activeFlat || profile?.flat_no || '').trim();
    return fallback ? [fallback] : [];
  }, [flats, activeFlat, profile?.flat_no]);

  const targetFlats = useMemo(() => {
    if (viewAllFlats && userFlats.length > 1) return userFlats;
    const single = String(activeFlat || userFlats[0] || '').trim();
    return single ? [single] : [];
  }, [viewAllFlats, userFlats, activeFlat]);

  const loadMyDues = useCallback(async () => {
    const candidates = expandFlatCandidates(targetFlats);
    if (candidates.length === 0) {
      setRecords([]);
      return;
    }

    setLoading(true);
    const { data, error } = await supabase
      .from('society_accounts')
      .select('*')
      .eq('type', 'Income')
      .neq('status', 'Deleted')
      .in('flat_no', candidates)
      .order('date', { ascending: false });

    setLoading(false);
    if (error) {
      showError(isMarathi ? 'हिशोब लोड झाला नाही' : 'Failed to load dues', error.message);
      return;
    }

    setRecords(Array.isArray(data) ? data : []);
  }, [targetFlats, isMarathi]);

  useEffect(() => {
    loadMyDues();
  }, [loadMyDues]);

  const availableYears = useMemo(() => {
    const yrs = new Set();
    records.forEach((r) => {
      if (r.year) yrs.add(String(r.year));
    });
    return Array.from(yrs).sort((a, b) => Number(b) - Number(a));
  }, [records]);

  const availableCategories = useMemo(() => {
    const cats = new Set();
    records.forEach((r) => {
      if (r.category) cats.add(String(r.category));
    });
    return Array.from(cats);
  }, [records]);

  const filteredRows = useMemo(() => {
    return records.filter((r) => {
      if (statusFilter !== 'All' && r.status !== statusFilter) return false;
      if (categoryFilter !== 'ALL' && String(r.category || '') !== categoryFilter) return false;
      if (yearFilter !== 'ALL' && String(r.year) !== String(yearFilter)) return false;
      return true;
    });
  }, [records, statusFilter, categoryFilter, yearFilter]);

  const pendingItems = useMemo(
    () => records.filter((r) => r.status === 'Pending'),
    [records]
  );

  const summary = useMemo(() => {
    let paidTotal = 0;
    let paidCash = 0;
    let paidOnline = 0;
    let pendingTotal = 0;
    let requestedTotal = 0;
    let pendingCount = 0;
    let paidCount = 0;

    records.forEach((r) => {
      const amt = Number(r.amount) || 0;
      if (r.status === 'Paid') {
        paidTotal += amt;
        paidCount += 1;
        if (isCashMode(r.mode)) paidCash += amt;
        else paidOnline += amt;
      } else if (r.status === 'Pending') {
        pendingTotal += amt;
        pendingCount += 1;
      } else if (r.status === 'Requested') {
        requestedTotal += amt;
      }
    });

    return {
      paidTotal,
      paidCash,
      paidOnline,
      pendingTotal,
      requestedTotal,
      pendingCount,
      paidCount,
    };
  }, [records]);

  const fmtAmt = (val) => formatINR(val, { marathiDigits: isMarathi });
  const fmtNum = (val) => (isMarathi ? toMarathiDigits(val) : String(val ?? ''));

  const scopeLabel =
    viewAllFlats && userFlats.length > 1
      ? isMarathi
        ? `सर्व फ्लॅट्स (${userFlats.map((f) => fmtNum(f)).join(', ')})`
        : `All Flats (${userFlats.join(', ')})`
      : `${t('flatLabel')} ${targetFlats[0] ? fmtNum(targetFlats[0]) : '-'}`;

  const openSinglePay = (item) => {
    setPayModal({
      items: [item],
      totalAmount: Number(item.amount) || 0,
      label: item.category,
      category: item.category,
      flatNo: item.flat_no || activeFlat || targetFlats[0] || '',
    });
  };

  const openTotalPay = () => {
    if (pendingItems.length === 0) return;
    const total = pendingItems.reduce((sum, r) => sum + (Number(r.amount) || 0), 0);
    setPayModal({
      items: pendingItems,
      totalAmount: total,
      label: isMarathi
        ? `सर्व थकीत (${toMarathiDigits(pendingItems.length)})`
        : `All Pending (${pendingItems.length})`,
      category: 'default',
      flatNo: viewAllFlats ? userFlats.join(',') : targetFlats[0] || '',
    });
  };

  const handlePrintPdf = () => {
    printMyDuesStatement({
      records: filteredRows,
      printedBy: actorName,
      isMarathi,
      title: `${t('dues')} - ${scopeLabel}`,
    });
  };

  const scrollingSummaryCards = [
    {
      id: 'pending',
      filterKey: 'Pending',
      title: isMarathi ? 'थकबाकी (Pending)' : 'Pending',
      amount: fmtAmt(summary.pendingTotal),
      sub: isMarathi ? `बिले: ${fmtNum(summary.pendingCount)}` : `Bills: ${summary.pendingCount}`,
      tone: 'border-rose-300 bg-gradient-to-br from-rose-50 to-white text-rose-900',
    },
    {
      id: 'requested',
      filterKey: 'Requested',
      title: 'Requested',
      amount: fmtAmt(summary.requestedTotal),
      sub: isMarathi ? 'मंजुरी प्रतीक्षेत' : 'Awaiting approval',
      tone: 'border-amber-300 bg-gradient-to-br from-amber-50 to-white text-amber-900',
    },
    {
      id: 'paid',
      filterKey: 'Paid',
      title: isMarathi ? 'जमा / History (Paid)' : 'Paid History',
      amount: fmtAmt(summary.paidTotal),
      sub: `Cash:${fmtAmt(summary.paidCash)} | Online:${fmtAmt(summary.paidOnline)}`,
      tone: 'border-emerald-300 bg-gradient-to-br from-emerald-50 to-white text-emerald-900',
    },
  ];

  return (
    <div className="space-y-2.5">
      {/* Compact Header (Global FlatSwitcher handles selection) */}
      <div className="bg-white rounded-xl border border-slate-200 px-3 py-2 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <Wallet className="w-4 h-4 text-indigo-600 shrink-0" />
          <h1 className="text-sm sm:text-base font-extrabold text-slate-900 truncate">
            {t('dues')}
          </h1>
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-indigo-50 text-indigo-700 text-xs font-extrabold">
            {viewAllFlats && userFlats.length > 1 ? (
              <Layers className="w-3 h-3" />
            ) : (
              <Building2 className="w-3 h-3" />
            )}
            <span className="truncate max-w-[180px]">{scopeLabel}</span>
          </span>
        </div>

        <div className="flex items-center gap-1.5 flex-wrap">
          {pendingItems.length > 0 && (
            <button
              type="button"
              onClick={openTotalPay}
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl text-xs font-extrabold bg-emerald-600 hover:bg-emerald-700 text-white shadow-2xs transition cursor-pointer"
            >
              <QrCode className="w-3.5 h-3.5" />
              <span>
                {isMarathi
                  ? `एकत्र भरा (${fmtAmt(summary.pendingTotal)})`
                  : `Pay Total (${fmtAmt(summary.pendingTotal)})`}
              </span>
            </button>
          )}

          <button
            type="button"
            onClick={handlePrintPdf}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl text-[11px] font-bold bg-slate-100 hover:bg-slate-200 text-slate-800 transition cursor-pointer"
          >
            <Printer className="w-3.5 h-3.5" />
            <span>PDF</span>
          </button>
        </div>
      </div>

      {/* Horizontal Scrolling Summary Strip (Mobile-Friendly) */}
      <div className="flex gap-2 overflow-x-auto pb-1 snap-x">
        {scrollingSummaryCards.map((c) => {
          const active = statusFilter === c.filterKey;
          return (
            <button
              key={c.id}
              type="button"
              onClick={() => setStatusFilter((s) => (s === c.filterKey ? 'All' : c.filterKey))}
              className={`min-w-[165px] flex-1 snap-start text-left px-3 py-2 rounded-xl border transition cursor-pointer ${
                c.tone
              } ${active ? 'ring-2 ring-indigo-500' : ''}`}
            >
              <div className="flex items-center justify-between gap-1.5">
                <span className="text-[10px] font-extrabold uppercase truncate">{c.title}</span>
                <span className="text-xs sm:text-sm font-black tabular-nums">{c.amount}</span>
              </div>
              <div className="text-[10px] font-semibold opacity-80 tabular-nums mt-0.5 truncate">
                {c.sub}
              </div>
            </button>
          );
        })}
      </div>

      {/* Status + Category + Year History Filters */}
      <div className="flex items-center justify-between gap-1.5 flex-wrap text-xs">
        <div className="flex gap-1 flex-wrap">
          {['All', 'Pending', 'Requested', 'Paid'].map((st) => (
            <button
              key={st}
              type="button"
              onClick={() => setStatusFilter(st)}
              className={`px-2.5 py-1 rounded-full text-[11px] font-extrabold transition cursor-pointer ${
                statusFilter === st
                  ? 'bg-indigo-600 text-white'
                  : 'bg-white text-slate-600 border border-slate-200 hover:bg-indigo-50/50'
              }`}
            >
              {st === 'All' ? (isMarathi ? 'सर्व' : 'All') : st}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-1.5">
          {availableCategories.length > 0 && (
            <select
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value)}
              className="px-2 py-1 rounded-xl border border-slate-200 bg-white text-[11px] font-bold text-slate-700 cursor-pointer"
            >
              <option value="ALL">{isMarathi ? 'सर्व कॅटेगरी' : 'All Categories'}</option>
              {availableCategories.map((cat) => (
                <option key={cat} value={cat}>
                  {cat}
                </option>
              ))}
            </select>
          )}

          {availableYears.length > 0 && (
            <select
              value={yearFilter}
              onChange={(e) => setYearFilter(e.target.value)}
              className="px-2 py-1 rounded-xl border border-slate-200 bg-white text-[11px] font-bold text-slate-700 cursor-pointer"
            >
              <option value="ALL">{isMarathi ? 'सर्व वर्षे' : 'All Years'}</option>
              {availableYears.map((yr) => (
                <option key={yr} value={yr}>
                  {fmtNum(yr)}
                </option>
              ))}
            </select>
          )}
        </div>
      </div>

      {/* Bank-Style Card List (History + Pending + Requested) */}
      <div id="my-dues-sheet" className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
        {loading ? (
          <div className="col-span-full bg-white rounded-2xl border border-slate-200 p-6 text-center text-xs text-slate-500">
            {isMarathi ? 'तुमचा हिशोब लोड होत आहे...' : 'Loading your dues...'}
          </div>
        ) : filteredRows.length === 0 ? (
          <div className="col-span-full bg-white rounded-2xl border border-slate-200 p-6 text-center text-xs text-slate-500">
            {isMarathi
              ? `${scopeLabel} साठी कोणतीही नोंद आढळली नाही.`
              : `No dues or receipts found for ${scopeLabel}.`}
          </div>
        ) : (
          filteredRows.map((item) => {
            const isPaid = item.status === 'Paid';
            const isRequested = item.status === 'Requested';
            const isPending = item.status === 'Pending';
            const rejectReason = isPending ? extractRejectReason(item.note) : '';
            const rowFlatDisplay = item.flat_no ? fmtNum(item.flat_no) : '-';
            const CategoryIcon = getCategoryIcon(item.category);

            const cardTheme = isPaid
              ? 'bg-gradient-to-br from-slate-900 via-slate-800 to-indigo-950 text-white border-slate-700'
              : isRequested
              ? 'bg-gradient-to-br from-amber-900 via-amber-800 to-slate-900 text-white border-amber-500/40'
              : 'bg-gradient-to-br from-indigo-950 via-indigo-900 to-slate-900 text-white border-indigo-500/40';

            return (
              <div
                key={item.id}
                className={`rounded-2xl border p-3.5 flex flex-col justify-between gap-2.5 text-xs shadow-sm ${cardTheme}`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-start gap-2.5 min-w-0">
                    <div className="w-8 h-8 rounded-xl bg-white/10 border border-white/15 flex items-center justify-center shrink-0 mt-0.5">
                      <CategoryIcon className="w-4 h-4 text-indigo-200" />
                    </div>
                    <div className="min-w-0">
                      <div className="text-[10px] uppercase tracking-wider text-indigo-200 font-bold">
                        {isMarathi ? `रूम ${rowFlatDisplay}` : `Unit ${rowFlatDisplay}`}
                        {item.year ? ` • ${isMarathi ? 'वर्ष' : 'Yr'} ${fmtNum(item.year)}` : ''}
                        {item.invoice_no ? ` • #${item.invoice_no}` : ''}
                      </div>
                      <div className="text-sm font-extrabold text-white mt-0.5 truncate">
                        {item.category}
                      </div>
                    </div>
                  </div>

                  <span
                    className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-extrabold shrink-0 ${
                      isPaid
                        ? 'bg-emerald-400/20 text-emerald-200 border border-emerald-400/40'
                        : isRequested
                        ? 'bg-amber-400/20 text-amber-200 border border-amber-400/40'
                        : 'bg-rose-400/20 text-rose-200 border border-rose-400/40'
                    }`}
                  >
                    {isPaid ? (
                      <CheckCircle2 className="w-3 h-3" />
                    ) : isRequested ? (
                      <Hourglass className="w-3 h-3" />
                    ) : (
                      <Clock className="w-3 h-3" />
                    )}
                    {item.status}
                  </span>
                </div>

                {item.description && (
                  <div className="text-[11px] text-slate-200/95 whitespace-pre-wrap break-words leading-snug">
                    {item.description}
                  </div>
                )}

                {rejectReason && (
                  <div className="flex items-start gap-1.5 px-2.5 py-1.5 rounded-xl bg-rose-500/25 border border-rose-300/40 text-rose-100 text-[11px]">
                    <AlertCircle className="w-3.5 h-3.5 shrink-0 mt-0.5 text-rose-200" />
                    <span>
                      <strong>{isMarathi ? 'Reject कारण:' : 'Reason:'}</strong> {rejectReason}
                    </span>
                  </div>
                )}

                <div className="flex items-center justify-between gap-2 pt-2 border-t border-white/15">
                  <div>
                    <div className="text-base font-black text-white tabular-nums">
                      {fmtAmt(item.amount)}
                    </div>
                    <div className="text-[10px] text-indigo-200">
                      {formatShortDate(item.date)}
                      {item.mode && item.mode !== 'Pending' ? ` • ${item.mode}` : ''}
                    </div>
                  </div>

                  {isPending && (
                    <button
                      type="button"
                      onClick={() => openSinglePay(item)}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-indigo-500 hover:bg-indigo-400 text-white text-[11px] font-extrabold cursor-pointer"
                    >
                      <QrCode className="w-3.5 h-3.5" />
                      <span>{isMarathi ? 'भरा (Pay)' : 'Pay'}</span>
                    </button>
                  )}

                  {isPaid && (
                    <button
                      type="button"
                      onClick={() => setActiveReceipt(item)}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-white/15 hover:bg-white/25 text-white text-[11px] font-extrabold cursor-pointer"
                    >
                      <ReceiptText className="w-3.5 h-3.5" />
                      <span>{isMarathi ? 'पावती' : 'Receipt'}</span>
                    </button>
                  )}
                </div>
              </div>
            );
          })
        )}
      </div>

      <MyDuesUpiPaymentModal
        payModal={payModal}
        onClose={() => setPayModal(null)}
        selectedFlat={payModal?.flatNo || targetFlats[0] || ''}
        isMarathi={isMarathi}
        actorName={actorName}
        onRequestedSent={loadMyDues}
      />

      <MyDuesReceiptModal
        receipt={activeReceipt}
        flatNo={activeReceipt?.flat_no || targetFlats[0] || ''}
        isMarathi={isMarathi}
        appName={t('appName')}
        onClose={() => setActiveReceipt(null)}
      />
    </div>
  );
}
