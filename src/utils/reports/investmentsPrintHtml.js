// src/utils/reports/investmentsPrintHtml.js
import { formatINR } from '../formatters';
import { escapeHtml, formatDateShortSafe } from './investmentsHelpers';

export function buildInvestmentsPrintHtml({
  rows = [],
  metrics = {},
  ledgerInvestmentTotal = 0,
  statusFilter = 'ALL',
  stamp = '',
  actorName = 'Admin',
}) {
  const bodyRows = (Array.isArray(rows) ? rows : [])
    .map(
      (r) => `
        <tr>
          <td style="font-weight:700;">${escapeHtml(r.title)}</td>
          <td>${escapeHtml(r.bankName)}</td>
          <td>${escapeHtml(r.holderName || '-')}</td>
          <td>${escapeHtml(r.startDate ? formatDateShortSafe(r.startDate) : '-')}</td>
          <td>${escapeHtml(r.maturityDate ? formatDateShortSafe(r.maturityDate) : '-')}</td>
          <td style="text-align:center;">${escapeHtml(r.statusRaw)}</td>
          <td style="text-align:right; font-weight:700;">${escapeHtml(formatINR(r.principal))}</td>
          <td style="text-align:right;">${escapeHtml(formatINR(r.maturityAmt))}</td>
        </tr>
      `
    )
    .join('');

  return `
    <!doctype html>
    <html lang="mr">
      <head>
        <meta charset="utf-8" />
        <title>Investments Report</title>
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
        <h2>कोकण वैभव चाळ कमिटी — Investments &amp; Maturity Report</h2>
        <div class="sub">Status Scope: ${escapeHtml(statusFilter)} • Rows: ${rows.length}</div>
        <div class="cards">
          <div class="card">
            <div class="card-lbl">Active Principal</div>
            <div class="card-val">${escapeHtml(formatINR(metrics.activePrincipal || 0))}</div>
            <div class="card-sub">Count: ${metrics.activeCount || 0}</div>
          </div>
          <div class="card">
            <div class="card-lbl">Expected Maturity</div>
            <div class="card-val">${escapeHtml(formatINR(metrics.expectedMaturity || 0))}</div>
            <div class="card-sub">Active investments</div>
          </div>
          <div class="card">
            <div class="card-lbl">Ledger Investment Net</div>
            <div class="card-val">${escapeHtml(formatINR(ledgerInvestmentTotal))}</div>
            <div class="card-sub">Cashbook / Accounts</div>
          </div>
          <div class="card">
            <div class="card-lbl">Cross-Check Diff</div>
            <div class="card-val">${escapeHtml(formatINR(metrics.ledgerDiff || 0))}</div>
            <div class="card-sub">Closed: ${metrics.closedCount || 0} (₹${escapeHtml(
              formatINR(metrics.closedPrincipal || 0).replace(/^₹/, '')
            )})</div>
          </div>
        </div>
        <table>
          <thead>
            <tr>
              <th>Investment</th>
              <th>Bank / Institution</th>
              <th>Name on FD</th>
              <th>Start Date</th>
              <th>Maturity Date</th>
              <th style="text-align:center;">Status</th>
              <th style="text-align:right;">Principal</th>
              <th style="text-align:right;">Maturity</th>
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
