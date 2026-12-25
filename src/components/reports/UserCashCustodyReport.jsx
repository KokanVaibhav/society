// src/components/reports/UserCashCustodyReport.jsx
import React, { useMemo, useState } from 'react';
import { Download, Printer, WalletCards, Search, Eye, X } from 'lucide-react';
import { formatINR, toMarathiDigits } from '../../utils/formatters';
import { exportRowsToExcelCsv, formatReportTimestamp } from '../../utils/reportExportUtils';
import {
  isBankToBankMode,
  isBankToCashMode,
  isCashToBankMode,
  isTransferMode,
} from '../../utils/accountsHelpers';
import { showSuccess, showWarning } from '../../utils/alert';

function escapeHtml(val = '') {
  return String(val ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function isCashMode(mode) {
  const m = String(mode || '').trim().toLowerCase();
  return m === 'cash' || m === 'रोख';
}

function isTransferRow(row) {
  const t = String(row?.type || '').trim().toLowerCase();
  if (t === 'transfer' || t === 'contra') return true;
  if (isTransferMode(row?.mode)) return true;
  const cat = String(row?.category || '').trim().toLowerCase();
  return (
    cat.includes('contra') ||
    cat.includes('cash deposit to bank') ||
    cat.includes('bank withdrawal to cash') ||
    cat.includes('bank to bank') ||
    cat.includes('bank transfer')
  );
}

function getTransferCashDelta(row) {
  const amt = Number(row?.amount) || 0;
  const mode = String(row?.mode || '').trim();
  const modeLower = mode.toLowerCase();
  const hay = `${modeLower} ${row?.category || ''} ${row?.description || ''} ${row?.note || ''}`.toLowerCase();

  if (isBankToBankMode(mode) || hay.includes('bank to bank') || hay.includes('bank_to_bank')) {
    return 0; // Bank -> Bank has 0 cash-in-hand impact
  }

  if (
    isBankToCashMode(mode) ||
    modeLower.includes('bank to cash') ||
    modeLower.includes('bank_to_cash') ||
    modeLower.includes('bank->cash') ||
    hay.includes('withdrawal') ||
    hay.includes('withdraw')
  ) {
    return amt; // Bank -> Cash (increases cash in hand)
  }

  if (
    isCashToBankMode(mode) ||
    modeLower.includes('cash to bank') ||
    modeLower.includes('cash_to_bank') ||
    modeLower.includes('cash->bank') ||
    hay.includes('deposit to bank')
  ) {
    return -amt; // Cash -> Bank (decreases cash in hand)
  }

  return 0;
}

function getTransferBadge(mode) {
  if (isBankToBankMode(mode)) return 'B→B';
  if (isCashToBankMode(mode)) return 'C→B';
  if (isBankToCashMode(mode)) return 'B→C';
  return mode || 'TRANSFER';
}

function normalizeKey(val = '') {
  return String(val || '').trim().toLowerCase();
}

function normalizeInvoice(inv = '') {
  return String(inv || '').trim().toUpperCase();
}

function getColumnYear(row, field) {
  const val = row?.[field];
  if (val === null || val === undefined) return '';
  return String(val).trim();
}

function resolveRawActor(row) {
  const candidate =
    row?.created_by ||
    row?.collected_by ||
    row?.updated_by ||
    row?.actor_name ||
    'Unassigned';
  return String(candidate || 'Unassigned').trim();
}

function buildPrintDocumentHtml({
  title,
  subtitle,
  rows,
  totals,
  includeDetails,
  stamp,
  actorName,
}) {
  const summaryRowsHtml = rows
    .map(
      (r) => `
        <tr>
          <td style="font-weight:700;">${escapeHtml(r.user)}</td>
          <td style="text-align:right;">${escapeHtml(formatINR(r.cashCollected))}</td>
          <td style="text-align:right;">${escapeHtml(formatINR(r.onlineCollected))}</td>
          <td style="text-align:right;">${escapeHtml(formatINR(r.cashExpense))}</td>
          <td style="text-align:right;">${escapeHtml(formatINR(r.onlineExpense))}</td>
          <td style="text-align:right;">${escapeHtml(formatINR(r.cashTransferNet))}</td>
          <td style="text-align:right; font-weight:700;">${escapeHtml(formatINR(r.totalIncome + r.totalExpense))}</td>
          <td style="text-align:right; font-weight:800;">${escapeHtml(formatINR(r.cashInHand))}</td>
          <td style="text-align:center;">${escapeHtml(r.paidCount)}</td>
        </tr>
      `
    )
    .join('');

  const detailsHtml = includeDetails
    ? rows
        .map((r) => {
          const txRows = r.transactions
            .map(
              (tx) => `
                <tr>
                  <td>${escapeHtml(tx.date || '-')}</td>
                  <td style="text-align:center;">${escapeHtml(getColumnYear(tx, 'year') || '-')}</td>
                  <td style="text-align:center;">${escapeHtml(getColumnYear(tx, 'payment_year') || '-')}</td>
                  <td>${escapeHtml(normalizeInvoice(tx.invoice_no) || '-')}</td>
                  <td>${escapeHtml(normalizeInvoice(tx.transaction_ref) || '-')}</td>
                  <td>${escapeHtml(tx.type || '-')}</td>
                  <td>${escapeHtml(tx.category || '-')}${tx.flat_no ? ` (Flat ${escapeHtml(tx.flat_no)})` : ''}</td>
                  <td>${escapeHtml(isTransferRow(tx) ? `${tx.mode || 'Transfer'} (${getTransferBadge(tx.mode)})` : tx.mode || '-')}</td>
                  <td>${escapeHtml(tx.status || '-')}</td>
                  <td style="text-align:right; font-weight:700;">${escapeHtml(formatINR(tx.amount))}</td>
                </tr>
              `
            )
            .join('');

          return `
            <div style="page-break-inside:avoid; margin-top:16px;">
              <h3 style="margin:0 0 6px; font-size:13px; color:#0f172a;">
                ${escapeHtml(r.user)} — Transactions (Cash In Hand: ${escapeHtml(formatINR(r.cashInHand))})
              </h3>
              <table>
                <thead>
                  <tr>
                    <th>Date</th>
                    <th style="text-align:center;">Year</th>
                    <th style="text-align:center;">Pay Yr</th>
                    <th>INV</th>
                    <th>Txn Ref</th>
                    <th>Type</th>
                    <th>Category / Flat</th>
                    <th>Mode</th>
                    <th>Status</th>
                    <th style="text-align:right;">Amount</th>
                  </tr>
                </thead>
                <tbody>
                  ${
                    txRows ||
                    '<tr><td colspan="10" style="text-align:center; color:#64748b;">No transactions</td></tr>'
                  }
                </tbody>
              </table>
            </div>
          `;
        })
        .join('')
    : '';

  return `
    <!doctype html>
    <html lang="mr">
      <head>
        <meta charset="utf-8" />
        <title>${escapeHtml(title)}</title>
        <style>
          @page { size: A4 landscape; margin: 10mm; }
          body { font-family: 'Noto Sans Devanagari', Arial, sans-serif; color:#0f172a; margin:0; }
          h2 { margin:0 0 2px; color:#1e3a8a; font-size:17px; }
          .sub { font-size:10.5px; color:#475569; margin-bottom:10px; }
          .cards { display:grid; grid-template-columns:repeat(5, 1fr); gap:8px; margin-bottom:12px; }
          .card { border:1px solid #cbd5e1; border-radius:8px; padding:7px 9px; background:#f8fafc; }
          .card-lbl { font-size:9px; font-weight:700; color:#475569; text-transform:uppercase; }
          .card-val { font-size:13px; font-weight:900; color:#0f172a; margin-top:2px; }
          table { width:100%; border-collapse:collapse; font-size:9.5px; }
          th, td { border:1px solid #cbd5e1; padding:4px 6px; }
          th { background:#f1f5f9; text-align:left; }
          tfoot td { background:#e2e8f0; font-weight:900; }
          .footer { margin-top:14px; font-size:9px; color:#64748b; display:flex; justify-content:space-between; }
        </style>
      </head>
      <body>
        <h2>${escapeHtml(title)}</h2>
        <div class="sub">${escapeHtml(subtitle)}</div>
        <div class="cards">
          <div class="card"><div class="card-lbl">Cash Collected</div><div class="card-val">${escapeHtml(formatINR(totals.cashCollected))}</div></div>
          <div class="card"><div class="card-lbl">Online Collected</div><div class="card-val">${escapeHtml(formatINR(totals.onlineCollected))}</div></div>
          <div class="card"><div class="card-lbl">Cash Expense</div><div class="card-val">${escapeHtml(formatINR(totals.cashExpense))}</div></div>
          <div class="card"><div class="card-lbl">Online Expense</div><div class="card-val">${escapeHtml(formatINR(totals.onlineExpense))}</div></div>
          <div class="card"><div class="card-lbl">Total Cash in Hand</div><div class="card-val">${escapeHtml(formatINR(totals.cashInHand))}</div></div>
        </div>
        <table>
          <thead>
            <tr>
              <th>User / Member</th>
              <th style="text-align:right;">Cash Col</th>
              <th style="text-align:right;">Online Col</th>
              <th style="text-align:right;">Cash Exp</th>
              <th style="text-align:right;">Online Exp</th>
              <th style="text-align:right;">Transfer Net</th>
              <th style="text-align:right;">Total (Inc+Exp)</th>
              <th style="text-align:right;">Cash in Hand</th>
              <th style="text-align:center;">Paid Tx</th>
            </tr>
          </thead>
          <tbody>${summaryRowsHtml}</tbody>
          <tfoot>
            <tr>
              <td>TOTAL (${escapeHtml(rows.length)})</td>
              <td style="text-align:right;">${escapeHtml(formatINR(totals.cashCollected))}</td>
              <td style="text-align:right;">${escapeHtml(formatINR(totals.onlineCollected))}</td>
              <td style="text-align:right;">${escapeHtml(formatINR(totals.cashExpense))}</td>
              <td style="text-align:right;">${escapeHtml(formatINR(totals.onlineExpense))}</td>
              <td style="text-align:right;">${escapeHtml(formatINR(totals.cashTransferNet))}</td>
              <td style="text-align:right;">${escapeHtml(formatINR(totals.totalIncome + totals.totalExpense))}</td>
              <td style="text-align:right;">${escapeHtml(formatINR(totals.cashInHand))}</td>
              <td style="text-align:center;">${escapeHtml(totals.paidCount)}</td>
            </tr>
          </tfoot>
        </table>
        ${detailsHtml}
        <div class="footer">
          <span>Date &amp; Time: ${escapeHtml(stamp)} • Printed by: ${escapeHtml(actorName)}</span>
          <span>Kokan Vaibhav Digital Society</span>
        </div>
      </body>
    </html>
  `;
}

export default function UserCashCustodyReport({
  records = [],
  yearFilter = 'ALL',
  paymentYearFilter = 'ALL',
  statusFilter = 'ALL',
  isMarathi = false,
  actorName = 'Admin',
  profilesByEmail = {},
  profilesById = {},
}) {
  const [search, setSearch] = useState('');
  const [onlyWithBalance, setOnlyWithBalance] = useState(false);
  const [selectedUserKey, setSelectedUserKey] = useState(null);
  const [modeTab, setModeTab] = useState('ALL');
  const [typeChip, setTypeChip] = useState('ALL');
  const [detailSearch, setDetailSearch] = useState('');
  const [includeDetailsInPdf, setIncludeDetailsInPdf] = useState(true);

  const fmtAmt = (v) => formatINR(v, { marathiDigits: isMarathi });
  const fmtNum = (v) => (isMarathi ? toMarathiDigits(v) : String(v ?? ''));

  const resolveDisplayName = (row) => {
    const emailKey = normalizeKey(row?.created_by || row?.collected_by || row?.updated_by);
    if (emailKey && profilesByEmail[emailKey]) return profilesByEmail[emailKey];
    if (row?.created_by_id && profilesById[String(row.created_by_id)]) {
      return profilesById[String(row.created_by_id)];
    }
    return resolveRawActor(row);
  };

  const custodyRows = useMemo(() => {
    const map = new Map();

    (Array.isArray(records) ? records : []).forEach((r) => {
      if (r?.status === 'Deleted') return;

      const rowYear = getColumnYear(r, 'year');
      const rowPayYear = getColumnYear(r, 'payment_year');

      if (yearFilter !== 'ALL' && rowYear !== String(yearFilter).trim()) return;
      if (paymentYearFilter !== 'ALL' && rowPayYear !== String(paymentYearFilter).trim()) return;
      if (statusFilter !== 'ALL' && r?.status !== statusFilter) return;

      const userLabel = resolveDisplayName(r);
      const userKey = normalizeKey(r?.created_by_id || r?.created_by || userLabel);

      if (!map.has(userKey)) {
        map.set(userKey, {
          userKey,
          user: userLabel,
          cashCollected: 0,
          onlineCollected: 0,
          cashExpense: 0,
          onlineExpense: 0,
          cashTransferNet: 0,
          transferCount: 0,
          pendingCount: 0,
          requestedCount: 0,
          paidCount: 0,
          transactions: [],
        });
      }

      const row = map.get(userKey);
      const amt = Number(r?.amount) || 0;
      const isCash = isCashMode(r?.mode);
      const isTransfer = isTransferRow(r);

      row.transactions.push(r);

      if (r?.status === 'Pending') {
        row.pendingCount += 1;
        return;
      }
      if (r?.status === 'Requested') {
        row.requestedCount += 1;
        return;
      }

      row.paidCount += 1;

      if (isTransfer) {
        row.transferCount += 1;
        row.cashTransferNet += getTransferCashDelta(r);
        return;
      }

      if (r?.type === 'Income') {
        if (isCash) row.cashCollected += amt;
        else row.onlineCollected += amt;
      } else if (r?.type === 'Expense') {
        if (isCash) row.cashExpense += amt;
        else row.onlineExpense += amt;
      }
    });

    const q = search.trim().toLowerCase();

    return Array.from(map.values())
      .map((r) => {
        const totalIncome = r.cashCollected + r.onlineCollected;
        const totalExpense = r.cashExpense + r.onlineExpense;
        return {
          ...r,
          transactions: r.transactions.sort((a, b) => {
            const dCmp = String(b?.date || '').localeCompare(String(a?.date || ''));
            if (dCmp !== 0) return dCmp;
            return String(b?.id || '').localeCompare(String(a?.id || ''));
          }),
          totalIncome,
          totalExpense,
          grossTotal: totalIncome + totalExpense,
          cashInHand: r.cashCollected - r.cashExpense + r.cashTransferNet,
          totalSelfExpense: totalExpense,
        };
      })
      .filter((r) => {
        if (q && !r.user.toLowerCase().includes(q)) return false;
        if (onlyWithBalance && r.cashInHand === 0) return false;
        return true;
      })
      .sort((a, b) => Math.abs(b.cashInHand) - Math.abs(a.cashInHand));
  }, [records, yearFilter, paymentYearFilter, statusFilter, search, onlyWithBalance, profilesByEmail, profilesById]);

  const selectedUserRow = useMemo(
    () => custodyRows.find((r) => r.userKey === selectedUserKey) || null,
    [custodyRows, selectedUserKey]
  );

  const filteredModalTransactions = useMemo(() => {
    if (!selectedUserRow) return [];
    const q = detailSearch.trim().toLowerCase();

    return selectedUserRow.transactions.filter((tx) => {
      const txIsTransfer = isTransferRow(tx);

      if (typeChip !== 'ALL') {
        if (typeChip === 'Transfer' && !txIsTransfer) return false;
        if (typeChip !== 'Transfer' && (txIsTransfer || tx?.type !== typeChip)) return false;
      }

      if (modeTab === 'CASH' && !isCashMode(tx?.mode)) return false;
      if (modeTab === 'ONLINE' && (isCashMode(tx?.mode) || txIsTransfer)) return false;

      if (!q) return true;

      return (
        String(tx?.invoice_no || '').toLowerCase().includes(q) ||
        String(tx?.transaction_ref || '').toLowerCase().includes(q) ||
        String(tx?.category || '').toLowerCase().includes(q) ||
        String(tx?.flat_no || '').toLowerCase().includes(q) ||
        String(tx?.mode || '').toLowerCase().includes(q) ||
        String(tx?.status || '').toLowerCase().includes(q) ||
        String(tx?.date || '').toLowerCase().includes(q)
      );
    });
  }, [selectedUserRow, modeTab, typeChip, detailSearch]);

  const totals = useMemo(() => {
    return custodyRows.reduce(
      (acc, r) => ({
        cashCollected: acc.cashCollected + r.cashCollected,
        onlineCollected: acc.onlineCollected + r.onlineCollected,
        cashExpense: acc.cashExpense + r.cashExpense,
        onlineExpense: acc.onlineExpense + r.onlineExpense,
        cashTransferNet: acc.cashTransferNet + r.cashTransferNet,
        totalIncome: acc.totalIncome + r.totalIncome,
        totalExpense: acc.totalExpense + r.totalExpense,
        grossTotal: acc.grossTotal + r.grossTotal,
        cashInHand: acc.cashInHand + r.cashInHand,
        paidCount: acc.paidCount + r.paidCount,
      }),
      {
        cashCollected: 0,
        onlineCollected: 0,
        cashExpense: 0,
        onlineExpense: 0,
        cashTransferNet: 0,
        totalIncome: 0,
        totalExpense: 0,
        grossTotal: 0,
        cashInHand: 0,
        paidCount: 0,
      }
    );
  }, [custodyRows]);

  const handleExportExcel = () => {
    if (custodyRows.length === 0) {
      showWarning(isMarathi ? 'एक्सपोर्टसाठी डेटा नाही' : 'No rows to export');
      return;
    }
    const exportData = custodyRows.map((r) => ({
      User: r.user,
      Cash_Collected: r.cashCollected,
      Online_Collected: r.onlineCollected,
      Total_Income: r.totalIncome,
      Cash_Expense: r.cashExpense,
      Online_Expense: r.onlineExpense,
      Total_Expense: r.totalExpense,
      Transfer_Cash_Delta: r.cashTransferNet,
      Total_Income_Plus_Expense: r.grossTotal,
      Cash_In_Hand: r.cashInHand,
      Paid_Entries: r.paidCount,
      Transfer_Entries: r.transferCount,
      Requested_Entries: r.requestedCount,
      Pending_Entries: r.pendingCount,
    }));
    const ok = exportRowsToExcelCsv(exportData, 'user-cash-custody-report');
    if (ok) showSuccess(isMarathi ? 'Excel/CSV डाउनलोड झाले' : 'Excel/CSV Exported');
  };

  const handleExportModalExcel = () => {
    if (!selectedUserRow || filteredModalTransactions.length === 0) {
      showWarning(isMarathi ? 'एक्सपोर्टसाठी नोंदी नाहीत' : 'No transactions to export');
      return;
    }
    const rows = filteredModalTransactions.map((tx) => ({
      User: selectedUserRow.user,
      Date: tx.date || '',
      Year: getColumnYear(tx, 'year'),
      Payment_Year: getColumnYear(tx, 'payment_year'),
      Invoice_No: normalizeInvoice(tx.invoice_no),
      Transaction_Ref: normalizeInvoice(tx.transaction_ref),
      Type: tx.type || '',
      Category: tx.category || '',
      Flat_No: tx.flat_no || '',
      Mode: tx.mode || '',
      Status: tx.status || '',
      Amount: Number(tx.amount) || 0,
      Description: tx.description || '',
    }));
    const safeName = String(selectedUserRow.user || 'user')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-');
    const ok = exportRowsToExcelCsv(rows, `custody-${safeName}-transactions`);
    if (ok) showSuccess(isMarathi ? 'Excel/CSV डाउनलोड झाले' : 'Excel/CSV Exported');
  };

  const openPrintWindow = (rowsToPrint, includeDetails, customTitle) => {
    const win = window.open('', '_blank', 'width=1080,height=740');
    if (!win) return;
    const stamp = formatReportTimestamp();
    const localTotals = rowsToPrint.reduce(
      (acc, r) => ({
        cashCollected: acc.cashCollected + r.cashCollected,
        onlineCollected: acc.onlineCollected + r.onlineCollected,
        cashExpense: acc.cashExpense + r.cashExpense,
        onlineExpense: acc.onlineExpense + r.onlineExpense,
        cashTransferNet: acc.cashTransferNet + r.cashTransferNet,
        totalIncome: acc.totalIncome + r.totalIncome,
        totalExpense: acc.totalExpense + r.totalExpense,
        cashInHand: acc.cashInHand + r.cashInHand,
        paidCount: acc.paidCount + r.paidCount,
      }),
      {
        cashCollected: 0,
        onlineCollected: 0,
        cashExpense: 0,
        onlineExpense: 0,
        cashTransferNet: 0,
        totalIncome: 0,
        totalExpense: 0,
        cashInHand: 0,
        paidCount: 0,
      }
    );

    const html = buildPrintDocumentHtml({
      title: customTitle || 'कोकण वैभव चाळ कमिटी — User Cash Custody & Expense',
      subtitle: `Year: ${yearFilter} • Pay Yr: ${paymentYearFilter} • Status: ${statusFilter}`,
      rows: rowsToPrint,
      totals: localTotals,
      includeDetails,
      stamp,
      actorName,
    });
    win.document.write(html);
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
          <div className="w-8 h-8 rounded-xl bg-amber-50 text-amber-700 flex items-center justify-center">
            <WalletCards className="w-4 h-4" />
          </div>
          <div>
            <h2 className="text-sm font-extrabold text-slate-900">
              {isMarathi ? 'यूजरनिहाय Cash Custody व खर्च' : 'User-wise Cash Custody & Expense'}
            </h2>
            <p className="text-[11px] text-slate-500">
              {isMarathi
                ? 'All Users एकत्रित Tally व वैयक्तिक Cash in Hand'
                : 'Click any user row to view Income, Expense & Transfer transactions'}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <label className="inline-flex items-center gap-1.5 text-[11px] font-bold text-slate-700 cursor-pointer">
            <input
              type="checkbox"
              checked={includeDetailsInPdf}
              onChange={(e) => setIncludeDetailsInPdf(e.target.checked)}
              className="rounded border-slate-300"
            />
            <span>{isMarathi ? 'PDF मध्ये Tx तपशील' : 'Include Tx in PDF'}</span>
          </label>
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
            onClick={() => openPrintWindow(custodyRows, includeDetailsInPdf)}
            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white font-extrabold cursor-pointer"
          >
            <Printer className="w-3.5 h-3.5" />
            <span>PDF</span>
          </button>
        </div>
      </div>

      {/* Filters */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="relative flex-1 min-w-[200px]">
          <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-2.5" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={isMarathi ? 'सभासद / यूजर नाव शोधा...' : 'Search user / member...'}
            className="w-full pl-8 pr-3 py-1.5 rounded-xl border border-slate-200 bg-white"
          />
        </div>

        <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white border border-slate-200 font-bold text-slate-700 cursor-pointer">
          <input
            type="checkbox"
            checked={onlyWithBalance}
            onChange={(e) => setOnlyWithBalance(e.target.checked)}
            className="rounded border-slate-300"
          />
          <span>{isMarathi ? 'फक्त शिल्लक Cash असलेले' : 'Non-zero Cash in Hand'}</span>
        </label>
      </div>

      {/* KPI Strip (All Users Tally) */}
      <div className="grid grid-cols-2 lg:grid-cols-6 gap-2.5">
        <div className="rounded-2xl bg-emerald-50 border border-emerald-200 p-3">
          <div className="text-[10px] font-extrabold text-emerald-800 uppercase">
            {isMarathi ? 'Cash जमा' : 'Cash Collected'}
          </div>
          <div className="text-base font-black text-slate-900 tabular-nums mt-0.5">
            {fmtAmt(totals.cashCollected)}
          </div>
        </div>

        <div className="rounded-2xl bg-sky-50 border border-sky-200 p-3">
          <div className="text-[10px] font-extrabold text-sky-800 uppercase">
            {isMarathi ? 'Online जमा' : 'Online Collected'}
          </div>
          <div className="text-base font-black text-slate-900 tabular-nums mt-0.5">
            {fmtAmt(totals.onlineCollected)}
          </div>
        </div>

        <div className="rounded-2xl bg-rose-50 border border-rose-200 p-3">
          <div className="text-[10px] font-extrabold text-rose-800 uppercase">
            {isMarathi ? 'Cash खर्च' : 'Cash Expense'}
          </div>
          <div className="text-base font-black text-slate-900 tabular-nums mt-0.5">
            {fmtAmt(totals.cashExpense)}
          </div>
        </div>

        <div className="rounded-2xl bg-slate-50 border border-slate-200 p-3">
          <div className="text-[10px] font-extrabold text-slate-700 uppercase">
            {isMarathi ? 'Online खर्च' : 'Online Expense'}
          </div>
          <div className="text-base font-black text-slate-900 tabular-nums mt-0.5">
            {fmtAmt(totals.onlineExpense)}
          </div>
        </div>

        <div className="rounded-2xl bg-indigo-50 border border-indigo-200 p-3">
          <div className="text-[10px] font-extrabold text-indigo-800 uppercase">
            {isMarathi ? 'एकूण (जमा+खर्च)' : 'Total (Inc+Exp)'}
          </div>
          <div className="text-base font-black text-slate-900 tabular-nums mt-0.5">
            {fmtAmt(totals.grossTotal)}
          </div>
        </div>

        <div className="rounded-2xl bg-amber-50 border border-amber-200 p-3">
          <div className="text-[10px] font-extrabold text-amber-800 uppercase">
            {isMarathi ? 'हातात शिल्लक Cash' : 'Total Cash in Hand'}
          </div>
          <div className="text-base font-black text-slate-900 tabular-nums mt-0.5">
            {fmtAmt(totals.cashInHand)}
          </div>
        </div>
      </div>

      {/* Desktop Table */}
      <div className="hidden md:block bg-white rounded-2xl border border-slate-200 overflow-x-auto">
        <table className="w-full text-left border-collapse">
          <thead className="bg-slate-50 text-slate-600 font-extrabold border-b border-slate-200">
            <tr>
              <th className="px-3 py-2.5">{isMarathi ? 'यूजर / सभासद' : 'User / Member'}</th>
              <th className="px-3 py-2.5 text-right">Cash Col</th>
              <th className="px-3 py-2.5 text-right">Online Col</th>
              <th className="px-3 py-2.5 text-right">Cash Exp</th>
              <th className="px-3 py-2.5 text-right">Online Exp</th>
              <th className="px-3 py-2.5 text-right">Transfer</th>
              <th className="px-3 py-2.5 text-right">Total</th>
              <th className="px-3 py-2.5 text-right">Cash in Hand</th>
              <th className="px-3 py-2.5 text-center">Pending / Req</th>
              <th className="px-3 py-2.5 text-center">Tx</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {custodyRows.length === 0 ? (
              <tr>
                <td colSpan={10} className="p-6 text-center text-slate-400">
                  {isMarathi ? 'कोणताही यूजर डेटा नाही.' : 'No custody records found.'}
                </td>
              </tr>
            ) : (
              custodyRows.map((r) => (
                <tr
                  key={r.userKey}
                  onClick={() => {
                    setSelectedUserKey(r.userKey);
                    setModeTab('ALL');
                    setTypeChip('ALL');
                    setDetailSearch('');
                  }}
                  className="hover:bg-indigo-50/50 cursor-pointer transition"
                >
                  <td className="px-3 py-2.5 font-extrabold text-slate-900">{r.user}</td>
                  <td className="px-3 py-2.5 text-right text-emerald-700 font-bold tabular-nums">
                    {fmtAmt(r.cashCollected)}
                  </td>
                  <td className="px-3 py-2.5 text-right text-sky-700 font-semibold tabular-nums">
                    {fmtAmt(r.onlineCollected)}
                  </td>
                  <td className="px-3 py-2.5 text-right text-rose-700 font-bold tabular-nums">
                    {fmtAmt(r.cashExpense)}
                  </td>
                  <td className="px-3 py-2.5 text-right text-slate-700 font-semibold tabular-nums">
                    {fmtAmt(r.onlineExpense)}
                  </td>
                  <td className="px-3 py-2.5 text-right text-sky-700 font-semibold tabular-nums">
                    {fmtAmt(r.cashTransferNet)}
                  </td>
                  <td className="px-3 py-2.5 text-right text-indigo-700 font-extrabold tabular-nums">
                    {fmtAmt(r.grossTotal)}
                  </td>
                  <td
                    className={`px-3 py-2.5 text-right font-black tabular-nums ${
                      r.cashInHand >= 0 ? 'text-amber-700' : 'text-rose-700'
                    }`}
                  >
                    {fmtAmt(r.cashInHand)}
                  </td>
                  <td className="px-3 py-2.5 text-center text-slate-500 tabular-nums">
                    {fmtNum(r.pendingCount)} / {fmtNum(r.requestedCount)}
                  </td>
                  <td className="px-3 py-2.5 text-center">
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-indigo-50 text-indigo-700 font-bold">
                      <Eye className="w-3 h-3" />
                      {fmtNum(r.transactions.length)}
                    </span>
                  </td>
                </tr>
              ))
            )}
          </tbody>
          {custodyRows.length > 0 && (
            <tfoot className="bg-slate-100 border-t-2 border-slate-300 font-black text-slate-900 tabular-nums">
              <tr>
                <td className="px-3 py-2.5">
                  {isMarathi ? `एकूण (${fmtNum(custodyRows.length)})` : `TOTAL (${custodyRows.length})`}
                </td>
                <td className="px-3 py-2.5 text-right text-emerald-800">{fmtAmt(totals.cashCollected)}</td>
                <td className="px-3 py-2.5 text-right text-sky-800">{fmtAmt(totals.onlineCollected)}</td>
                <td className="px-3 py-2.5 text-right text-rose-800">{fmtAmt(totals.cashExpense)}</td>
                <td className="px-3 py-2.5 text-right text-slate-800">{fmtAmt(totals.onlineExpense)}</td>
                <td className="px-3 py-2.5 text-right text-sky-800">{fmtAmt(totals.cashTransferNet)}</td>
                <td className="px-3 py-2.5 text-right text-indigo-900">{fmtAmt(totals.grossTotal)}</td>
                <td className="px-3 py-2.5 text-right text-amber-900">{fmtAmt(totals.cashInHand)}</td>
                <td className="px-3 py-2.5 text-center">-</td>
                <td className="px-3 py-2.5 text-center">{fmtNum(totals.paidCount)}</td>
              </tr>
            </tfoot>
          )}
        </table>
      </div>

      {/* Mobile Cards */}
      <div className="md:hidden space-y-2">
        {custodyRows.map((r) => (
          <button
            key={r.userKey}
            type="button"
            onClick={() => {
              setSelectedUserKey(r.userKey);
              setModeTab('ALL');
              setTypeChip('ALL');
              setDetailSearch('');
            }}
            className="w-full text-left bg-white rounded-2xl border border-slate-200 p-3 space-y-1.5 cursor-pointer"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="font-extrabold text-slate-900">{r.user}</span>
              <span
                className={`font-black tabular-nums ${
                  r.cashInHand >= 0 ? 'text-amber-700' : 'text-rose-700'
                }`}
              >
                In Hand: {fmtAmt(r.cashInHand)}
              </span>
            </div>
            <div className="grid grid-cols-2 gap-1 text-[11px] text-slate-700 tabular-nums">
              <div>Cash Col: <strong>{fmtAmt(r.cashCollected)}</strong></div>
              <div>Online Col: <strong>{fmtAmt(r.onlineCollected)}</strong></div>
              <div>Cash Exp: <strong>{fmtAmt(r.cashExpense)}</strong></div>
              <div>Total: <strong>{fmtAmt(r.grossTotal)}</strong></div>
            </div>
          </button>
        ))}
      </div>

      {/* User Transaction Details Modal */}
      {selectedUserRow && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 flex items-center justify-center p-3">
          <div className="w-full max-w-4xl max-h-[85vh] rounded-3xl bg-white border border-slate-200 shadow-2xl flex flex-col overflow-hidden">
            <div className="px-4 py-3 bg-slate-900 text-white flex items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-extrabold">{selectedUserRow.user}</h3>
                <p className="text-[11px] text-slate-300">
                  Cash in Hand: {fmtAmt(selectedUserRow.cashInHand)} • Total:{' '}
                  {fmtAmt(selectedUserRow.grossTotal)} • Paid Tx:{' '}
                  {fmtNum(selectedUserRow.paidCount)}
                </p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleExportModalExcel}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Excel</span>
                </button>
                <button
                  type="button"
                  onClick={() =>
                    openPrintWindow(
                      [selectedUserRow],
                      true,
                      `${selectedUserRow.user} — Custody Statement`
                    )
                  }
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-xl bg-white/15 hover:bg-white/25 text-white font-bold cursor-pointer"
                >
                  <Printer className="w-3.5 h-3.5" />
                  <span>PDF</span>
                </button>
                <button
                  type="button"
                  onClick={() => setSelectedUserKey(null)}
                  className="p-1 rounded-full bg-white/15 hover:bg-white/25 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div className="px-4 py-2 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-1.5">
                {[
                  { key: 'ALL', label: isMarathi ? 'सर्व' : 'All' },
                  { key: 'CASH', label: 'Cash' },
                  { key: 'ONLINE', label: 'Online' },
                ].map((m) => (
                  <button
                    key={m.key}
                    type="button"
                    onClick={() => setModeTab(m.key)}
                    className={`px-2.5 py-1 rounded-xl font-extrabold cursor-pointer ${
                      modeTab === m.key
                        ? 'bg-indigo-600 text-white'
                        : 'bg-white border border-slate-200 text-slate-700'
                    }`}
                  >
                    {m.label}
                  </button>
                ))}

                <span className="text-slate-300">|</span>

                {[
                  { key: 'ALL', label: isMarathi ? 'सर्व प्रकार' : 'All Types' },
                  { key: 'Income', label: isMarathi ? 'जमा (Income)' : 'Income' },
                  { key: 'Expense', label: isMarathi ? 'खर्च (Expense)' : 'Expense' },
                  { key: 'Transfer', label: 'Transfer' },
                ].map((tc) => (
                  <button
                    key={tc.key}
                    type="button"
                    onClick={() => setTypeChip(tc.key)}
                    className={`px-2.5 py-1 rounded-xl font-bold cursor-pointer ${
                      typeChip === tc.key
                        ? tc.key === 'Income'
                          ? 'bg-emerald-600 text-white'
                          : tc.key === 'Expense'
                          ? 'bg-rose-600 text-white'
                          : tc.key === 'Transfer'
                          ? 'bg-sky-600 text-white'
                          : 'bg-slate-800 text-white'
                        : 'bg-white border border-slate-200 text-slate-700'
                    }`}
                  >
                    {tc.label}
                  </button>
                ))}
              </div>

              <div className="relative min-w-[200px]">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-2" />
                <input
                  type="text"
                  value={detailSearch}
                  onChange={(e) => setDetailSearch(e.target.value)}
                  placeholder={
                    isMarathi ? 'INV, Ref, Flat किंवा कॅटेगरी...' : 'Search INV, Ref, flat, category...'
                  }
                  className="w-full pl-8 pr-2.5 py-1 rounded-xl border border-slate-200 bg-white text-[11px]"
                />
              </div>
            </div>

            <div className="overflow-y-auto p-3">
              <table className="w-full text-left border-collapse text-[11px]">
                <thead className="bg-slate-50 text-slate-600 font-extrabold border-b border-slate-200">
                  <tr>
                    <th className="py-2 px-2">Date</th>
                    <th className="py-2 px-2 text-center">Yr / Pay</th>
                    <th className="py-2 px-2">INV / Ref</th>
                    <th className="py-2 px-2">Type</th>
                    <th className="py-2 px-2">Category / Flat</th>
                    <th className="py-2 px-2">Mode</th>
                    <th className="py-2 px-2">Status</th>
                    <th className="py-2 px-2 text-right">Amount</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredModalTransactions.length === 0 ? (
                    <tr>
                      <td colSpan={8} className="p-4 text-center text-slate-400">
                        {isMarathi ? 'या फिल्टरमध्ये नोंदी नाहीत.' : 'No transactions in this filter.'}
                      </td>
                    </tr>
                  ) : (
                    filteredModalTransactions.map((tx) => {
                      const txIsTransfer = isTransferRow(tx);
                      const isIncome = tx?.type === 'Income';
                      const refStr = normalizeInvoice(tx?.transaction_ref);
                      const invStr = normalizeInvoice(tx?.invoice_no);
                      const yrStr = getColumnYear(tx, 'year');
                      const payStr = getColumnYear(tx, 'payment_year');

                      return (
                        <tr key={tx.id || `${tx.date}-${tx.invoice_no}-${tx.amount}`}>
                          <td className="py-1.5 px-2 whitespace-nowrap">{tx.date || '-'}</td>
                          <td className="py-1.5 px-2 whitespace-nowrap text-center text-slate-600 tabular-nums">
                            {yrStr || '-'} / {payStr || '-'}
                          </td>
                          <td className="py-1.5 px-2 whitespace-nowrap font-mono font-bold text-slate-700">
                            {invStr || '-'}
                            {refStr ? ` • ${refStr}` : ''}
                          </td>
                          <td className="py-1.5 px-2 font-bold">
                            <span
                              className={`px-1.5 py-0.5 rounded text-[10px] ${
                                txIsTransfer
                                  ? 'bg-sky-50 text-sky-700'
                                  : isIncome
                                  ? 'bg-emerald-50 text-emerald-700'
                                  : 'bg-rose-50 text-rose-700'
                              }`}
                            >
                              {tx.type || '-'}
                            </span>
                          </td>
                          <td className="py-1.5 px-2">
                            {tx.category || '-'}
                            {tx.flat_no ? ` • Flat ${fmtNum(tx.flat_no)}` : ''}
                          </td>
                          <td className="py-1.5 px-2">
                            {tx.mode || '-'}
                            {txIsTransfer ? ` (${getTransferBadge(tx.mode)})` : ''}
                          </td>
                          <td className="py-1.5 px-2">{tx.status || '-'}</td>
                          <td
                            className={`py-1.5 px-2 text-right font-extrabold tabular-nums ${
                              txIsTransfer
                                ? 'text-sky-700'
                                : isIncome
                                ? 'text-emerald-700'
                                : 'text-rose-700'
                            }`}
                          >
                            {txIsTransfer ? '⇄' : isIncome ? '+' : '-'} {fmtAmt(tx.amount)}
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
