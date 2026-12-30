// src/utils/reports/yearSummaryPrintHtml.js
import { formatINR } from '../formatters';
import {
  escapeHtml,
  getStrictColumnYear,
  normalizeCode,
} from './yearSummaryHelpers';

export function buildYearSummaryPrintHtml({
  title,
  subtitle,
  rows = [],
  totals = {},
  stamp = '',
  actorName = 'Admin',
}) {
  const bodyRows = rows
    .map(
      (r) => `
        <tr>
          <td>${escapeHtml(r.year)}</td>
          <td style="text-align:center;">${escapeHtml(r.txCount)}</td>
          <td style="text-align:right;">${escapeHtml(formatINR(r.incomeCash))}</td>
          <td style="text-align:right;">${escapeHtml(formatINR(r.incomeOnline))}</td>
          <td style="text-align:right;">${escapeHtml(formatINR(r.expenseCash))}</td>
          <td style="text-align:right;">${escapeHtml(formatINR(r.expenseOnline))}</td>
          <td style="text-align:right;">${escapeHtml(formatINR(r.transferTotal))}</td>
          <td style="text-align:right; font-weight:700;">${escapeHtml(formatINR(r.netBalance))}</td>
          <td style="text-align:right;">${escapeHtml(formatINR(r.pendingTotal))}</td>
        </tr>
      `
    )
    .join('');

  return `
    <!doctype html>
    <html lang="mr">
      <head>
        <meta charset="utf-8" />
        <title>${escapeHtml(title)}</title>
        <style>
          @page { size: A4 landscape; margin: 10mm; }
          body { font-family: 'Noto Sans Devanagari', Arial, sans-serif; color:#0f172a; margin:0; }
          h2 { margin:0 0 2px; color:#1e3a8a; font-size:18px; }
          .sub { font-size:11px; color:#475569; margin-bottom:10px; }
          .cards { display:grid; grid-template-columns:repeat(4, 1fr); gap:8px; margin-bottom:12px; }
          .card { border:1px solid #cbd5e1; border-radius:8px; padding:7px 9px; background:#f8fafc; }
          .card-lbl { font-size:9px; font-weight:700; color:#475569; text-transform:uppercase; }
          .card-val { font-size:13px; font-weight:900; color:#0f172a; margin-top:2px; }
          .card-sub { font-size:9px; color:#64748b; margin-top:2px; }
          table { width:100%; border-collapse:collapse; font-size:11px; }
          th, td { border:1px solid #cbd5e1; padding:6px; }
          th { background:#f1f5f9; text-align:left; }
          tr { break-inside:avoid; page-break-inside:avoid; }
          .footer { margin-top:14px; font-size:9px; color:#64748b; display:flex; justify-content:space-between; }
        </style>
      </head>
      <body>
        <h2>${escapeHtml(title)}</h2>
        <div class="sub">${escapeHtml(subtitle)}</div>
        <div class="cards">
          <div class="card">
            <div class="card-lbl">Total Income</div>
            <div class="card-val">${escapeHtml(formatINR(totals.incomeTotal || 0))}</div>
            <div class="card-sub">Cash: ${escapeHtml(formatINR(totals.incomeCash || 0))} • Online: ${escapeHtml(formatINR(totals.incomeOnline || 0))}</div>
          </div>
          <div class="card">
            <div class="card-lbl">Total Expense</div>
            <div class="card-val">${escapeHtml(formatINR(totals.expenseTotal || 0))}</div>
            <div class="card-sub">Cash: ${escapeHtml(formatINR(totals.expenseCash || 0))} • Online: ${escapeHtml(formatINR(totals.expenseOnline || 0))}</div>
          </div>
          <div class="card">
            <div class="card-lbl">Net Balance</div>
            <div class="card-val">${escapeHtml(formatINR(totals.netBalance || 0))}</div>
            <div class="card-sub">Income minus Expense</div>
          </div>
          <div class="card">
            <div class="card-lbl">Pending Dues</div>
            <div class="card-val">${escapeHtml(formatINR(totals.pendingTotal || 0))}</div>
            <div class="card-sub">Unpaid / awaiting</div>
          </div>
        </div>
        <table>
          <thead>
            <tr>
              <th>Year</th>
              <th style="text-align:center;">Tx</th>
              <th style="text-align:right;">Income Cash</th>
              <th style="text-align:right;">Income Online</th>
              <th style="text-align:right;">Expense Cash</th>
              <th style="text-align:right;">Expense Online</th>
              <th style="text-align:right;">Transfer</th>
              <th style="text-align:right;">Net Balance</th>
              <th style="text-align:right;">Pending</th>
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
  `;
}

export function buildYearTransactionsPrintHtml({
  yearRow,
  transactions = [],
  paymentYearFilter = 'ALL',
  modeTab = 'ALL',
  typeChip = 'ALL',
  stamp = '',
  actorName = 'Admin',
}) {
  const txRowsHtml = (transactions || [])
    .map(
      (tx) => `
        <tr>
          <td>${escapeHtml(tx.date || '-')}</td>
          <td style="text-align:center;">${escapeHtml(getStrictColumnYear(tx, 'year') || '-')}</td>
          <td style="text-align:center;">${escapeHtml(getStrictColumnYear(tx, 'payment_year') || '-')}</td>
          <td>${escapeHtml(normalizeCode(tx.invoice_no) || '-')}</td>
          <td>${escapeHtml(normalizeCode(tx.transaction_ref) || '-')}</td>
          <td>${escapeHtml(tx.type || '-')}</td>
          <td>${escapeHtml(tx.category || '-')}${tx.flat_no ? ` (Flat ${escapeHtml(tx.flat_no)})` : ''}</td>
          <td>${escapeHtml(tx.mode || '-')}</td>
          <td>${escapeHtml(tx.status || '-')}</td>
          <td style="text-align:right; font-weight:700;">${escapeHtml(formatINR(tx.amount))}</td>
        </tr>
      `
    )
    .join('');

  return `
    <!doctype html>
    <html lang="mr">
      <head>
        <meta charset="utf-8" />
        <title>Year ${escapeHtml(yearRow?.year || '')} Transactions</title>
        <style>
          @page { size: A4 portrait; margin: 12mm; }
          body { font-family: 'Noto Sans Devanagari', Arial, sans-serif; color:#0f172a; margin:0; }
          h2 { margin:0 0 4px; color:#1e3a8a; font-size:17px; }
          .sub { font-size:11px; color:#475569; margin-bottom:10px; }
          table { width:100%; border-collapse:collapse; font-size:10px; }
          th, td { border:1px solid #cbd5e1; padding:5px 6px; }
          th { background:#f1f5f9; text-align:left; }
        </style>
      </head>
      <body>
        <h2>Year ${escapeHtml(yearRow?.year || '')} — Transactions Statement</h2>
        <div class="sub">Pay Yr: ${escapeHtml(paymentYearFilter)} • Filter: ${escapeHtml(modeTab)} / ${escapeHtml(typeChip)} • Printed by: ${escapeHtml(actorName)} (${escapeHtml(stamp)})</div>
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
          <tbody>${txRowsHtml}</tbody>
        </table>
      </body>
    </html>
  `;
}
