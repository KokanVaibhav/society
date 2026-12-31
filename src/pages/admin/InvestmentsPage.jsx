// src/pages/admin/InvestmentsPage.jsx
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  Building2,
  CalendarClock,
  ChevronLeft,
  ChevronRight,
  ChevronsLeft,
  ChevronsRight,
  Edit3,
  FileDown,
  MessageSquareText,
  Pencil,
  Plus,
  RefreshCw,
  Search,
  User,
  UserCheck,
  Wallet,
  X,
} from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { supabase } from '../../config/supabaseClient';
import { useAuth } from '../../context/AuthContext';
import { useLanguage } from '../../context/LanguageContext';
import { formatINR, toMarathiDigits } from '../../utils/formatters';
import {
  computeInvestmentSummaries,
  formatCountdownLabel,
  formatShortDate,
  getDaysRemaining,
  getTenureText,
  normalizeStatus,
  openInvestmentPrintView,
  sortInvestments,
} from '../../utils/investmentHelpers';
import InvestmentFormModal from '../../components/investments/InvestmentFormModal';

const PAGE_SIZE = 10;

export default function InvestmentsPage() {
  const { user, profile, activeRole } = useAuth();
  const { isMarathi } = useLanguage();
  const navigate = useNavigate();

  const summaryScrollRef = useRef(null);
  const [canScrollLeft, setCanScrollLeft] = useState(false);
  const [canScrollRight, setCanScrollRight] = useState(false);

  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState('');

  // Filters & Search
  const [searchQuery, setSearchQuery] = useState('');
  const [filterTab, setFilterTab] = useState('ALL'); // 'ALL' | 'ACTIVE' | 'IN-PROCESS' | 'MATURING' | 'CLOSED'
  const [selectedBank, setSelectedBank] = useState('');
  const [selectedHolder, setSelectedHolder] = useState('');
  const [currentPage, setCurrentPage] = useState(1);

  // Modal state
  const [modalOpen, setModalOpen] = useState(false);
  const [editingRecord, setEditingRecord] = useState(null);

  const actorName = profile?.full_name || user?.email || activeRole || 'Admin';

  const fetchInvestments = useCallback(async () => {
    setLoading(true);
    setErrorMsg('');

    try {
      await supabase.rpc('check_investment_maturity_alerts');
    } catch {
      // Non-blocking alert check
    }

    const { data, error } = await supabase
      .from('investments')
      .select('*')
      .order('start_date', { ascending: false });

    if (error) {
      setErrorMsg(error.message);
      setRows([]);
    } else {
      setRows(sortInvestments(Array.isArray(data) ? data : []));
    }
    setLoading(false);
  }, []);

  useEffect(() => {
    fetchInvestments();
  }, [fetchInvestments]);

  const summaries = useMemo(() => computeInvestmentSummaries(rows), [rows]);

  const updateSummaryScrollButtons = useCallback(() => {
    const el = summaryScrollRef.current;
    if (!el) return;
    setCanScrollLeft(el.scrollLeft > 4);
    setCanScrollRight(el.scrollLeft + el.clientWidth < el.scrollWidth - 4);
  }, []);

  useEffect(() => {
    updateSummaryScrollButtons();
    window.addEventListener('resize', updateSummaryScrollButtons);
    return () => window.removeEventListener('resize', updateSummaryScrollButtons);
  }, [summaries, updateSummaryScrollButtons]);

  const scrollSummaryCards = (direction) => {
    const el = summaryScrollRef.current;
    if (!el) return;
    const delta = direction === 'left' ? -280 : 280;
    el.scrollBy({ left: delta, behavior: 'smooth' });
  };

  const filteredRows = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();

    return rows.filter((item) => {
      const norm = normalizeStatus(item.inv_status);
      const daysLeft = getDaysRemaining(item.maturity_date);

      if (filterTab === 'ACTIVE') {
        if (norm !== 'ACTIVE') return false;
      } else if (filterTab === 'IN-PROCESS') {
        if (norm !== 'IN-PROCESS') return false;
      } else if (filterTab === 'MATURING') {
        if (norm === 'CLOSED') return false;
        if (daysLeft === null || daysLeft > 30) return false;
      } else if (filterTab === 'CLOSED') {
        if (norm !== 'CLOSED') return false;
      }

      if (selectedBank && String(item.bank_name || '').trim() !== selectedBank) {
        return false;
      }

      if (selectedHolder && String(item.name_on_fd || '').trim() !== selectedHolder) {
        return false;
      }

      if (q) {
        const haystack = [
          item.inv_id,
          item.inv_type,
          item.bank_name,
          item.fd_receipt_no,
          item.name_on_fd,
          item.nominies_on_fd,
          item.inv_note,
          item.created_by,
          item.inv_status,
        ]
          .filter(Boolean)
          .join(' ')
          .toLowerCase();
        if (!haystack.includes(q)) return false;
      }

      return true;
    });
  }, [rows, filterTab, selectedBank, selectedHolder, searchQuery]);

  useEffect(() => {
    setCurrentPage(1);
  }, [searchQuery, filterTab, selectedBank, selectedHolder]);

  const totalPages = Math.max(1, Math.ceil(filteredRows.length / PAGE_SIZE));
  const safePage = Math.min(currentPage, totalPages);

  const paginatedRows = useMemo(() => {
    const start = (safePage - 1) * PAGE_SIZE;
    return filteredRows.slice(start, start + PAGE_SIZE);
  }, [filteredRows, safePage]);

  const openAddModal = () => {
    setEditingRecord(null);
    setModalOpen(true);
  };

  const openEditModal = (item) => {
    setEditingRecord(item);
    setModalOpen(true);
  };

  const toggleBankFilter = (bankLabel) => {
    setSelectedBank((prev) => (prev === bankLabel ? '' : bankLabel));
  };

  const toggleHolderFilter = (holderLabel) => {
    setSelectedHolder((prev) => (prev === holderLabel ? '' : holderLabel));
  };

  const statusBadgeClass = (status, daysLeft) => {
    const norm = normalizeStatus(status);
    if (norm === 'CLOSED') {
      return 'bg-slate-100 text-slate-600 border-slate-200';
    }
    if (norm === 'IN-PROCESS') {
      return 'bg-amber-100 text-amber-900 border-amber-300';
    }
    if (typeof daysLeft === 'number' && daysLeft <= 15) {
      return 'bg-rose-100 text-rose-800 border-rose-200';
    }
    return 'bg-emerald-100 text-emerald-800 border-emerald-200';
  };

  const mobileAccentBorder = (status) => {
    const norm = normalizeStatus(status);
    if (norm === 'CLOSED') return 'border-l-4 border-l-slate-400';
    if (norm === 'IN-PROCESS') return 'border-l-4 border-l-amber-400';
    return 'border-l-4 border-l-blue-600';
  };

  const fmtNum = (val) => (isMarathi ? toMarathiDigits(val) : val);
  const hasAnyFilter = Boolean(searchQuery.trim() || selectedBank || selectedHolder || filterTab !== 'ALL');

  return (
    <div className="space-y-2 sm:space-y-2.5 overflow-x-hidden max-w-full">
      {/* Compact Top Header */}
      <div className="flex items-center justify-between gap-1.5 bg-white border border-slate-200/90 rounded-xl sm:rounded-2xl px-2.5 py-1.5 sm:px-3.5 sm:py-2 shadow-2xs">
        <div className="flex items-center gap-1.5 sm:gap-2 min-w-0">
          <button
            type="button"
            onClick={() => navigate(-1)}
            className="p-1.5 sm:p-2 rounded-lg sm:rounded-xl border border-slate-200 text-slate-600 hover:bg-slate-50 cursor-pointer shrink-0"
            title={isMarathi ? 'मागे जा' : 'Back'}
          >
            <ArrowLeft className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
          </button>
          <div className="min-w-0">
            <div className="flex items-center gap-1.5">
              <h1 className="text-sm sm:text-base font-extrabold text-slate-900 leading-tight truncate">
                {isMarathi ? 'गुंतवणूक' : 'Investments'}
              </h1>
              <span className="px-1.5 py-0.5 rounded-full bg-slate-100 text-slate-700 text-[10px] font-extrabold tabular-nums">
                {fmtNum(filteredRows.length)}
              </span>
            </div>
            <p className="hidden sm:block text-[10px] text-slate-500 leading-tight">
              {isMarathi
                ? 'नवीनतम ठेव तारीख वर • बंद नोंदी सर्वात खाली'
                : 'Latest start date on top • Closed at bottom'}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1 sm:gap-1.5 shrink-0">
          <button
            type="button"
            onClick={fetchInvestments}
            className="p-1.5 sm:p-2 rounded-lg sm:rounded-xl border border-slate-200 text-slate-700 hover:bg-slate-50 cursor-pointer"
            title={isMarathi ? 'रिफ्रेश करा' : 'Refresh'}
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          </button>

          <button
            type="button"
            onClick={() => openInvestmentPrintView(filteredRows, isMarathi)}
            className="px-2 py-1 sm:px-2.5 sm:py-1.5 rounded-lg sm:rounded-xl border border-rose-200 bg-rose-50/70 text-rose-700 text-[11px] sm:text-xs font-extrabold hover:bg-rose-100/70 flex items-center gap-1 cursor-pointer"
          >
            <FileDown className="w-3 h-3 sm:w-3.5 sm:h-3.5" />
            <span>PDF</span>
          </button>

          <button
            type="button"
            onClick={openAddModal}
            className="px-2.5 py-1 sm:px-3 sm:py-1.5 rounded-lg sm:rounded-xl bg-blue-600 text-white text-[11px] sm:text-xs font-extrabold hover:bg-blue-700 flex items-center gap-1 cursor-pointer"
          >
            <Plus className="w-3 h-3 sm:w-3.5 sm:h-3.5" />
            <span>{isMarathi ? 'नवीन' : 'New'}</span>
          </button>
        </div>
      </div>

      {/* Horizontal Summary Cards with Clickable Left/Right Arrows */}
      <div className="relative flex items-center">
        {canScrollLeft && (
          <button
            type="button"
            onClick={() => scrollSummaryCards('left')}
            aria-label="Scroll summary left"
            className="hidden sm:flex items-center justify-center w-7 h-7 rounded-full bg-white border border-slate-300 shadow-sm text-slate-700 hover:bg-slate-50 cursor-pointer shrink-0 mr-1.5 z-10"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
        )}

        <div
          ref={summaryScrollRef}
          onScroll={updateSummaryScrollButtons}
          className="flex-1 flex gap-2 overflow-x-auto no-scrollbar snap-x snap-mandatory pb-0.5 scroll-smooth"
        >
          <button
            type="button"
            onClick={() => {
              setSelectedBank('');
              setSelectedHolder('');
              setFilterTab('ACTIVE');
            }}
            className="min-w-[154px] sm:min-w-[172px] snap-start rounded-xl sm:rounded-2xl bg-white border border-blue-200 px-2.5 py-1.5 sm:px-3 sm:py-2 text-left shadow-2xs hover:border-blue-400 transition cursor-pointer shrink-0"
          >
            <div className="flex items-center gap-1 text-[10px] sm:text-[11px] font-bold text-blue-700 truncate">
              <Wallet className="w-3 h-3 shrink-0" />
              <span className="truncate">{isMarathi ? 'एकूण गुंतवणूक' : 'Total Investment'}</span>
            </div>
            <div className="text-xs sm:text-sm font-black text-slate-900 mt-0.5 tabular-nums whitespace-nowrap">
              {formatINR(summaries.totalPrincipal, { marathiDigits: isMarathi })}
            </div>
            <div className="text-[9px] sm:text-[10px] text-slate-500 truncate">
              {isMarathi
                ? `परतावा: ${formatINR(summaries.totalMaturity, { marathiDigits: isMarathi })}`
                : `Maturity: ${formatINR(summaries.totalMaturity, { marathiDigits: isMarathi })}`}
            </div>
          </button>

          {summaries.byBank.map((bank) => {
            const active = selectedBank === bank.label;
            return (
              <button
                key={`bank-${bank.label}`}
                type="button"
                onClick={() => toggleBankFilter(bank.label)}
                className={`min-w-[144px] sm:min-w-[156px] snap-start rounded-xl sm:rounded-2xl px-2.5 py-1.5 sm:px-3 sm:py-2 text-left border transition cursor-pointer shrink-0 ${
                  active
                    ? 'bg-indigo-50 border-indigo-500 ring-1 ring-indigo-500'
                    : 'bg-white border-slate-200 hover:border-indigo-300'
                }`}
              >
                <div className="flex items-center gap-1 text-[10px] sm:text-[11px] font-bold text-slate-700 truncate">
                  <Building2 className="w-3 h-3 text-indigo-600 shrink-0" />
                  <span className="truncate">{bank.label}</span>
                </div>
                <div className="text-xs sm:text-sm font-extrabold text-slate-900 mt-0.5 tabular-nums whitespace-nowrap">
                  {formatINR(bank.amount, { marathiDigits: isMarathi })}
                </div>
                <div className="text-[9px] sm:text-[10px] text-slate-500 truncate">
                  {isMarathi
                    ? `${toMarathiDigits(bank.count)} नोंदी`
                    : `${bank.count} entries`}
                </div>
              </button>
            );
          })}

          {summaries.byHolder.map((holder) => {
            const active = selectedHolder === holder.label;
            return (
              <button
                key={`holder-${holder.label}`}
                type="button"
                onClick={() => toggleHolderFilter(holder.label)}
                className={`min-w-[150px] sm:min-w-[164px] snap-start rounded-xl sm:rounded-2xl px-2.5 py-1.5 sm:px-3 sm:py-2 text-left border transition cursor-pointer shrink-0 ${
                  active
                    ? 'bg-emerald-50 border-emerald-500 ring-1 ring-emerald-500'
                    : 'bg-white border-slate-200 hover:border-emerald-300'
                }`}
              >
                <div className="flex items-center gap-1 text-[10px] sm:text-[11px] font-bold text-slate-700 truncate">
                  <UserCheck className="w-3 h-3 text-emerald-600 shrink-0" />
                  <span className="truncate">{holder.label}</span>
                </div>
                <div className="text-xs sm:text-sm font-extrabold text-slate-900 mt-0.5 tabular-nums whitespace-nowrap">
                  {formatINR(holder.amount, { marathiDigits: isMarathi })}
                </div>
                <div className="text-[9px] sm:text-[10px] text-slate-500 truncate">
                  {isMarathi
                    ? `${toMarathiDigits(holder.count)} गुंतवणूक`
                    : `${holder.count} investments`}
                </div>
              </button>
            );
          })}
        </div>

        {canScrollRight && (
          <button
            type="button"
            onClick={() => scrollSummaryCards('right')}
            aria-label="Scroll summary right"
            className="hidden sm:flex items-center justify-center w-7 h-7 rounded-full bg-white border border-slate-300 shadow-sm text-slate-700 hover:bg-slate-50 cursor-pointer shrink-0 ml-1.5 z-10"
          >
            <ChevronRight className="w-4 h-4" />
          </button>
        )}
      </div>

      {/* Search + Status Filter Pills */}
      <div className="bg-white border border-slate-200/90 rounded-xl sm:rounded-2xl p-2 sm:px-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <div className="relative flex-1 min-w-0">
          <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder={
              isMarathi
                ? 'बँक, पावती क्र., नाव, नॉमिनी किंवा नोंद शोधा...'
                : 'Search bank, receipt no, holder, nominee, note...'
            }
            className="w-full pl-8 pr-7 py-1.5 rounded-xl border border-slate-200 bg-slate-50 text-xs font-semibold text-slate-800 focus:outline-none focus:border-blue-500 focus:bg-white"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery('')}
              className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 cursor-pointer"
              aria-label="Clear search"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>

        <div className="flex items-center gap-1 overflow-x-auto no-scrollbar shrink-0">
          {[
            { id: 'ALL', label: isMarathi ? 'सर्व' : 'All' },
            { id: 'ACTIVE', label: isMarathi ? 'सक्रीय' : 'Active' },
            { id: 'IN-PROCESS', label: isMarathi ? 'प्रक्रियेत' : 'In-Process' },
            { id: 'MATURING', label: isMarathi ? 'मुदत संपणारे' : 'Maturing' },
            { id: 'CLOSED', label: isMarathi ? 'बंद' : 'Closed' },
          ].map((tab) => {
            const isSelected = filterTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setFilterTab(tab.id)}
                className={`px-2.5 py-1 rounded-full text-[11px] font-extrabold border transition cursor-pointer whitespace-nowrap ${
                  isSelected
                    ? 'bg-blue-600 text-white border-blue-600'
                    : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                }`}
              >
                {tab.label}
              </button>
            );
          })}

          {hasAnyFilter && (
            <button
              type="button"
              onClick={() => {
                setSearchQuery('');
                setFilterTab('ALL');
                setSelectedBank('');
                setSelectedHolder('');
              }}
              className="ml-1 px-2 py-1 text-[11px] font-bold text-indigo-600 hover:underline cursor-pointer whitespace-nowrap"
            >
              {isMarathi ? 'रीसेट' : 'Reset'}
            </button>
          )}
        </div>
      </div>

      {errorMsg && (
        <div className="p-2.5 rounded-xl bg-rose-50 border border-rose-200 text-xs font-bold text-rose-700">
          {errorMsg}
        </div>
      )}

      {loading ? (
        <div className="rounded-xl sm:rounded-2xl bg-white border border-slate-200 py-6 text-center text-xs font-semibold text-slate-500">
          {isMarathi ? 'माहिती लोड होत आहे...' : 'Loading investments...'}
        </div>
      ) : filteredRows.length === 0 ? (
        <div className="rounded-xl sm:rounded-2xl bg-white border border-slate-200 py-6 text-center text-xs font-semibold text-slate-500">
          {isMarathi ? 'कोणतीही गुंतवणूक नोंद आढळली नाही.' : 'No investment records found.'}
        </div>
      ) : (
        <>
          {/* DESKTOP VIEW */}
          <div className="hidden md:block bg-white border border-slate-200/90 rounded-2xl shadow-2xs overflow-hidden">
            <table className="w-full table-fixed text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/90 text-[10.5px] font-extrabold text-slate-600">
                  <th className="py-2 px-2.5 w-[15%]">{isMarathi ? 'बँक / संस्था' : 'Bank'}</th>
                  <th className="py-2 px-2 w-[15%]">{isMarathi ? 'गुंतवणूकदार' : 'Holder'}</th>
                  <th className="py-2 px-2 w-[9%] text-right">{isMarathi ? 'मुद्दल' : 'Principal'}</th>
                  <th className="py-2 px-2 w-[9%] text-right">{isMarathi ? 'परतावा' : 'Maturity'}</th>
                  <th className="py-2 px-2 w-[9%] text-center">{isMarathi ? 'व्याज' : 'Rate'}</th>
                  <th className="py-2 px-2 w-[11%]">{isMarathi ? 'स्थिती' : 'Status'}</th>
                  <th className="py-2 px-2 w-[15%]">{isMarathi ? 'नोंद' : 'Note & Audit'}</th>
                  <th className="py-2 px-2 w-[14%]">{isMarathi ? 'कालावधी' : 'Dates'}</th>
                  <th className="py-2 px-2.5 w-[8%] text-right">{isMarathi ? 'कृती' : 'Action'}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-[11.5px]">
                {paginatedRows.map((item) => {
                  const daysLeft = getDaysRemaining(item.maturity_date);
                  const normStatus = normalizeStatus(item.inv_status);
                  const tenure = getTenureText(item.start_date, item.maturity_date, isMarathi);

                  return (
                    <tr
                      key={item.id}
                      className={`hover:bg-slate-50/80 align-middle ${
                        normStatus === 'CLOSED' ? 'opacity-70 bg-slate-50/40' : ''
                      }`}
                    >
                      <td className="py-2 px-2.5 truncate">
                        <div className="font-bold text-slate-900 truncate" title={item.bank_name}>
                          {item.bank_name}
                        </div>
                        <div className="text-[9.5px] text-slate-400 truncate">
                          {item.fd_receipt_no ? `#${item.fd_receipt_no}` : item.inv_id}
                        </div>
                        <span className="inline-block mt-0.5 px-1.5 py-0.2 rounded bg-emerald-600 text-white text-[8.5px] font-extrabold">
                          {item.inv_type || 'FD'}
                        </span>
                      </td>

                      <td className="py-2 px-2 truncate">
                        <div className="font-bold text-slate-800 flex items-center gap-1 truncate" title={item.name_on_fd}>
                          <User className="w-3 h-3 text-slate-400 shrink-0" />
                          <span className="truncate">{item.name_on_fd}</span>
                        </div>
                        {item.nominies_on_fd && (
                          <div className="text-[9.5px] text-slate-500 truncate mt-0.5" title={item.nominies_on_fd}>
                            N: {item.nominies_on_fd}
                          </div>
                        )}
                      </td>

                      <td className="py-2 px-2 text-right font-extrabold text-blue-700 tabular-nums truncate">
                        {formatINR(item.principal_amount, { marathiDigits: isMarathi })}
                      </td>

                      <td className="py-2 px-2 text-right font-extrabold text-emerald-700 tabular-nums truncate">
                        {formatINR(item.maturity_amount, { marathiDigits: isMarathi })}
                      </td>

                      <td className="py-2 px-2 text-center truncate">
                        <span className="inline-block px-1.5 py-0.5 rounded bg-slate-100 text-slate-800 font-bold text-[10px]">
                          {item.interest_rate || 0}%
                        </span>
                        {tenure && (
                          <div className="text-[9.5px] text-slate-600 font-semibold truncate mt-0.5">
                            {tenure}
                          </div>
                        )}
                      </td>

                      <td className="py-2 px-2 truncate">
                        <span
                          className={`inline-block px-1.5 py-0.5 rounded border text-[8.5px] font-extrabold ${statusBadgeClass(
                            item.inv_status,
                            daysLeft
                          )}`}
                        >
                          {normStatus}
                        </span>
                        <div className="text-[9.5px] text-slate-600 truncate mt-0.5">
                          {formatCountdownLabel(item.maturity_date, item.inv_status, isMarathi)}
                        </div>
                      </td>

                      <td className="py-2 px-2 truncate">
                        {item.inv_note && (
                          <div className="text-[10.5px] text-slate-700 truncate" title={item.inv_note}>
                            {item.inv_note}
                          </div>
                        )}
                        <div className="text-[9px] text-slate-400 truncate mt-0.5">
                          {item.created_by || '-'}
                        </div>
                      </td>

                      <td className="py-2 px-2 text-slate-700 font-semibold text-[10px] truncate">
                        <div className="truncate">{formatShortDate(item.start_date)}</div>
                        <div className="text-slate-500 truncate">→ {formatShortDate(item.maturity_date)}</div>
                      </td>

                      <td className="py-2 px-2.5 text-right">
                        <button
                          type="button"
                          onClick={() => openEditModal(item)}
                          className="px-2 py-1 rounded-lg border border-slate-200 text-slate-700 hover:bg-slate-100 text-[10.5px] font-bold inline-flex items-center gap-1 cursor-pointer"
                        >
                          <Edit3 className="w-3 h-3" />
                          <span>Edit</span>
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {/* MOBILE VIEW */}
          <div className="md:hidden space-y-2">
            {paginatedRows.map((item) => {
              const daysLeft = getDaysRemaining(item.maturity_date);
              const normStatus = normalizeStatus(item.inv_status);
              const tenure = getTenureText(item.start_date, item.maturity_date, isMarathi);

              return (
                <div
                  key={`m-${item.id}`}
                  className={`rounded-xl bg-white border border-slate-200/90 px-2.5 py-2 shadow-2xs space-y-1.5 ${mobileAccentBorder(
                    item.inv_status
                  )} ${normStatus === 'CLOSED' ? 'opacity-75' : ''}`}
                >
                  <div className="flex items-start justify-between gap-1.5">
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className="text-xs font-extrabold text-slate-900 leading-tight truncate">
                          {item.bank_name}
                        </span>
                        <span
                          className={`px-1.5 py-0.2 rounded border text-[8px] font-extrabold leading-tight ${statusBadgeClass(
                            item.inv_status,
                            daysLeft
                          )}`}
                        >
                          {normStatus}
                        </span>
                      </div>
                      <div className="text-[10px] text-slate-400 leading-tight">
                        {item.fd_receipt_no ? `#${item.fd_receipt_no}` : item.inv_id}
                      </div>
                    </div>

                    <div className="flex items-center gap-1 text-right shrink-0">
                      <div>
                        <div className="text-xs font-black text-blue-700 tabular-nums leading-tight">
                          {formatINR(item.principal_amount, { marathiDigits: isMarathi })}
                        </div>
                        <div className="text-[10px] font-bold text-emerald-700 tabular-nums leading-tight">
                          M: {formatINR(item.maturity_amount, { marathiDigits: isMarathi })}
                        </div>
                      </div>

                      <button
                        type="button"
                        onClick={() => openEditModal(item)}
                        className="p-1 rounded-lg text-blue-600 hover:bg-blue-50 cursor-pointer"
                        title="Edit"
                      >
                        <Pencil className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>

                  <div className="rounded-lg bg-slate-50/90 border border-slate-200/70 px-2 py-1 space-y-0.5 text-[11px]">
                    <div className="flex items-center justify-between gap-1.5">
                      <div className="font-bold text-slate-800 flex items-center gap-1 truncate">
                        <User className="w-3 h-3 text-blue-600 shrink-0" />
                        <span className="truncate">{item.name_on_fd}</span>
                        {item.nominies_on_fd && (
                          <span className="text-[10px] font-normal text-slate-500 truncate">
                            • N: {item.nominies_on_fd}
                          </span>
                        )}
                      </div>
                      <span className="px-1.5 py-0.2 rounded bg-white border border-slate-200 text-[9px] font-bold text-slate-700 shrink-0">
                        {item.interest_rate || 0}%{tenure ? ` | ${tenure}` : ''}
                      </span>
                    </div>

                    {item.inv_note && (
                      <div className="text-[10px] text-slate-600 flex items-center gap-1 truncate">
                        <MessageSquareText className="w-3 h-3 text-slate-400 shrink-0" />
                        <span className="truncate">{item.inv_note}</span>
                      </div>
                    )}
                  </div>

                  <div className="flex items-center justify-between gap-2 text-[10px] text-slate-600 leading-none pt-0.5">
                    <span className="inline-flex items-center gap-1 font-semibold truncate">
                      <CalendarClock className="w-3 h-3 text-slate-400 shrink-0" />
                      <span className="truncate">
                        {formatCountdownLabel(item.maturity_date, item.inv_status, isMarathi)}
                      </span>
                    </span>
                    <span className="font-bold text-slate-800 shrink-0">
                      {formatShortDate(item.maturity_date)}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Pagination Bar: First / Prev / Next / Last */}
          <div className="bg-white border border-slate-200/90 rounded-xl sm:rounded-2xl px-3 py-2 flex flex-wrap items-center justify-between gap-2 text-xs tabular-nums">
            <span className="text-slate-600 font-semibold">
              {isMarathi
                ? `पान ${fmtNum(safePage)} / ${fmtNum(totalPages)} (${fmtNum(PAGE_SIZE)}/पान)`
                : `Page ${safePage} of ${totalPages} (${PAGE_SIZE}/page)`}
            </span>

            <div className="flex items-center gap-1">
              <button
                type="button"
                disabled={safePage <= 1}
                onClick={() => setCurrentPage(1)}
                className="inline-flex items-center gap-0.5 px-2 py-1 rounded-lg bg-slate-50 border border-slate-200 font-bold text-slate-700 disabled:opacity-40 cursor-pointer"
                title={isMarathi ? 'पहिले पान' : 'First'}
              >
                <ChevronsLeft className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">{isMarathi ? 'पहिले' : 'First'}</span>
              </button>
              <button
                type="button"
                disabled={safePage <= 1}
                onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-slate-50 border border-slate-200 font-bold text-slate-700 disabled:opacity-40 cursor-pointer"
              >
                <ChevronLeft className="w-3.5 h-3.5" />
                <span>{isMarathi ? 'मागे' : 'Prev'}</span>
              </button>
              <button
                type="button"
                disabled={safePage >= totalPages}
                onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-slate-50 border border-slate-200 font-bold text-slate-700 disabled:opacity-40 cursor-pointer"
              >
                <span>{isMarathi ? 'पुढे' : 'Next'}</span>
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                disabled={safePage >= totalPages}
                onClick={() => setCurrentPage(totalPages)}
                className="inline-flex items-center gap-0.5 px-2 py-1 rounded-lg bg-slate-50 border border-slate-200 font-bold text-slate-700 disabled:opacity-40 cursor-pointer"
                title={isMarathi ? 'शेवटचे पान' : 'Last'}
              >
                <span className="hidden sm:inline">{isMarathi ? 'शेवटचे' : 'Last'}</span>
                <ChevronsRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        </>
      )}

      <InvestmentFormModal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        onSaved={fetchInvestments}
        supabase={supabase}
        record={editingRecord}
        existingRecords={rows}
        actorName={actorName}
        isMarathi={isMarathi}
      />
    </div>
  );
}