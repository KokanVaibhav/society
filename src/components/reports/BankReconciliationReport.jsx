// src/components/reports/BankReconciliationReport.jsx
import React, { useMemo, useRef, useState } from 'react';
import {
  Landmark,
  Upload,
  Sparkles,
  CheckCircle2,
  AlertTriangle,
  AlertCircle,
  Download,
  Printer,
  Link2,
  Unlink,
  Trash2,
} from 'lucide-react';
import { formatINR, formatShortDate, toMarathiDigits } from '../../utils/formatters';
import { exportRowsToExcelCsv, formatReportTimestamp } from '../../utils/reportExportUtils';
import { showSuccess, showWarning } from '../../utils/alert';

function isCashMode(mode) {
  const m = String(mode || '').trim().toLowerCase();
  return m === 'cash' || m === 'रोख';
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

function parseCsvLine(line) {
  const result = [];
  let cur = '';
  let inQuotes = false;

  for (let i = 0; i < line.length; i += 1) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        cur += '"';
        i += 1;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === ',' && !inQuotes) {
      result.push(cur.trim());
      cur = '';
    } else {
      cur += ch;
    }
  }
  result.push(cur.trim());
  return result;
}

function parseNumber(raw) {
  if (raw == null) return 0;
  const cleaned = String(raw)
    .replace(/[₹,\s]/g, '')
    .replace(/[()]/g, (m) => (m === '(' ? '-' : ''));
  const n = Number(cleaned);
  return Number.isFinite(n) ? n : 0;
}

function normalizeDate(raw) {
  const str = String(raw || '').trim();
  if (!str) return '';
  if (/^\d{4}-\d{2}-\d{2}/.test(str)) return str.slice(0, 10);

  const m = str.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{2,4})$/);
  if (m) {
    const d = m[1].padStart(2, '0');
    const mo = m[2].padStart(2, '0');
    const y = m[3].length === 2 ? `20${m[3]}` : m[3];
    return `${y}-${mo}-${d}`;
  }

  const dt = new Date(str);
  if (!Number.isNaN(dt.getTime())) return dt.toISOString().slice(0, 10);
  return '';
}

function daysDiff(dateA, dateB) {
  if (!dateA || !dateB) return 999;
  const a = new Date(`${dateA}T00:00:00`).getTime();
  const b = new Date(`${dateB}T00:00:00`).getTime();
  if (Number.isNaN(a) || Number.isNaN(b)) return 999;
  return Math.abs(Math.round((a - b) / (1000 * 60 * 60 * 24)));
}

function parseBankCsv(text) {
  const lines = String(text || '')
    .replace(/^\uFEFF/, '')
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  if (lines.length < 2) {
    return { rows: [], parseErrors: ['CSV has fewer than 2 lines / missing header.'] };
  }

  const headers = parseCsvLine(lines[0]).map((h) => h.toLowerCase());
  const findCol = (keywords) => headers.findIndex((h) => keywords.some((k) => h.includes(k)));

  const dateIdx = findCol(['date', 'txn date', 'value date', 'दिनांक']);
  const descIdx = findCol([
    'narration',
    'description',
    'particulars',
    'remark',
    'details',
    'तपशील',
  ]);
  const refIdx = findCol(['utr', 'ref', 'chq', 'cheque', 'reference']);
  const creditIdx = findCol(['credit', 'deposit', 'cr', 'जमा']);
  const debitIdx = findCol(['debit', 'withdrawal', 'dr', 'खर्च']);
  const amtIdx = findCol(['amount', 'amt', 'रक्कम']);

  const parseErrors = [];
  const seenSignatures = new Set();
  const rows = [];

  lines.slice(1).forEach((line, idx) => {
    const lineNo = idx + 2;
    const cols = parseCsvLine(line);
    const rawDate = dateIdx >= 0 ? cols[dateIdx] : cols[0];
    const date = normalizeDate(rawDate);
    const narration = (descIdx >= 0 ? cols[descIdx] : cols[1]) || '';
    const ref = (refIdx >= 0 ? cols[refIdx] : '') || '';

    let signedAmount = 0;
    const cr = creditIdx >= 0 ? Math.abs(parseNumber(cols[creditIdx])) : 0;
    const dr = debitIdx >= 0 ? Math.abs(parseNumber(cols[debitIdx])) : 0;

    if (cr > 0 || dr > 0) {
      signedAmount = cr > 0 ? cr : -dr;
    } else if (amtIdx >= 0) {
      signedAmount = parseNumber(cols[amtIdx]);
    }

    const rowIssues = [];
    if (!date) rowIssues.push(`Row ${lineNo}: Invalid/missing date ("${rawDate || ''}")`);
    if (Math.abs(signedAmount) === 0) rowIssues.push(`Row ${lineNo}: Zero/invalid amount`);

    const sig = `${date}|${signedAmount}|${String(ref || narration).trim().toLowerCase()}`;
    const isDuplicate = seenSignatures.has(sig);
    if (isDuplicate) rowIssues.push(`Row ${lineNo}: Possible duplicate CSV entry`);
    seenSignatures.add(sig);

    if (rowIssues.length > 0) {
      parseErrors.push(...rowIssues);
    }

    if (date || Math.abs(signedAmount) > 0) {
      rows.push({
        bankId: `bank-${idx + 1}-${Date.now().toString(36)}`,
        lineNo,
        date,
        narration,
        ref,
        amount: signedAmount,
        type: signedAmount >= 0 ? 'Income' : 'Expense',
        matchedTxId: '',
        matchScore: 0,
        issues: rowIssues,
      });
    }
  });

  return { rows, parseErrors };
}

