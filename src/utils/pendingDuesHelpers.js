// src/utils/pendingDuesHelpers.js

/**
 * Classifies flat numbers into exact floor order:
 * Ground: 1–22, 1st: 101–122, 2nd: 201–222, 3rd: 301–333
 */
export function getFloorMeta(flatNo) {
  const raw = String(flatNo || '').trim().toUpperCase();
  const num = Number(raw.replace(/[^0-9]/g, ''));

  if (!Number.isFinite(num) || num <= 0) {
    return { key: 'OTHER', label: 'Other', labelMr: 'इतर', order: 99 };
  }
  if (num >= 1 && num <= 22) {
    return { key: 'GROUND', label: 'Ground Floor (1–22)', labelMr: 'तळमजला (१–२२)', order: 0 };
  }
  if (num >= 101 && num <= 122) {
    return { key: 'FLOOR_1', label: '1st Floor (101–122)', labelMr: '१ ला मजला (१०१–१२२)', order: 1 };
  }
  if (num >= 201 && num <= 222) {
    return { key: 'FLOOR_2', label: '2nd Floor (201–222)', labelMr: '२ रा मजला (२०१–२२२)', order: 2 };
  }
  if (num >= 301 && num <= 333) {
    return { key: 'FLOOR_3', label: '3rd Floor (301–333)', labelMr: '३ रा मजला (३०१–३३३)', order: 3 };
  }

  const floorNum = Math.floor(num / 100);
  if (floorNum > 0) {
    return { key: `FLOOR_${floorNum}`, label: `Floor ${floorNum}`, labelMr: `${floorNum} मजला`, order: floorNum + 10 };
  }
  return { key: 'OTHER', label: 'Other', labelMr: 'इतर', order: 99 };
}

export function inferFloorLabel(flatNo) {
  return getFloorMeta(flatNo).label;
}

function normalizeCategoryKey(category) {
  const c = String(category || '').toLowerCase();
  if (c.includes('noc')) return 'NOC';
  if (c.includes('annual')) return 'ANNUAL';
  if (c.includes('puje') || c.includes('puja')) return 'PUJECHI';
  return 'OTHER';
}

function extractRawPhone(source = {}) {
  return (
    source?.mobile ||
    source?.phone ||
    source?.owner_mobile ||
    source?.ownerPhone ||
    source?.contact_no ||
    ''
  );
}

export function normalizeWhatsAppPhone(rawPhone = '') {
  const digits = String(rawPhone || '').replace(/\D/g, '');
  if (!digits) return '';
  if (digits.length === 10) return `91${digits}`;
  if (digits.startsWith('0') && digits.length === 11) return `91${digits.slice(1)}`;
  return digits;
}

/**
 * Computes overall + category-wise pending summary (NOC, Annual Fee, Pujechi Fee)
 */
export function computeCategorySummary(rows = []) {
  const stats = {
    ALL: { count: 0, amount: 0 },
    NOC: { count: 0, amount: 0 },
    ANNUAL: { count: 0, amount: 0 },
    PUJECHI: { count: 0, amount: 0 },
    OTHER: { count: 0, amount: 0 },
  };
  const flatSet = new Set();

  (Array.isArray(rows) ? rows : []).forEach((row) => {
    const amount = Number(row.amount ?? row.pending_amount ?? row.balance_amount ?? 0);
    if (amount <= 0 && String(row.status || '').toLowerCase() === 'paid') return;

    const flatNo = String(row.flat_no || row.flatNo || '').trim();
    if (flatNo) flatSet.add(flatNo);

    const catKey = normalizeCategoryKey(row.category || row.head_name || row.title);
    stats.ALL.count += 1;
    stats.ALL.amount += Math.max(0, amount);
    stats[catKey].count += 1;
    stats[catKey].amount += Math.max(0, amount);
  });

  return {
    ...stats,
    flatCount: flatSet.size,
  };
}

/**
 * Groups raw due rows by Flat No and computes totals & metadata.
 */
export function groupDuesByFlat(rows = []) {
  const map = new Map();

  (Array.isArray(rows) ? rows : []).forEach((item) => {
    const flatNo = String(item.flat_no || item.flatNo || 'Unknown').trim() || 'Unknown';
    const amount = Number(
      item.pending_amount ?? item.balance_amount ?? item.due_amount ?? item.amount ?? 0
    );
    if (amount <= 0 && String(item.status || '').toLowerCase() === 'paid') return;

    const floorMeta = getFloorMeta(flatNo);
    const phone = extractRawPhone(item);

    if (!map.has(flatNo)) {
      map.set(flatNo, {
        flatNo,
        floorKey: floorMeta.key,
        floorLabel: floorMeta.label,
        floorLabelMr: floorMeta.labelMr,
        floorOrder: floorMeta.order,
        ownerName: item.owner_name || item.member_name || '',
        mobile: phone,
        email: item.email || item.owner_email || '',
        userId: item.user_id || null,
        totalPending: 0,
        itemCount: 0,
        items: [],
      });
    }

    const entry = map.get(flatNo);
    entry.totalPending += Math.max(0, amount);
    entry.itemCount += 1;
    entry.items.push({
      id: item.id,
      category: item.category || 'Due',
      categoryKey: normalizeCategoryKey(item.category || item.title),
      title: item.title || item.description || item.category || 'Society Due',
      amount: Math.max(0, amount),
      status: item.status || 'Pending',
      dueDate: item.date || item.due_date || item.created_at || null,
      raw: item,
    });

    if (!entry.ownerName && (item.owner_name || item.member_name)) {
      entry.ownerName = item.owner_name || item.member_name;
    }
    if (!entry.mobile && phone) {
      entry.mobile = phone;
    }
    if (!entry.email && (item.email || item.owner_email)) {
      entry.email = item.email || item.owner_email;
    }
    if (!entry.userId && item.user_id) {
      entry.userId = item.user_id;
    }
  });

  return Array.from(map.values()).sort((a, b) => {
    if (a.floorOrder !== b.floorOrder) return a.floorOrder - b.floorOrder;
    return a.flatNo.localeCompare(b.flatNo, undefined, { numeric: true });
  });
}

