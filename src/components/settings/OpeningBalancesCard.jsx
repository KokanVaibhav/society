// src/components/settings/OpeningBalancesCard.jsx
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Wallet,
  Save,
  RefreshCw,
  AlertTriangle,
  Sparkles,
  Lock,
  Unlock,
  Plus,
  Pencil,
  X,
  Trash2,
  Users,
} from 'lucide-react';
import { supabase } from '../../config/supabaseClient';
import { formatINR, toMarathiDigits } from '../../utils/formatters';
import { showError, showSuccess, showWarning } from '../../utils/alert';

const FETCH_BATCH_SIZE = 1000;
const MAX_FETCH_ROWS = 50000;

function isCashMode(mode) {
  const m = String(mode || '').trim().toLowerCase();
  return m === 'cash' || m === 'रोख';
}

function isTransferRow(row) {
  const t = String(row?.type || '').trim().toLowerCase();
  if (t === 'transfer' || t === 'contra') return true;
  const m = String(row?.mode || '').trim().toLowerCase();
  return (
    m === 'cash to bank' ||
    m === 'cash_to_bank' ||
    m === 'bank to cash' ||
    m === 'bank_to_cash'
  );
}

function getTransferCashDelta(row) {
  const amt = Number(row?.amount) || 0;
  const mode = String(row?.mode || '').trim().toLowerCase();
  const hay = `${mode} ${row?.category || ''} ${row?.description || ''} ${row?.note || ''}`.toLowerCase();
  if (
    mode.includes('bank to cash') ||
    mode.includes('bank_to_cash') ||
    mode.includes('bank->cash') ||
    hay.includes('withdrawal') ||
    hay.includes('withdraw')
  ) {
    return amt;
  }
  return -amt;
}

function normalizeBankAccounts(rawAccounts, fallbackBankOpening = 0) {
  if (Array.isArray(rawAccounts) && rawAccounts.length > 0) {
    return rawAccounts.map((acc, idx) => ({
      id: acc?.id || `bank-${idx + 1}`,
      name: String(acc?.name || acc?.bank_name || '').trim(),
      balance: acc?.balance !== undefined && acc?.balance !== null ? String(acc.balance) : '0',
    }));
  }
  const fallbackAmt = Number(fallbackBankOpening) || 0;
  return [{ id: 'bank-1', name: 'Main Bank', balance: String(fallbackAmt) }];
}

function normalizeCashHolders(rawHolders, fallbackCashOpening = 0) {
  if (Array.isArray(rawHolders) && rawHolders.length > 0) {
    return rawHolders.map((h, idx) => ({
      id: h?.id || `cash-${idx + 1}`,
      userId: h?.user_id || h?.userId || '',
      name: String(h?.name || h?.holder_name || '').trim(),
      source: h?.user_id || h?.source === 'PROFILE' ? 'PROFILE' : 'CUSTOM',
      amount: h?.amount !== undefined && h?.amount !== null ? String(h.amount) : '0',
    }));
  }
  const fallbackAmt = Number(fallbackCashOpening) || 0;
  return [
    {
      id: 'cash-1',
      userId: '',
      name: '',
      source: 'CUSTOM',
      amount: String(fallbackAmt),
    },
  ];
}

function sumBankAccounts(bankAccounts = []) {
  return (Array.isArray(bankAccounts) ? bankAccounts : []).reduce(
    (sum, acc) => sum + (Number(acc?.balance) || 0),
    0
  );
}

function sumCashHolders(holders = []) {
  return (Array.isArray(holders) ? holders : []).reduce(
    (sum, h) => sum + (Number(h?.amount) || 0),
    0
  );
}

async function fetchAllAccountsForBalances() {
  const allRows = [];
  let from = 0;

  while (from < MAX_FETCH_ROWS) {
    const to = from + FETCH_BATCH_SIZE - 1;
    const { data, error } = await supabase
      .from('society_accounts')
      .select('id, year, payment_year, type, mode, status, amount, category, description, note')
      .or('status.is.null,status.neq.Deleted')
      .order('id', { ascending: false })
      .range(from, to);

    if (error) return { data: null, error };
    const chunk = Array.isArray(data) ? data : [];
    allRows.push(...chunk);
    if (chunk.length < FETCH_BATCH_SIZE) break;
    from += FETCH_BATCH_SIZE;
  }

  return { data: allRows, error: null };
}

