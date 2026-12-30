// src/utils/reports/flatDuesPrintHtml.js
import { formatINR } from '../formatters';
import { escapeHtml } from './flatDuesHelpers';

function renderFlatTableHtml({ rows = [], totals = {}, labelPrefix = 'TOTAL' }) {
  const bodyRows = (Array.isArray(rows) ? rows : [])
    .map(
      (r) => `
        <tr>
          <td style="font-weight:800;">Flat ${escapeHtml(r.flatNo)}</td>
          <td style="text-align:center;">${escapeHtml(r.billCount)}</td>
          <td style="text-align:right;">${escapeHtml(formatINR(r.paidCash))}</td>
          <td style="text-align:right;">${escapeHtml(formatINR(r.paidOnline))}</td>
          <td style="text-align:right; font-weight:700;">${escapeHtml(formatINR(r.paidTotal))}</td>
          <td style="text-align:right;">${escapeHtml(formatINR(r.requestedTotal))}</td>
          <td style="text-align:right; font-weight:800;">${escapeHtml(formatINR(r.pendingTotal))}</td>
        </tr>
      `
    )
    .join('');

  return `
    <table>
      <thead>
        <tr>
          <th>Flat</th>
          <th style="text-align:center;">Bills</th>
          <th style="text-align:right;">Cash</th>
          <th style="text-align:right;">Online</th>
          <th style="text-align:right;">Paid Total</th>
          <th style="text-align:right;">Requested</th>
          <th style="text-align:right;">Pending</th>
        </tr>
      </thead>
      <tbody>${bodyRows}</tbody>
      <tfoot>
        <tr>
          <td>${escapeHtml(labelPrefix)} (${rows.length})</td>
          <td style="text-align:center;">${escapeHtml(totals.billCount || 0)}</td>
          <td style="text-align:right;">${escapeHtml(formatINR(totals.paidCash || 0))}</td>
          <td style="text-align:right;">${escapeHtml(formatINR(totals.paidOnline || 0))}</td>
          <td style="text-align:right;">${escapeHtml(formatINR(totals.paidTotal || 0))}</td>
          <td style="text-align:right;">${escapeHtml(formatINR(totals.requestedTotal || 0))}</td>
          <td style="text-align:right;">${escapeHtml(formatINR(totals.pendingTotal || 0))}</td>
        </tr>
      </tfoot>
    </table>
  `;
}

export function buildFlatDuesPrintHtml({
  viewMode = 'FLAT',
  rows = [],
  floorPages = [],
  totals = {},
  yearFilter = 'ALL',
  paymentYearFilter = 'ALL',
  statusFilter = 'ALL',
  sortBy = 'FLAT_ASC',
  stamp = '',
  actorName = 'Admin',
}) {
  const isFloorPrint = viewMode === 'FLOOR' && Array.isArray(floorPages) && floorPages.length > 0;

  const sectionsHtml = isFloorPrint
    ? floorPages
        .map(
          (fg, idx) => `
            <div class="${idx > 0 ? 'page-break' : ''}">
              <h3 style="margin:0 0 6px; color:#0f172a; font-size:14px;">
                ${escapeHtml(fg.en)} (${escapeHtml(fg.mr)})
              </h3>
              ${renderFlatTableHtml({
                rows: fg.rows,
                totals: fg.totals,
                labelPrefix: 'FLOOR TOTAL',
              })}
            </div>
          `
        )
        .join('')
    : renderFlatTableHtml({
        rows,
        totals,
        labelPrefix: 'TOTAL',
      });

  return `
    <!doctype html>
    <html lang="mr">
      <head>
        <meta charset="utf-8" />
        <title>Flat-wise Dues Matrix</title>
        <style>
          @page { size: A4 portrait; margin: 12mm; }
          body { font-family: 'Noto Sans Devanagari', Arial, sans-serif; color:#0f172a; margin:0; }
          h2 { margin:0 0 2px; color:#1e3a8a; font-size:18px; }
          .sub { font-size:11px; color:#475569; margin-bottom:10px; }
          .cards { display:grid; grid-template-columns:repeat(4, 1fr); gap:8px; margin-bottom:12px; }
          .card { border:1px solid #cbd5e1; border-radius:8px; padding:7px 9px; background:#f8fafc; }
          .card-lbl { font-size:9px; font-weight:700; color:#475569; text-transform:uppercase; }
          .card-val { font-size:13px; font-weight:900; color:#0f172a; margin-top:2px; }
          .card-sub { font-size:9px; color:#64748b; margin-top:2px; }
          table { width:100%; border-collapse:collapse; font-size:11px; margin-bottom:10px; }
          th, td { border:1px solid #cbd5e1; padding:6px; }
          th { background:#f1f5f9; text-align:left; }
          tfoot td { background:#e2e8f0; font-weight:900; }
          tr { break-inside:avoid; page-break-inside:avoid; }
          .page-break { page-break-before: always; break-before: page; }
          .footer { margin-top:16px; font-size:9px; color:#64748b; display:flex; justify-content:space-between; }
        </style>
      </head>
      <body>
        <h2>कोकण वैभव चाळ कमिटी — ${isFloorPrint ? 'Floor-wise' : 'Flat-wise'} Dues &amp; Collection Matrix</h2>
        <div class="sub">
          Year: ${escapeHtml(yearFilter)} • Pay Yr: ${escapeHtml(paymentYearFilter)} • Status: ${escapeHtml(statusFilter)} • Sort: ${escapeHtml(sortBy)}
        </div>
        <div class="cards">
          <div class="card">
            <div class="card-lbl">Total Paid</div>
            <div class="card-val">${escapeHtml(formatINR(totals.paidTotal || 0))}</div>
            <div class="card-sub">Cash: ${escapeHtml(formatINR(totals.paidCash || 0))} • Online: ${escapeHtml(formatINR(totals.paidOnline || 0))}</div>
          </div>
          <div class="card">
            <div class="card-lbl">Requested</div>
            <div class="card-val">${escapeHtml(formatINR(totals.requestedTotal || 0))}</div>
            <div class="card-sub">Awaiting approval</div>
          </div>
          <div class="card">
            <div class="card-lbl">Total Pending</div>
            <div class="card-val">${escapeHtml(formatINR(totals.pendingTotal || 0))}</div>
            <div class="card-sub">Unpaid dues</div>
          </div>
          <div class="card">
            <div class="card-lbl">Flats Listed</div>
            <div class="card-val">${escapeHtml(rows.length)}</div>
            <div class="card-sub">Bills: ${escapeHtml(totals.billCount || 0)}</div>
          </div>
        </div>
        ${sectionsHtml}
        <div class="footer">
          <span>Date &amp; Time: ${escapeHtml(stamp)} • Printed by: ${escapeHtml(actorName)}</span>
          <span>Kokan Vaibhav Digital Society</span>
        </div>
      </body>
    </html>
  `;
}
