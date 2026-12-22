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
  ChevronDown,
  ChevronRight,
  History,
} from 'lucide-react';
import { supabase } from '../../config/supabaseClient';
import { useAuth } from '../../context/AuthContext';
import { useLanguage } from '../../context/LanguageContext';
import MyDuesUpiPaymentModal from '../../components/dues/MyDuesUpiPaymentModal';
import MyDuesReceiptModal from '../../components/dues/MyDuesReceiptModal';
import { formatINR, formatShortDate, toMarathiDigits } from '../../utils/formatters';
import { printMyDuesStatement } from '../../utils/pdfPrintUtils';
import { showError } from '../../utils/alert';

const CURRENT_YEAR = String(new Date().getFullYear());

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

  // 'DUES' (Pending + Requested, all years) | 'HISTORY' (Paid, grouped by year)
  const [activeTab, setActiveTab] = useState('DUES');
  const [statusFilter, setStatusFilter] = useState('ALL'); // 'ALL' | 'Pending' | 'Requested'
  const [categoryFilter, setCategoryFilter] = useState('ALL');
  const [historyYearFilter, setHistoryYearFilter] = useState(CURRENT_YEAR);
  const [expandedYears, setExpandedYears] = useState(() => new Set([CURRENT_YEAR]));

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

  const pendingItems = useMemo(
    () => records.filter((r) => r.status === 'Pending'),
    [records]
  );

  const requestedItems = useMemo(
    () => records.filter((r) => r.status === 'Requested'),
    [records]
  );

  const paidItems = useMemo(
    () => records.filter((r) => r.status === 'Paid'),
    [records]
  );

  const availableCategories = useMemo(() => {
    const cats = new Set();
    records.forEach((r) => {
      if (r.category) cats.add(String(r.category));
    });
    return Array.from(cats);
  }, [records]);

  const historyYears = useMemo(() => {
    const yrs = new Set();
    paidItems.forEach((r) => {
      if (r.year) yrs.add(String(r.year));
    });
    return Array.from(yrs).sort((a, b) => Number(b) - Number(a));
  }, [paidItems]);

  const duesRows = useMemo(() => {
    return records
      .filter((r) => r.status === 'Pending' || r.status === 'Requested')
      .filter((r) => {
        if (statusFilter !== 'ALL' && r.status !== statusFilter) return false;
        if (categoryFilter !== 'ALL' && String(r.category || '') !== categoryFilter) return false;
        return true;
      });
  }, [records, statusFilter, categoryFilter]);

  const paidGroupedByYear = useMemo(() => {
    const filtered = paidItems.filter((r) => {
      if (categoryFilter !== 'ALL' && String(r.category || '') !== categoryFilter) return false;
      if (historyYearFilter !== 'ALL' && String(r.year) !== String(historyYearFilter)) {
        return false;
      }
      return true;
    });

    const map = new Map();
    filtered.forEach((item) => {
      const yr = String(item.year || 'Other');
      if (!map.has(yr)) map.set(yr, []);
      map.get(yr).push(item);
    });

    return Array.from(map.entries()).sort((a, b) => Number(b[0]) - Number(a[0]));
  }, [paidItems, categoryFilter, historyYearFilter]);

  const summary = useMemo(() => {
    let paidTotal = 0;
    let paidCash = 0;
    let paidOnline = 0;
    let pendingTotal = 0;
    let requestedTotal = 0;

    records.forEach((r) => {
      const amt = Number(r.amount) || 0;
      if (r.status === 'Paid') {
        paidTotal += amt;
        if (isCashMode(r.mode)) paidCash += amt;
        else paidOnline += amt;
      } else if (r.status === 'Pending') {
        pendingTotal += amt;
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
      pendingCount: pendingItems.length,
      requestedCount: requestedItems.length,
      paidCount: paidItems.length,
    };
  }, [records, pendingItems.length, requestedItems.length, paidItems.length]);

  const fmtAmt = (val) => formatINR(val, { marathiDigits: isMarathi });
  const fmtNum = (val) => (isMarathi ? toMarathiDigits(val) : String(val ?? ''));

  const scopeLabel =
    viewAllFlats && userFlats.length > 1
      ? isMarathi
        ? `सर्व फ्लॅट्स (${userFlats.map((f) => fmtNum(f)).join(', ')})`
        : `All Flats (${userFlats.join(', ')})`
      : `${t('flatLabel')} ${targetFlats[0] ? fmtNum(targetFlats[0]) : '-'}`;

  const toggleYearAccordion = (yr) => {
    setExpandedYears((prev) => {
      const next = new Set(prev);
      if (next.has(yr)) next.delete(yr);
      else next.add(yr);
      return next;
    });
  };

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
    const rowsForPdf = activeTab === 'DUES' ? duesRows : paidItems;
    printMyDuesStatement({
      records: rowsForPdf,
      printedBy: actorName,
      isMarathi,
      title: `${t('dues')} - ${scopeLabel}`,
    });
  };

  const renderDueCard = (item) => {
    const isPaid = item.status === 'Paid';
    const isRequested = item.status === 'Requested';
    const isPending = item.status === 'Pending';
    const rejectReason = isPending ? extractRejectReason(item.note) : '';
    const rowFlatDisplay = item.flat_no ? fmtNum(item.flat_no) : '-';
    const CategoryIcon = getCategoryIcon(item.category);

    const cardTheme = isPaid
      ? 'bg-gradient-to-br from-emerald-950 via-teal-950 to-slate-900 text-white border-emerald-500/40'
      : isRequested
      ? 'bg-gradient-to-br from-amber-950 via-amber-900 to-slate-900 text-white border-amber-500/45'
      : 'bg-gradient-to-br from-rose-950 via-rose-900 to-slate-900 text-white border-rose-500/45';

    const metaTone = isPaid
      ? 'text-emerald-200'
      : isRequested
      ? 'text-amber-200'
      : 'text-rose-200';

    return (
      <div
        key={item.id}
        className={`rounded-2xl border p-3.5 flex flex-col justify-between gap-2.5 text-xs shadow-sm ${cardTheme}`}
      >
        <div className="flex items-start justify-between gap-2">
          <div className="flex items-start gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-xl bg-white/10 border border-white/15 flex items-center justify-center shrink-0 mt-0.5">
              <CategoryIcon className={`w-4 h-4 ${metaTone}`} />
            </div>
            <div className="min-w-0">
              <div className={`text-[10px] uppercase tracking-wider font-bold truncate ${metaTone}`}>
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
          <div className="flex items-start gap-1.5 px-2.5 py-1.5 rounded-xl bg-black/30 border border-white/15 text-rose-100 text-[11px]">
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
            <div className={`text-[10px] ${metaTone}`}>
              {formatShortDate(item.date)}
              {item.mode && item.mode !== 'Pending' ? ` • ${item.mode}` : ''}
            </div>
          </div>

          {isPending && (
            <button
              type="button"
              onClick={() => openSinglePay(item)}
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-rose-500 hover:bg-rose-400 text-white text-[11px] font-extrabold cursor-pointer"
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
  };

  return (
    <div className="space-y-2.5">
      {/* Compact Header */}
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
            <span className="truncate max-w-[160px]">{scopeLabel}</span>
          </span>
        </div>

        <div className="flex items-center gap-1.5 flex-wrap">
          {pendingItems.length > 0 && (
            <button
              type="button"
              onClick={openTotalPay}
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl text-xs font-extrabold bg-emerald-600 hover:bg-emerald-700 text-white cursor-pointer"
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
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl text-[11px] font-bold bg-slate-100 hover:bg-slate-200 text-slate-800 cursor-pointer"
          >
            <Printer className="w-3.5 h-3.5" />
            <span>PDF</span>
          </button>
        </div>
      </div>

      {/* Compact Summary Strip (3 cards) */}
      <div className="grid grid-cols-3 gap-2">
        <button
          type="button"
          onClick={() => {
            setActiveTab('DUES');
            setStatusFilter('Pending');
          }}
          className={`text-left px-3 py-2 rounded-xl border bg-rose-50/70 border-rose-200 cursor-pointer ${
            activeTab === 'DUES' && statusFilter === 'Pending' ? 'ring-2 ring-rose-500' : ''
          }`}
        >
          <div className="text-[10px] font-extrabold text-rose-700 uppercase truncate">
            {isMarathi ? 'थकबाकी' : 'Pending'} ({fmtNum(summary.pendingCount)})
          </div>
          <div className="text-sm sm:text-base font-black text-rose-900 tabular-nums">
            {fmtAmt(summary.pendingTotal)}
          </div>
        </button>

        <button
          type="button"
          onClick={() => {
            setActiveTab('DUES');
            setStatusFilter('Requested');
          }}
          className={`text-left px-3 py-2 rounded-xl border bg-amber-50/70 border-amber-200 cursor-pointer ${
            activeTab === 'DUES' && statusFilter === 'Requested' ? 'ring-2 ring-amber-500' : ''
          }`}
        >
          <div className="text-[10px] font-extrabold text-amber-800 uppercase truncate">
            Requested ({fmtNum(summary.requestedCount)})
          </div>
          <div className="text-sm sm:text-base font-black text-amber-950 tabular-nums">
            {fmtAmt(summary.requestedTotal)}
          </div>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('HISTORY')}
          className={`text-left px-3 py-2 rounded-xl border bg-emerald-50/70 border-emerald-200 cursor-pointer ${
            activeTab === 'HISTORY' ? 'ring-2 ring-emerald-500' : ''
          }`}
        >
          <div className="text-[10px] font-extrabold text-emerald-700 uppercase truncate">
            {isMarathi ? 'History (Paid)' : 'History'} ({fmtNum(summary.paidCount)})
          </div>
          <div className="text-sm sm:text-base font-black text-emerald-900 tabular-nums">
            {fmtAmt(summary.paidTotal)}
          </div>
        </button>
      </div>

      {/* Main Tabs (Dues vs History) + Contextual Filters */}
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
        <div className="inline-flex rounded-xl bg-slate-100 p-0.5 border border-slate-200">
          <button
            type="button"
            onClick={() => {
              setActiveTab('DUES');
              setStatusFilter('ALL');
            }}
            className={`px-3 py-1 rounded-lg text-[11px] font-extrabold cursor-pointer ${
              activeTab === 'DUES'
                ? 'bg-indigo-600 text-white shadow-2xs'
                : 'text-slate-700 hover:bg-white/60'
            }`}
          >
            {isMarathi ? 'थकीत / बाकी' : 'Pending Dues'} ({fmtNum(pendingItems.length + requestedItems.length)})
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('HISTORY')}
            className={`inline-flex items-center gap-1 px-3 py-1 rounded-lg text-[11px] font-extrabold cursor-pointer ${
              activeTab === 'HISTORY'
                ? 'bg-emerald-600 text-white shadow-2xs'
                : 'text-slate-700 hover:bg-white/60'
            }`}
          >
            <History className="w-3 h-3" />
            <span>{isMarathi ? 'पावती इतिहास' : 'Paid History'}</span>
          </button>
        </div>

        <div className="flex items-center gap-1.5 flex-wrap">
          {activeTab === 'DUES' && (
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="px-2 py-1 rounded-xl border border-slate-200 bg-white text-[11px] font-bold text-slate-700 cursor-pointer"
            >
              <option value="ALL">{isMarathi ? 'Pending + Requested' : 'All Dues'}</option>
              <option value="Pending">Pending</option>
              <option value="Requested">Requested</option>
            </select>
          )}

          {activeTab === 'HISTORY' && historyYears.length > 0 && (
            <select
              value={historyYearFilter}
              onChange={(e) => {
                const val = e.target.value;
                setHistoryYearFilter(val);
                if (val !== 'ALL') setExpandedYears(new Set([val]));
              }}
              className="px-2 py-1 rounded-xl border border-slate-200 bg-white text-[11px] font-bold text-slate-700 cursor-pointer"
            >
              <option value={CURRENT_YEAR}>
                {isMarathi ? `चालू वर्ष (${fmtNum(CURRENT_YEAR)})` : `Current (${CURRENT_YEAR})`}
              </option>
              <option value="ALL">{isMarathi ? 'सर्व वर्षे' : 'All Years'}</option>
              {historyYears
                .filter((y) => y !== CURRENT_YEAR)
                .map((yr) => (
                  <option key={yr} value={yr}>
                    {fmtNum(yr)}
                  </option>
                ))}
            </select>
          )}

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
        </div>
      </div>

      {/* Content */}
      <div id="my-dues-sheet" className="space-y-2.5">
        {loading ? (
          <div className="bg-white rounded-2xl border border-slate-200 p-6 text-center text-xs text-slate-500">
            {isMarathi ? 'तुमचा हिशोब लोड होत आहे...' : 'Loading your dues...'}
          </div>
        ) : activeTab === 'DUES' ? (
          duesRows.length === 0 ? (
            <div className="bg-white rounded-2xl border border-slate-200 p-6 text-center text-xs text-emerald-700 font-bold">
              {isMarathi ? 'कोणतीही थकबाकी (Pending) नाही!' : 'No pending dues!'}
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {duesRows.map(renderDueCard)}
            </div>
          )
        ) : paidGroupedByYear.length === 0 ? (
          <div className="bg-white rounded-2xl border border-slate-200 p-6 text-center text-xs text-slate-500">
            {isMarathi ? 'या वर्षासाठी Paid नोंदी नाहीत.' : 'No paid records for selected filter.'}
          </div>
        ) : (
          paidGroupedByYear.map(([yr, yearRows]) => {
            const isOpen = expandedYears.has(yr) || historyYearFilter !== 'ALL';
            const yearSum = yearRows.reduce((s, r) => s + (Number(r.amount) || 0), 0);

            return (
              <div
                key={yr}
                className="bg-white rounded-xl border border-slate-200 overflow-hidden"
              >
                <button
                  type="button"
                  onClick={() => toggleYearAccordion(yr)}
                  className="w-full px-3.5 py-2 bg-slate-50 hover:bg-slate-100 flex items-center justify-between gap-2 text-xs cursor-pointer"
                >
                  <span className="inline-flex items-center gap-1.5 font-extrabold text-slate-900">
                    {isOpen ? (
                      <ChevronDown className="w-4 h-4 text-slate-500" />
                    ) : (
                      <ChevronRight className="w-4 h-4 text-slate-500" />
                    )}
                    <span>{isMarathi ? `वर्ष ${fmtNum(yr)}` : `Year ${yr}`}</span>
                    <span className="text-[10px] font-bold text-slate-500">
                      ({fmtNum(yearRows.length)})
                    </span>
                  </span>
                  <span className="font-black text-emerald-700 tabular-nums">
                    {fmtAmt(yearSum)}
                  </span>
                </button>

                {isOpen && (
                  <div className="p-2.5 grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    {yearRows.map(renderDueCard)}
                  </div>
                )}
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
