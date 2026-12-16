// src/pages/admin/InvestmentsPage.jsx
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  Building2,
  CalendarClock,
  Edit3,
  FileDown,
  MessageSquareText,
  Pencil,
  Plus,
  RefreshCw,
  ShieldCheck,
  User,
  UserCheck,
  Wallet,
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

export default function InvestmentsPage() {
  const { user, profile, activeRole } = useAuth();
  const { isMarathi } = useLanguage();
  const navigate = useNavigate();

  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState('');

  // Filters: 'ALL' | 'ACTIVE' | 'MATURING'
  const [filterTab, setFilterTab] = useState('ALL');
  const [selectedBank, setSelectedBank] = useState('');
  const [selectedHolder, setSelectedHolder] = useState('');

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

  const filteredRows = useMemo(() => {
    return rows.filter((item) => {
      const norm = normalizeStatus(item.inv_status);
      const daysLeft = getDaysRemaining(item.maturity_date);

      if (filterTab === 'ACTIVE') {
        if (norm === 'CLOSED') return false;
      } else if (filterTab === 'MATURING') {
        if (norm === 'CLOSED') return false;
        if (daysLeft === null || daysLeft > 30) return false;
      }

      if (selectedBank && String(item.bank_name || '').trim() !== selectedBank) {
        return false;
      }

      if (selectedHolder && String(item.name_on_fd || '').trim() !== selectedHolder) {
        return false;
      }

      return true;
    });
  }, [rows, filterTab, selectedBank, selectedHolder]);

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

  return (
    <div className="space-y-3">
      {/* Top Header */}
      <div className="flex flex-wrap items-center justify-between gap-2 bg-white border border-slate-200/90 rounded-2xl px-3.5 py-2.5 shadow-2xs">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => navigate(-1)}
            className="p-2 rounded-xl border border-slate-200 text-slate-600 hover:bg-slate-50 cursor-pointer"
            title={isMarathi ? 'मागे जा' : 'Back'}
          >
            <ArrowLeft className="w-4 h-4" />
          </button>
          <div>
            <h1 className="text-base sm:text-lg font-extrabold text-slate-900 leading-tight">
              {isMarathi ? 'गुंतवणूक' : 'Investments'}
            </h1>
            <p className="text-[11px] text-slate-500">
              {isMarathi
                ? 'नवीनतम ठेव तारीख वर • बंद नोंदी सर्वात खाली'
                : 'Latest start date on top • Closed at bottom'}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={fetchInvestments}
            className="p-2 rounded-xl border border-slate-200 text-slate-700 hover:bg-slate-50 cursor-pointer"
            title={isMarathi ? 'रिफ्रेश करा' : 'Refresh'}
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
          </button>

          <button
            type="button"
            onClick={() => openInvestmentPrintView(filteredRows, isMarathi)}
            className="px-3 py-1.5 rounded-xl border border-rose-200 bg-rose-50/70 text-rose-700 text-xs font-extrabold hover:bg-rose-100/70 flex items-center gap-1 cursor-pointer"
          >
            <FileDown className="w-3.5 h-3.5" />
            <span>PDF</span>
          </button>

          <button
            type="button"
            onClick={openAddModal}
            className="px-3.5 py-1.5 rounded-xl bg-blue-600 text-white text-xs font-extrabold hover:bg-blue-700 flex items-center gap-1 cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>{isMarathi ? '+ नवीन' : '+ New'}</span>
          </button>
        </div>
      </div>

      {/* Horizontal Summary Cards (Total, Banks, Holders) */}
      <div className="flex gap-2.5 overflow-x-auto pb-1 snap-x">
        <button
          type="button"
          onClick={() => {
            setSelectedBank('');
            setSelectedHolder('');
            setFilterTab('ACTIVE');
          }}
          className="min-w-[190px] snap-start rounded-2xl bg-white border border-blue-200 px-3 py-2.5 text-left shadow-2xs hover:border-blue-400 transition cursor-pointer shrink-0"
        >
          <div className="flex items-center gap-1.5 text-[11px] font-bold text-blue-700">
            <Wallet className="w-3.5 h-3.5" />
            <span>{isMarathi ? 'एकूण गुंतवणूक' : 'Total Investment'}</span>
          </div>
          <div className="text-base font-black text-slate-900 mt-0.5 tabular-nums">
            {formatINR(summaries.totalPrincipal, { marathiDigits: isMarathi })}
          </div>
          <div className="text-[10px] text-slate-500">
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
              className={`min-w-[170px] snap-start rounded-2xl px-3 py-2.5 text-left border transition cursor-pointer shrink-0 ${
                active
                  ? 'bg-indigo-50 border-indigo-500 ring-1 ring-indigo-500'
                  : 'bg-white border-slate-200 hover:border-indigo-300'
              }`}
            >
              <div className="flex items-center gap-1 text-[11px] font-bold text-slate-700 truncate">
                <Building2 className="w-3.5 h-3.5 text-indigo-600 shrink-0" />
                <span className="truncate">{bank.label}</span>
              </div>
              <div className="text-sm font-extrabold text-slate-900 mt-0.5 tabular-nums">
                {formatINR(bank.amount, { marathiDigits: isMarathi })}
              </div>
              <div className="text-[10px] text-slate-500">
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
              className={`min-w-[180px] snap-start rounded-2xl px-3 py-2.5 text-left border transition cursor-pointer shrink-0 ${
                active
                  ? 'bg-emerald-50 border-emerald-500 ring-1 ring-emerald-500'
                  : 'bg-white border-slate-200 hover:border-emerald-300'
              }`}
            >
              <div className="flex items-center gap-1 text-[11px] font-bold text-slate-700 truncate">
                <UserCheck className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                <span className="truncate">{holder.label}</span>
              </div>
              <div className="text-sm font-extrabold text-slate-900 mt-0.5 tabular-nums">
                {formatINR(holder.amount, { marathiDigits: isMarathi })}
              </div>
              <div className="text-[10px] text-slate-500">
                {isMarathi
                  ? `${toMarathiDigits(holder.count)} गुंतवणूक`
                  : `${holder.count} investments`}
              </div>
            </button>
          );
        })}
      </div>

      {/* Filter Pills + Clear Filter */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          {[
            { id: 'ALL', label: isMarathi ? 'सर्व' : 'All' },
            { id: 'ACTIVE', label: isMarathi ? 'सक्रीय' : 'Active' },
            { id: 'MATURING', label: isMarathi ? 'मुदत संपणारे' : 'Maturing Soon' },
          ].map((tab) => {
            const isSelected = filterTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setFilterTab(tab.id)}
                className={`px-3.5 py-1 rounded-full text-xs font-extrabold border transition cursor-pointer ${
                  isSelected
                    ? 'bg-blue-600 text-white border-blue-600'
                    : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>

        {(selectedBank || selectedHolder) && (
          <button
            type="button"
            onClick={() => {
              setSelectedBank('');
              setSelectedHolder('');
            }}
            className="text-xs font-bold text-indigo-600 hover:underline cursor-pointer"
          >
            {isMarathi ? 'फिल्टर काढा' : 'Clear filter'}
          </button>
        )}
      </div>

      {errorMsg && (
        <div className="p-3 rounded-2xl bg-rose-50 border border-rose-200 text-xs font-bold text-rose-700">
          {errorMsg}
        </div>
      )}

      {loading ? (
        <div className="rounded-2xl bg-white border border-slate-200 py-8 text-center text-xs font-semibold text-slate-500">
          {isMarathi ? 'माहिती लोड होत आहे...' : 'Loading investments...'}
        </div>
      ) : filteredRows.length === 0 ? (
        <div className="rounded-2xl bg-white border border-slate-200 py-8 text-center text-xs font-semibold text-slate-500">
          {isMarathi ? 'कोणतीही गुंतवणूक नोंद आढळली नाही.' : 'No investment records found.'}
        </div>
      ) : (
        <>
          {/* DESKTOP VIEW: Compact Table (1 below 1, more rows per screen) */}
          <div className="hidden md:block bg-white border border-slate-200/90 rounded-2xl shadow-2xs overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50/90 text-[11px] font-extrabold text-slate-600">
                    <th className="py-2 px-3">{isMarathi ? 'बँक / संस्था' : 'Bank / Institution'}</th>
                    <th className="py-2 px-3">{isMarathi ? 'गुंतवणूकदार' : 'Holder'}</th>
                    <th className="py-2 px-3 text-right">{isMarathi ? 'मुद्दल' : 'Principal'}</th>
                    <th className="py-2 px-3 text-right">{isMarathi ? 'परतावा' : 'Maturity'}</th>
                    <th className="py-2 px-3 text-center">{isMarathi ? 'व्याज / कालावधी' : 'Rate / Tenure'}</th>
                    <th className="py-2 px-3">{isMarathi ? 'स्थिती / काउंटडाउन' : 'Status / Countdown'}</th>
                    <th className="py-2 px-3">{isMarathi ? 'नोंद व बदल' : 'Note & Audit'}</th>
                    <th className="py-2 px-3">{isMarathi ? 'ठेव तारीख' : 'Start Date'}</th>
                    <th className="py-2 px-3">{isMarathi ? 'देय तारीख' : 'Maturity Date'}</th>
                    <th className="py-2 px-3 text-right">{isMarathi ? 'कृती' : 'Action'}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-xs">
                  {filteredRows.map((item) => {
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
                        <td className="py-2 px-3">
                          <div className="font-bold text-slate-900 leading-snug">{item.bank_name}</div>
                          <div className="text-[10px] text-slate-400 leading-tight">
                            {item.fd_receipt_no ? `#${item.fd_receipt_no}` : item.inv_id}
                          </div>
                          <span className="inline-block mt-0.5 px-1.5 py-0.2 rounded bg-emerald-600 text-white text-[9px] font-extrabold">
                            {item.inv_type || 'FD'}
                          </span>
                        </td>

                        <td className="py-2 px-3">
                          <div className="font-bold text-slate-800 flex items-center gap-1 leading-snug">
                            <User className="w-3 h-3 text-slate-400 shrink-0" />
                            <span>{item.name_on_fd}</span>
                          </div>
                          {item.nominies_on_fd && (
                            <div className="text-[10px] text-slate-500 leading-tight mt-0.5">
                              N: {item.nominies_on_fd}
                            </div>
                          )}
                        </td>

                        <td className="py-2 px-3 text-right font-extrabold text-blue-700 tabular-nums whitespace-nowrap">
                          {formatINR(item.principal_amount, { marathiDigits: isMarathi })}
                        </td>

                        <td className="py-2 px-3 text-right font-extrabold text-emerald-700 tabular-nums whitespace-nowrap">
                          {formatINR(item.maturity_amount, { marathiDigits: isMarathi })}
                        </td>

                        <td className="py-2 px-3 text-center whitespace-nowrap">
                          <span className="inline-block px-1.5 py-0.5 rounded bg-slate-100 text-slate-800 font-bold text-[10px]">
                            {item.interest_rate || 0}%
                          </span>
                          {tenure && (
                            <span className="ml-1.5 text-[11px] text-slate-600 font-semibold">
                              {tenure}
                            </span>
                          )}
                        </td>

                        <td className="py-2 px-3 whitespace-nowrap">
                          <span
                            className={`inline-block px-2 py-0.5 rounded border text-[9px] font-extrabold ${statusBadgeClass(
                              item.inv_status,
                              daysLeft
                            )}`}
                          >
                            {normStatus}
                          </span>
                          <div className="text-[10px] text-slate-600 mt-0.5">
                            {formatCountdownLabel(item.maturity_date, item.inv_status, isMarathi)}
                          </div>
                        </td>

                        <td className="py-2 px-3 max-w-[230px]">
                          {item.inv_note && (
                            <div className="text-[11px] text-slate-700 truncate" title={item.inv_note}>
                              Note: {item.inv_note}
                            </div>
                          )}
                          <div className="text-[10px] text-slate-400 truncate mt-0.5">
                            {isMarathi ? 'तयार:' : 'By:'} {item.created_by || '-'} •{' '}
                            {isMarathi ? 'अपडेट:' : 'Upd:'} {item.updated_by || '-'}
                          </div>
                        </td>

                        <td className="py-2 px-3 text-slate-700 font-semibold text-[11px] whitespace-nowrap">
                          {formatShortDate(item.start_date)}
                        </td>

                        <td className="py-2 px-3 text-slate-700 font-semibold text-[11px] whitespace-nowrap">
                          {formatShortDate(item.maturity_date)}
                        </td>

                        <td className="py-2 px-3 text-right whitespace-nowrap">
                          <button
                            type="button"
                            onClick={() => openEditModal(item)}
                            className="px-2.5 py-1 rounded-lg border border-slate-200 text-slate-700 hover:bg-slate-100 text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer"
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
          </div>

          {/* MOBILE VIEW: Card List (only below md breakpoint) */}
          <div className="md:hidden space-y-3">
            {filteredRows.map((item) => {
              const daysLeft = getDaysRemaining(item.maturity_date);
              const normStatus = normalizeStatus(item.inv_status);
              const tenure = getTenureText(item.start_date, item.maturity_date, isMarathi);

              return (
                <div
                  key={`m-${item.id}`}
                  className={`rounded-2xl bg-white border border-slate-200/90 p-3.5 shadow-2xs space-y-2.5 ${mobileAccentBorder(
                    item.inv_status
                  )} ${normStatus === 'CLOSED' ? 'opacity-75' : ''}`}
                >
                  {/* Top Row: Bank + Principal/Maturity + Pencil Edit */}
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="text-sm font-extrabold text-slate-900 leading-snug">
                        {item.bank_name}
                      </div>
                      <div className="text-[11px] text-slate-400">
                        {item.fd_receipt_no ? `#${item.fd_receipt_no}` : item.inv_id}
                      </div>
                      <span
                        className={`inline-block mt-1 px-2 py-0.5 rounded border text-[9px] font-extrabold ${statusBadgeClass(
                          item.inv_status,
                          daysLeft
                        )}`}
                      >
                        {normStatus}
                      </span>
                    </div>

                    <div className="flex items-start gap-2 text-right">
                      <div>
                        <div className="text-sm font-black text-blue-700 tabular-nums">
                          {formatINR(item.principal_amount, { marathiDigits: isMarathi })}
                        </div>
                        <div className="text-[11px] font-bold text-emerald-700 tabular-nums">
                          M: {formatINR(item.maturity_amount, { marathiDigits: isMarathi })}
                        </div>
                      </div>

                      <button
                        type="button"
                        onClick={() => openEditModal(item)}
                        className="p-1.5 rounded-lg text-blue-600 hover:bg-blue-50 cursor-pointer"
                        title="Edit"
                      >
                        <Pencil className="w-4 h-4" />
                      </button>
                    </div>
                  </div>

                  {/* Inner Box: Holder, Nominee, Rate/Tenure, Note */}
                  <div className="rounded-xl bg-slate-50/90 border border-slate-200/70 p-2.5 space-y-1.5 text-xs">
                    <div className="flex items-center justify-between gap-2">
                      <div className="font-bold text-slate-800 flex items-center gap-1.5 truncate">
                        <User className="w-3.5 h-3.5 text-blue-600 shrink-0" />
                        <span className="truncate">{item.name_on_fd}</span>
                      </div>
                      <span className="px-2 py-0.5 rounded-md bg-white border border-slate-200 text-[10px] font-bold text-slate-700 shrink-0">
                        {item.interest_rate || 0}%{tenure ? ` | ${tenure}` : ''}
                      </span>
                    </div>

                    {item.nominies_on_fd && (
                      <div className="text-[11px] text-slate-500 flex items-center gap-1.5">
                        <ShieldCheck className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                        <span>N: {item.nominies_on_fd}</span>
                      </div>
                    )}

                    {item.inv_note && (
                      <div className="text-[11px] text-slate-600 flex items-start gap-1.5 pt-0.5">
                        <MessageSquareText className="w-3.5 h-3.5 text-slate-400 shrink-0 mt-0.5" />
                        <span>{item.inv_note}</span>
                      </div>
                    )}
                  </div>

                  {/* Bottom Row: Countdown + Maturity Date + Audit */}
                  <div className="flex items-center justify-between gap-2 text-[11px] text-slate-600 pt-0.5">
                    <span className="inline-flex items-center gap-1 font-semibold">
                      <CalendarClock className="w-3.5 h-3.5 text-slate-400" />
                      <span>{formatCountdownLabel(item.maturity_date, item.inv_status, isMarathi)}</span>
                    </span>
                    <span className="font-bold text-slate-800">
                      {formatShortDate(item.maturity_date)}
                    </span>
                  </div>

                  <div className="text-[10px] text-slate-400 flex flex-wrap gap-x-3 border-t border-slate-100 pt-1.5">
                    <span>
                      {isMarathi ? 'तयार:' : 'By:'} {item.created_by || '-'}
                    </span>
                    <span>
                      {isMarathi ? 'अपडेट:' : 'Upd:'} {item.updated_by || '-'}
                    </span>
                  </div>
                </div>
              );
            })}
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
