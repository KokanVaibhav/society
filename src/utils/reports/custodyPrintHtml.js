// src/utils/reports/custodyPrintHtml.js
import { formatINR } from '../formatters';
import {
  CUSTODY_EVENT_BUCKETS,
  escapeHtml,
  getColumnYear,
  getTransferBadge,
  isTransferRow,
  normalizeInvoice,
} from './custodyHelpers';

export function buildCustodyPrintHtml({
  title,
  subtitle,
  rows = [],
  totals = {},
  cashBacklog = 0,
  includeDetails = true,
  stamp = '',
  actorName = 'Admin',
}) {
  const summaryRowsHtml = rows
    .map(
      (r) => `
        <tr>
          <td style="font-weight:700;">${escapeHtml(r.user)}</td>
          <td style="text-align:right;">${escapeHtml(formatINR(r.openingCash))}</td>
          <td style="text-align:right;">${escapeHtml(formatINR(r.cashCollected))}</td>
          <td style="text-align:right;">${escapeHtml(formatINR(r.cashExpense))}</td>
          <td style="text-align:right;">${escapeHtml(formatINR(r.cashTransferNet))}</td>
          <td style="text-align:right; font-weight:800;">${escapeHtml(formatINR(r.cashInHand))}</td>
          <td style="text-align:right;">${escapeHtml(formatINR(r.onlineCollected))}</td>
          <td style="text-align:right;">${escapeHtml(formatINR(r.onlineExpense))}</td>
          <td style="text-align:center;">${escapeHtml(r.paidCount)}</td>
        </tr>
      `
    )
    .join('');

  const detailsHtml = includeDetails
    ? rows
        .map((r) => {
          const eventChipsHtml = CUSTODY_EVENT_BUCKETS.map((b) => {
            const eb = r.eventBuckets?.[b.key] || { cashIn: 0, cashOut: 0, net: 0 };
            return `<span class="ev-pill">${escapeHtml(b.mr)}: In ${escapeHtml(formatINR(eb.cashIn))} / Out ${escapeHtml(formatINR(eb.cashOut))} / Net ${escapeHtml(formatINR(eb.net))}</span>`;
          }).join(' ');

          const txRows = (r.transactions || [])
            .map(
              (tx) => `
                <tr>
                  <td>${escapeHtml(tx.date || '-')}</td>
                  <td style="text-align:center;">${escapeHtml(getColumnYear(tx, 'year') || '-')}</td>
                  <td style="text-align:center;">${escapeHtml(getColumnYear(tx, 'payment_year') || '-')}</td>
                  <td>${escapeHtml(normalizeInvoice(tx.invoice_no) || '-')}</td>
                  <td>${escapeHtml(normalizeInvoice(tx.transaction_ref) || '-')}</td>
                  <td>${escapeHtml(tx.eventBucket || '-')}</td>
                  <td>${escapeHtml(tx.type || '-')}</td>
                  <td>${escapeHtml(tx.category || '-')}${tx.flat_no ? ` (Flat ${escapeHtml(tx.flat_no)})` : ''}</td>
                  <td>${escapeHtml(isTransferRow(tx) ? `${tx.mode || 'Transfer'} (${getTransferBadge(tx.mode)})` : tx.mode || '-')}</td>
                  <td>${escapeHtml(tx.status || '-')}</td>
                  <td style="text-align:right; font-weight:700;">${escapeHtml(formatINR(tx.amount))}</td>
                  <td style="text-align:right; font-weight:800;">${escapeHtml(tx.runningCashBalance == null ? '-' : formatINR(tx.runningCashBalance))}</td>
                </tr>
              `
            )
            .join('');

          return `
            <div style="page-break-inside:avoid; margin-top:16px;">
              <h3 style="margin:0 0 4px; font-size:13px; color:#0f172a;">
                ${escapeHtml(r.user)} — Cash Passbook (Cash In Hand: ${escapeHtml(formatINR(r.cashInHand))})
              </h3>
              <div class="ev-row">${eventChipsHtml}</div>
              <table>
                <thead>
                  <tr>
                    <th>Date</th>
                    <th style="text-align:center;">Year</th>
                    <th style="text-align:center;">Pay Yr</th>
                    <th>INV</th>
                    <th>Txn Ref</th>
                    <th>Event</th>
                    <th>Type</th>
                    <th>Category / Flat</th>
                    <th>Mode</th>
                    <th>Status</th>
                    <th style="text-align:right;">Amount</th>
                    <th style="text-align:right;">Cash Bal</th>
                  </tr>
                </thead>
                <tbody>
                  ${
                    txRows ||
                    '<tr><td colspan="12" style="text-align:center; color:#64748b;">No transactions</td></tr>'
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
          .cards { display:grid; grid-template-columns:repeat(6, 1fr); gap:8px; margin-bottom:12px; }
          .card { border:1px solid #cbd5e1; border-radius:8px; padding:7px 9px; background:#f8fafc; }
          .card-lbl { font-size:9px; font-weight:700; color:#475569; text-transform:uppercase; }
          .card-val { font-size:13px; font-weight:900; color:#0f172a; margin-top:2px; }
          .ev-row { display:flex; flex-wrap:wrap; gap:4px; margin-bottom:6px; }
          .ev-pill { font-size:8.5px; background:#f1f5f9; border:1px solid #cbd5e1; border-radius:6px; padding:2px 6px; color:#334155; }
          table { width:100%; border-collapse:collapse; font-size:9px; }
          th, td { border:1px solid #cbd5e1; padding:4px 5px; }
          th { background:#f1f5f9; text-align:left; }
          tfoot td { background:#e2e8f0; font-weight:900; }
          .footer { margin-top:14px; font-size:9px; color:#64748b; display:flex; justify-content:space-between; }
        </style>
      </head>
      <body>
        <h2>${escapeHtml(title)}</h2>
        <div class="sub">${escapeHtml(subtitle)}</div>
        <div class="cards">
          <div class="card"><div class="card-lbl">Opening Cash</div><div class="card-val">${escapeHtml(formatINR(totals.openingCash || 0))}</div></div>
          <div class="card"><div class="card-lbl">Cash Col</div><div class="card-val">${escapeHtml(formatINR(totals.cashCollected || 0))}</div></div>
          <div class="card"><div class="card-lbl">Cash Exp</div><div class="card-val">${escapeHtml(formatINR(totals.cashExpense || 0))}</div></div>
          <div class="card"><div class="card-lbl">Cash in Hand</div><div class="card-val">${escapeHtml(formatINR(totals.cashInHand || 0))}</div></div>
          <div class="card"><div class="card-lbl">Online Col / Exp</div><div class="card-val">${escapeHtml(formatINR(totals.onlineCollected || 0))} / ${escapeHtml(formatINR(totals.onlineExpense || 0))}</div></div>
          <div class="card"><div class="card-lbl">Cash BL (Separate)</div><div class="card-val">${escapeHtml(formatINR(cashBacklog))}</div></div>
        </div>
        <table>
          <thead>
            <tr>
              <th>User / Member</th>
              <th style="text-align:right;">Opening Cash in Hand</th>
              <th style="text-align:right;">Cash Col</th>
              <th style="text-align:right;">Cash Exp</th>
              <th style="text-align:right;">Cash Transfer</th>
              <th style="text-align:right;">Cash in Hand</th>
              <th style="text-align:right;">Online Col</th>
              <th style="text-align:right;">Online Exp</th>
              <th style="text-align:center;">Paid Tx</th>
            </tr>
          </thead>
          <tbody>${summaryRowsHtml}</tbody>
          <tfoot>
            <tr>
              <td>TOTAL (${escapeHtml(rows.length)})</td>
              <td style="text-align:right;">${escapeHtml(formatINR(totals.openingCash || 0))}</td>
              <td style="text-align:right;">${escapeHtml(formatINR(totals.cashCollected || 0))}</td>
              <td style="text-align:right;">${escapeHtml(formatINR(totals.cashExpense || 0))}</td>
              <td style="text-align:right;">${escapeHtml(formatINR(totals.cashTransferNet || 0))}</td>
              <td style="text-align:right;">${escapeHtml(formatINR(totals.cashInHand || 0))}</td>
              <td style="text-align:right;">${escapeHtml(formatINR(totals.onlineCollected || 0))}</td>
              <td style="text-align:right;">${escapeHtml(formatINR(totals.onlineExpense || 0))}</td>
              <td style="text-align:center;">${escapeHtml(totals.paidCount || 0)}</td>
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
