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
  ChevronLeft,
  ChevronRight,
} from 'lucide-react';
import { formatINR, formatShortDate, toMarathiDigits } from '../../utils/formatters';
import { exportRowsToExcelCsv, formatReportTimestamp } from '../../utils/reportExportUtils';
import {
  matchStatementToLedger,
  parseBankStatementFile,
} from '../../utils/bankStatementParser';
import { showSuccess, showWarning } from '../../utils/alert';
import {
  BANK_MATCH_PAGE_SIZE,
  BANK_PASSBOOK_PAGE_SIZE,
  buildBankReconciliationDataset,
  buildPassbookExportRows,
  buildStatementMatchExportRows,
  filterBankReconciliationRecords,
  isCashBlMode,
  isCashMode,
} from '../../utils/reports/bankRecoHelpers';
import { buildBankPassbookPrintHtml } from '../../utils/reports/bankRecoPrintHtml';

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
  const [passbookPage, setPassbookPage] = useState(1);
  const [matchPage, setMatchPage] = useState(1);

  const fmtAmt = (v) => formatINR(v, { marathiDigits: isMarathi });
  const fmtNum = (v) => (isMarathi ? toMarathiDigits(v) : String(v ?? ''));

  const effectiveOpeningRows =
    Array.isArray(openingRows) && openingRows.length > 0 ? openingRows : openingBalances;

  const filteredRecords = useMemo(
    () =>
      filterBankReconciliationRecords(records, {
        yearFilter,
        paymentYearFilter,
        statusFilter,
      }),
    [records, yearFilter, paymentYearFilter, statusFilter]
  );

  const onlineLedgerRows = useMemo(() => {
    return filteredRecords
      .filter((r) => !isCashMode(r.mode) && !isCashBlMode(r.mode))
      .sort((a, b) => {
        const dCmp = String(b?.date || '').localeCompare(String(a?.date || ''));
        if (dCmp !== 0) return dCmp;
        return String(b?.id || '').localeCompare(String(a?.id || ''));
      });
  }, [filteredRecords]);

  const { bankTallyRows, emptyBankSummary, passbookByBank } = useMemo(
    () =>
      buildBankReconciliationDataset({
        filteredRecords,
        openingRows: effectiveOpeningRows,
        paymentYearFilter,
        openingOverrides,
        isMarathi,
      }),
    [filteredRecords, effectiveOpeningRows, paymentYearFilter, openingOverrides, isMarathi]
  );

  const activePassbook =
    passbookByBank.get(selectedBankCode) ||
    passbookByBank.get('POST_SAVINGS') || {
      opening: 0,
      dbOpening: 0,
      hasOverride: false,
      closing: 0,
      rows: [],
    };

  const totalPassbookPages = Math.max(
    1,
    Math.ceil((activePassbook.rows || []).length / BANK_PASSBOOK_PAGE_SIZE)
  );
  const safePassbookPage = Math.min(passbookPage, totalPassbookPages);
  const paginatedPassbookRows = useMemo(() => {
    const list = activePassbook.rows || [];
    const start = (safePassbookPage - 1) * BANK_PASSBOOK_PAGE_SIZE;
    return list.slice(start, start + BANK_PASSBOOK_PAGE_SIZE);
  }, [activePassbook.rows, safePassbookPage]);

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
    setMatchPage(1);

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
      const exportData = buildStatementMatchExportRows(bankRows, ledgerById);
      if (exportRowsToExcelCsv(exportData, 'bank-statement-match')) {
        showSuccess(isMarathi ? 'Excel डाउनलोड झाले' : 'Statement Match Exported');
      }
      return;
    }

    const rows = buildPassbookExportRows(activePassbook.rows || []);
    if (exportRowsToExcelCsv(rows, `passbook-${selectedBankCode.toLowerCase()}`)) {
      showSuccess(isMarathi ? 'Passbook Excel डाउनलोड झाले' : 'Passbook Exported');
    }
  };

  const handlePrint = () => {
    const win = window.open('', '_blank', 'width=1020,height=740');
    if (!win) return;
    const html = buildBankPassbookPrintHtml({
      bankCode: selectedBankCode,
      opening: activePassbook.opening,
      closing: activePassbook.closing,
      rows: activePassbook.rows || [],
      stamp: formatReportTimestamp(),
      actorName,
    });
    win.document.write(html);
    win.document.close();
    win.focus();
    setTimeout(() => {
      win.print();
      win.close();
    }, 250);
  };

  const visibleCsvRows = useMemo(
    () => (showOnlyUnmatched ? bankRows.filter((r) => !r.matchedTxId) : bankRows),
    [bankRows, showOnlyUnmatched]
  );
  const totalMatchPages = Math.max(
    1,
    Math.ceil(visibleCsvRows.length / BANK_MATCH_PAGE_SIZE)
  );
  const safeMatchPage = Math.min(matchPage, totalMatchPages);
  const paginatedCsvRows = useMemo(() => {
    const start = (safeMatchPage - 1) * BANK_MATCH_PAGE_SIZE;
    return visibleCsvRows.slice(start, start + BANK_MATCH_PAGE_SIZE);
  }, [visibleCsvRows, safeMatchPage]);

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
                  setMatchPage(1);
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
                setPassbookPage(1);
              }}
              className={`px-3 py-2 rounded-xl border text-left whitespace-nowrap cursor-pointer transition ${
                active
                  ? 'bg-indigo-600 border-indigo-600 text-white shadow-sm'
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
              <div className="text-[10px] tabular-nums flex items-center gap-1.5 mt-0.5">
                <span className={active ? 'text-indigo-100' : 'text-slate-500'}>
                  Open {fmtAmt(b.opening)}
                </span>
                <span>→</span>
                <span
                  className={`px-1.5 py-0.2 rounded font-black ${
                    active
                      ? 'bg-emerald-400/25 text-emerald-100 ring-1 ring-emerald-300/50'
                      : 'bg-emerald-50 text-emerald-800 ring-1 ring-emerald-200'
                  }`}
                >
                  Close {fmtAmt(b.closing)}
                </span>
              </div>
            </button>
          );
        })}

        <button
          type="button"
          onClick={() => {
            setSelectedBankCode('EMPTY');
            setViewMode('PASSBOOK');
            setPassbookPage(1);
          }}
          className={`px-3 py-2 rounded-xl border text-left whitespace-nowrap cursor-pointer transition ${
            selectedBankCode === 'EMPTY'
              ? 'bg-rose-700 border-rose-700 text-white'
              : 'bg-rose-50 border-rose-200 text-rose-900 hover:bg-rose-100'
          }`}
        >
          <div className="font-extrabold">Bank Empty ({fmtNum(emptyBankSummary.count)})</div>
          <div className="text-[10px] tabular-nums font-bold">Net {fmtAmt(emptyBankSummary.net)}</div>
        </button>
      </div>

      {viewMode === 'PASSBOOK' ? (
        <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
          <div className="px-3.5 py-2.5 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2 tabular-nums">
            <span className="font-extrabold text-slate-900">
              {selectedBankCode === 'EMPTY'
                ? 'Unmapped Bank Entries (Bank Name Empty)'
                : `${selectedBankCode} — Passbook Statement`}
            </span>

            <div className="flex items-center gap-2.5 flex-wrap text-[11px] font-bold text-slate-700">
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
                      setPassbookPage(1);
                    }}
                    className="w-24 px-2 py-0.5 rounded-lg border border-slate-300 bg-white font-bold tabular-nums"
                  />
                  {activePassbook.hasOverride && (
                    <button
                      type="button"
                      onClick={() => {
                        setOpeningOverrides((prev) => {
                          const next = { ...prev };
                          delete next[selectedBankCode];
                          return next;
                        });
                        setPassbookPage(1);
                      }}
                      className="text-[10px] text-rose-700 underline cursor-pointer"
                    >
                      Reset
                    </button>
                  )}
                </label>
              )}

              <span className="px-2.5 py-1 rounded-xl bg-emerald-50 border border-emerald-300 text-emerald-900 font-black">
                {isMarathi ? 'अंतिम शिल्लक:' : 'Closing:'} {fmtAmt(activePassbook.closing)}
              </span>
              <span className="text-slate-500">
                {fmtNum((activePassbook.rows || []).length)} tx
              </span>
            </div>
          </div>

          <div className="overflow-x-auto">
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
                {paginatedPassbookRows.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="p-6 text-center text-slate-400">
                      {isMarathi ? 'या खात्यात नोंदी नाहीत.' : 'No entries for this bank.'}
                    </td>
                  </tr>
                ) : (
                  paginatedPassbookRows.map((r, idx) => {
                    const srNo = (safePassbookPage - 1) * BANK_PASSBOOK_PAGE_SIZE + idx + 1;
                    return (
                      <tr
                        key={`${r.id || srNo}-${r.date}-${r.tag}`}
                        onClick={() => setInspectedTx(r)}
                        className="hover:bg-indigo-50/50 cursor-pointer"
                      >
                        <td className="px-3 py-2 text-slate-400">{srNo}</td>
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

          {/* Passbook Pagination */}
          {(activePassbook.rows || []).length > BANK_PASSBOOK_PAGE_SIZE && (
            <div className="px-3.5 py-2.5 bg-slate-50 border-t border-slate-200 flex items-center justify-between tabular-nums">
              <span className="text-[11px] font-bold text-slate-600">
                {isMarathi
                  ? `पान ${fmtNum(safePassbookPage)} / ${fmtNum(totalPassbookPages)}`
                  : `Page ${safePassbookPage} of ${totalPassbookPages}`}
              </span>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  disabled={safePassbookPage <= 1}
                  onClick={() => setPassbookPage((p) => Math.max(1, p - 1))}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white border border-slate-200 font-bold text-slate-700 disabled:opacity-40 cursor-pointer"
                >
                  <ChevronLeft className="w-3.5 h-3.5" />
                  <span>{isMarathi ? 'मागे' : 'Prev'}</span>
                </button>
                <button
                  type="button"
                  disabled={safePassbookPage >= totalPassbookPages}
                  onClick={() => setPassbookPage((p) => Math.min(totalPassbookPages, p + 1))}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white border border-slate-200 font-bold text-slate-700 disabled:opacity-40 cursor-pointer"
                >
                  <span>{isMarathi ? 'पुढे' : 'Next'}</span>
                  <ChevronRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          )}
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
                onChange={(e) => {
                  setShowOnlyUnmatched(e.target.checked);
                  setMatchPage(1);
                }}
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

          <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
            <div className="overflow-x-auto">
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
                  {paginatedCsvRows.map((b) => {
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

            {visibleCsvRows.length > BANK_MATCH_PAGE_SIZE && (
              <div className="px-3.5 py-2.5 bg-slate-50 border-t border-slate-200 flex items-center justify-between tabular-nums">
                <span className="text-[11px] font-bold text-slate-600">
                  {isMarathi
                    ? `पान ${fmtNum(safeMatchPage)} / ${fmtNum(totalMatchPages)}`
                    : `Page ${safeMatchPage} of ${totalMatchPages}`}
                </span>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    disabled={safeMatchPage <= 1}
                    onClick={() => setMatchPage((p) => Math.max(1, p - 1))}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white border border-slate-200 font-bold text-slate-700 disabled:opacity-40 cursor-pointer"
                  >
                    <ChevronLeft className="w-3.5 h-3.5" />
                    <span>{isMarathi ? 'मागे' : 'Prev'}</span>
                  </button>
                  <button
                    type="button"
                    disabled={safeMatchPage >= totalMatchPages}
                    onClick={() => setMatchPage((p) => Math.min(totalMatchPages, p + 1))}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white border border-slate-200 font-bold text-slate-700 disabled:opacity-40 cursor-pointer"
                  >
                    <span>{isMarathi ? 'पुढे' : 'Next'}</span>
                    <ChevronRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            )}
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
              <div>
                <strong>From / To:</strong> {inspectedTx.raw?.from_account || '-'} →{' '}
                {inspectedTx.raw?.to_account || '-'}
              </div>
              <div>
                <strong>Invoice / Ref:</strong> {inspectedTx.invoice_no || '-'} /{' '}
                {inspectedTx.transaction_ref || '-'}
              </div>
              <div><strong>Description:</strong> {inspectedTx.description || '-'}</div>
              <div><strong>Note:</strong> {inspectedTx.note || '-'}</div>
              <div>
                <strong>Deposit / Withdrawal:</strong> +{fmtAmt(inspectedTx.deposit || 0)} / -
                {fmtAmt(inspectedTx.withdrawal || 0)}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
