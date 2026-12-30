// src/utils/reports/rentCompliancePrintHtml.js
import { formatINR } from '../formatters';
import { escapeHtml, formatDateShortSafe } from './rentComplianceHelpers';

export function buildRentCompliancePrintHtml({
  rows = [],
  metrics = {},
  viewMode = 'LIST',
  yearFilter = 'ALL',
  chip = 'ALL',
  sortBy = 'FLAT_ASC',
  stamp = '',
  actorName = 'Admin',
}) {
  const isFlatSum = viewMode === 'FLAT_SUM';

  const bodyRows = (Array.isArray(rows) ? rows : [])
    .map((r) =>
      isFlatSum
        ? `
          <tr>
            <td style="font-weight:800;">Flat ${escapeHtml(r.flat_no || '-')}</td>
            <td style="text-align:center;">${escapeHtml(r.leaseCount || 1)}</td>
            <td>${escapeHtml(r.owner_name || '-')}</td>
            <td>${escapeHtml(r.rent_person_name || '-')}</td>
            <td style="text-align:right; color:#047857;">${escapeHtml(
              formatINR(r.paidNocAmt || 0)
            )}</td>
            <td style="text-align:right; color:#be123c;">${escapeHtml(
              formatINR(r.pendingNocAmt || 0)
            )}</td>
            <td style="text-align:right; font-weight:800;">${escapeHtml(
              formatINR(r.totalNocAmt || 0)
            )}</td>
          </tr>
        `
        : `
          <tr>
            <td style="font-weight:800;">Flat ${escapeHtml(r.flat_no || '-')}</td>
            <td>${escapeHtml(r.owner_name || '-')}</td>
            <td>${escapeHtml(r.rent_person_name || '-')}</td>
            <td>${escapeHtml(r.end_date ? formatDateShortSafe(r.end_date) : '-')}</td>
            <td style="text-align:center;">${r.agreementDone ? '✓' : '✕'}</td>
            <td style="text-align:center;">${r.policeDone ? '✓' : '✕'}</td>
            <td style="text-align:right;">${escapeHtml(formatINR(r.nocAmount || 0))}</td>
            <td style="text-align:center;">${r.nocPaid ? 'Paid' : 'Pending'}</td>
          </tr>
        `
    )
    .join('');

  return `
    <!doctype html>
    <html lang="mr">
      <head>
        <meta charset="utf-8" />
        <title>Rent &amp; NOC Compliance Report</title>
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
          tfoot td { background:#e2e8f0; font-weight:900; }
          tr { break-inside:avoid; page-break-inside:avoid; }
          .footer { margin-top:14px; font-size:9px; color:#64748b; display:flex; justify-content:space-between; }
        </style>
      </head>
      <body>
        <h2>कोकण वैभव चाळ कमिटी — Rent, NOC &amp; Agreement Compliance</h2>
        <div class="sub">
          Year: ${escapeHtml(yearFilter)} • Filter: ${escapeHtml(chip)} • Mode: ${escapeHtml(
            viewMode
          )} • Sort: ${escapeHtml(sortBy)} • Rows: ${rows.length}
        </div>
        <div class="cards">
          <div class="card">
            <div class="card-lbl">Active Leases</div>
            <div class="card-val">${escapeHtml(metrics.activeCount || 0)}</div>
            <div class="card-sub">Rows: ${rows.length}</div>
          </div>
          <div class="card">
            <div class="card-lbl">NOC Paid</div>
            <div class="card-val">${escapeHtml(formatINR(metrics.nocPaidAmt || 0))}</div>
            <div class="card-sub">Collected</div>
          </div>
          <div class="card">
            <div class="card-lbl">NOC Pending</div>
            <div class="card-val">${escapeHtml(formatINR(metrics.nocPendingAmt || 0))}</div>
            <div class="card-sub">Total NOC: ${escapeHtml(formatINR(metrics.totalNocAmt || 0))}</div>
          </div>
          <div class="card">
            <div class="card-lbl">Missing Docs / Expiring</div>
            <div class="card-val">${escapeHtml(metrics.missingDocCount || 0)} / ${escapeHtml(
              metrics.expiringCount || 0
            )}</div>
            <div class="card-sub">Agreement / Police / Expiry</div>
          </div>
        </div>
        <table>
          <thead>
            ${
              isFlatSum
                ? `
              <tr>
                <th>Flat</th>
                <th style="text-align:center;">Leases</th>
                <th>Owner</th>
                <th>Tenant</th>
                <th style="text-align:right;">Paid NOC</th>
                <th style="text-align:right;">Pending NOC</th>
                <th style="text-align:right;">Total NOC</th>
              </tr>
            `
                : `
              <tr>
                <th>Flat</th>
                <th>Owner</th>
                <th>Tenant</th>
                <th>End Date</th>
                <th style="text-align:center;">Agreement</th>
                <th style="text-align:center;">Police</th>
                <th style="text-align:right;">NOC Amt</th>
                <th style="text-align:center;">NOC</th>
              </tr>
            `
            }
          </thead>
          <tbody>${bodyRows}</tbody>
          <tfoot>
            <tr>
              <td colspan="${isFlatSum ? 4 : 6}">TOTAL (${rows.length})</td>
              <td style="text-align:right;">${escapeHtml(
                formatINR(isFlatSum ? metrics.nocPaidAmt || 0 : metrics.totalNocAmt || 0)
              )}</td>
              <td colspan="${isFlatSum ? 2 : 1}" style="text-align:right;">Pending: ${escapeHtml(
                formatINR(metrics.nocPendingAmt || 0)
              )}</td>
            </tr>
          </tfoot>
        </table>
        <div class="footer">
          <span>Date &amp; Time: ${escapeHtml(stamp)} • Printed by: ${escapeHtml(actorName)}</span>
          <span>Kokan Vaibhav Digital Society</span>
        </div>
      </body>
    </html>
  `;
}
