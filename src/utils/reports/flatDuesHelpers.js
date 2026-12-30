// src/utils/reports/flatDuesHelpers.js

export const FLAT_DUES_PAGE_SIZE = 22;

export const FLAT_FLOOR_GROUPS = [
  { key: 'GROUND', order: 1, en: 'Ground Floor (1–22)', mr: 'तळमजला (१–२२)' },
  { key: 'FLOOR_1', order: 2, en: '1st Floor (101–122)', mr: '१ला मजला (१०१–१२२)' },
  { key: 'FLOOR_2', order: 3, en: '2nd Floor (201–222)', mr: '२रा मजला (२०१–२२२)' },
  { key: 'FLOOR_3', order: 4, en: '3rd Floor (301–322)', mr: '३रा मजला (३०१–३२२)' },
  { key: 'OTHER', order: 5, en: 'Other Flats', mr: 'इतर फ्लॅट्स' },
];

export function isCashMode(mode) {
  const m = String(mode || '').trim().toLowerCase();
  return m === 'cash' || m === 'रोख';
}

export function getStrictColumnYear(row, field) {
  const val = row?.[field];
  if (val === null || val === undefined) return '';
  return String(val).trim();
}

export function escapeHtml(val = '') {
  return String(val ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function resolveFlatFloor(flatNo) {
  const digits = String(flatNo || '').replace(/\D+/g, '');
  const num = Number(digits);

  if (Number.isFinite(num) && num > 0) {
    if (num >= 1 && num <= 22) return FLAT_FLOOR_GROUPS[0];
    if (num >= 101 && num <= 122) return FLAT_FLOOR_GROUPS[1];
    if (num >= 201 && num <= 222) return FLAT_FLOOR_GROUPS[2];
    if (num >= 301 && num <= 322) return FLAT_FLOOR_GROUPS[3];
  }

  return FLAT_FLOOR_GROUPS[4];
}

export function computeFlatDuesTotals(rows = []) {
  return (Array.isArray(rows) ? rows : []).reduce(
    (acc, r) => ({
      paidCash: acc.paidCash + (Number(r.paidCash) || 0),
      paidOnline: acc.paidOnline + (Number(r.paidOnline) || 0),
      paidTotal: acc.paidTotal + (Number(r.paidTotal) || 0),
      requestedTotal: acc.requestedTotal + (Number(r.requestedTotal) || 0),
      pendingTotal: acc.pendingTotal + (Number(r.pendingTotal) || 0),
      billedTotal: acc.billedTotal + (Number(r.billedTotal) || 0),
      billCount: acc.billCount + (Number(r.billCount) || 0),
    }),
    {
      paidCash: 0,
      paidOnline: 0,
      paidTotal: 0,
      requestedTotal: 0,
      pendingTotal: 0,
      billedTotal: 0,
      billCount: 0,
    }
  );
}

export function sortFlatDuesRows(rows = [], sortBy = 'FLAT_ASC') {
  const list = [...(Array.isArray(rows) ? rows : [])];

  return list.sort((a, b) => {
    switch (sortBy) {
      case 'PENDING_DESC':
        if (b.pendingTotal !== a.pendingTotal) return b.pendingTotal - a.pendingTotal;
        break;
      case 'PENDING_ASC':
        if (a.pendingTotal !== b.pendingTotal) return a.pendingTotal - b.pendingTotal;
        break;
      case 'PAID_DESC':
        if (b.paidTotal !== a.paidTotal) return b.paidTotal - a.paidTotal;
        break;
      case 'PAID_ASC':
        if (a.paidTotal !== b.paidTotal) return a.paidTotal - b.paidTotal;
        break;
      default:
        break;
    }

    const numCmp = String(a.flatNo).localeCompare(String(b.flatNo), undefined, {
      numeric: true,
    });
    if (numCmp !== 0) return numCmp;
    return b.billCount - a.billCount;
  });
}

export function buildFlatDuesDataset({
  records = [],
  yearFilter = 'ALL',
  paymentYearFilter = 'ALL',
  statusFilter = 'ALL',
  search = '',
  onlyPending = false,
  sortBy = 'FLAT_ASC',
}) {
  const map = new Map();

  (Array.isArray(records) ? records : []).forEach((r) => {
    if (!r || r.type !== 'Income' || r.status === 'Deleted') return;
    if (statusFilter !== 'ALL' && r.status !== statusFilter) return;

    const flatNo = String(r.flat_no || '').trim();
    if (!flatNo) return;

    const rowYear = getStrictColumnYear(r, 'year');
    const rowPayYear = getStrictColumnYear(r, 'payment_year');

    if (yearFilter !== 'ALL' && rowYear !== String(yearFilter).trim()) return;
    if (paymentYearFilter !== 'ALL' && rowPayYear !== String(paymentYearFilter).trim()) {
      return;
    }

    if (!map.has(flatNo)) {
      const floor = resolveFlatFloor(flatNo);
      map.set(flatNo, {
        flatNo,
        floorKey: floor.key,
        floorOrder: floor.order,
        floorEn: floor.en,
        floorMr: floor.mr,
        paidCash: 0,
        paidOnline: 0,
        requestedTotal: 0,
        pendingTotal: 0,
        billCount: 0,
        items: [],
      });
    }

    const row = map.get(flatNo);
    const amt = Number(r.amount) || 0;
    row.billCount += 1;
    row.items.push({
      id: r.id,
      date: r.date || '',
      year: rowYear || '-',
      paymentYear: rowPayYear || '-',
      category: r.category || '-',
      description: r.description || '',
      note: r.note || '',
      invoiceNo: r.invoice_no || '',
      mode: r.mode || '',
      status: r.status || '',
      amount: amt,
    });

    if (r.status === 'Paid') {
      if (isCashMode(r.mode)) row.paidCash += amt;
      else row.paidOnline += amt;
    } else if (r.status === 'Requested') {
      row.requestedTotal += amt;
    } else if (r.status === 'Pending') {
      row.pendingTotal += amt;
    }
  });

  const q = String(search || '')
    .trim()
    .toLowerCase()
    .replace(/^(flat|rm|room|फ्लॅट)\s*/i, '');

  const enriched = Array.from(map.values())
    .map((r) => {
      const paidTotal = r.paidCash + r.paidOnline;
      const billedTotal = paidTotal + r.requestedTotal + r.pendingTotal;
      const sortedItems = [...r.items].sort((a, b) => {
        const rank = (s) => (s === 'Pending' ? 0 : s === 'Requested' ? 1 : 2);
        const rCmp = rank(a.status) - rank(b.status);
        if (rCmp !== 0) return rCmp;
        const yCmp = String(b.year || '').localeCompare(String(a.year || ''));
        if (yCmp !== 0) return yCmp;
        return String(b.date || '').localeCompare(String(a.date || ''));
      });

      const pendingItems = sortedItems.filter((it) => it.status === 'Pending');
      const pendingYears = Array.from(
        new Set(pendingItems.map((it) => it.year).filter((y) => y && y !== '-'))
      );

      return {
        ...r,
        paidTotal,
        billedTotal,
        items: sortedItems,
        pendingItems,
        pendingYears,
      };
    })
    .filter((r) => {
      if (onlyPending && r.pendingTotal <= 0) return false;
      if (!q) return true;
      return r.flatNo.toLowerCase() === q || r.flatNo.toLowerCase().includes(q);
    });

  const flatRows = sortFlatDuesRows(enriched, sortBy);
  const totals = computeFlatDuesTotals(flatRows);

  const floorGroupMap = new Map();
  flatRows.forEach((r) => {
    if (!floorGroupMap.has(r.floorKey)) {
      floorGroupMap.set(r.floorKey, {
        key: r.floorKey,
        order: r.floorOrder,
        en: r.floorEn,
        mr: r.floorMr,
        rows: [],
        totals: null,
      });
    }
    floorGroupMap.get(r.floorKey).rows.push(r);
  });

  const floorPages = Array.from(floorGroupMap.values())
    .sort((a, b) => a.order - b.order)
    .map((g) => ({
      ...g,
      totals: computeFlatDuesTotals(g.rows),
    }));

  return {
    flatRows,
    floorPages,
    totals,
  };
}

export function buildFlatDuesExportRows(rows = []) {
  return (Array.isArray(rows) ? rows : []).map((r) => ({
    Flat_No: r.flatNo,
    Floor: r.floorEn || '-',
    Bills: r.billCount,
    Paid_Cash: r.paidCash,
    Paid_Online: r.paidOnline,
    Paid_Total: r.paidTotal,
    Requested: r.requestedTotal,
    Pending: r.pendingTotal,
    Pending_Years: (r.pendingYears || []).join(', '),
    Billed_Total: r.billedTotal,
  }));
}
