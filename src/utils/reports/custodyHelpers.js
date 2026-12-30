// src/utils/reports/custodyHelpers.js
import {
  isBankToBankMode,
  isBankToCashMode,
  isCashToBankMode,
  isTransferMode,
} from '../accountsHelpers';

const PUJA_KEYS = ['puja', 'pujechi', 'pujeche', 'पूजा', 'पूजेची', 'sponsor', 'प्रायोजक'];
const HOLI_KEYS = ['holi', 'होळी'];
const JATRA_KEYS = ['jatra', 'जत्रा', 'जागेवाला'];
const ANNUAL_KEYS = ['annual', 'noc', 'maintenance', 'rent', 'lease'];

export const CUSTODY_EVENT_BUCKETS = [
  { key: 'Jatra', mr: 'जत्रा', en: 'Jatra' },
  { key: 'Puja', mr: 'पूजा', en: 'Puja' },
  { key: 'Holi', mr: 'होळी', en: 'Holi' },
  { key: 'Annual', mr: 'वार्षिक / NOC', en: 'Annual / NOC' },
  { key: 'Other', mr: 'इतर', en: 'Other' },
];

export function escapeHtml(val = '') {
  return String(val ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function isCashMode(mode) {
  const m = String(mode || '').trim().toLowerCase();
  return m === 'cash' || m === 'रोख';
}

export function isCashBlRow(row) {
  const m = String(row?.mode || '').trim().toLowerCase();
  return m === 'cash bl' || m === 'cash_bl' || m === 'backlog';
}

export function isTransferRow(row) {
  const t = String(row?.type || '').trim().toLowerCase();
  if (t === 'transfer' || t === 'contra') return true;
  if (isTransferMode(row?.mode)) return true;
  const cat = String(row?.category || '').trim().toLowerCase();
  return (
    cat.includes('contra') ||
    cat.includes('cash deposit to bank') ||
    cat.includes('bank withdrawal to cash') ||
    cat.includes('bank to bank') ||
    cat.includes('bank transfer')
  );
}

export function getTransferCashDelta(row) {
  const amt = Number(row?.amount) || 0;
  const mode = String(row?.mode || '').trim();
  const modeLower = mode.toLowerCase();
  const hay = `${modeLower} ${row?.category || ''} ${row?.description || ''} ${row?.note || ''}`.toLowerCase();

  if (isBankToBankMode(mode) || hay.includes('bank to bank') || hay.includes('bank_to_bank')) {
    return 0;
  }

  if (
    isBankToCashMode(mode) ||
    modeLower.includes('bank to cash') ||
    modeLower.includes('bank_to_cash') ||
    modeLower.includes('bank->cash') ||
    hay.includes('withdrawal') ||
    hay.includes('withdraw')
  ) {
    return amt;
  }

  if (
    isCashToBankMode(mode) ||
    modeLower.includes('cash to bank') ||
    modeLower.includes('cash_to_bank') ||
    modeLower.includes('cash->bank') ||
    hay.includes('deposit to bank')
  ) {
    return -amt;
  }

  return 0;
}

export function getTransferBadge(mode) {
  if (isBankToBankMode(mode)) return 'B→B';
  if (isCashToBankMode(mode)) return 'C→B';
  if (isBankToCashMode(mode)) return 'B→C';
  return mode || 'TRANSFER';
}

export function normalizeKey(val = '') {
  return String(val || '').trim().toLowerCase();
}

export function normalizeInvoice(inv = '') {
  return String(inv || '').trim().toUpperCase();
}

export function getColumnYear(row, field) {
  const val = row?.[field];
  if (val === null || val === undefined) return '';
  return String(val).trim();
}

export function resolveRawActor(row) {
  const candidate =
    row?.created_by ||
    row?.collected_by ||
    row?.updated_by ||
    row?.actor_name ||
    'Unassigned';
  return String(candidate || 'Unassigned').trim();
}

export function parseJsonArrayIfNeeded(raw) {
  if (Array.isArray(raw)) return raw;
  if (typeof raw === 'string' && raw.trim()) {
    try {
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  }
  return [];
}

/**
 * Classifies a transaction into an Event bucket aligned with cashbookHelpers keywords.
 */
export function resolveEventBucket(row) {
  const cat = String(row?.category || '').trim().toLowerCase();
  const descNote = `${row?.description || ''} ${row?.note || ''}`.toLowerCase();

  if (
    JATRA_KEYS.some((k) => cat.includes(k.toLowerCase())) ||
    JATRA_KEYS.some((k) => descNote.includes(k.toLowerCase()))
  ) {
    return 'Jatra';
  }
  if (
    HOLI_KEYS.some((k) => cat.includes(k.toLowerCase())) ||
    HOLI_KEYS.some((k) => descNote.includes(k.toLowerCase()))
  ) {
    return 'Holi';
  }
  if (
    PUJA_KEYS.some((k) => cat.includes(k.toLowerCase())) ||
    PUJA_KEYS.some((k) => descNote.includes(k.toLowerCase()))
  ) {
    return 'Puja';
  }
  if (ANNUAL_KEYS.some((k) => cat.includes(k.toLowerCase()))) {
    return 'Annual';
  }
  return 'Other';
}

export function resolveOpeningCashConfig(openingRows, paymentYearFilter, profilesById = {}) {
  const list = Array.isArray(openingRows) ? openingRows : [];
  if (list.length === 0) {
    return { byId: new Map(), byEmail: new Map(), byName: new Map(), openingBacklog: 0 };
  }

  const targetNum = Number(paymentYearFilter);
  const byYear = new Map();
  list.forEach((r) => byYear.set(Number(r.fiscal_year), r));

  const sortedDesc = [...list].sort((a, b) => Number(b.fiscal_year) - Number(a.fiscal_year));
  const exactRow = Number.isFinite(targetNum) ? byYear.get(targetNum) : null;
  const fallbackRow =
    sortedDesc.find((r) => !Number.isFinite(targetNum) || Number(r.fiscal_year) <= targetNum) ||
    sortedDesc[0];

  const getHolders = (r) => {
    const h = parseJsonArrayIfNeeded(r?.cash_holders);
    if (h.length > 0) return h;
    const c = parseJsonArrayIfNeeded(r?.cash_custody);
    if (c.length > 0) return c;
    return parseJsonArrayIfNeeded(r?.user_cash_opening);
  };

  const picked =
    getHolders(exactRow).length > 0
      ? exactRow
      : getHolders(fallbackRow).length > 0
      ? fallbackRow
      : exactRow || fallbackRow;

  const entries = getHolders(picked);
  const byId = new Map();
  const byEmail = new Map();
  const byName = new Map();

  entries.forEach((item) => {
    const amt = Number(item?.amount ?? item?.opening ?? item?.balance ?? 0) || 0;
    const rawName = String(item?.name || item?.holder_name || item?.full_name || '').trim();
    const userId = normalizeKey(item?.user_id || item?.userId || '');
    const email = normalizeKey(item?.email || '');

    if (normalizeKey(rawName).includes('cash bl')) return;

    if (userId) {
      byId.set(userId, (byId.get(userId) || 0) + amt);
      if (profilesById[userId]) {
        const profNameKey = normalizeKey(profilesById[userId]);
        byName.set(profNameKey, (byName.get(profNameKey) || 0) + amt);
      }
    }
    if (email) {
      byEmail.set(email, (byEmail.get(email) || 0) + amt);
    }
    if (!userId && !email && rawName) {
      const nk = normalizeKey(rawName);
      byName.set(nk, (byName.get(nk) || 0) + amt);
    }
  });

  return {
    byId,
    byEmail,
    byName,
    openingBacklog: Number(picked?.cash_backlog ?? picked?.cash_bl ?? 0) || 0,
  };
}

export function buildCustodyDataset({
  records = [],
  openingRows = [],
  yearFilter = 'ALL',
  paymentYearFilter = 'ALL',
  statusFilter = 'ALL',
  search = '',
  onlyWithBalance = false,
  profilesByEmail = {},
  profilesById = {},
}) {
  const resolveDisplayName = (row) => {
    const emailKey = normalizeKey(row?.created_by || row?.collected_by || row?.updated_by);
    if (emailKey && profilesByEmail[emailKey]) return profilesByEmail[emailKey];
    if (row?.created_by_id && profilesById[String(row.created_by_id)]) {
      return profilesById[String(row.created_by_id)];
    }
    return resolveRawActor(row);
  };

  const openingCfg = resolveOpeningCashConfig(openingRows, paymentYearFilter, profilesById);
  const map = new Map();
  const blRows = [];
  const blByUser = new Map();
  let blSum = 0;

  const filteredRecords = (Array.isArray(records) ? records : []).filter((r) => {
    if (!r || r?.status === 'Deleted') return false;
    const rowYear = getColumnYear(r, 'year');
    const rowPayYear = getColumnYear(r, 'payment_year');
    if (yearFilter !== 'ALL' && rowYear !== String(yearFilter).trim()) return false;
    if (paymentYearFilter !== 'ALL' && rowPayYear !== String(paymentYearFilter).trim()) return false;
    if (statusFilter !== 'ALL' && r?.status !== statusFilter) return false;
    return true;
  });

  // Pass 1: strict mode = Cash BL per user (dynamic, no hardcode)
  filteredRecords.forEach((r) => {
    if (!isCashBlRow(r)) return;
    const amt = Number(r?.amount) || 0;
    const signed = r?.type === 'Expense' ? -amt : amt;
    blRows.push(r);
    if (r?.status === 'Paid') {
      blSum += signed;
      const userLabel = resolveDisplayName(r);
      const userKey = normalizeKey(r?.created_by_id || r?.created_by || userLabel);
      blByUser.set(userKey, (blByUser.get(userKey) || 0) + signed);
    }
  });

  // Pass 2: build user custody rows + Event & Category Cash buckets
  filteredRecords.forEach((r) => {
    if (isCashBlRow(r)) return;
    const amt = Number(r?.amount) || 0;
    const userLabel = resolveDisplayName(r);
    const userKey = normalizeKey(r?.created_by_id || r?.created_by || userLabel);
    const emailKey = normalizeKey(r?.created_by || r?.collected_by || r?.updated_by);

    if (!map.has(userKey)) {
      const idKey = normalizeKey(r?.created_by_id);
      const nameKey = normalizeKey(userLabel);
      const openingCash =
        (idKey && openingCfg.byId.get(idKey)) ??
        (emailKey && openingCfg.byEmail.get(emailKey)) ??
        (nameKey && openingCfg.byName.get(nameKey)) ??
        0;

      const eventBuckets = {};
      CUSTODY_EVENT_BUCKETS.forEach((b) => {
        eventBuckets[b.key] = { key: b.key, cashIn: 0, cashOut: 0, net: 0, count: 0 };
      });

      map.set(userKey, {
        userKey,
        user: userLabel,
        openingCash: Number(openingCash) || 0,
        cashCollected: 0,
        onlineCollected: 0,
        cashExpense: 0,
        onlineExpense: 0,
        cashToBankRaw: 0,
        cashTransferRawNet: 0,
        cashBlOffset: 0,
        cashTransferNet: 0,
        transferCount: 0,
        pendingCount: 0,
        requestedCount: 0,
        paidCount: 0,
        eventBuckets,
        categoryBuckets: {},
        transactions: [],
      });
    }

    const row = map.get(userKey);
    const isCash = isCashMode(r?.mode);
    const isTransfer = isTransferRow(r);
    const eventKey = resolveEventBucket(r);
    const catKey = String(r?.category || 'Other').trim() || 'Other';

    row.transactions.push({ ...r, eventBucket: eventKey });

    if (r?.status === 'Pending') {
      row.pendingCount += 1;
      return;
    }
    if (r?.status === 'Requested') {
      row.requestedCount += 1;
      return;
    }

    row.paidCount += 1;

    if (isTransfer) {
      row.transferCount += 1;
      const delta = getTransferCashDelta(r);
      row.cashTransferRawNet += delta;
      if (delta < 0) row.cashToBankRaw += Math.abs(delta);
      return;
    }

    if (isCash) {
      if (!row.categoryBuckets[catKey]) {
        row.categoryBuckets[catKey] = { category: catKey, cashIn: 0, cashOut: 0, net: 0, count: 0 };
      }
      row.eventBuckets[eventKey].count += 1;
      row.categoryBuckets[catKey].count += 1;

      if (r?.type === 'Income') {
        row.cashCollected += amt;
        row.eventBuckets[eventKey].cashIn += amt;
        row.categoryBuckets[catKey].cashIn += amt;
      } else if (r?.type === 'Expense') {
        row.cashExpense += amt;
        row.eventBuckets[eventKey].cashOut += amt;
        row.categoryBuckets[catKey].cashOut += amt;
      }
    } else if (r?.type === 'Income') {
      row.onlineCollected += amt;
    } else if (r?.type === 'Expense') {
      row.onlineExpense += amt;
    }
  });

  const q = search.trim().toLowerCase();

  const rows = Array.from(map.values())
    .map((r) => {
      const userBl = Math.max(0, Number(blByUser.get(r.userKey) || 0));
      const offset = Math.min(r.cashToBankRaw, userBl);
      const cashTransferNet = Math.round((r.cashTransferRawNet + offset) * 100) / 100;

      const totalIncome = r.cashCollected + r.onlineCollected;
      const totalExpense = r.cashExpense + r.onlineExpense;
      const cashInHand =
        Math.round((r.openingCash + r.cashCollected - r.cashExpense + cashTransferNet) * 100) / 100;

      Object.keys(r.eventBuckets).forEach((k) => {
        const b = r.eventBuckets[k];
        b.net = Math.round((b.cashIn - b.cashOut) * 100) / 100;
      });

      const categoryBucketList = Object.values(r.categoryBuckets)
        .map((b) => ({ ...b, net: Math.round((b.cashIn - b.cashOut) * 100) / 100 }))
        .sort((a, b) => Math.abs(b.net) - Math.abs(a.net));

      // Chronological running cash balance per user
      const chrono = [...r.transactions].sort((a, b) => {
        const d = String(a?.date || '').localeCompare(String(b?.date || ''));
        if (d !== 0) return d;
        return Number(a?.id || 0) - Number(b?.id || 0);
      });
      let runningCash = Number(r.openingCash) || 0;
      let remainingOffset = offset;
      const runningById = new Map();

      chrono.forEach((tx, idx) => {
        if (tx?.status === 'Paid') {
          if (isTransferRow(tx)) {
            let delta = getTransferCashDelta(tx);
            if (delta < 0 && remainingOffset > 0) {
              const applied = Math.min(Math.abs(delta), remainingOffset);
              remainingOffset -= applied;
              delta += applied;
            }
            runningCash += delta;
          } else if (isCashMode(tx?.mode)) {
            const a = Number(tx?.amount) || 0;
            runningCash += tx?.type === 'Expense' ? -a : a;
          }
        }
        runningById.set(String(tx?.id ?? `${tx?.date}-${idx}`), Math.round(runningCash * 100) / 100);
      });

      const sortedTx = [...r.transactions]
        .sort((a, b) => {
          const dCmp = String(b?.date || '').localeCompare(String(a?.date || ''));
          if (dCmp !== 0) return dCmp;
          return String(b?.id || '').localeCompare(String(a?.id || ''));
        })
        .map((tx, idx) => ({
          ...tx,
          runningCashBalance: runningById.get(String(tx?.id ?? `${tx?.date}-${idx}`)) ?? null,
        }));

      return {
        ...r,
        cashBlOffset: Math.round(offset * 100) / 100,
        cashTransferNet,
        categoryBucketList,
        transactions: sortedTx,
        totalIncome,
        totalExpense,
        grossTotal: totalIncome + totalExpense,
        cashInHand,
      };
    })
    .filter((r) => {
      if (q && !r.user.toLowerCase().includes(q)) return false;
      if (onlyWithBalance && r.cashInHand === 0) return false;
      return true;
    })
    .sort((a, b) => Math.abs(b.cashInHand) - Math.abs(a.cashInHand));

  const totals = rows.reduce(
    (acc, r) => ({
      openingCash: acc.openingCash + r.openingCash,
      cashCollected: acc.cashCollected + r.cashCollected,
      onlineCollected: acc.onlineCollected + r.onlineCollected,
      cashExpense: acc.cashExpense + r.cashExpense,
      onlineExpense: acc.onlineExpense + r.onlineExpense,
      cashTransferNet: acc.cashTransferNet + r.cashTransferNet,
      totalIncome: acc.totalIncome + r.totalIncome,
      totalExpense: acc.totalExpense + r.totalExpense,
      grossTotal: acc.grossTotal + r.grossTotal,
      cashInHand: acc.cashInHand + r.cashInHand,
      paidCount: acc.paidCount + r.paidCount,
    }),
    {
      openingCash: 0,
      cashCollected: 0,
      onlineCollected: 0,
      cashExpense: 0,
      onlineExpense: 0,
      cashTransferNet: 0,
      totalIncome: 0,
      totalExpense: 0,
      grossTotal: 0,
      cashInHand: 0,
      paidCount: 0,
    }
  );

  return {
    custodyRows: rows,
    totals,
    cashBacklogTotal: Math.round(blSum * 100) / 100,
    cashBacklogRows: blRows,
  };
}
