// src/components/reports/BankReconciliationReport.jsx
import React, { useMemo, useRef, useState } from 'react';
import {
  Landmark,
  Upload,
  Sparkles,
  CheckCircle2,
  AlertTriangle,
  Download,
  Printer,
  Link2,
  Unlink,
  Trash2,
  BookOpen,
  X,
} from 'lucide-react';
import { formatINR, formatShortDate, toMarathiDigits } from '../../utils/formatters';
import { exportRowsToExcelCsv, formatReportTimestamp } from '../../utils/reportExportUtils';
import {
  buildBankAccountOptions,
  isBankToBankMode,
  isBankToCashMode,
  isBankToInvestmentMode,
  isCashToBankMode,
  isInvestmentToBankMode,
  isTransferMode,
  normalizeBankCode,
} from '../../utils/accountsHelpers';
import {
  matchStatementToLedger,
  parseBankStatementFile,
} from '../../utils/bankStatementParser';
import { showSuccess, showWarning } from '../../utils/alert';

function isCashMode(mode) {
  const m = String(mode || '').trim().toLowerCase();
  return m === 'cash' || m === 'रोख';
}

function isCashBlMode(mode) {
  const m = String(mode || '').trim().toLowerCase();
  return m === 'cash bl' || m === 'cash_bl';
}

function isUpiOrOnlineMode(mode) {
  const m = String(mode || '').trim().toLowerCase();
  if (!m || isCashBlMode(m)) return false;
  return !isCashMode(m);
}

function isTransferEntry(row) {
  const t = String(row?.type || '').trim().toLowerCase();
  if (t === 'transfer' || t === 'contra') return true;
  if (isTransferMode(row?.mode)) return true;
  const cat = String(row?.category || '').trim().toLowerCase();
  return (
    cat.includes('contra') ||
    cat.includes('cash deposit to bank') ||
    cat.includes('bank withdrawal to cash') ||
    cat.includes('bank to bank') ||
    cat.includes('bank to investment') ||
    cat.includes('investment to bank')
  );
}

function getTransferKind(row) {
  const mode = row?.mode;
  const fromAcc = String(row?.from_account || '').trim().toUpperCase();
  const toAcc = String(row?.to_account || '').trim().toUpperCase();

  if (isBankToInvestmentMode(mode) || toAcc === 'INVESTMENT_FD') return 'B_TO_I';
  if (isInvestmentToBankMode(mode) || fromAcc === 'INVESTMENT_FD') return 'I_TO_B';
  if (isBankToBankMode(mode)) return 'B_TO_B';
  if (isCashToBankMode(mode)) return 'C_TO_B';
  if (isBankToCashMode(mode)) return 'B_TO_C';
  if (fromAcc && toAcc && fromAcc !== 'CASH' && toAcc !== 'CASH') return 'B_TO_B';
  if (fromAcc === 'CASH' && toAcc && toAcc !== 'CASH') return 'C_TO_B';
  if (toAcc === 'CASH' && fromAcc && fromAcc !== 'CASH') return 'B_TO_C';
  return 'OTHER';
}

function getStrictColumnYear(row, field) {
  const val = row?.[field];
  if (val === null || val === undefined) return '';
  return String(val).trim();
}

