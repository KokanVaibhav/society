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

/**
 * Society Poll Result PDF Generator (A4 Portrait, Marathi-safe)
 * Respects anonymous polls (hides voter/flat breakdown when is_anonymous is true).
 */
export function printPollResultPdf({
  poll,
  options = [],
  votes = [],
  printedBy = 'Superadmin',
  isMarathi = false,
} = {}) {
  if (!poll) return false;

  const win = window.open('', '_blank', 'width=920,height=720');
  if (!win) return false;

  const timestamp = formatAuditTimestamp();
  const isAnonymous = Boolean(poll.is_anonymous);
  const audience = String(poll.audience || 'ALL_RESIDENTS').toUpperCase();
  const isClosed =
    poll.is_active === false ||
    (poll.closes_at && Date.now() > new Date(poll.closes_at).getTime());

  const countMap = new Map();
  (options || []).forEach((opt) => countMap.set(opt.id, 0));
  (votes || []).forEach((v) => {
    if (v?.option_id) {
      countMap.set(v.option_id, (countMap.get(v.option_id) || 0) + 1);
    }
  });

  const totalVotes = (votes || []).length;

  const optionRowsHtml = (options || [])
    .map((opt, idx) => {
      const count = countMap.get(opt.id) || 0;
      const pct = totalVotes > 0 ? Math.round((count / totalVotes) * 100) : 0;
      return `
        <tr>
          <td style="text-align:center;">${idx + 1}</td>
          <td style="font-weight:700;">${escapeHtml(opt.label)}</td>
          <td style="text-align:center; font-weight:700;">${count}</td>
          <td style="width:190px;">
            <div class="bar-wrap">
              <div class="bar-fill" style="width:${pct}%;"></div>
            </div>
            <div class="bar-pct">${pct}%</div>
          </td>
        </tr>
      `;
    })
    .join('');

  const optionLabelMap = new Map((options || []).map((o) => [o.id, o.label]));

  const votersSectionHtml = isAnonymous
    ? `<div class="anon-note">${escapeHtml(
        isMarathi
          ? 'हा पोल गोपनीय (Anonymous) असल्याने मतदारांची नावे/रूम नंबर रिपोर्टमध्ये समाविष्ट नाहीत.'
          : 'This poll is anonymous; individual voter/flat details are omitted.'
      )}</div>`
    : `
      <h3 class="sec-title">${escapeHtml(
        isMarathi ? 'मतदान तपशील (Room / Voter Log)' : 'Vote Log (Room / Voter)'
      )}</h3>
      <table class="poll-table">
        <thead>
          <tr>
            <th style="width:44px; text-align:center;">#</th>
            <th style="width:120px;">${escapeHtml(isMarathi ? 'रूम / फ्लॅट' : 'Flat / Room')}</th>
            <th>${escapeHtml(isMarathi ? 'निवडलेला पर्याय' : 'Selected Option')}</th>
            <th style="width:140px;">${escapeHtml(isMarathi ? 'वेळ' : 'Voted At')}</th>
          </tr>
        </thead>
        <tbody>
          ${
            (votes || []).length > 0
              ? (votes || [])
                  .map(
                    (v, i) => `
                  <tr>
                    <td style="text-align:center;">${i + 1}</td>
                    <td>${escapeHtml(v.voter_flat_no || (isMarathi ? 'कमिटी' : 'Committee'))}</td>
                    <td>${escapeHtml(optionLabelMap.get(v.option_id) || '-')}</td>
                    <td>${escapeHtml(formatDateShort(v.created_at))}</td>
                  </tr>
                `
                  )
                  .join('')
              : `<tr><td colspan="4" style="text-align:center; color:#64748b;">${escapeHtml(
                  isMarathi ? 'कोणतीही मते नोंदवलेली नाहीत.' : 'No votes recorded.'
                )}</td></tr>`
          }
        </tbody>
      </table>
    `;

  const statusLabel = isClosed
    ? isMarathi ? 'अंतिम निकाल (Closed)' : 'Final Result (Closed)'
    : isMarathi ? 'तात्पुरता निकाल (Open)' : 'Provisional (Open)';

  const audienceLabel =
    audience === 'COMMITTEE'
      ? isMarathi ? 'कमिटी सदस्य' : 'Committee Members'
      : isMarathi ? 'सर्व रहिवासी' : 'All Residents';

  win.document.write(`
    <!doctype html>
    <html lang="mr">
      <head>
        <meta charset="utf-8" />
        <title>${escapeHtml(poll.title || 'Poll Result')}</title>
        <style>
          @page { size: A4 portrait; margin: 12mm; }
          * { box-sizing: border-box; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
          body {
            font-family: 'Noto Sans Devanagari', 'Segoe UI', Arial, sans-serif;
            margin: 0;
            padding: 12px;
            color: #0f172a;
            background: #ffffff;
          }
          .header {
            display: flex;
            justify-content: space-between;
            align-items: flex-start;
            gap: 12px;
            padding-bottom: 10px;
            border-bottom: 2px solid #0f172a;
            margin-bottom: 14px;
          }
          .society { font-size: 19px; font-weight: 900; color: #1e3a8a; }
          .sub { font-size: 11px; color: #475569; }
          .badge {
            display: inline-block;
            padding: 3px 10px;
            border-radius: 999px;
            background: #eef2ff;
            color: #3730a3;
            font-size: 11px;
            font-weight: 800;
            border: 1px solid #c7d2fe;
          }
          .poll-box {
            border: 1px solid #cbd5e1;
            border-radius: 10px;
            padding: 12px 14px;
            background: #f8fafc;
            margin-bottom: 14px;
          }
          .poll-title { font-size: 16px; font-weight: 900; margin: 0 0 4px; }
          .poll-desc { font-size: 12px; color: #475569; margin: 0 0 8px; }
          .meta-row { font-size: 11px; color: #334155; display: flex; flex-wrap: wrap; gap: 14px; }
          .sec-title { font-size: 13px; font-weight: 800; margin: 16px 0 6px; color: #0f172a; }
          .poll-table { width: 100%; border-collapse: collapse; font-size: 11.5px; }
          .poll-table th, .poll-table td { border: 1px solid #cbd5e1; padding: 7px 8px; vertical-align: middle; }
          .poll-table th { background: #f1f5f9; text-align: left; font-weight: 800; }
          .bar-wrap { width: 100%; height: 9px; background: #e2e8f0; border-radius: 999px; overflow: hidden; }
          .bar-fill { height: 100%; background: #4f46e5; }
          .bar-pct { font-size: 10px; font-weight: 800; color: #334155; margin-top: 2px; }
          .anon-note {
            margin-top: 14px;
            padding: 10px 12px;
            border-radius: 8px;
            background: #f1f5f9;
            font-size: 11px;
            color: #475569;
          }
          .footer {
            margin-top: 20px;
            padding-top: 8px;
            border-top: 1px solid #e2e8f0;
            display: flex;
            justify-content: space-between;
            font-size: 9px;
            color: #64748b;
          }
        </style>
      </head>
      <body>
        <div class="header">
          <div>
            <div class="society">कोकण वैभव चाळ कमिटी</div>
            <div class="sub">००३, कोकण वैभव, लोअर परेल (प.), मुंबई - ४०० ०१३.</div>
          </div>
          <div style="text-align:right;">
            <div class="badge">${escapeHtml(statusLabel)}</div>
            <div class="sub" style="margin-top:4px;">${escapeHtml(
              isMarathi ? 'मतदान निकाल पत्रक' : 'Poll Result Sheet'
            )}</div>
          </div>
        </div>

        <div class="poll-box">
          <h1 class="poll-title">${escapeHtml(poll.title || '')}</h1>
          ${poll.description ? `<p class="poll-desc">${escapeHtml(poll.description)}</p>` : ''}
          <div class="meta-row">
            <span><strong>${isMarathi ? 'गट:' : 'Audience:'}</strong> ${escapeHtml(audienceLabel)}</span>
            <span><strong>${isMarathi ? 'एकूण मते:' : 'Total Votes:'}</strong> ${totalVotes}</span>
            <span><strong>${isMarathi ? 'अंतिम वेळ:' : 'Closes:'}</strong> ${escapeHtml(
              poll.closes_at ? formatDateShort(poll.closes_at) : '-'
            )}</span>
          </div>
        </div>

        <h3 class="sec-title">${escapeHtml(isMarathi ? 'पर्यायनिहाय निकाल' : 'Option Summary')}</h3>
        <table class="poll-table">
          <thead>
            <tr>
              <th style="width:44px; text-align:center;">#</th>
              <th>${escapeHtml(isMarathi ? 'पर्याय' : 'Option')}</th>
              <th style="width:80px; text-align:center;">${escapeHtml(isMarathi ? 'मते' : 'Votes')}</th>
              <th style="width:190px;">${escapeHtml(isMarathi ? 'टक्केवारी' : 'Share')}</th>
            </tr>
          </thead>
          <tbody>
            ${optionRowsHtml}
          </tbody>
        </table>

        ${votersSectionHtml}

        <div class="footer">
          <span>Date &amp; Time: ${escapeHtml(timestamp)} &nbsp;&bull;&nbsp; Printed by: ${escapeHtml(
            printedBy
          )} &nbsp;&bull;&nbsp; Scope: Poll Result</span>
          <span>Kokan Vaibhav Digital Society App</span>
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

export function printRentNocReport({
  records = [],
  printedBy = 'Admin',
  scopeLabel = 'All',
  isMarathi = false,
  title = 'Rent & NOC Report',
  sortBy = 'year', // 'year' | 'flat'
} = {}) {
  const win = window.open('', '_blank', 'width=1040,height=760');
  if (!win) return false;

  const timestamp = formatAuditTimestamp();
  const list = [...(Array.isArray(records) ? records : [])];

  const getPrimaryYear = (rec) => {
    const first = String(rec?.financial_year || '').split(',')[0].trim();
    const num = Number(first);
    return Number.isFinite(num) ? num : 0;
  };

  const compareFlat = (a, b) =>
    String(a?.flat_no || '').localeCompare(String(b?.flat_no || ''), undefined, {
      numeric: true,
    });

  list.sort((a, b) => {
    if (sortBy === 'flat') {
      const flatCmp = compareFlat(a, b);
      if (flatCmp !== 0) return flatCmp;
      return getPrimaryYear(b) - getPrimaryYear(a);
    }
    const yearCmp = getPrimaryYear(b) - getPrimaryYear(a);
    if (yearCmp !== 0) return yearCmp;
    return compareFlat(a, b);
  });

  const totalNoc = list.reduce((sum, r) => sum + (Number(r.noc_amount) || 2000), 0);
  const paidCount = list.filter((r) => r.isPaid).length;
  const pendingCount = list.length - paidCount;

  const rowsHtml = list
    .map((rec) => {
      const hasAgreement =
        rec.agreement_submit === true ||
        rec.agreement_submit === 'Yes' ||
        Boolean(rec.agreement_file_link);
      const hasPolice =
        rec.police_verification === true || rec.police_verification === 'Yes';
      const statusText = rec.isCurrentlyActive ? 'Active' : rec.status || 'Inactive';
      const nocText = rec.isPaid ? 'Paid' : 'Pending';

      return `
        <tr>
          <td style="font-weight:700; white-space:nowrap;">${escapeHtml(rec.flat_no || '-')}</td>
          <td style="white-space:nowrap;">${escapeHtml(rec.financial_year || '-')}</td>
          <td>${escapeHtml(rec.owner_name || '-')}</td>
          <td>
            ${escapeHtml(rec.rent_person_name || '-')}
            ${
              rec.rent_person_mobile
                ? `<br/><span style="color:#64748b;">${escapeHtml(rec.rent_person_mobile)}</span>`
                : ''
            }
          </td>
          <td style="font-family:monospace; font-size:9.5px;">${escapeHtml(
            rec.ref_id || rec.record_code || '-'
          )}</td>
          <td style="white-space:nowrap;">${escapeHtml(formatDateShort(rec.start_date))} → ${escapeHtml(
            formatDateShort(rec.end_date)
          )}</td>
          <td style="text-align:center;">${escapeHtml(statusText)}</td>
          <td style="text-align:center;">Agr ${hasAgreement ? '✓' : '✕'} / Pol ${
            hasPolice ? '✓' : '✕'
          }</td>
          <td style="text-align:right; font-weight:700;">${escapeHtml(
            formatINRSimple(rec.noc_amount || 2000)
          )}</td>
          <td style="text-align:center; font-weight:700;">${escapeHtml(nocText)}</td>
        </tr>
      `;
    })
    .join('');

  win.document.write(`
    <!doctype html>
    <html lang="mr">
      <head>
        <meta charset="utf-8" />
        <title>${escapeHtml(title)}</title>
        <style>
          @page { size: A4 landscape; margin: 10mm; }
          * { box-sizing: border-box; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
          body { font-family: 'Noto Sans Devanagari', Arial, sans-serif; color:#0f172a; margin:0; }
          h2 { margin:0 0 2px; color:#1e3a8a; font-size:17px; }
          .sub { font-size:10.5px; color:#475569; margin-bottom:10px; }
          table { width:100%; border-collapse:collapse; font-size:9.5px; }
          th, td { border:1px solid #cbd5e1; padding:5px 6px; vertical-align:top; }
          th { background:#f1f5f9; text-align:left; font-weight:800; }
          .footer { margin-top:12px; font-size:9px; color:#64748b; display:flex; justify-content:space-between; }
        </style>
      </head>
      <body>
        <h2>${escapeHtml(
          isMarathi ? 'कोकण वैभव सोसायटी — Rent & NOC अहवाल' : 'Kokan Vaibhav Society — Rent & NOC Report'
        )}</h2>
        <div class="sub">
          Scope: <strong>${escapeHtml(scopeLabel)}</strong> •
          Sort: <strong>${sortBy === 'flat' ? 'Flat-wise' : 'Year-wise'}</strong> •
          Records: <strong>${list.length}</strong> •
          Paid: <strong>${paidCount}</strong> •
          Pending: <strong>${pendingCount}</strong> •
          Total NOC: <strong>${escapeHtml(formatINRSimple(totalNoc))}</strong>
        </div>
        <table>
          <thead>
            <tr>
              <th>Flat</th>
              <th>Year</th>
              <th>Owner</th>
              <th>Tenant</th>
              <th>Ref / Code</th>
              <th>Period</th>
              <th style="text-align:center;">Lease</th>
              <th style="text-align:center;">Docs</th>
              <th style="text-align:right;">NOC</th>
              <th style="text-align:center;">Payment</th>
            </tr>
          </thead>
          <tbody>${rowsHtml}</tbody>
        </table>
        <div class="footer">
          <span>Date &amp; Time: ${escapeHtml(timestamp)} • Printed by: ${escapeHtml(printedBy)}</span>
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


