// src/utils/reports/bankRecoPrintHtml.js
import { formatINR } from '../formatters';
import { escapeHtml } from './bankRecoHelpers';

export function buildBankPassbookPrintHtml({
  bankCode = 'POST_SAVINGS',
  opening = 0,
  closing = 0,
  rows = [],
  stamp = '',
  actorName = 'Admin',
}) {
  const rowsHtml = (Array.isArray(rows) ? rows : [])
    .map(
      (r, idx) => `
        <tr>
          <td>${idx + 1}</td>
          <td>${escapeHtml(r.date || '-')}</td>
          <td>${escapeHtml(r.tag || '-')}</td>
          <td>${escapeHtml(r.invoice_no || r.transaction_ref || '-')}</td>
          <td>${escapeHtml(r.description || r.category || '-')}</td>
          <td style="text-align:right; color:#047857;">${
            r.deposit ? escapeHtml(formatINR(r.deposit)) : '-'
          }</td>
          <td style="text-align:right; color:#be123c;">${
            r.withdrawal ? escapeHtml(formatINR(r.withdrawal)) : '-'
          }</td>
          <td style="text-align:right; font-weight:800;">${escapeHtml(
            formatINR(r.runningBalance)
          )}</td>
        </tr>
      `
    )
    .join('');

  return `
    <!doctype html>
    <html>
      <head>
        <meta charset="utf-8" />
        <title>Passbook - ${escapeHtml(bankCode)}</title>
        <style>
          @page { size: A4 landscape; margin: 10mm; }
          body { font-family: Arial, sans-serif; color:#0f172a; margin:0; }
          h2 { margin:0 0 4px; font-size:16px; color:#1e3a8a; }
          .sub { font-size:11px; color:#475569; margin-bottom:10px; display:flex; flex-wrap:wrap; gap:10px; align-items:center; }
          .close-badge { background:#ecfdf5; border:1px solid #10b981; color:#065f46; padding:2px 8px; border-radius:6px; font-weight:800; }
          table { width:100%; border-collapse:collapse; font-size:10.5px; }
          th, td { border:1px solid #cbd5e1; padding:5px 6px; }
          th { background:#f1f5f9; text-align:left; }
          tr { break-inside:avoid; page-break-inside:avoid; }
        </style>
      </head>
      <body>
        <h2>Passbook Statement — ${escapeHtml(bankCode)}</h2>
        <div class="sub">
          <span>Opening: <strong>${escapeHtml(formatINR(opening))}</strong></span>
          <span class="close-badge">Closing: ${escapeHtml(formatINR(closing))}</span>
          <span>Printed: ${escapeHtml(stamp)} (${escapeHtml(actorName)})</span>
        </div>
        <table>
          <thead>
            <tr>
              <th>#</th>
              <th>Date</th>
              <th>Type</th>
              <th>INV/Ref</th>
              <th>Particulars</th>
              <th style="text-align:right;">Deposit</th>
              <th style="text-align:right;">Withdrawal</th>
              <th style="text-align:right;">Balance</th>
            </tr>
          </thead>
          <tbody>${rowsHtml}</tbody>
        </table>
      </body>
    </html>
  `;
}