function escapeHtml(val = '') {
  return String(val ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function resolveOpeningBankAccounts(openingRows, paymentYearFilter) {
  const list = Array.isArray(openingRows) ? openingRows : [];
  if (list.length === 0) return [];

  const targetNum = Number(paymentYearFilter);
  const byYear = new Map();
  list.forEach((r) => byYear.set(Number(r.fiscal_year), r));

  const picked =
    Number.isFinite(targetNum) && byYear.has(targetNum)
      ? byYear.get(targetNum)
      : [...list]
          .filter((r) => !Number.isFinite(targetNum) || Number(r.fiscal_year) <= targetNum)
          .sort((a, b) => Number(b.fiscal_year) - Number(a.fiscal_year))[0] || list[0];

  return Array.isArray(picked?.bank_accounts) ? picked.bank_accounts : [];
}

export default function BankReconciliationReport({
  records = [],
  openingRows = [],
  openingBalances = [],
  yearFilter = 'ALL',
  paymentYearFilter = 'ALL',
  statusFilter = 'ALL',
  isMarathi = false,
  actorName = 'Admin',
}) {
  const fileInputRef = useRef(null);
  const [selectedBankCode, setSelectedBankCode] = useState('POST_SAVINGS');
  const [viewMode, setViewMode] = useState('PASSBOOK'); // 'PASSBOOK' | 'CSV_MATCH'
  const [openingOverrides, setOpeningOverrides] = useState({}); // display-only override per bank code
  const [bankRows, setBankRows] = useState([]);
  const [dryRunIssues, setDryRunIssues] = useState([]);
  const [showOnlyUnmatched, setShowOnlyUnmatched] = useState(false);
  const [inspectedTx, setInspectedTx] = useState(null);

  const fmtAmt = (v) => formatINR(v, { marathiDigits: isMarathi });
  const fmtNum = (v) => (isMarathi ? toMarathiDigits(v) : String(v ?? ''));

  const effectiveOpeningRows =
    Array.isArray(openingRows) && openingRows.length > 0 ? openingRows : openingBalances;

  const filteredRecords = useMemo(() => {
    return (Array.isArray(records) ? records : []).filter((r) => {
      if (!r || r.status === 'Deleted') return false;
      if (statusFilter !== 'ALL' && r.status !== statusFilter) return false;

      const rowYear = getStrictColumnYear(r, 'year');
      const rowPayYear = getStrictColumnYear(r, 'payment_year');

      if (yearFilter !== 'ALL' && rowYear !== String(yearFilter).trim()) return false;
      if (paymentYearFilter !== 'ALL' && rowPayYear !== String(paymentYearFilter).trim()) {
        return false;
      }
      return true;
    });
  }, [records, yearFilter, paymentYearFilter, statusFilter]);

  const onlineLedgerRows = useMemo(() => {
    return filteredRecords
      .filter((r) => !isCashMode(r.mode) && !isCashBlMode(r.mode))
      .sort((a, b) => {
        const dCmp = String(b?.date || '').localeCompare(String(a?.date || ''));
        if (dCmp !== 0) return dCmp;
        return String(b?.id || '').localeCompare(String(a?.id || ''));
      });
  }, [filteredRecords]);

  const { bankTallyRows, emptyBankSummary, passbookByBank } = useMemo(() => {
    const openingBankList = resolveOpeningBankAccounts(effectiveOpeningRows, paymentYearFilter);
    const options = buildBankAccountOptions(openingBankList);
    const labelMap = new Map(options.map((o) => [o.value, isMarathi ? o.mr : o.en]));

    const bankMap = new Map();
    const txMap = new Map();

    const ensureBank = (code) => {
      const norm = normalizeBankCode(code);
      if (!norm) return null;
      if (!bankMap.has(norm)) {
        bankMap.set(norm, {
          code: norm,
          label: labelMap.get(norm) || norm,
          dbOpening: 0,
          opening: 0,
          income: 0,
          expense: 0,
          transferNet: 0,
          closing: 0,
          entryIds: new Set(),
        });
        txMap.set(norm, []);
      }
      return bankMap.get(norm);
    };

    openingBankList.forEach((b) => {
      const code = normalizeBankCode(b?.code || b?.account_key || b?.name || b?.bank_name);
      const item = ensureBank(code);
      if (item) {
        const val = Number(b?.balance ?? b?.amount ?? 0) || 0;
        item.dbOpening += val;
      }
    });

    const emptyTx = [];
    const emptyIds = new Set();
    let emptyNet = 0;

    const pushPassbookTx = (code, row, deposit, withdrawal, tag) => {
      const list = txMap.get(code) || [];
      list.push({
        id: row.id,
        date: row.date || '',
        invoice_no: row.invoice_no || '',
        transaction_ref: row.transaction_ref || '',
        flat_no: row.flat_no || '',
        category: row.category || '',
        description: row.description || '',
        note: row.note || '',
        mode: row.mode || '',
        type: row.type || '',
        tag,
        deposit,
        withdrawal,
        raw: row,
      });
      txMap.set(code, list);
    };

    filteredRecords
      .filter((r) => r.status === 'Paid')
      .forEach((r) => {
        const amt = Number(r?.amount) || 0;
        const rowId = String(r?.id ?? `${r?.date}-${r?.invoice_no}-${amt}`);
        const fromCode = normalizeBankCode(r?.from_account);
        const toCode = normalizeBankCode(r?.to_account);

        if (isTransferEntry(r)) {
          const kind = getTransferKind(r);
          if (kind === 'C_TO_B') {
            if (!toCode) {
              emptyIds.add(rowId);
              emptyNet += amt;
              emptyTx.push({ ...r, deposit: amt, withdrawal: 0, tag: 'C→B' });
            } else {
              const b = ensureBank(toCode);
              b.transferNet += amt;
              b.entryIds.add(rowId);
              pushPassbookTx(toCode, r, amt, 0, 'C→B');
            }
          } else if (kind === 'B_TO_C') {
            if (!fromCode) {
              emptyIds.add(rowId);
              emptyNet -= amt;
              emptyTx.push({ ...r, deposit: 0, withdrawal: amt, tag: 'B→C' });
            } else {
              const b = ensureBank(fromCode);
              b.transferNet -= amt;
              b.entryIds.add(rowId);
              pushPassbookTx(fromCode, r, 0, amt, 'B→C');
            }
          } else if (kind === 'B_TO_I') {
            if (!fromCode) {
              emptyIds.add(rowId);
              emptyNet -= amt;
              emptyTx.push({ ...r, deposit: 0, withdrawal: amt, tag: 'B→I' });
            } else {
              const b = ensureBank(fromCode);
              b.transferNet -= amt;
              b.entryIds.add(rowId);
              pushPassbookTx(fromCode, r, 0, amt, 'B→I');
            }
          } else if (kind === 'I_TO_B') {
            if (!toCode) {
              emptyIds.add(rowId);
              emptyNet += amt;
              emptyTx.push({ ...r, deposit: amt, withdrawal: 0, tag: 'I→B' });
            } else {
              const b = ensureBank(toCode);
              b.transferNet += amt;
              b.entryIds.add(rowId);
              pushPassbookTx(toCode, r, amt, 0, 'I→B');
            }
          } else if (kind === 'B_TO_B') {
            if (fromCode) {
              const bFrom = ensureBank(fromCode);
              bFrom.transferNet -= amt;
              bFrom.entryIds.add(rowId);
              pushPassbookTx(fromCode, r, 0, amt, 'B→B Out');
            } else {
              emptyIds.add(rowId);
              emptyNet -= amt;
            }
            if (toCode) {
              const bTo = ensureBank(toCode);
              bTo.transferNet += amt;
              bTo.entryIds.add(rowId);
              pushPassbookTx(toCode, r, amt, 0, 'B→B In');
            } else {
              emptyIds.add(rowId);
              emptyNet += amt;
            }
          }
          return;
        }

        if (isUpiOrOnlineMode(r?.mode)) {
          if (r.type === 'Income') {
            if (!toCode) {
              emptyIds.add(rowId);
              emptyNet += amt;
              emptyTx.push({ ...r, deposit: amt, withdrawal: 0, tag: 'Income' });
            } else {
              const b = ensureBank(toCode);
              b.income += amt;
              b.entryIds.add(rowId);
              pushPassbookTx(toCode, r, amt, 0, 'Income');
            }
          } else if (r.type === 'Expense') {
            if (!fromCode) {
              emptyIds.add(rowId);
              emptyNet -= amt;
              emptyTx.push({ ...r, deposit: 0, withdrawal: amt, tag: 'Expense' });
            } else {
              const b = ensureBank(fromCode);
              b.expense += amt;
              b.entryIds.add(rowId);
              pushPassbookTx(fromCode, r, 0, amt, 'Expense');
            }
          }
        }
      });

    const rows = Array.from(bankMap.values()).map((b) => {
      const hasOverride = Object.prototype.hasOwnProperty.call(openingOverrides, b.code);
      const opening = hasOverride ? Number(openingOverrides[b.code]) || 0 : b.dbOpening;
      const closing = Math.round((opening + b.income - b.expense + b.transferNet) * 100) / 100;
      return {
        ...b,
        opening,
        hasOverride,
        entryCount: b.entryIds.size,
        closing,
      };
    });

    const passbookMap = new Map();
    rows.forEach((b) => {
      const sorted = [...(txMap.get(b.code) || [])].sort((a, x) => {
        const d = String(a.date || '').localeCompare(String(x.date || ''));
        if (d !== 0) return d;
        return Number(a.id || 0) - Number(x.id || 0);
      });
      let bal = Number(b.opening) || 0;
      const withBal = sorted.map((t) => {
        bal = Math.round((bal + (Number(t.deposit) || 0) - (Number(t.withdrawal) || 0)) * 100) / 100;
        return { ...t, runningBalance: bal };
      });
      passbookMap.set(b.code, {
        opening: b.opening,
        dbOpening: b.dbOpening,
        hasOverride: b.hasOverride,
        closing: b.closing,
        rows: withBal,
      });
    });

    passbookMap.set('EMPTY', {
      opening: 0,
      dbOpening: 0,
      hasOverride: false,
      closing: Math.round(emptyNet * 100) / 100,
      rows: emptyTx.map((t) => ({
        ...t,
        tag: t.tag || t.type || 'Empty',
        runningBalance: 0,
      })),
    });

    return {
      bankTallyRows: rows,
      emptyBankSummary: { count: emptyIds.size, net: Math.round(emptyNet * 100) / 100 },
      passbookByBank: passbookMap,
    };
  }, [effectiveOpeningRows, paymentYearFilter, filteredRecords, openingOverrides, isMarathi]);

  const activePassbook =
    passbookByBank.get(selectedBankCode) ||
    passbookByBank.get('POST_SAVINGS') || { opening: 0, dbOpening: 0, hasOverride: false, closing: 0, rows: [] };

  const ledgerById = useMemo(() => {
    const map = new Map();
    onlineLedgerRows.forEach((r) => map.set(String(r.id), r));
    return map;
  }, [onlineLedgerRows]);

  const handleFileUpload = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const { rows: parsed, parseErrors } = await parseBankStatementFile(file);
    if (parsed.length === 0) {
      setDryRunIssues(parseErrors);
      showWarning(
        isMarathi ? 'स्टेटमेंट वाचता आले नाही' : 'Invalid Bank Statement',
        isMarathi
          ? 'CSV/XLSX/XLS मध्ये Transaction Date, Particulars आणि Debit/Credit कॉलम तपासा.'
          : 'Check Transaction Date, Particulars, and Debit/Credit columns.'
      );
      e.target.value = '';
      return;
    }

    const matched = matchStatementToLedger(parsed, onlineLedgerRows);
    setBankRows(matched);
    setDryRunIssues(parseErrors);
    setViewMode('CSV_MATCH');

    const matchedCount = matched.filter((r) => r.matchedTxId).length;
    showSuccess(
      isMarathi ? 'स्टेटमेंट लोड झाले (Dry-Run)' : 'Statement Imported (Dry-Run)',
      isMarathi
        ? `${fmtNum(parsed.length)} पैकी ${fmtNum(matchedCount)} नोंदी जुळल्या.`
        : `${matchedCount} of ${parsed.length} matched.`
    );
    e.target.value = '';
  };

  const handleManualMatch = (bankId, txId) => {
    setBankRows((prev) =>
      prev.map((row) =>
        row.bankId === bankId
          ? {
              ...row,
              matchedTxId: txId || '',
              matchScore: txId ? 100 : 0,
              matchReason: txId ? 'Manual Link' : 'Missing in App',
            }
          : row
      )
    );
  };

  const handleExportExcel = () => {
    if (viewMode === 'CSV_MATCH' && bankRows.length > 0) {
      const exportData = bankRows.map((b) => {
        const tx = b.matchedTxId ? ledgerById.get(String(b.matchedTxId)) : null;
        return {
          Bank_Date: b.date,
          Time: b.time || '',
          Ref: b.ref || '',
          Narration: b.narration,
          Amount: b.amount,
          Status: tx ? 'Matched' : 'Missing in App',
          Reason: b.matchReason || '',
          Invoice: tx?.invoice_no || '',
        };
      });
      if (exportRowsToExcelCsv(exportData, 'bank-statement-match')) {
        showSuccess(isMarathi ? 'Excel डाउनलोड झाले' : 'Statement Match Exported');
      }
      return;
    }

    const rows = (activePassbook.rows || []).map((r, i) => ({
      Sr: i + 1,
      Date: r.date,
      Type: r.tag,
      Invoice: r.invoice_no || '',
      Txn_Ref: r.transaction_ref || '',
      Description: r.description || r.category || '',
      Deposit: r.deposit || 0,
      Withdrawal: r.withdrawal || 0,
      Running_Balance: r.runningBalance,
    }));
    if (exportRowsToExcelCsv(rows, `passbook-${selectedBankCode.toLowerCase()}`)) {
      showSuccess(isMarathi ? 'Passbook Excel डाउनलोड झाले' : 'Passbook Exported');
    }
  };

  const handlePrint = () => {
    const win = window.open('', '_blank', 'width=1020,height=740');
    if (!win) return;
    const stamp = formatReportTimestamp();
    const rowsHtml = (activePassbook.rows || [])
      .map(
        (r, idx) => `
          <tr>
            <td>${idx + 1}</td>
            <td>${escapeHtml(r.date || '-')}</td>
            <td>${escapeHtml(r.tag || '-')}</td>
            <td>${escapeHtml(r.invoice_no || r.transaction_ref || '-')}</td>
            <td>${escapeHtml(r.description || r.category || '-')}</td>
            <td style="text-align:right; color:#047857;">${r.deposit ? escapeHtml(formatINR(r.deposit)) : '-'}</td>
            <td style="text-align:right; color:#be123c;">${r.withdrawal ? escapeHtml(formatINR(r.withdrawal)) : '-'}</td>
            <td style="text-align:right; font-weight:800;">${escapeHtml(formatINR(r.runningBalance))}</td>
          </tr>
        `
      )
      .join('');

    win.document.write(`
      <!doctype html>
      <html>
        <head>
          <meta charset="utf-8" />
          <title>Passbook - ${escapeHtml(selectedBankCode)}</title>
          <style>
            @page { size: A4 landscape; margin: 10mm; }
            body { font-family: Arial, sans-serif; color:#0f172a; }
            h2 { margin:0 0 4px; font-size:16px; }
            .sub { font-size:11px; color:#475569; margin-bottom:10px; }
            table { width:100%; border-collapse:collapse; font-size:10.5px; }
            th, td { border:1px solid #cbd5e1; padding:5px 6px; }
            th { background:#f1f5f9; text-align:left; }
          </style>
        </head>
        <body>
          <h2>Passbook Statement — ${escapeHtml(selectedBankCode)}</h2>
          <div class="sub">Opening: ${escapeHtml(formatINR(activePassbook.opening))} • Closing: ${escapeHtml(formatINR(activePassbook.closing))} • Printed: ${escapeHtml(stamp)} (${escapeHtml(actorName)})</div>
          <table>
            <thead>
              <tr>
                <th>#</th><th>Date</th><th>Type</th><th>INV/Ref</th><th>Particulars</th>
                <th style="text-align:right;">Deposit</th><th style="text-align:right;">Withdrawal</th><th style="text-align:right;">Balance</th>
              </tr>
            </thead>
            <tbody>${rowsHtml}</tbody>
          </table>
        </body>
      </html>
    `);
    win.document.close();
    win.focus();
    setTimeout(() => {
      win.print();
      win.close();
    }, 250);
  };

  const visibleCsvRows = showOnlyUnmatched ? bankRows.filter((r) => !r.matchedTxId) : bankRows;
  const csvMatchedCount = bankRows.filter((r) => r.matchedTxId).length;
  const csvMissingCount = bankRows.length - csvMatchedCount;

  return (
    <div className="space-y-2.5 text-xs">
      {/* Toolbar */}
      <div className="bg-white rounded-2xl border border-slate-200 p-3 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 flex-wrap">
          <BookOpen className="w-4 h-4 text-indigo-700" />
          <span className="font-extrabold text-slate-900">
            {isMarathi ? 'बँक पासबुक व Tally' : 'Bank Passbook & Tally'}
          </span>

          <div className="inline-flex rounded-xl bg-slate-100 p-0.5">
            <button
              type="button"
              onClick={() => setViewMode('PASSBOOK')}
              className={`px-2.5 py-1 rounded-lg font-extrabold cursor-pointer ${
                viewMode === 'PASSBOOK' ? 'bg-slate-900 text-white' : 'text-slate-700'
              }`}
            >
              Passbook
            </button>
            <button
              type="button"
              onClick={() => setViewMode('CSV_MATCH')}
              className={`px-2.5 py-1 rounded-lg font-extrabold cursor-pointer ${
                viewMode === 'CSV_MATCH' ? 'bg-indigo-600 text-white' : 'text-slate-700'
              }`}
            >
              Statement Match ({fmtNum(bankRows.length)})
            </button>
          </div>
        </div>

        <div className="flex items-center gap-1.5 flex-wrap">
          <input
            ref={fileInputRef}
            type="file"
            accept=".csv,.xlsx,.xls,text/csv"
            onChange={handleFileUpload}
            className="hidden"
          />
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-extrabold cursor-pointer"
          >
            <Upload className="w-3.5 h-3.5" />
            <span>{isMarathi ? 'Excel / CSV अपलोड' : 'Upload Excel / CSV'}</span>
          </button>

          {bankRows.length > 0 && (
            <>
              <button
                type="button"
                onClick={() => setBankRows((prev) => matchStatementToLedger(prev, onlineLedgerRows))}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-violet-50 text-violet-800 border border-violet-200 font-extrabold cursor-pointer"
              >
                <Sparkles className="w-3.5 h-3.5" />
                <span>Re-Match</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setBankRows([]);
                  setDryRunIssues([]);
                }}
                className="p-1.5 rounded-xl bg-rose-50 text-rose-700 cursor-pointer"
                title="Clear Statement"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            </>
          )}

          <button
            type="button"
            onClick={handleExportExcel}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-emerald-600 text-white font-extrabold cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Excel</span>
          </button>
          <button
            type="button"
            onClick={handlePrint}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-slate-900 text-white font-extrabold cursor-pointer"
          >
            <Printer className="w-3.5 h-3.5" />
            <span>PDF</span>
          </button>
        </div>
      </div>

      {/* Bank Selector Pills */}
      <div className="flex gap-1.5 overflow-x-auto pb-0.5">
        {bankTallyRows.map((b) => {
          const active = selectedBankCode === b.code;
          return (
            <button
              key={b.code}
              type="button"
              onClick={() => {
                setSelectedBankCode(b.code);
                setViewMode('PASSBOOK');
              }}
              className={`px-3 py-2 rounded-xl border text-left whitespace-nowrap cursor-pointer transition ${
                active
                  ? 'bg-indigo-600 border-indigo-600 text-white'
                  : 'bg-white border-slate-200 text-slate-800 hover:bg-slate-50'
              }`}
            >
              <div className="font-extrabold flex items-center gap-1.5">
                <Landmark className="w-3.5 h-3.5" />
                <span>{b.label}</span>
                <span className="text-[10px] opacity-80">({fmtNum(b.entryCount)})</span>
                {b.hasOverride && (
                  <span className="text-[9px] px-1 rounded bg-amber-300/90 text-slate-900">
                    Override
                  </span>
                )}
              </div>
              <div className="text-[10px] tabular-nums opacity-90">
                Open {fmtAmt(b.opening)} → Close {fmtAmt(b.closing)}
              </div>
            </button>
          );
        })}

        <button
          type="button"
          onClick={() => {
            setSelectedBankCode('EMPTY');
            setViewMode('PASSBOOK');
          }}
          className={`px-3 py-2 rounded-xl border text-left whitespace-nowrap cursor-pointer transition ${
            selectedBankCode === 'EMPTY'
              ? 'bg-rose-700 border-rose-700 text-white'
              : 'bg-rose-50 border-rose-200 text-rose-900 hover:bg-rose-100'
          }`}
        >
          <div className="font-extrabold">Bank Empty ({fmtNum(emptyBankSummary.count)})</div>
          <div className="text-[10px] tabular-nums">Net {fmtAmt(emptyBankSummary.net)}</div>
        </button>
      </div>

      {viewMode === 'PASSBOOK' ? (
        <div className="bg-white rounded-2xl border border-slate-200 overflow-x-auto">
          <div className="px-3.5 py-2 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2 tabular-nums">
            <span className="font-extrabold text-slate-900">
              {selectedBankCode === 'EMPTY'
                ? 'Unmapped Bank Entries (Bank Name Empty)'
                : `${selectedBankCode} — Passbook Statement`}
            </span>

            <div className="flex items-center gap-2 flex-wrap text-[11px] font-bold text-slate-700">
              {selectedBankCode !== 'EMPTY' && (
                <label className="inline-flex items-center gap-1">
                  <span className="text-slate-500">Opening Override (Display):</span>
                  <input
                    type="number"
                    step="any"
                    value={
                      Object.prototype.hasOwnProperty.call(openingOverrides, selectedBankCode)
                        ? openingOverrides[selectedBankCode]
                        : activePassbook.dbOpening
                    }
                    onChange={(e) => {
                      const val = e.target.value;
                      setOpeningOverrides((prev) => ({ ...prev, [selectedBankCode]: val }));
                    }}
                    className="w-24 px-2 py-0.5 rounded-lg border border-slate-300 bg-white font-bold tabular-nums"
                  />
                  {activePassbook.hasOverride && (
                    <button
                      type="button"
                      onClick={() =>
                        setOpeningOverrides((prev) => {
                          const next = { ...prev };
                          delete next[selectedBankCode];
                          return next;
                        })
                      }
                      className="text-[10px] text-rose-700 underline cursor-pointer"
                    >
                      Reset
                    </button>
                  )}
                </label>
              )}
              <span>
                Closing: {fmtAmt(activePassbook.closing)} • {fmtNum(activePassbook.rows.length)} tx
              </span>
            </div>
          </div>

          <table className="w-full text-left border-collapse tabular-nums">
            <thead className="bg-white text-slate-600 font-extrabold border-b border-slate-200">
              <tr>
                <th className="px-3 py-2 w-10">#</th>
                <th className="px-3 py-2">Date</th>
                <th className="px-3 py-2">Type</th>
                <th className="px-3 py-2">INV / Ref</th>
                <th className="px-3 py-2">Particulars</th>
                <th className="px-3 py-2 text-right">Deposit (+)</th>
                <th className="px-3 py-2 text-right">Withdrawal (-)</th>
                <th className="px-3 py-2 text-right">Balance</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {activePassbook.rows.length === 0 ? (
                <tr>
                  <td colSpan={8} className="p-6 text-center text-slate-400">
                    {isMarathi ? 'या खात्यात नोंदी नाहीत.' : 'No entries for this bank.'}
                  </td>
                </tr>
              ) : (
                activePassbook.rows.map((r, i) => {
                  const refMissing = !String(r.transaction_ref || r.invoice_no || '').trim();
                  return (
                    <tr
                      key={`${r.id || i}-${r.date}-${r.tag}`}
                      onClick={() => setInspectedTx(r)}
                      className="hover:bg-indigo-50/50 cursor-pointer"
                    >
                      <td className="px-3 py-2 text-slate-400">{i + 1}</td>
                      <td className="px-3 py-2 whitespace-nowrap">
                        {r.date ? formatShortDate(r.date) : '-'}
                      </td>
                      <td className="px-3 py-2 whitespace-nowrap">
                        <span className="px-1.5 py-0.5 rounded bg-slate-100 font-bold text-slate-800">
                          {r.tag}
                        </span>
                      </td>
                      <td className="px-3 py-2 font-mono text-[11px] text-slate-600">
                        {r.invoice_no || r.transaction_ref || (
                          <span className="px-1.5 py-0.5 rounded bg-amber-50 text-amber-800 font-sans text-[10px] font-bold">
                            Ref Missing
                          </span>
                        )}
                      </td>
                      <td className="px-3 py-2 max-w-[260px] truncate">
                        {r.description || r.category || '-'}
                        {r.flat_no ? ` • Flat ${r.flat_no}` : ''}
                        {refMissing ? '' : ''}
                      </td>
                      <td className="px-3 py-2 text-right font-bold text-emerald-700">
                        {r.deposit ? `+${fmtAmt(r.deposit)}` : '-'}
                      </td>
                      <td className="px-3 py-2 text-right font-bold text-rose-700">
                        {r.withdrawal ? `-${fmtAmt(r.withdrawal)}` : '-'}
                      </td>
                      <td className="px-3 py-2 text-right font-black text-slate-900">
                        {selectedBankCode === 'EMPTY' ? '-' : fmtAmt(r.runningBalance)}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="space-y-2">
          {dryRunIssues.length > 0 && (
            <div className="rounded-xl bg-amber-50 border border-amber-300 px-3 py-2 text-[11px] text-amber-950">
              <strong>Statement Warnings:</strong> {dryRunIssues.slice(0, 6).join(' • ')}
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-2">
            <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white border border-slate-200 font-bold text-slate-700 cursor-pointer">
              <input
                type="checkbox"
                checked={showOnlyUnmatched}
                onChange={(e) => setShowOnlyUnmatched(e.target.checked)}
              />
              <span>
                {isMarathi
                  ? `फक्त Missing in App दाखवा (${fmtNum(csvMissingCount)})`
                  : `Show Missing in App (${csvMissingCount})`}
              </span>
            </label>
            <div className="text-[11px] font-bold text-slate-600 tabular-nums">
              Matched: {fmtNum(csvMatchedCount)} • Missing in App: {fmtNum(csvMissingCount)}
            </div>
          </div>

          <div className="bg-white rounded-2xl border border-slate-200 overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead className="bg-slate-50 text-slate-600 font-extrabold border-b border-slate-200">
                <tr>
                  <th className="px-3 py-2">Date</th>
                  <th className="px-3 py-2">Ref / Narration</th>
                  <th className="px-3 py-2 text-right">Amount</th>
                  <th className="px-3 py-2 text-center">Status</th>
                  <th className="px-3 py-2">App Entry Link</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {visibleCsvRows.map((b) => {
                  const matchedTx = b.matchedTxId ? ledgerById.get(String(b.matchedTxId)) : null;
                  return (
                    <tr key={b.bankId} className={!matchedTx ? 'bg-rose-50/30' : ''}>
                      <td className="px-3 py-2 whitespace-nowrap">
                        {b.date || '-'}
                        {b.time ? <div className="text-[10px] text-slate-400">{b.time}</div> : null}
                      </td>
                      <td className="px-3 py-2 max-w-[300px]">
                        <div className="font-bold text-slate-900 truncate">{b.narration || '-'}</div>
                        <div className="text-[10px] text-slate-500">
                          {b.ref ? `Ref: ${b.ref}` : 'Ref Missing'} • {b.matchReason || ''}
                        </div>
                      </td>
                      <td
                        className={`px-3 py-2 text-right font-black tabular-nums ${
                          b.amount >= 0 ? 'text-emerald-700' : 'text-rose-700'
                        }`}
                      >
                        {fmtAmt(b.amount)}
                      </td>
                      <td className="px-3 py-2 text-center whitespace-nowrap">
                        {matchedTx ? (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 text-[10px] font-extrabold">
                            <CheckCircle2 className="w-3 h-3" /> Matched
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-rose-100 text-rose-800 text-[10px] font-extrabold">
                            <AlertTriangle className="w-3 h-3" /> Missing in App
                          </span>
                        )}
                      </td>
                      <td className="px-3 py-2">
                        <div className="flex items-center gap-1.5">
                          {matchedTx ? (
                            <Link2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                          ) : (
                            <Unlink className="w-3.5 h-3.5 text-rose-500 shrink-0" />
                          )}
                          <select
                            value={b.matchedTxId || ''}
                            onChange={(e) => handleManualMatch(b.bankId, e.target.value)}
                            className="w-full max-w-[300px] px-2 py-1 rounded-lg border border-slate-200 bg-white text-[11px]"
                          >
                            <option value="">-- Link App Entry --</option>
                            {onlineLedgerRows.map((tx) => (
                              <option key={tx.id} value={String(tx.id)}>
                                {tx.date || ''} • Flat {tx.flat_no || '-'} • {tx.category || ''} • ₹
                                {Number(tx.amount) || 0}
                              </option>
                            ))}
                          </select>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Single Entry Inspector Modal */}
      {inspectedTx && (
        <div
          onMouseDown={() => setInspectedTx(null)}
          className="fixed inset-0 z-50 bg-slate-950/50 flex items-center justify-center p-3"
        >
          <div
            onMouseDown={(e) => e.stopPropagation()}
            className="w-full max-w-md rounded-2xl bg-white border border-slate-200 p-4 space-y-2 shadow-xl"
          >
            <div className="flex items-center justify-between border-b border-slate-100 pb-2">
              <div className="font-extrabold text-slate-900">
                Entry #{inspectedTx.id || '-'} • {inspectedTx.tag}
              </div>
              <button
                type="button"
                onClick={() => setInspectedTx(null)}
                className="p-1 rounded-lg hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="space-y-1 text-[11px] text-slate-700">
              <div><strong>Date:</strong> {inspectedTx.date || '-'}</div>
              <div><strong>Category:</strong> {inspectedTx.category || '-'}</div>
              <div><strong>Mode:</strong> {inspectedTx.mode || '-'}</div>
              <div><strong>From / To:</strong> {inspectedTx.raw?.from_account || '-'} → {inspectedTx.raw?.to_account || '-'}</div>
              <div><strong>Invoice / Ref:</strong> {inspectedTx.invoice_no || '-'} / {inspectedTx.transaction_ref || '-'}</div>
              <div><strong>Description:</strong> {inspectedTx.description || '-'}</div>
              <div><strong>Note:</strong> {inspectedTx.note || '-'}</div>
              <div><strong>Deposit / Withdrawal:</strong> +{fmtAmt(inspectedTx.deposit || 0)} / -{fmtAmt(inspectedTx.withdrawal || 0)}</div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

