// src/utils/pdfPrintUtils.js
function escapeHtml(value = '') {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function formatAuditTimestamp() {
  const now = new Date();
  const dd = String(now.getDate()).padStart(2, '0');
  const mm = String(now.getMonth() + 1).padStart(2, '0');
  const yyyy = now.getFullYear();
  const hh = String(now.getHours()).padStart(2, '0');
  const min = String(now.getMinutes()).padStart(2, '0');
  return `${dd}/${mm}/${yyyy} ${hh}:${min}`;
}

function formatDateShort(dateStr) {
  if (!dateStr) return '-';
  const d = new Date(dateStr);
  if (Number.isNaN(d.getTime())) return String(dateStr);
  const dd = String(d.getDate()).padStart(2, '0');
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  return `${dd}-${months[d.getMonth()]}-${d.getFullYear()}`;
}

function formatINRSimple(amount) {
  const num = Number(amount) || 0;
  return `₹${num.toLocaleString('en-IN')}`;
}

/**
 * Global Marathi-Safe A4 Print Utility (for Receipts or general elements)
 */
export function printHtmlDocument(
  elementId,
  title = 'कोकण वैभव डिजिटल सोसायटी',
  meta = {}
) {
  const target = document.getElementById(elementId);
  if (!target) return false;

  const win = window.open('', '_blank', 'width=900,height=700');
  if (!win) return false;

  const printedBy = meta.printedBy || 'System User';
  const scopeLabel = meta.scopeLabel || '';
  const timestamp = meta.timestamp || formatAuditTimestamp();

  const footerParts = [
    `Date & Time: ${timestamp}`,
    `Printed by: ${printedBy}`,
    scopeLabel ? `Scope: ${scopeLabel}` : '',
  ].filter(Boolean);

  win.document.write(`
    <!doctype html>
    <html lang="mr">
      <head>
        <meta charset="utf-8" />
        <title>${escapeHtml(title)}</title>
        <style>
          @page { size: A4 portrait; margin: 12mm; }
          * {
            box-sizing: border-box;
            -webkit-print-color-adjust: exact;
            print-color-adjust: exact;
          }
          body {
            font-family: 'Noto Sans Devanagari', 'Segoe UI', Arial, sans-serif;
            margin: 0;
            padding: 16px;
            color: #0f172a;
            background: #ffffff;
          }
          .print-sheet { width: 100%; }
          .print-sheet table { width: 100%; border-collapse: collapse; margin-top: 12px; }
          .print-sheet th, .print-sheet td { border: 1px solid #cbd5e1; padding: 8px; text-align: left; font-size: 12px; }
          .print-sheet th { background: #f1f5f9; }
          .print-audit-footer {
            margin-top: 18px;
            padding-top: 8px;
            border-top: 1px solid #e2e8f0;
            display: flex;
            flex-wrap: wrap;
            justify-content: space-between;
            gap: 8px;
            font-size: 9px;
            color: #64748b;
          }
          @media print {
            body { padding: 0; }
            .print-audit-footer {
              position: fixed;
              bottom: 0;
              left: 0;
              right: 0;
              background: #ffffff;
            }
          }
        </style>
      </head>
      <body>
        <div class="print-sheet">${target.innerHTML}</div>
        <div class="print-audit-footer">
          <span>${escapeHtml(footerParts.join('  •  '))}</span>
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
  }, 350);
  return true;
}

/**
 * Dedicated My Dues Statement PDF Generator (Flat-wise separate A4 pages)
 */
export function printMyDuesStatement({
  records = [],
  printedBy = 'Member',
  isMarathi = false,
  title = 'My Dues Statement',
} = {}) {
  const win = window.open('', '_blank', 'width=960,height=740');
  if (!win) return false;

  const timestamp = formatAuditTimestamp();

  // Group records flat-wise
  const flatMap = new Map();
  (Array.isArray(records) ? records : []).forEach((r) => {
    const fn = String(r.flat_no || '-').trim();
    if (!flatMap.has(fn)) flatMap.set(fn, []);
    flatMap.get(fn).push(r);
  });

  const flatKeys = Array.from(flatMap.keys()).sort((a, b) =>
    a.localeCompare(b, undefined, { numeric: true })
  );

  const pagesHtml = flatKeys.map((flatNo, idx) => {
    const rows = flatMap.get(flatNo) || [];
    let pendingTotal = 0;
    let requestedTotal = 0;
    let paidTotal = 0;
    let paidCash = 0;
    let paidOnline = 0;
    let pendingCount = 0;

    rows.forEach((r) => {
      const amt = Number(r.amount) || 0;
      if (r.status === 'Pending') {
        pendingTotal += amt;
        pendingCount += 1;
      } else if (r.status === 'Requested') {
        requestedTotal += amt;
      } else if (r.status === 'Paid') {
        paidTotal += amt;
        if (String(r.mode || '').toLowerCase() === 'cash') paidCash += amt;
        else paidOnline += amt;
      }
    });

    const tableRowsHtml = rows
      .map((r, i) => {
        const st = String(r.status || '');
        const badgeClass =
          st === 'Paid'
            ? 'badge-paid'
            : st === 'Requested'
            ? 'badge-requested'
            : 'badge-pending';
        return `
          <tr>
            <td style="text-align:center;">${i + 1}</td>
            <td>
              <div class="cat-title">${escapeHtml(r.category || '-')}</div>
              ${r.description ? `<div class="cat-desc">${escapeHtml(r.description)}</div>` : ''}
            </td>
            <td>${escapeHtml(r.invoice_no || '-')}</td>
            <td>${escapeHtml(r.year || '-')}</td>
            <td>${escapeHtml(formatDateShort(r.date))}</td>
            <td>${escapeHtml(r.mode && r.mode !== 'Pending' ? r.mode : '-')}</td>
            <td style="text-align:center;"><span class="badge ${badgeClass}">${escapeHtml(st)}</span></td>
            <td style="text-align:right; font-weight:700;">${escapeHtml(formatINRSimple(r.amount))}</td>
          </tr>
        `;
      })
      .join('');

    const isLast = idx === flatKeys.length - 1;

    return `
      <section class="page-sheet ${isLast ? '' : 'page-break'}">
        <div class="society-header">
          <div class="society-brand">
            <div class="society-name">कोकण वैभव चाळ कमिटी</div>
            <div class="society-sub">००३, कोकण वैभव, लोअर परेल (प.), मुंबई - ४०० ०१३.</div>
          </div>
          <div class="doc-meta">
            <div class="doc-title">${escapeHtml(isMarathi ? 'देयक तपशील पत्रक (My Dues)' : 'My Dues Statement')}</div>
            <div class="doc-pill">${escapeHtml(isMarathi ? `रूम क्र. ${flatNo}` : `Flat No. ${flatNo}`)}</div>
          </div>
        </div>

        <div class="kpi-grid">
          <div class="kpi-card kpi-pending">
            <div class="kpi-label">${escapeHtml(isMarathi ? 'थकबाकी (Pending)' : 'Pending')}</div>
            <div class="kpi-val">${escapeHtml(formatINRSimple(pendingTotal))}</div>
            <div class="kpi-sub">${escapeHtml(isMarathi ? `एकूण बिले: ${pendingCount}` : `Bills: ${pendingCount}`)}</div>
          </div>
          <div class="kpi-card kpi-requested">
            <div class="kpi-label">Requested</div>
            <div class="kpi-val">${escapeHtml(formatINRSimple(requestedTotal))}</div>
            <div class="kpi-sub">${escapeHtml(isMarathi ? 'मंजुरी प्रतीक्षेत' : 'Awaiting approval')}</div>
          </div>
          <div class="kpi-card kpi-paid">
            <div class="kpi-label">${escapeHtml(isMarathi ? 'जमा (Paid)' : 'Paid History')}</div>
            <div class="kpi-val">${escapeHtml(formatINRSimple(paidTotal))}</div>
            <div class="kpi-sub">Cash: ${escapeHtml(formatINRSimple(paidCash))} | Online: ${escapeHtml(formatINRSimple(paidOnline))}</div>
          </div>
        </div>

        <table class="dues-table">
          <thead>
            <tr>
              <th style="width:32px; text-align:center;">#</th>
              <th>${escapeHtml(isMarathi ? 'कॅटेगरी व तपशील' : 'Category & Details')}</th>
              <th style="width:78px;">${escapeHtml(isMarathi ? 'पावती क्र.' : 'Invoice')}</th>
              <th style="width:46px;">${escapeHtml(isMarathi ? 'वर्ष' : 'Year')}</th>
              <th style="width:82px;">${escapeHtml(isMarathi ? 'दिनांक' : 'Date')}</th>
              <th style="width:62px;">${escapeHtml(isMarathi ? 'पद्धत' : 'Mode')}</th>
              <th style="width:74px; text-align:center;">${escapeHtml(isMarathi ? 'स्थिती' : 'Status')}</th>
              <th style="width:78px; text-align:right;">${escapeHtml(isMarathi ? 'रक्कम' : 'Amount')}</th>
            </tr>
          </thead>
          <tbody>
            ${tableRowsHtml || `<tr><td colspan="8" style="text-align:center; padding:18px; color:#64748b;">No records found</td></tr>`}
          </tbody>
        </table>

        <div class="audit-footer">
          <span>
            Date &amp; Time: ${escapeHtml(timestamp)} &nbsp;•&nbsp;
            Printed by: ${escapeHtml(printedBy)} &nbsp;•&nbsp;
            Scope: Flat ${escapeHtml(flatNo)}
          </span>
          <span>Kokan Vaibhav Digital Society App</span>
        </div>
      </section>
    `;
  });

  win.document.write(`
    <!doctype html>
    <html lang="mr">
      <head>
        <meta charset="utf-8" />
        <title>${escapeHtml(title)}</title>
        <style>
          @page { size: A4 portrait; margin: 12mm; }
          * {
            box-sizing: border-box;
            -webkit-print-color-adjust: exact;
            print-color-adjust: exact;
          }
          body {
            font-family: 'Noto Sans Devanagari', 'Segoe UI', Arial, sans-serif;
            margin: 0;
            padding: 12px;
            color: #0f172a;
            background: #ffffff;
          }
          .page-sheet {
            display: flex;
            flex-direction: column;
            min-height: 265mm;
          }
          .page-break {
            page-break-after: always;
            break-after: page;
          }
          .society-header {
            display: flex;
            justify-content: space-between;
            align-items: flex-start;
            gap: 12px;
            padding-bottom: 12px;
            border-bottom: 2px solid #0f172a;
            margin-bottom: 14px;
          }
          .society-name {
            font-size: 20px;
            font-weight: 900;
            color: #1e3a8a;
            line-height: 1.2;
          }
          .society-sub {
            font-size: 11px;
            color: #475569;
            margin-top: 3px;
          }
          .doc-meta { text-align: right; }
          .doc-title {
            font-size: 12px;
            font-weight: 800;
            color: #0f172a;
            text-transform: uppercase;
            letter-spacing: 0.4px;
          }
          .doc-pill {
            display: inline-block;
            margin-top: 4px;
            padding: 3px 10px;
            border-radius: 999px;
            background: #1e3a8a;
            color: #ffffff;
            font-size: 11px;
            font-weight: 800;
          }
          .kpi-grid {
            display: grid;
            grid-template-columns: repeat(3, 1fr);
            gap: 10px;
            margin-bottom: 14px;
          }
          .kpi-card {
            border-radius: 10px;
            padding: 10px 12px;
            border: 1px solid #e2e8f0;
          }
          .kpi-pending { background: #fff1f2; border-color: #fecdd3; }
          .kpi-requested { background: #fffbeb; border-color: #fde68a; }
          .kpi-paid { background: #ecfdf5; border-color: #a7f3d0; }
          .kpi-label { font-size: 10px; font-weight: 800; color: #475569; text-transform: uppercase; }
          .kpi-val { font-size: 16px; font-weight: 900; color: #0f172a; margin-top: 2px; }
          .kpi-sub { font-size: 10px; color: #475569; margin-top: 2px; }
          .dues-table {
            width: 100%;
            border-collapse: collapse;
            font-size: 11px;
          }
          .dues-table th {
            background: #f1f5f9;
            color: #1e293b;
            font-weight: 800;
            text-align: left;
            padding: 7px 6px;
            border: 1px solid #cbd5e1;
          }
          .dues-table td {
            padding: 7px 6px;
            border: 1px solid #cbd5e1;
            vertical-align: top;
          }
          .cat-title { font-weight: 800; color: #0f172a; }
          .cat-desc { font-size: 10px; color: #475569; margin-top: 2px; }
          .badge {
            display: inline-block;
            padding: 2px 7px;
            border-radius: 999px;
            font-size: 9.5px;
            font-weight: 800;
          }
          .badge-paid { background: #dcfce7; color: #166534; border: 1px solid #86efac; }
          .badge-requested { background: #fef3c7; color: #92400e; border: 1px solid #fcd34d; }
          .badge-pending { background: #ffe4e6; color: #9f1239; border: 1px solid #fda4af; }
          .audit-footer {
            margin-top: auto;
            padding-top: 10px;
            border-top: 1px solid #e2e8f0;
            display: flex;
            justify-content: space-between;
            gap: 8px;
            font-size: 9px;
            color: #64748b;
          }
          @media print {
            body { padding: 0; }
          }
        </style>
      </head>
      <body>
        ${pagesHtml.join('')}
      </body>
    </html>
  `);
  win.document.close();
  win.focus();
  setTimeout(() => {
    win.print();
    win.close();
  }, 350);
  return true;
}
