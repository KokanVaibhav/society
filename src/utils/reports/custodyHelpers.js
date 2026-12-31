// src/utils/reports/custodyHelpers.js
import {
  isBankToBankMode,
  isBankToCashMode,
  isCashToBankMode,
  isTransferMode,
} from '../accounts/accountsHelpers';

// [SECTION: CONSTANTS & CLASSIFICATION START]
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
// [SECTION: CONSTANTS & CLASSIFICATION END]

// [SECTION: NORMALIZERS & MODE CHECKS START]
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

export function normalizeEndpoint(val = '') {
  return String(val || '').trim().toUpperCase();
}

export function isMemberAdvanceIssueRow(row) {
  const t = String(row?.type || '').trim().toLowerCase();
  const toAcc = normalizeEndpoint(row?.to_account);
  const cat = String(row?.category || '').trim().toLowerCase();
  return (
    (t === 'transfer' || isTransferMode(row?.mode)) &&
    (toAcc === 'MEMBER_ADVANCE' || (cat.includes('advance') && !cat.includes('return')))
  );
}

export function isMemberAdvanceReturnRow(row) {
  const t = String(row?.type || '').trim().toLowerCase();
  const fromAcc = normalizeEndpoint(row?.from_account);
  const cat = String(row?.category || '').trim().toLowerCase();
  return (
    (t === 'transfer' || isTransferMode(row?.mode)) &&
    (fromAcc === 'MEMBER_ADVANCE' || cat.includes('return'))
  );
}

export function isAdvanceCashBucket(row) {
  if (isCashMode(row?.mode)) return true;
  const fromAcc = normalizeEndpoint(row?.from_account);
  const toAcc = normalizeEndpoint(row?.to_account);
  return fromAcc === 'CASH' || toAcc === 'CASH';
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
    cat.includes('bank transfer') ||
    cat.includes('advance')
  );
}