/**
 * Groups flat-level dues into ordered Floor-wise buckets.
 */
export function groupDuesByFloor(flatGroups = []) {
  const floorMap = new Map();

  (Array.isArray(flatGroups) ? flatGroups : []).forEach((fg) => {
    const key = fg.floorKey || getFloorMeta(fg.flatNo).key;
    if (!floorMap.has(key)) {
      floorMap.set(key, {
        floorKey: key,
        floorLabel: fg.floorLabel,
        floorLabelMr: fg.floorLabelMr,
        floorOrder: fg.floorOrder ?? 99,
        totalPending: 0,
        flatCount: 0,
        flats: [],
      });
    }

    const bucket = floorMap.get(key);
    bucket.totalPending += fg.totalPending;
    bucket.flatCount += 1;
    bucket.flats.push(fg);
  });

  return Array.from(floorMap.values())
    .sort((a, b) => a.floorOrder - b.floorOrder)
    .map((b) => ({
      ...b,
      flats: b.flats.sort((x, y) =>
        x.flatNo.localeCompare(y.flatNo, undefined, { numeric: true })
      ),
    }));
}

export function buildFlatWhatsAppMessage(
  flatGroup,
  societyNameOrMarathi = 'Kokan Vaibhav Society'
) {
  if (!flatGroup) return '';

  const societyName =
    typeof societyNameOrMarathi === 'string' && societyNameOrMarathi.trim()
      ? societyNameOrMarathi.trim()
      : 'Kokan Vaibhav Society';

  const lines = [
    `*${societyName}*`,
    `Flat / Room: *${flatGroup.flatNo}*${flatGroup.ownerName ? ` (${flatGroup.ownerName})` : ''}`,
    `Pending Dues Details:`,
    '',
  ];

  flatGroup.items.forEach((it, idx) => {
    lines.push(
      `${idx + 1}. ${it.title} — *₹${Number(it.amount).toLocaleString('en-IN')}* (${it.status})`
    );
  });

  lines.push('');
  lines.push(`*Total Pending: ₹${Number(flatGroup.totalPending).toLocaleString('en-IN')}*`);
  lines.push('Please clear at your earliest convenience. Thank you.');

  return lines.join('\n');
}

export function openWhatsAppWithDues(flatGroup, societyName) {
  const text = buildFlatWhatsAppMessage(flatGroup, societyName);
  const phoneWithCode = normalizeWhatsAppPhone(extractRawPhone(flatGroup));

  const url = phoneWithCode
    ? `https://wa.me/${phoneWithCode}?text=${encodeURIComponent(text)}`
    : `https://wa.me/?text=${encodeURIComponent(text)}`;

  window.open(url, '_blank', 'noopener,noreferrer');
}

/**
 * Generates printable HTML PDF report:
 * - Page 1: Overall Summary + Category Breakdown + Floor Summary
 * - Next Pages: Each Floor starts on a NEW PAGE for collector distribution
 */