export default function OpeningBalancesCard({
  isMarathi = false,
  isSuperadmin = false,
  actorName = 'Superadmin',
}) {
  const currentYr = new Date().getFullYear();

  const [rows, setRows] = useState([]);
  const [accountRows, setAccountRows] = useState([]);
  const [userProfiles, setUserProfiles] = useState([]);
  const [activeSuggestionHolderId, setActiveSuggestionHolderId] = useState(null);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);

  // Modal state
  const [modalOpen, setModalOpen] = useState(false);
  const [fiscalYear, setFiscalYear] = useState(2025);
  const [cashHolders, setCashHolders] = useState([
    { id: 'cash-1', userId: '', name: '', source: 'CUSTOM', amount: '0' },
  ]);
  const [bankAccounts, setBankAccounts] = useState([
    { id: 'bank-1', name: 'Main Bank', balance: '0' },
  ]);
  const [investmentOpening, setInvestmentOpening] = useState('0');
  const [asOfDate, setAsOfDate] = useState('2025-12-31');
  const [isLocked, setIsLocked] = useState(false);
  const [reason, setReason] = useState('');

  const fmtAmt = (v) => formatINR(v, { marathiDigits: isMarathi });
  const fmtNum = (v) => (isMarathi ? toMarathiDigits(v) : String(v ?? ''));

  const loadData = useCallback(async () => {
    setLoading(true);
    const [{ data: balData, error: balErr }, { data: accData, error: accErr }, profRes] =
      await Promise.all([
        supabase
          .from('opening_balances')
          .select('*')
          .order('fiscal_year', { ascending: false }),
        fetchAllAccountsForBalances(),
        supabase
          .from('user_profiles')
          .select('id, full_name, email, global_role, status, designation')
          .order('full_name', { ascending: true })
          .limit(1000),
      ]);
    setLoading(false);

    if (balErr) {
      showError(
        isMarathi ? 'Opening balances लोड झाले नाहीत' : 'Failed to load opening balances',
        balErr.message
      );
      return;
    }
    if (accErr) {
      showWarning(
        isMarathi ? 'Ledger गणना अपूर्ण' : 'Ledger computation warning',
        accErr.message
      );
    }
    if (profRes?.error) {
      showWarning(
        isMarathi ? 'User profiles लोड झाले नाहीत' : 'User profiles warning',
        profRes.error.message
      );
    }

    setRows(Array.isArray(balData) ? balData : []);
    setAccountRows(Array.isArray(accData) ? accData : []);

    const list = Array.isArray(profRes?.data) ? profRes.data : [];
    const normalizedProfiles = list
      .filter((p) => String(p?.status || 'active').toLowerCase() !== 'deleted')
      .map((p) => ({
        id: String(p.id || ''),
        fullName: String(p.full_name || '').trim(),
        email: String(p.email || '').trim(),
        role: String(p.global_role || '').trim(),
        designation: String(p.designation || '').trim(),
      }))
      .filter((p) => p.id && p.fullName);
    setUserProfiles(normalizedProfiles);
  }, [isMarathi]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const savedByYear = useMemo(() => {
    const map = new Map();
    rows.forEach((r) => map.set(Number(r.fiscal_year), r));
    return map;
  }, [rows]);

  const openModalForYear = useCallback(
    (yr) => {
      const targetYr = Number(yr) || 2025;
      const existing = savedByYear.get(targetYr);
      setFiscalYear(targetYr);
      setActiveSuggestionHolderId(null);
      if (existing) {
        setCashHolders(normalizeCashHolders(existing.cash_holders, existing.cash_opening));
        setBankAccounts(normalizeBankAccounts(existing.bank_accounts, existing.bank_opening));
        setInvestmentOpening(String(existing.investment_opening ?? 0));
        setAsOfDate(existing.as_of_date || `${targetYr}-12-31`);
        setIsLocked(Boolean(existing.is_locked));
        setReason(existing.reason || '');
      } else {
        setCashHolders([{ id: 'cash-1', userId: '', name: '', source: 'CUSTOM', amount: '0' }]);
        setBankAccounts([{ id: 'bank-1', name: 'Main Bank', balance: '0' }]);
        setInvestmentOpening('0');
        setAsOfDate(`${targetYr}-12-31`);
        setIsLocked(false);
        setReason('');
      }
      setModalOpen(true);
    },
    [savedByYear]
  );

  const computeYearNet = useCallback(
    (yr) => {
      let bankNet = 0;
      let cashNet = 0;
      let txCount = 0;

      accountRows.forEach((r) => {
        if (r?.status === 'Pending' || r?.status === 'Requested') return;
        if (Number(r?.year) !== Number(yr)) return;
        txCount += 1;

        const amt = Number(r?.amount) || 0;
        if (isTransferRow(r)) {
          const delta = getTransferCashDelta(r);
          cashNet += delta;
          bankNet -= delta;
          return;
        }
        if (r?.type === 'Income') {
          if (isCashMode(r?.mode)) cashNet += amt;
          else bankNet += amt;
        } else if (r?.type === 'Expense') {
          if (isCashMode(r?.mode)) cashNet -= amt;
          else bankNet -= amt;
        }
      });

      return { bankNet, cashNet, txCount };
    },
    [accountRows]
  );

  const selectedYearNet = useMemo(() => computeYearNet(fiscalYear), [computeYearNet, fiscalYear]);

  const suggestedFromPrev = useMemo(() => {
    const prevYr = Number(fiscalYear) - 1;
    const prevSaved = savedByYear.get(prevYr);
    const prevNet = computeYearNet(prevYr);
    const prevBank =
      Array.isArray(prevSaved?.bank_accounts) && prevSaved.bank_accounts.length > 0
        ? sumBankAccounts(prevSaved.bank_accounts)
        : Number(prevSaved?.bank_opening) || 0;
    const prevCash =
      Array.isArray(prevSaved?.cash_holders) && prevSaved.cash_holders.length > 0
        ? sumCashHolders(prevSaved.cash_holders)
        : Number(prevSaved?.cash_opening) || 0;
    return {
      prevYr,
      hasPrevData: Boolean(prevSaved) || prevNet.txCount > 0,
      bank: prevBank + prevNet.bankNet,
      cash: prevCash + prevNet.cashNet,
      investment: Number(prevSaved?.investment_opening) || 0,
    };
  }, [fiscalYear, savedByYear, computeYearNet]);

  const savedCurrent = savedByYear.get(Number(fiscalYear));
  const cashTotal = useMemo(() => sumCashHolders(cashHolders), [cashHolders]);
  const banksTotal = useMemo(() => sumBankAccounts(bankAccounts), [bankAccounts]);
  const investmentNum = Number(investmentOpening) || 0;
  const totalOpening = cashTotal + banksTotal + investmentNum;

  const hasMismatchWarning = useMemo(() => {
    if (!savedCurrent || selectedYearNet.txCount === 0) return false;
    const savedBank =
      Array.isArray(savedCurrent.bank_accounts) && savedCurrent.bank_accounts.length > 0
        ? sumBankAccounts(savedCurrent.bank_accounts)
        : Number(savedCurrent.bank_opening) || 0;
    const savedCash =
      Array.isArray(savedCurrent.cash_holders) && savedCurrent.cash_holders.length > 0
        ? sumCashHolders(savedCurrent.cash_holders)
        : Number(savedCurrent.cash_opening) || 0;
    const diffBank = Math.abs(savedBank - selectedYearNet.bankNet);
    const diffCash = Math.abs(savedCash - selectedYearNet.cashNet);
    return diffBank > 0.01 || diffCash > 0.01;
  }, [savedCurrent, selectedYearNet]);

  const getFilteredSuggestions = (queryText) => {
    const q = String(queryText || '').trim().toLowerCase();
    if (!q) return userProfiles.slice(0, 8);
    return userProfiles
      .filter(
        (p) =>
          p.fullName.toLowerCase().includes(q) ||
          p.email.toLowerCase().includes(q) ||
          p.designation.toLowerCase().includes(q)
      )
      .slice(0, 8);
  };

  // Cash holders handlers
  const handleAddCashHolder = () => {
    setCashHolders((prev) => [
      ...prev,
      { id: `cash-${Date.now()}`, userId: '', name: '', source: 'CUSTOM', amount: '0' },
    ]);
  };

  const handleSelectProfileHolder = (id, profileId) => {
    if (!profileId) {
      setCashHolders((prev) =>
        prev.map((h) => (h.id === id ? { ...h, userId: '', source: 'CUSTOM' } : h))
      );
      return;
    }
    const found = userProfiles.find((p) => p.id === profileId);
    setCashHolders((prev) =>
      prev.map((h) =>
        h.id === id
          ? { ...h, userId: profileId, name: found?.fullName || h.name, source: 'PROFILE' }
          : h
      )
    );
  };

  const handlePickSuggestion = (holderId, profile) => {
    setCashHolders((prev) =>
      prev.map((h) =>
        h.id === holderId
          ? { ...h, userId: profile.id, name: profile.fullName, source: 'PROFILE' }
          : h
      )
    );
    setActiveSuggestionHolderId(null);
  };

  const handleCashHolderChange = (id, field, value) => {
    setCashHolders((prev) =>
      prev.map((h) =>
        h.id === id
          ? {
              ...h,
              [field]: value,
              ...(field === 'name' ? { source: 'CUSTOM', userId: '' } : {}),
            }
          : h
      )
    );
    if (field === 'name') {
      setActiveSuggestionHolderId(id);
    }
  };

  const handleRemoveCashHolder = (id) => {
    setCashHolders((prev) => (prev.length <= 1 ? prev : prev.filter((h) => h.id !== id)));
  };

  // Bank accounts handlers
  const handleAddBankRow = () => {
    setBankAccounts((prev) => [
      ...prev,
      { id: `bank-${Date.now()}`, name: '', balance: '0' },
    ]);
  };

  const handleBankChange = (id, field, value) => {
    setBankAccounts((prev) =>
      prev.map((acc) => (acc.id === id ? { ...acc, [field]: value } : acc))
    );
  };

  const handleRemoveBankRow = (id) => {
    setBankAccounts((prev) => (prev.length <= 1 ? prev : prev.filter((acc) => acc.id !== id)));
  };

  const handleApplySuggested = () => {
    const firstBank = bankAccounts[0] || { id: 'bank-1', name: 'Main Bank', balance: '0' };
    setBankAccounts([
      { ...firstBank, name: firstBank.name || 'Main Bank', balance: String(suggestedFromPrev.bank) },
    ]);
    const firstCash = cashHolders[0] || {
      id: 'cash-1',
      userId: '',
      name: '',
      source: 'CUSTOM',
      amount: '0',
    };
    setCashHolders([{ ...firstCash, amount: String(suggestedFromPrev.cash) }]);
    setInvestmentOpening(String(suggestedFromPrev.investment));
    setReason(`Rollover suggested from FY ${suggestedFromPrev.prevYr}`);
  };

  const handleSave = async (e) => {
    e.preventDefault();
    if (!isSuperadmin) {
      showError(
        isMarathi ? 'परवानगी नाही' : 'Permission Denied',
        isMarathi ? 'फक्त Superadmin Opening Balance सेव्ह करू शकतात.' : 'Only Superadmin can save.'
      );
      return;
    }

    const cleanReason = reason.trim();
    if (cleanReason.length < 5) {
      showWarning(
        isMarathi ? 'कारण आवश्यक आहे' : 'Reason required',
        isMarathi ? 'कृपया किमान ५ अक्षरांचे कारण लिहा.' : 'Please enter a reason (min 5 chars).'
      );
      return;
    }

    const normalizedBanks = bankAccounts
      .map((acc, idx) => ({
        id: acc.id || `bank-${idx + 1}`,
        name: String(acc.name || '').trim() || `Bank ${idx + 1}`,
        balance: Number(acc.balance) || 0,
      }))
      .filter((acc) => acc.balance !== 0 || bankAccounts.length === 1 || acc.name.trim() !== '');

    const normalizedHolders = cashHolders
      .map((h, idx) => ({
        id: h.id || `cash-${idx + 1}`,
        user_id: h.userId || null,
        name: String(h.name || '').trim() || `Holder ${idx + 1}`,
        source: h.userId ? 'PROFILE' : 'CUSTOM',
        amount: Number(h.amount) || 0,
      }))
      .filter((h) => h.amount !== 0 || cashHolders.length === 1 || String(h.name || '').trim() !== '');

    const computedBankSum = sumBankAccounts(normalizedBanks);
    const computedCashSum = sumCashHolders(normalizedHolders);

    setSaving(true);
    const payload = {
      fiscal_year: Number(fiscalYear),
      bank_opening: computedBankSum,
      bank_accounts: normalizedBanks,
      cash_opening: computedCashSum,
      cash_holders: normalizedHolders,
      investment_opening: investmentNum,
      as_of_date: asOfDate || null,
      source_mode: cleanReason.toLowerCase().includes('rollover') ? 'COMPUTED_ROLLOVER' : 'MANUAL',
      is_locked: Boolean(isLocked),
      reason: cleanReason,
      updated_by: actorName,
      updated_at: new Date().toISOString(),
    };

    const { error } = await supabase
      .from('opening_balances')
      .upsert(payload, { onConflict: 'fiscal_year' });
    setSaving(false);

    if (error) {
      showError(isMarathi ? 'सेव्ह झाले नाही' : 'Save failed', error.message);
      return;
    }

    showSuccess(
      isMarathi ? 'Opening Balance सेव्ह झाले' : 'Opening Balance Saved',
      isMarathi ? `वर्ष ${fmtNum(fiscalYear)} साठी अपडेट झाले.` : `Updated for FY ${fiscalYear}.`
    );
    setModalOpen(false);
    loadData();
  };

  const yearOptions = useMemo(() => {
    const list = [];
    for (let y = currentYr + 1; y >= 2013; y -= 1) list.push(y);
    return list;
  }, [currentYr]);

  const getRowBankTotal = (r) =>
    Array.isArray(r?.bank_accounts) && r.bank_accounts.length > 0
      ? sumBankAccounts(r.bank_accounts)
      : Number(r?.bank_opening) || 0;

  const getRowCashTotal = (r) =>
    Array.isArray(r?.cash_holders) && r.cash_holders.length > 0
      ? sumCashHolders(r.cash_holders)
      : Number(r?.cash_opening) || 0;

  const getRowTotal = (r) =>
    getRowBankTotal(r) + getRowCashTotal(r) + (Number(r?.investment_opening) || 0);

  return (
    <div className="space-y-2.5 text-xs">
      {/* Compact Header Bar */}
      <div className="bg-white rounded-2xl border border-slate-200 px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <div className="w-8 h-8 rounded-xl bg-amber-50 text-amber-700 flex items-center justify-center">
            <Wallet className="w-4 h-4" />
          </div>
          <div>
            <h2 className="text-sm font-extrabold text-slate-900">
              {isMarathi
                ? 'Opening Balances (Cash Custody, Banks & Investment)'
                : 'Opening Balances (Cash Custody, Banks & Investment)'}
            </h2>
            <p className="text-[11px] text-slate-500">
              {isMarathi
                ? 'यूजरनिहाय Cash custody, अनेक बँक खाती व Investment सह Total auto-calc'
                : 'User-assigned Cash custody, Multiple Banks & Investment'}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={loadData}
            className="p-2 rounded-xl border border-slate-200 text-slate-700 hover:bg-slate-50 cursor-pointer"
            title={isMarathi ? 'रिफ्रेश' : 'Refresh'}
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          </button>
          {isSuperadmin && (
            <button
              type="button"
              onClick={() => openModalForYear(2025)}
              className="inline-flex items-center gap-1 px-3 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white font-extrabold cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>{isMarathi ? 'Add / Edit FY' : 'Add / Edit FY'}</span>
            </button>
          )}
        </div>
      </div>

      {/* Desktop Table View */}
      <div className="hidden md:block bg-white rounded-2xl border border-slate-200 overflow-x-auto">
        <table className="w-full text-left border-collapse">
          <thead className="bg-slate-50 text-slate-600 font-extrabold border-b border-slate-200">
            <tr>
              <th className="px-3.5 py-2.5">FY</th>
              <th className="px-3.5 py-2.5 text-right">Cash in Hand</th>
              <th className="px-3.5 py-2.5 text-right">Banks Total</th>
              <th className="px-3.5 py-2.5 text-right">Investment</th>
              <th className="px-3.5 py-2.5 text-right">Total Balance</th>
              <th className="px-3.5 py-2.5 text-center">Lock</th>
              <th className="px-3.5 py-2.5">Reason</th>
              <th className="px-3.5 py-2.5 text-right">Action</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {rows.length === 0 ? (
              <tr>
                <td colSpan={8} className="p-5 text-center text-slate-400">
                  {isMarathi
                    ? 'अजून कोणताही Opening Balance सेव्ह नाही.'
                    : 'No opening balances saved yet.'}
                </td>
              </tr>
            ) : (
              rows.map((r) => {
                const cashSum = getRowCashTotal(r);
                const bankSum = getRowBankTotal(r);
                const holderCount = Array.isArray(r?.cash_holders) ? r.cash_holders.length : 0;
                const bankCount = Array.isArray(r?.bank_accounts) ? r.bank_accounts.length : 0;
                return (
                  <tr key={r.fiscal_year} className="hover:bg-slate-50/70">
                    <td className="px-3.5 py-2.5 font-black text-slate-900">
                      FY {fmtNum(r.fiscal_year)}
                    </td>
                    <td className="px-3.5 py-2.5 text-right tabular-nums">
                      <div>{fmtAmt(cashSum)}</div>
                      {holderCount > 0 && (
                        <div className="text-[10px] text-slate-400">
                          {holderCount} {holderCount === 1 ? 'holder' : 'holders'}
                        </div>
                      )}
                    </td>
                    <td className="px-3.5 py-2.5 text-right tabular-nums">
                      <div>{fmtAmt(bankSum)}</div>
                      {bankCount > 0 && (
                        <div className="text-[10px] text-slate-400">
                          {bankCount} {bankCount === 1 ? 'bank' : 'banks'}
                        </div>
                      )}
                    </td>
                    <td className="px-3.5 py-2.5 text-right tabular-nums">
                      {fmtAmt(r.investment_opening)}
                    </td>
                    <td className="px-3.5 py-2.5 text-right font-extrabold text-indigo-700 tabular-nums">
                      {fmtAmt(getRowTotal(r))}
                    </td>
                    <td className="px-3.5 py-2.5 text-center">{r.is_locked ? '🔒' : '🔓'}</td>
                    <td className="px-3.5 py-2.5 text-slate-600 truncate max-w-[220px]">
                      {r.reason || '-'}
                    </td>
                    <td className="px-3.5 py-2.5 text-right">
                      <button
                        type="button"
                        onClick={() => openModalForYear(r.fiscal_year)}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-indigo-50 hover:bg-indigo-100 text-indigo-700 font-bold cursor-pointer"
                      >
                        <Pencil className="w-3 h-3" />
                        <span>Edit</span>
                      </button>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      {/* Mobile Compact Cards */}
      <div className="md:hidden space-y-2">
        {rows.length === 0 ? (
          <div className="bg-white rounded-2xl border border-slate-200 p-5 text-center text-slate-400">
            {isMarathi ? 'अजून कोणताही Opening Balance सेव्ह नाही.' : 'No opening balances saved yet.'}
          </div>
        ) : (
          rows.map((r) => (
            <button
              key={r.fiscal_year}
              type="button"
              onClick={() => openModalForYear(r.fiscal_year)}
              className="w-full text-left bg-white rounded-2xl border border-slate-200 p-3 space-y-1.5 cursor-pointer"
            >
              <div className="flex items-center justify-between">
                <span className="font-black text-slate-900">
                  FY {fmtNum(r.fiscal_year)} {r.is_locked ? '🔒' : '🔓'}
                </span>
                <span className="font-black text-indigo-700 tabular-nums">
                  {fmtAmt(getRowTotal(r))}
                </span>
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-600 tabular-nums">
                <span>Cash: <strong>{fmtAmt(getRowCashTotal(r))}</strong></span>
                <span>Banks: <strong>{fmtAmt(getRowBankTotal(r))}</strong></span>
                <span>Inv: <strong>{fmtAmt(r.investment_opening)}</strong></span>
              </div>
              {r.reason && (
                <div className="text-[10px] text-slate-500 truncate">{r.reason}</div>
              )}
            </button>
          ))
        )}
      </div>

      {/* Entry / Edit Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 flex items-center justify-center p-3">
          <form
            onSubmit={handleSave}
            className="w-full max-w-2xl max-h-[90vh] rounded-3xl bg-white border border-slate-200 shadow-2xl overflow-hidden flex flex-col"
          >
            <div className="px-4 py-3 bg-slate-900 text-white flex items-center justify-between gap-2 shrink-0">
              <div className="flex items-center gap-2">
                <Wallet className="w-4 h-4 text-amber-400" />
                <span className="font-extrabold text-sm">
                  {isMarathi ? 'Opening Balance नोंद / बदल' : 'Add / Edit Opening Balance'}
                </span>
              </div>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="p-1 rounded-full bg-white/15 hover:bg-white/25 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-4 space-y-3 overflow-y-auto flex-1">
              {/* Auto-Calculated Total Banner */}
              <div className="rounded-2xl bg-indigo-50 border border-indigo-200 px-3.5 py-2.5 flex items-center justify-between gap-2">
                <div>
                  <div className="text-[10px] font-extrabold text-indigo-800 uppercase">
                    {isMarathi ? 'एकूण शिल्लक (Auto-Calculated)' : 'Total Opening Balance (Auto)'}
                  </div>
                  <div className="text-[10px] text-indigo-700 tabular-nums">
                    Cash {fmtAmt(cashTotal)} + Banks {fmtAmt(banksTotal)} + Investment {fmtAmt(investmentNum)}
                  </div>
                </div>
                <div className="text-base font-black text-indigo-950 tabular-nums">
                  {fmtAmt(totalOpening)}
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Fiscal Year</label>
                  <select
                    value={fiscalYear}
                    onChange={(e) => openModalForYear(Number(e.target.value))}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 font-extrabold"
                  >
                    {yearOptions.map((y) => (
                      <option key={y} value={y}>
                        FY {fmtNum(y)}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">As Of Date</label>
                  <input
                    type="date"
                    value={asOfDate}
                    onChange={(e) => setAsOfDate(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white"
                  />
                </div>
                <div className="col-span-2 sm:col-span-1">
                  <label className="block font-bold text-slate-700 mb-1">
                    Investment / FD (₹)
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    value={investmentOpening}
                    onChange={(e) => setInvestmentOpening(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 font-bold tabular-nums"
                  />
                </div>
              </div>

              {hasMismatchWarning && (
                <div className="rounded-xl bg-amber-50 border border-amber-300 p-2.5 text-amber-950 flex items-start gap-2">
                  <AlertTriangle className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
                  <div className="text-[11px] tabular-nums">
                    <div className="font-extrabold">
                      Dry-Run Warning: Computed {fiscalYear} net vs Saved opening differ
                    </div>
                    <div>
                      Saved: Bank {fmtAmt(getRowBankTotal(savedCurrent))} • Cash{' '}
                      {fmtAmt(getRowCashTotal(savedCurrent))} | Computed ({selectedYearNet.txCount} tx):
                      Bank {fmtAmt(selectedYearNet.bankNet)} • Cash {fmtAmt(selectedYearNet.cashNet)}
                    </div>
                  </div>
                </div>
              )}

              {suggestedFromPrev.hasPrevData && (
                <div className="rounded-xl bg-slate-50 border border-slate-200 px-3 py-2 flex flex-wrap items-center justify-between gap-2">
                  <div className="text-[11px] text-slate-800 tabular-nums">
                    <strong>FY {suggestedFromPrev.prevYr} Rollover:</strong> Bank{' '}
                    {fmtAmt(suggestedFromPrev.bank)} • Cash {fmtAmt(suggestedFromPrev.cash)}
                  </div>
                  <button
                    type="button"
                    onClick={handleApplySuggested}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white font-extrabold cursor-pointer"
                  >
                    <Sparkles className="w-3.5 h-3.5" />
                    <span>Use Suggested</span>
                  </button>
                </div>
              )}

              {/* Cash Custody (User-wise Assign + Autocomplete Suggestions + Custom Name) */}
              <div className="rounded-2xl border border-amber-200 p-3 space-y-2 bg-amber-50/40">
                <div className="flex items-center justify-between gap-2">
                  <div className="font-extrabold text-amber-950 flex items-center gap-1.5">
                    <Users className="w-3.5 h-3.5" />
                    <span>
                      {isMarathi ? 'Cash in Hand Custody (यूजरनिहाय)' : 'Cash in Hand Custody'}
                    </span>
                    <span className="text-amber-800 font-bold tabular-nums">
                      • Total: {fmtAmt(cashTotal)}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={handleAddCashHolder}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-amber-600 hover:bg-amber-700 text-white font-extrabold cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>{isMarathi ? 'Holder जोडा' : 'Add Holder'}</span>
                  </button>
                </div>

                <div className="space-y-2">
                  {cashHolders.map((h, idx) => {
                    const suggestions = getFilteredSuggestions(h.name);
                    const showSuggestions = activeSuggestionHolderId === h.id && suggestions.length > 0;

                    return (
                      <div key={h.id} className="grid grid-cols-12 gap-2 items-start">
                        <select
                          value={h.userId || ''}
                          onChange={(e) => handleSelectProfileHolder(h.id, e.target.value)}
                          className="col-span-4 px-2.5 py-1.5 rounded-xl border border-slate-200 bg-white text-[11px] font-semibold"
                        >
                          <option value="">
                            {isMarathi ? 'Member निवडा / Custom' : 'Pick member / Custom'}
                          </option>
                          {userProfiles.map((p) => (
                            <option key={p.id} value={p.id}>
                              {p.fullName}
                            </option>
                          ))}
                        </select>

                        <div className="col-span-4 relative">
                          <input
                            type="text"
                            value={h.name}
                            onFocus={() => setActiveSuggestionHolderId(h.id)}
                            onBlur={() => {
                              setTimeout(() => {
                                setActiveSuggestionHolderId((curr) => (curr === h.id ? null : curr));
                              }, 160);
                            }}
                            onChange={(e) => handleCashHolderChange(h.id, 'name', e.target.value)}
                            placeholder={
                              isMarathi
                                ? `Holder ${idx + 1} नाव टाईप करा...`
                                : `Type holder ${idx + 1} name...`
                            }
                            className="w-full px-3 py-1.5 rounded-xl border border-slate-200 bg-white font-semibold"
                            autoComplete="off"
                          />

                          {showSuggestions && (
                            <div className="absolute z-30 left-0 right-0 mt-1 rounded-xl border border-slate-200 bg-white shadow-lg max-h-44 overflow-y-auto divide-y divide-slate-100">
                              {suggestions.map((p) => (
                                <button
                                  key={p.id}
                                  type="button"
                                  onMouseDown={(e) => {
                                    e.preventDefault();
                                    handlePickSuggestion(h.id, p);
                                  }}
                                  className="w-full px-3 py-1.5 text-left hover:bg-amber-50 flex flex-col cursor-pointer"
                                >
                                  <span className="font-bold text-slate-900 text-[11px]">
                                    {p.fullName}
                                  </span>
                                  <span className="text-[10px] text-slate-500 truncate">
                                    {p.designation || p.role || p.email}
                                  </span>
                                </button>
                              ))}
                            </div>
                          )}
                        </div>

                        <input
                          type="number"
                          step="0.01"
                          value={h.amount}
                          onChange={(e) => handleCashHolderChange(h.id, 'amount', e.target.value)}
                          placeholder="0.00"
                          className="col-span-3 px-3 py-1.5 rounded-xl border border-slate-200 bg-white font-bold tabular-nums text-right"
                        />
                        <button
                          type="button"
                          onClick={() => handleRemoveCashHolder(h.id)}
                          disabled={cashHolders.length <= 1}
                          className="col-span-1 p-1.5 rounded-xl border border-slate-200 bg-white text-rose-600 hover:bg-rose-50 disabled:opacity-35 flex items-center justify-center cursor-pointer"
                          title={isMarathi ? 'काढा' : 'Remove'}
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Multiple Bank Accounts */}
              <div className="rounded-2xl border border-slate-200 p-3 space-y-2 bg-slate-50/50">
                <div className="flex items-center justify-between">
                  <div className="font-extrabold text-slate-800">
                    {isMarathi ? 'बँकेतील जमा (Multiple Banks)' : 'Bank Accounts (Multiple)'}{' '}
                    <span className="text-slate-500 font-bold tabular-nums">
                      • Total: {fmtAmt(banksTotal)}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={handleAddBankRow}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-extrabold cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>{isMarathi ? 'बँक जोडा' : 'Add Bank'}</span>
                  </button>
                </div>

                <div className="space-y-2">
                  {bankAccounts.map((acc, idx) => (
                    <div key={acc.id} className="grid grid-cols-12 gap-2 items-center">
                      <input
                        type="text"
                        value={acc.name}
                        onChange={(e) => handleBankChange(acc.id, 'name', e.target.value)}
                        placeholder={isMarathi ? `बँक ${idx + 1} नाव (उदा. SBI)` : `Bank ${idx + 1} name`}
                        className="col-span-7 px-3 py-1.5 rounded-xl border border-slate-200 bg-white font-semibold"
                      />
                      <input
                        type="number"
                        step="0.01"
                        value={acc.balance}
                        onChange={(e) => handleBankChange(acc.id, 'balance', e.target.value)}
                        placeholder="0.00"
                        className="col-span-4 px-3 py-1.5 rounded-xl border border-slate-200 bg-white font-bold tabular-nums text-right"
                      />
                      <button
                        type="button"
                        onClick={() => handleRemoveBankRow(acc.id)}
                        disabled={bankAccounts.length <= 1}
                        className="col-span-1 p-1.5 rounded-xl border border-slate-200 bg-white text-rose-600 hover:bg-rose-50 disabled:opacity-35 flex items-center justify-center cursor-pointer"
                        title={isMarathi ? 'काढा' : 'Remove'}
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              </div>

              <div className="flex gap-2 items-end">
                <div className="flex-1">
                  <label className="block font-bold text-slate-700 mb-1">
                    Reason / Audit Note (min 5 chars)
                  </label>
                  <input
                    type="text"
                    value={reason}
                    onChange={(e) => setReason(e.target.value)}
                    placeholder="e.g. Audited closing balance as of Dec 31, 2025"
                    className="w-full px-3 py-2 rounded-xl border border-slate-200"
                  />
                </div>
                <button
                  type="button"
                  onClick={() => setIsLocked((v) => !v)}
                  className={`inline-flex items-center gap-1 px-3 py-2 rounded-xl border font-extrabold cursor-pointer ${
                    isLocked
                      ? 'bg-rose-50 border-rose-200 text-rose-700'
                      : 'bg-slate-50 border-slate-200 text-slate-700'
                  }`}
                >
                  {isLocked ? <Lock className="w-3.5 h-3.5" /> : <Unlock className="w-3.5 h-3.5" />}
                  <span>{isLocked ? 'Locked' : 'Unlocked'}</span>
                </button>
              </div>
            </div>

            <div className="px-4 py-3 bg-slate-50 border-t border-slate-200 flex items-center justify-between gap-2 shrink-0">
              <div className="font-bold text-slate-700 tabular-nums">
                Total: <strong className="text-slate-900">{fmtAmt(totalOpening)}</strong>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="px-3 py-2 rounded-xl border border-slate-200 bg-white font-bold text-slate-700 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving || !isSuperadmin}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 disabled:opacity-50 text-white font-extrabold cursor-pointer"
                >
                  <Save className="w-3.5 h-3.5" />
                  <span>{saving ? 'Saving...' : 'Save'}</span>
                </button>
              </div>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