export function getTransferCashDelta(row) {
  const amt = Number(row?.amount) || 0;
  const mode = String(row?.mode || '').trim();
  const modeLower = mode.toLowerCase();
  const fromAcc = normalizeEndpoint(row?.from_account);
  const toAcc = normalizeEndpoint(row?.to_account);
  const hay = `${modeLower} ${row?.category || ''} ${row?.description || ''} ${row?.note || ''}`.toLowerCase();

  // Member Advance issue: Cash out reduces Cash in Hand; Bank/UPI advance does not touch Cash in Hand
  if (isMemberAdvanceIssueRow(row)) {
    return isAdvanceCashBucket(row) ? -amt : 0;
  }

  // Member Advance return: Cash returned back to Cash increases Cash in Hand
  if (isMemberAdvanceReturnRow(row)) {
    return toAcc === 'CASH' || isCashMode(row?.mode) ? amt : 0;
  }

  if (isBankToBankMode(mode) || hay.includes('bank to bank') || hay.includes('bank_to_bank')) {
    return 0;
  }

  if (
    isBankToCashMode(mode) ||
    modeLower.includes('bank to cash') ||
    modeLower.includes('bank_to_cash') ||
    modeLower.includes('bank->cash') ||
    fromAcc !== 'CASH' && toAcc === 'CASH' ||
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
    fromAcc === 'CASH' && toAcc !== 'CASH' ||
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
// [SECTION: NORMALIZERS & MODE CHECKS END]

// [SECTION: OPENING CASH CONFIG START]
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
// [SECTION: OPENING CASH CONFIG END]

// [SECTION: ADVANCE LEDGER (CASH + BANK/UPI) START]
function createBucketStats() {
  return {
    issued: 0,
    used: 0,
    returned: 0,
    balance: 0,
  };
}

export function buildAdvanceLedgerDataset(records = [], profilesById = {}) {
  const rows = (Array.isArray(records) ? records : []).filter(
    (r) => r && r.status !== 'Deleted'
  );

  const advancesById = new Map();
  const holderMap = new Map();
  const giverMap = new Map();
  const bankAdvanceOutByAccount = new Map();
  const bankAdvanceReturnByAccount = new Map();

  const ensureHolder = (userId) => {
    const key = String(userId || '').trim();
    if (!key) return null;
    if (!holderMap.has(key)) {
      holderMap.set(key, {
        userId: key,
        name: profilesById[key] || key,
        cash: createBucketStats(),
        bank: createBucketStats(),
        totalIssued: 0,
        totalUsed: 0,
        totalReturned: 0,
        totalBalance: 0,
        advanceCount: 0,
      });
    }
    return holderMap.get(key);
  };

  const ensureGiver = (giverKey, label) => {
    const key = normalizeKey(giverKey || label || 'unassigned');
    if (!giverMap.has(key)) {
      giverMap.set(key, {
        giverKey: key,
        name: label || key,
        cash: createBucketStats(),
        bank: createBucketStats(),
        totalIssued: 0,
        totalUsed: 0,
        totalReturned: 0,
        totalBalance: 0,
        advanceCount: 0,
      });
    }
    return giverMap.get(key);
  };

  // Pass 1: register Advance issues (Paid / active)
  rows.forEach((r) => {
    if (!isMemberAdvanceIssueRow(r)) return;
    if (r.status === 'Deleted') return;

    const amt = Number(r.amount) || 0;
    const isCash = isAdvanceCashBucket(r);
    const holderId = String(r.assigned_to_user_id || '').trim();
    const giverKey = r.created_by_id || r.created_by || 'unassigned';
    const giverLabel = profilesById[String(r.created_by_id || '')] || resolveRawActor(r);
    const fromAcc = normalizeEndpoint(r.from_account);

    if (!isCash && fromAcc && fromAcc !== 'CASH') {
      bankAdvanceOutByAccount.set(
        fromAcc,
        (bankAdvanceOutByAccount.get(fromAcc) || 0) + amt
      );
    }

    const advRecord = {
      id: String(r.id),
      holderId,
      holderName: (holderId && profilesById[holderId]) || 'Member',
      giverKey: normalizeKey(giverKey),
      giverName: giverLabel,
      date: r.date || '',
      mode: r.mode || (isCash ? 'Cash' : 'UPI'),
      fromAccount: fromAcc || (isCash ? 'CASH' : 'BANK'),
      isCash,
      status: r.status || 'Paid',
      issued: amt,
      used: 0,
      returned: 0,
      balance: amt,
      raw: r,
    };
    advancesById.set(String(r.id), advRecord);

    if (holderId) {
      const h = ensureHolder(holderId);
      h.advanceCount += 1;
      if (isCash) h.cash.issued += amt;
      else h.bank.issued += amt;
    }

    const g = ensureGiver(giverKey, giverLabel);
    g.advanceCount += 1;
    if (isCash) g.cash.issued += amt;
    else g.bank.issued += amt;
  });

  // Pass 2: apply linked Expenses & Returns
  rows.forEach((r) => {
    const parentId = String(r.parent_advance_id || '').trim();
    if (!parentId || !advancesById.has(parentId)) return;

    const adv = advancesById.get(parentId);
    const amt = Number(r.amount) || 0;
    const typeLower = String(r.type || '').trim().toLowerCase();
    const isReturn = isMemberAdvanceReturnRow(r);

    if (typeLower === 'expense') {
      adv.used += amt;
      const useCash = isCashMode(r.mode) || (!r.from_account && adv.isCash);
      if (adv.holderId) {
        const h = ensureHolder(adv.holderId);
        if (useCash) h.cash.used += amt;
        else h.bank.used += amt;
      }
      const g = ensureGiver(adv.giverKey, adv.giverName);
      if (useCash) g.cash.used += amt;
      else g.bank.used += amt;
    } else if (isReturn) {
      adv.returned += amt;
      const toAcc = normalizeEndpoint(r.to_account);
      const retCash = isCashMode(r.mode) || toAcc === 'CASH';
      if (!retCash && toAcc && toAcc !== 'CASH') {
        bankAdvanceReturnByAccount.set(
          toAcc,
          (bankAdvanceReturnByAccount.get(toAcc) || 0) + amt
        );
      }
      if (adv.holderId) {
        const h = ensureHolder(adv.holderId);
        if (retCash) h.cash.returned += amt;
        else h.bank.returned += amt;
      }
      const g = ensureGiver(adv.giverKey, adv.giverName);
      if (retCash) g.cash.returned += amt;
      else g.bank.returned += amt;
    }
  });

  const finalizeStats = (entry) => {
    entry.cash.balance = Math.round((entry.cash.issued - entry.cash.used - entry.cash.returned) * 100) / 100;
    entry.bank.balance = Math.round((entry.bank.issued - entry.bank.used - entry.bank.returned) * 100) / 100;
    entry.totalIssued = Math.round((entry.cash.issued + entry.bank.issued) * 100) / 100;
    entry.totalUsed = Math.round((entry.cash.used + entry.bank.used) * 100) / 100;
    entry.totalReturned = Math.round((entry.cash.returned + entry.bank.returned) * 100) / 100;
    entry.totalBalance = Math.round((entry.cash.balance + entry.bank.balance) * 100) / 100;
    return entry;
  };

  const advances = Array.from(advancesById.values()).map((a) => ({
    ...a,
    balance: Math.round((a.issued - a.used - a.returned) * 100) / 100,
  }));

  const holders = Array.from(holderMap.values()).map(finalizeStats);
  const givers = Array.from(giverMap.values()).map(finalizeStats);

  const totals = advances.reduce(
    (acc, a) => {
      if (a.isCash) {
        acc.cashIssued += a.issued;
        acc.cashUsed += a.used;
        acc.cashReturned += a.returned;
        acc.cashBalance += a.balance;
      } else {
        acc.bankIssued += a.issued;
        acc.bankUsed += a.used;
        acc.bankReturned += a.returned;
        acc.bankBalance += a.balance;
      }
      acc.totalIssued += a.issued;
      acc.totalUsed += a.used;
      acc.totalReturned += a.returned;
      acc.totalBalance += a.balance;
      return acc;
    },
    {
      cashIssued: 0,
      cashUsed: 0,
      cashReturned: 0,
      cashBalance: 0,
      bankIssued: 0,
      bankUsed: 0,
      bankReturned: 0,
      bankBalance: 0,
      totalIssued: 0,
      totalUsed: 0,
      totalReturned: 0,
      totalBalance: 0,
    }
  );

  return {
    advances,
    holders,
    givers,
    totals,
    bankAdvanceOutByAccount,
    bankAdvanceReturnByAccount,
  };
}
// [SECTION: ADVANCE LEDGER (CASH + BANK/UPI) END]

// [SECTION: CUSTODY DATASET BUILDER START]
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

  const advanceLedger = buildAdvanceLedgerDataset(filteredRecords, profilesById);
  const holderById = new Map(advanceLedger.holders.map((h) => [normalizeKey(h.userId), h]));
  const giverByKey = new Map(advanceLedger.givers.map((g) => [normalizeKey(g.giverKey), g]));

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

      const advHeld = holderById.get(r.userKey) || null;
      const advGiven = giverByKey.get(r.userKey) || null;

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
        advanceHeld: advHeld,
        advanceGiven: advGiven,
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
    advanceLedger,
    cashBacklogTotal: Math.round(blSum * 100) / 100,
    cashBacklogRows: blRows,
  };
}
// [SECTION: CUSTODY DATASET BUILDER END]