export function printPendingDuesPdf({
  floorGroups = [],
  summary = {},
  societyName = 'Kokan Vaibhav Society',
}) {
  const fmt = (n) => `₹${Number(n || 0).toLocaleString('en-IN')}`;
  const today = new Date().toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });

  const floorSummaryRows = floorGroups
    .map(
      (fl) => `
      <tr>
        <td>${fl.floorLabel}</td>
        <td style="text-align:center;">${fl.flatCount}</td>
        <td style="text-align:right;font-weight:700;">${fmt(fl.totalPending)}</td>
      </tr>`
    )
    .join('');

  const floorPagesHtml = floorGroups
    .map(
      (fl) => `
      <div class="floor-page">
        <div class="floor-header">
          <div>
            <h2 style="margin:0;font-size:16px;">${fl.floorLabel} — Collection Sheet</h2>
            <div style="font-size:11px;color:#475569;">${societyName} • Printed on ${today}</div>
          </div>
          <div style="text-align:right;">
            <div style="font-size:11px;color:#475569;">Pending Flats: <b>${fl.flatCount}</b></div>
            <div style="font-size:15px;font-weight:800;color:#be123c;">Total: ${fmt(fl.totalPending)}</div>
          </div>
        </div>

        <table>
          <thead>
            <tr>
              <th style="width:65px;">Flat</th>
              <th style="width:140px;">Owner / Mobile</th>
              <th>Pending Details (Category &amp; Description)</th>
              <th style="width:90px;text-align:right;">Amount</th>
              <th style="width:85px;text-align:center;">Paid / Sign</th>
            </tr>
          </thead>
          <tbody>
            ${fl.flats
              .map(
                (fg) => `
              <tr>
                <td style="font-weight:800;">${fg.flatNo}</td>
                <td>
                  <div>${fg.ownerName || '-'}</div>
                  <div style="font-size:10px;color:#64748b;">${fg.mobile || ''}</div>
                </td>
                <td>
                  ${fg.items
                    .map(
                      (it) =>
                        `<div style="margin-bottom:2px;">• <b>${it.category}:</b> ${it.title} (${fmt(it.amount)})</div>`
                    )
                    .join('')}
                </td>
                <td style="text-align:right;font-weight:800;">${fmt(fg.totalPending)}</td>
                <td style="border-bottom:1px solid #cbd5e1;">&nbsp;</td>
              </tr>`
              )
              .join('')}
          </tbody>
        </table>
      </div>`
    )
    .join('');

  const html = `
    <!DOCTYPE html>
    <html>
    <head>
      <meta charset="utf-8" />
      <title>${societyName} - Pending Dues Collection Report</title>
      <style>
        body { font-family: Arial, sans-serif; color: #0f172a; margin: 18px; font-size: 12px; }
        .top-header { display: flex; justify-content: space-between; align-items: flex-end; border-bottom: 2px solid #0f172a; padding-bottom: 8px; margin-bottom: 14px; }
        .summary-grid { display: grid; grid-template-columns: repeat(4, 1fr); gap: 8px; margin-bottom: 14px; }
        .card { border: 1px solid #cbd5e1; border-radius: 8px; padding: 8px 10px; background: #f8fafc; }
        .card-label { font-size: 10px; color: #475569; font-weight: 700; text-transform: uppercase; }
        .card-val { font-size: 15px; font-weight: 800; margin-top: 2px; }
        .card-sub { font-size: 10px; color: #64748b; margin-top: 2px; }
        table { width: 100%; border-collapse: collapse; margin-top: 8px; }
        th, td { border: 1px solid #cbd5e1; padding: 6px 8px; vertical-align: top; }
        th { background: #f1f5f9; font-size: 11px; text-align: left; }
        .floor-page { page-break-before: always; break-before: page; padding-top: 6px; }
        .floor-header { display: flex; justify-content: space-between; align-items: center; border-bottom: 2px solid #334155; padding-bottom: 6px; margin-bottom: 10px; }
        @media print {
          body { margin: 10mm; }
          .no-print { display: none; }
        }
      </style>
    </head>
    <body>
      <div class="top-header">
        <div>
          <h1 style="margin:0;font-size:18px;">${societyName}</h1>
          <div style="font-size:12px;color:#475569;">Pending Dues Summary Report</div>
        </div>
        <div style="text-align:right;font-size:11px;color:#475569;">Date: <b>${today}</b></div>
      </div>

      <div class="summary-grid">
        <div class="card">
          <div class="card-label">Total Pending</div>
          <div class="card-val" style="color:#be123c;">${fmt(summary.ALL?.amount)}</div>
          <div class="card-sub">${summary.flatCount || 0} Flats • ${summary.ALL?.count || 0} Items</div>
        </div>
        <div class="card">
          <div class="card-label">NOC Pending</div>
          <div class="card-val">${fmt(summary.NOC?.amount)}</div>
          <div class="card-sub">${summary.NOC?.count || 0} Entries</div>
        </div>
        <div class="card">
          <div class="card-label">Annual Fees</div>
          <div class="card-val">${fmt(summary.ANNUAL?.amount)}</div>
          <div class="card-sub">${summary.ANNUAL?.count || 0} Entries</div>
        </div>
        <div class="card">
          <div class="card-label">Pujechi Fee</div>
          <div class="card-val">${fmt(summary.PUJECHI?.amount)}</div>
          <div class="card-sub">${summary.PUJECHI?.count || 0} Entries</div>
        </div>
      </div>

      <h3 style="margin:12px 0 4px 0;font-size:13px;">Floor-wise Pending Summary</h3>
      <table>
        <thead>
          <tr>
            <th>Floor</th>
            <th style="width:110px;text-align:center;">Pending Flats</th>
            <th style="width:140px;text-align:right;">Total Pending</th>
          </tr>
        </thead>
        <tbody>
          ${floorSummaryRows || '<tr><td colspan="3" style="text-align:center;">No pending dues</td></tr>'}
        </tbody>
      </table>

      ${floorPagesHtml}

      <script>
        window.onload = function() {
          window.print();
        };
      </script>
    </body>
    </html>
  `;

  const win = window.open('', '_blank', 'width=960,height=720');
  if (!win) {
    alert('Please allow popups to print the PDF report.');
    return;
  }
  win.document.open();
  win.document.write(html);
  win.document.close();
}