export default function BankReconciliationReport({
  records = [],
  yearFilter = 'ALL',
  paymentYearFilter = 'ALL',
  statusFilter = 'ALL',
  isMarathi = false,
  actorName = 'Admin',
}) {
  const fileInputRef = useRef(null);
  const [bankRows, setBankRows] = useState([]);
  const [dryRunIssues, setDryRunIssues] = useState([]);
  const [showOnlyUnmatched, setShowOnlyUnmatched] = useState(false);

  const fmtAmt = (v) => formatINR(v, { marathiDigits: isMarathi });
  const fmtNum = (v) => (isMarathi ? toMarathiDigits(v) : String(v ?? ''));

  const onlineLedgerRows = useMemo(() => {
    return (Array.isArray(records) ? records : [])
      .filter((r) => {
        if (!r || r.status === 'Deleted') return false;
        if (isCashMode(r.mode)) return false;
        if (statusFilter !== 'ALL' && r.status !== statusFilter) return false;

        const rowYear = getStrictColumnYear(r, 'year');
        const rowPayYear = getStrictColumnYear(r, 'payment_year');

        if (yearFilter !== 'ALL' && rowYear !== String(yearFilter).trim()) return false;
        if (
          paymentYearFilter !== 'ALL' &&
          rowPayYear !== String(paymentYearFilter).trim()
        ) {
          return false;
        }
        return true;
      })
      .sort((a, b) => {
        const dCmp = String(b?.date || '').localeCompare(String(a?.date || ''));
        if (dCmp !== 0) return dCmp;
        return String(b?.id || '').localeCompare(String(a?.id || ''));
      });
  }, [records, yearFilter, paymentYearFilter, statusFilter]);

  const ledgerById = useMemo(() => {
    const map = new Map();
    onlineLedgerRows.forEach((r) => map.set(String(r.id), r));
    return map;
  }, [onlineLedgerRows]);

  const matchedLedgerIds = useMemo(() => {
    const set = new Set();
    bankRows.forEach((b) => {
      if (b.matchedTxId) set.add(String(b.matchedTxId));
    });
    return set;
  }, [bankRows]);

  const runAutoMatch = (sourceBankRows) => {
    const usedLedger = new Set();

    return sourceBankRows.map((b) => {
      const bankAbs = Math.abs(Number(b.amount) || 0);
      const bankType = b.amount >= 0 ? 'Income' : 'Expense';
      const hay = `${b.narration} ${b.ref}`.toLowerCase();

      let best = null;
      let bestScore = 0;
      let nearMiss = null;

      for (const tx of onlineLedgerRows) {
        const txId = String(tx.id);
        if (usedLedger.has(txId)) continue;
        if (tx.type && tx.type !== bankType) continue;

        const txAbs = Math.abs(Number(tx.amount) || 0);
        const amtDiff = Math.abs(txAbs - bankAbs);
        const diff = daysDiff(b.date, tx.date);

        if (amtDiff <= 0.01) {
          let score = 50;
          if (diff === 0) score += 35;
          else if (diff <= 3) score += 20;
          else if (diff <= 7) score += 10;

          const inv = String(tx.invoice_no || '').trim().toLowerCase();
          const flat = String(tx.flat_no || '').trim().toLowerCase();
          if (inv && hay.includes(inv)) score += 25;
          if (flat && hay.includes(flat)) score += 10;

          if (score > bestScore) {
            bestScore = score;
            best = tx;
          }
        } else if (diff <= 3 && amtDiff <= Math.max(50, bankAbs * 0.05) && !nearMiss) {
          nearMiss = tx;
        }
      }

      if (best && bestScore >= 70) {
        usedLedger.add(String(best.id));
        return {
          ...b,
          matchedTxId: String(best.id),
          matchScore: bestScore,
          nearMissTxId: '',
        };
      }

      return {
        ...b,
        matchedTxId: '',
        matchScore: 0,
        nearMissTxId: nearMiss ? String(nearMiss.id) : '',
      };
    });
  };

  const handleFileUpload = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const text = await file.text();
    const { rows: parsed, parseErrors } = parseBankCsv(text);

    if (parsed.length === 0) {
      setDryRunIssues(parseErrors);
      showWarning(
        isMarathi ? 'CSV वाचता आला नाही' : 'Invalid Bank CSV',
        isMarathi
          ? 'Date, Narration/Description, Debit/Credit किंवा Amount कॉलम तपासा.'
          : 'Check Date, Description, and Debit/Credit or Amount columns.'
      );
      e.target.value = '';
      return;
    }

    const autoMatched = runAutoMatch(parsed);
    setBankRows(autoMatched);
    setDryRunIssues(parseErrors);

    const matchedCount = autoMatched.filter((r) => r.matchedTxId).length;
    showSuccess(
      isMarathi ? 'स्टेटमेंट लोड झाले (Dry-Run पूर्ण)' : 'Statement Imported (Dry-Run Ready)',
      isMarathi
        ? `${fmtNum(parsed.length)} नोंदींपैकी ${fmtNum(matchedCount)} auto-match झाल्या.`
        : `${matchedCount} of ${parsed.length} entries auto-matched.`
    );
    e.target.value = '';
  };

  const handleReRunAutoMatch = () => {
    if (bankRows.length === 0) return;
    const next = runAutoMatch(bankRows);
    setBankRows(next);
    const matchedCount = next.filter((r) => r.matchedTxId).length;
    showSuccess(
      isMarathi ? 'Auto-Match पूर्ण' : 'Auto-Match Complete',
      isMarathi ? `${fmtNum(matchedCount)} नोंदी जुळल्या.` : `${matchedCount} entries matched.`
    );
  };

  const handleManualMatch = (bankId, txId) => {
    setBankRows((prev) =>
      prev.map((row) =>
        row.bankId === bankId
          ? { ...row, matchedTxId: txId || '', matchScore: txId ? 100 : 0 }
          : row
      )
    );
  };

  const diagnostics = useMemo(() => {
    const unmatchedBankRows = bankRows.filter((r) => !r.matchedTxId);
    const nearMissCount = unmatchedBankRows.filter((r) => r.nearMissTxId).length;
    const unmatchedPaidLedgerRows = onlineLedgerRows.filter(
      (r) => r.status === 'Paid' && !matchedLedgerIds.has(String(r.id))
    );
    const unapprovedOnlineRows = onlineLedgerRows.filter(
      (r) => r.status === 'Pending' || r.status === 'Requested'
    );

    const items = [...dryRunIssues];
    if (unmatchedBankRows.length > 0) {
      items.push(
        `Bank Unmatched: ${unmatchedBankRows.length} entries not matched to ledger (Near-miss: ${nearMissCount}).`
      );
    }
    if (unmatchedPaidLedgerRows.length > 0) {
      items.push(
        `Ledger Paid Unmatched: ${unmatchedPaidLedgerRows.length} Paid online entries missing in Bank CSV.`
      );
    }
    if (unapprovedOnlineRows.length > 0) {
      items.push(
        `Pending/Requested Online: ${unapprovedOnlineRows.length} entries are not Paid yet.`
      );
    }

    return {
      unmatchedBankCount: unmatchedBankRows.length,
      nearMissCount,
      unmatchedLedgerCount: unmatchedPaidLedgerRows.length,
      unapprovedOnlineCount: unapprovedOnlineRows.length,
      items,
    };
  }, [bankRows, dryRunIssues, onlineLedgerRows, matchedLedgerIds]);

  const metrics = useMemo(() => {
    const bookOnlineNet = onlineLedgerRows.reduce((sum, r) => {
      if (r.status === 'Pending' || r.status === 'Requested') return sum;
      const amt = Number(r.amount) || 0;
      return r.type === 'Income' ? sum + amt : sum - amt;
    }, 0);

    const bankNet = bankRows.reduce((sum, r) => sum + (Number(r.amount) || 0), 0);
    const matchedCount = bankRows.filter((r) => r.matchedTxId).length;

    return {
      bookOnlineNet,
      bankNet,
      variance: bookOnlineNet - bankNet,
      matchedCount,
      unmatchedBankCount: bankRows.length - matchedCount,
      unmatchedLedgerCount: diagnostics.unmatchedLedgerCount,
    };
  }, [onlineLedgerRows, bankRows, diagnostics.unmatchedLedgerCount]);

  const visibleRows = useMemo(() => {
    if (!showOnlyUnmatched) return bankRows;
    return bankRows.filter((r) => !r.matchedTxId);
  }, [bankRows, showOnlyUnmatched]);

  const handleExportExcel = () => {
    if (bankRows.length === 0) {
      showWarning(isMarathi ? 'एक्सपोर्टसाठी स्टेटमेंट नाही' : 'No bank rows to export');
      return;
    }
    const exportData = bankRows.map((b) => {
      const tx = b.matchedTxId ? ledgerById.get(String(b.matchedTxId)) : null;
      return {
        Bank_Date: b.date,
        Bank_Narration: b.narration,
        Bank_Ref: b.ref,
        Bank_Amount: b.amount,
        Status: tx ? 'Matched' : 'Unmatched',
        Match_Score: b.matchScore || 0,
        DryRun_Issues: (b.issues || []).join(' | '),
        Ledger_Flat: tx?.flat_no || '',
        Ledger_Category: tx?.category || '',
        Ledger_Invoice: tx?.invoice_no || '',
        Ledger_Amount: tx?.amount || '',
      };
    });
    const ok = exportRowsToExcelCsv(exportData, 'bank-reconciliation-report');
    if (ok) showSuccess(isMarathi ? 'Excel/CSV डाउनलोड झाले' : 'Excel/CSV Exported');
  };

  const handlePrint = () => {
    const win = window.open('', '_blank', 'width=1020,height=740');
    if (!win) return;
    const stamp = formatReportTimestamp();

    const bodyRows = bankRows
      .map((b) => {
        const tx = b.matchedTxId ? ledgerById.get(String(b.matchedTxId)) : null;
        return `
          <tr>
            <td>${escapeHtml(b.date || '-')}</td>
            <td>${escapeHtml(b.narration || '-')}</td>
            <td style="text-align:right; font-weight:700;">${escapeHtml(formatINR(b.amount))}</td>
            <td style="text-align:center;">${tx ? 'Matched' : 'Unmatched'}</td>
            <td>${escapeHtml(tx ? `Flat ${tx.flat_no || '-'} • ${tx.category || ''}` : '-')}</td>
          </tr>
        `;
      })
      .join('');

    const issuesHtml =
      diagnostics.items.length > 0
        ? `<div class="warn-box"><strong>Dry-Run Warnings / Issues:</strong><ul>${diagnostics.items
            .map((it) => `<li>${escapeHtml(it)}</li>`)
            .join('')}</ul></div>`
        : '';

    win.document.write(`
      <!doctype html>
      <html lang="mr">
        <head>
          <meta charset="utf-8" />
          <title>Bank Reconciliation Report</title>
          <style>
            @page { size: A4 landscape; margin: 10mm; }
            body { font-family: 'Noto Sans Devanagari', Arial, sans-serif; color:#0f172a; margin:0; }
            h2 { margin:0 0 2px; color:#1e3a8a; font-size:18px; }
            .sub { font-size:11px; color:#475569; margin-bottom:10px; }
            .cards { display:grid; grid-template-columns:repeat(4, 1fr); gap:8px; margin-bottom:10px; }
            .card { border:1px solid #cbd5e1; border-radius:8px; padding:7px 9px; background:#f8fafc; }
            .card-lbl { font-size:9px; font-weight:700; color:#475569; text-transform:uppercase; }
            .card-val { font-size:13px; font-weight:900; color:#0f172a; margin-top:2px; }
            .warn-box { border:1px solid #f59e0b; background:#fffbeb; border-radius:8px; padding:8px 10px; margin-bottom:10px; font-size:10px; }
            .warn-box ul { margin:4px 0 0 16px; padding:0; }
            table { width:100%; border-collapse:collapse; font-size:11px; }
            th, td { border:1px solid #cbd5e1; padding:6px; }
            th { background:#f1f5f9; text-align:left; }
            tr { break-inside:avoid; page-break-inside:avoid; }
            .footer { margin-top:14px; font-size:9px; color:#64748b; display:flex; justify-content:space-between; }
          </style>
        </head>
        <body>
          <h2>कोकण वैभव चाळ कमिटी — Bank Reconciliation Statement</h2>
          <div class="sub">Year: ${escapeHtml(yearFilter)} • Pay Yr: ${escapeHtml(paymentYearFilter)} • Status: ${escapeHtml(statusFilter)}</div>
          <div class="cards">
            <div class="card"><div class="card-lbl">Book Online Net</div><div class="card-val">${escapeHtml(formatINR(metrics.bookOnlineNet))}</div></div>
            <div class="card"><div class="card-lbl">Bank CSV Net</div><div class="card-val">${escapeHtml(formatINR(metrics.bankNet))}</div></div>
            <div class="card"><div class="card-lbl">Variance</div><div class="card-val">${escapeHtml(formatINR(metrics.variance))}</div></div>
            <div class="card"><div class="card-lbl">Matched / Unmatched</div><div class="card-val">${metrics.matchedCount} / ${metrics.unmatchedBankCount}</div></div>
          </div>
          ${issuesHtml}
          <table>
            <thead>
              <tr>
                <th style="width:90px;">Date</th>
                <th>Narration</th>
                <th style="width:100px; text-align:right;">Bank Amt</th>
                <th style="width:85px; text-align:center;">Status</th>
                <th>Matched Ledger Entry</th>
              </tr>
            </thead>
            <tbody>${bodyRows}</tbody>
          </table>
          <div class="footer">
            <span>Date &amp; Time: ${escapeHtml(stamp)} • Printed by: ${escapeHtml(actorName)}</span>
            <span>Kokan Vaibhav Digital Society</span>
          </div>
        </body>
      </html>
    `);
    win.document.close();
    win.focus();
    setTimeout(() => {
      win.print();
      win.close();
    }, 300);
  };

  return (
    <div className="space-y-3 text-xs">
      {/* Toolbar */}
      <div className="bg-white rounded-2xl border border-slate-200 p-3.5 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <div className="w-8 h-8 rounded-xl bg-blue-50 text-blue-700 flex items-center justify-center">
            <Landmark className="w-4 h-4" />
          </div>
          <div>
            <h2 className="text-sm font-extrabold text-slate-900">
              {isMarathi
                ? 'बँक रिकॉन्सिलिएशन (CSV Auto-Match + Dry-Run)'
                : 'Bank Reconciliation (CSV Auto-Match + Dry-Run)'}
            </h2>
            <p className="text-[11px] text-slate-500">
              {isMarathi
                ? 'बँक CSV अपलोड करा, warnings तपासा व Online नोंदींशी match करा'
                : 'Upload bank statement CSV, inspect dry-run warnings & match with ledger'}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <input
            ref={fileInputRef}
            type="file"
            accept=".csv,text/csv"
            onChange={handleFileUpload}
            className="hidden"
          />
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-extrabold cursor-pointer"
          >
            <Upload className="w-3.5 h-3.5" />
            <span>{isMarathi ? 'CSV अपलोड' : 'Upload CSV'}</span>
          </button>

          {bankRows.length > 0 && (
            <>
              <button
                type="button"
                onClick={handleReRunAutoMatch}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-violet-50 hover:bg-violet-100 text-violet-800 border border-violet-200 font-extrabold cursor-pointer"
              >
                <Sparkles className="w-3.5 h-3.5" />
                <span>Auto-Match</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setBankRows([]);
                  setDryRunIssues([]);
                }}
                className="p-1.5 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-700 cursor-pointer"
                title="Clear Statement"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            </>
          )}

          <button
            type="button"
            onClick={handleExportExcel}
            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-extrabold cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Excel</span>
          </button>
          <button
            type="button"
            onClick={handlePrint}
            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white font-extrabold cursor-pointer"
          >
            <Printer className="w-3.5 h-3.5" />
            <span>PDF</span>
          </button>
        </div>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5">
        <div className="rounded-2xl bg-slate-50 border border-slate-200 p-3">
          <div className="text-[10px] font-extrabold text-slate-600 uppercase">
            {isMarathi ? 'अ‍ॅप Online Net' : 'Book Online Net'}
          </div>
          <div className="text-base font-black text-slate-900 tabular-nums mt-0.5">
            {fmtAmt(metrics.bookOnlineNet)}
          </div>
        </div>

        <div className="rounded-2xl bg-blue-50 border border-blue-200 p-3">
          <div className="text-[10px] font-extrabold text-blue-800 uppercase">
            {isMarathi ? 'बँक CSV Net' : 'Bank CSV Net'}
          </div>
          <div className="text-base font-black text-slate-900 tabular-nums mt-0.5">
            {fmtAmt(metrics.bankNet)}
          </div>
        </div>

        <div className="rounded-2xl bg-amber-50 border border-amber-200 p-3">
          <div className="text-[10px] font-extrabold text-amber-800 uppercase">
            {isMarathi ? 'फरक (Variance)' : 'Variance'}
          </div>
          <div className="text-base font-black text-slate-900 tabular-nums mt-0.5">
            {fmtAmt(metrics.variance)}
          </div>
        </div>

        <div className="rounded-2xl bg-emerald-50 border border-emerald-200 p-3">
          <div className="text-[10px] font-extrabold text-emerald-800 uppercase">
            {isMarathi ? 'जुळलेल्या / बाकी' : 'Matched / Unmatched'}
          </div>
          <div className="text-base font-black text-slate-900 tabular-nums mt-0.5">
            {fmtNum(metrics.matchedCount)} / {fmtNum(metrics.unmatchedBankCount)}
          </div>
          <div className="text-[10px] text-slate-600">
            {isMarathi
              ? `Ledger मध्ये बाकी: ${fmtNum(metrics.unmatchedLedgerCount)}`
              : `Unmatched in Ledger: ${metrics.unmatchedLedgerCount}`}
          </div>
        </div>
      </div>

      {/* Dry-Run Diagnostics / Warnings Panel */}
      {diagnostics.items.length > 0 && (
        <div className="rounded-2xl bg-amber-50 border border-amber-300 p-3 space-y-1.5">
          <div className="flex items-center gap-1.5 font-extrabold text-amber-900">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>
              {isMarathi
                ? `Dry-Run तपासणी व चेतावणी (${fmtNum(diagnostics.items.length)})`
                : `Dry-Run Warnings & Diagnostics (${diagnostics.items.length})`}
            </span>
          </div>
          <ul className="list-disc pl-5 space-y-0.5 text-[11px] text-amber-900">
            {diagnostics.items.map((item, i) => (
              <li key={`${i}-${item}`}>{item}</li>
            ))}
          </ul>
        </div>
      )}

      {/* Filter bar */}
      {bankRows.length > 0 && (
        <div className="flex items-center justify-between gap-2">
          <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white border border-slate-200 font-bold text-slate-700 cursor-pointer">
            <input
              type="checkbox"
              checked={showOnlyUnmatched}
              onChange={(e) => setShowOnlyUnmatched(e.target.checked)}
              className="rounded border-slate-300"
            />
            <span>{isMarathi ? 'फक्त Unmatched दाखवा' : 'Show Unmatched Only'}</span>
          </label>
        </div>
      )}

      {/* Statement Table / Empty State */}
      {bankRows.length === 0 ? (
        <div className="bg-white rounded-2xl border border-dashed border-slate-300 p-6 text-center space-y-2">
          <div className="font-extrabold text-slate-800">
            {isMarathi
              ? 'बँक पासबुक/स्टेटमेंट CSV अपलोड करा'
              : 'Upload a bank statement CSV to start auto-matching'}
          </div>
          <div className="text-[11px] text-slate-500">
            {isMarathi
              ? `सध्या अ‍ॅपमध्ये ${fmtNum(onlineLedgerRows.length)} Online/Bank नोंदी उपलब्ध आहेत.`
              : `${onlineLedgerRows.length} Online/Bank entries available in ledger for matching.`}
          </div>
        </div>
      ) : (
        <div className="bg-white rounded-2xl border border-slate-200 overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead className="bg-slate-50 text-slate-600 font-extrabold border-b border-slate-200">
              <tr>
                <th className="px-3 py-2.5">{isMarathi ? 'दिनांक' : 'Date'}</th>
                <th className="px-3 py-2.5">{isMarathi ? 'तपशील' : 'Narration'}</th>
                <th className="px-3 py-2.5 text-right">{isMarathi ? 'रक्कम' : 'Amount'}</th>
                <th className="px-3 py-2.5 text-center">{isMarathi ? 'स्थिती' : 'Status'}</th>
                <th className="px-3 py-2.5">{isMarathi ? 'जुळवलेली नोंद' : 'Matched Ledger Entry'}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {visibleRows.map((b) => {
                const matchedTx = b.matchedTxId ? ledgerById.get(String(b.matchedTxId)) : null;
                const nearMissTx =
                  !matchedTx && b.nearMissTxId ? ledgerById.get(String(b.nearMissTxId)) : null;
                const hasIssue = Array.isArray(b.issues) && b.issues.length > 0;

                return (
                  <tr key={b.bankId} className="hover:bg-slate-50/70">
                    <td className="px-3 py-2.5 whitespace-nowrap text-slate-700">
                      {b.date ? formatShortDate(b.date) : '-'}
                    </td>
                    <td className="px-3 py-2.5 max-w-[260px]">
                      <div className="font-bold text-slate-900 truncate">{b.narration || '-'}</div>
                      {b.ref && <div className="text-[10px] text-slate-400">Ref: {b.ref}</div>}
                      {hasIssue && (
                        <div className="text-[10px] text-amber-700 font-semibold">
                          {b.issues[0]}
                        </div>
                      )}
                      {nearMissTx && (
                        <div className="text-[10px] text-sky-700 font-semibold">
                          Near-miss: Flat {nearMissTx.flat_no || '-'} • ₹{Number(nearMissTx.amount) || 0}
                        </div>
                      )}
                    </td>
                    <td
                      className={`px-3 py-2.5 text-right font-black tabular-nums whitespace-nowrap ${
                        b.amount >= 0 ? 'text-emerald-700' : 'text-rose-700'
                      }`}
                    >
                      {fmtAmt(b.amount)}
                    </td>
                    <td className="px-3 py-2.5 text-center whitespace-nowrap">
                      {matchedTx ? (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 text-[10px] font-extrabold">
                          <CheckCircle2 className="w-3 h-3" />
                          Matched
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 text-[10px] font-extrabold">
                          <AlertTriangle className="w-3 h-3" />
                          Unmatched
                        </span>
                      )}
                    </td>
                    <td className="px-3 py-2.5">
                      <div className="flex items-center gap-1.5">
                        {matchedTx ? (
                          <Link2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                        ) : (
                          <Unlink className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                        )}
                        <select
                          value={b.matchedTxId || ''}
                          onChange={(e) => handleManualMatch(b.bankId, e.target.value)}
                          className="w-full max-w-[300px] px-2 py-1 rounded-lg border border-slate-200 bg-white text-[11px] font-semibold text-slate-800 cursor-pointer"
                        >
                          <option value="">
                            {isMarathi ? '-- नोंद निवडा --' : '-- Select Ledger Entry --'}
                          </option>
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
      )}
    </div>
  );
}
