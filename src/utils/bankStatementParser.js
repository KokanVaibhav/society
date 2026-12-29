// src/utils/bankStatementParser.js
const MONTHS = {
  JAN: '01',
  FEB: '02',
  MAR: '03',
  APR: '04',
  MAY: '05',
  JUN: '06',
  JUL: '07',
  AUG: '08',
  SEP: '09',
  OCT: '10',
  NOV: '11',
  DEC: '12',
};

export function parseBankNumber(raw) {
  if (raw == null || raw === '') return 0;
  if (typeof raw === 'number') return Number.isFinite(raw) ? raw : 0;
  const cleaned = String(raw)
    .replace(/[₹,\s]/g, '')
    .replace(/[()]/g, (m) => (m === '(' ? '-' : ''));
  const n = Number(cleaned);
  return Number.isFinite(n) ? n : 0;
}

export function normalizeStatementDate(raw) {
  if (raw == null || raw === '') return '';
  const str = String(raw).trim();
  if (/^\d{4}-\d{2}-\d{2}/.test(str)) return str.slice(0, 10);

  const mMonth = str.match(/^(\d{1,2})[-/\s]([A-Za-z]{3})[-/\s](\d{2,4})$/);
  if (mMonth) {
    const mo = MONTHS[mMonth[2].toUpperCase()];
    if (mo) {
      const y = mMonth[3].length === 2 ? `20${mMonth[3]}` : mMonth[3];
      return `${y}-${mo}-${mMonth[1].padStart(2, '0')}`;
    }
  }

  const mNum = str.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{2,4})$/);
  if (mNum) {
    const y = mNum[3].length === 2 ? `20${mNum[3]}` : mNum[3];
    return `${y}-${mNum[2].padStart(2, '0')}-${mNum[1].padStart(2, '0')}`;
  }
  return '';
}

export function extractRefsFromNarration(narration = '', explicitRef = '') {
  const out = new Set();
  const add = (v) => {
    const s = String(v || '').trim().toUpperCase();
    if (s.length >= 5) out.add(s);
  };
  add(explicitRef);
  String(narration || '')
    .split(/[\s/,;:-]+/)
    .forEach((tok) => {
      if (/^(UPI|NEFT|RTGS|IMPS|TRANSFER|BY|TO|FDRL|XX\d+)$/i.test(tok)) return;
      if (/^[A-Z0-9]{6,22}$/i.test(tok) && /\d/.test(tok)) add(tok);
    });
  return Array.from(out);
}

function detectDelimiter(line = '') {
  let inQuotes = false;
  const counts = { ',': 0, ';': 0, '\t': 0 };

  for (let i = 0; i < line.length; i += 1) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') i += 1;
      else inQuotes = !inQuotes;
    } else if (!inQuotes && Object.prototype.hasOwnProperty.call(counts, ch)) {
      counts[ch] += 1;
    }
  }

  if (counts[';'] > counts[','] && counts[';'] >= counts['\t']) return ';';
  if (counts['\t'] > counts[','] && counts['\t'] > counts[';']) return '\t';
  return ',';
}

function parseDelimitedLine(line, delimiter = ',') {
  const out = [];
  let cur = '';
  let inQuotes = false;
  for (let i = 0; i < line.length; i += 1) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        cur += '"';
        i += 1;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === delimiter && !inQuotes) {
      out.push(cur.trim());
      cur = '';
    } else {
      cur += ch;
    }
  }
  out.push(cur.trim());
  return out;
}

function parseHtmlTableMatrix(html) {
  const doc = new DOMParser().parseFromString(html, 'text/html');
  const rows = Array.from(doc.querySelectorAll('tr'));
  return rows.map((tr) =>
    Array.from(tr.querySelectorAll('th,td')).map((cell) => (cell.textContent || '').trim())
  );
}

function findHeaderRowIndex(matrix) {
  const keys = ['transaction date', 'txn date', 'value date', 'date', 'particulars', 'narration'];
  for (let i = 0; i < Math.min(matrix.length, 30); i += 1) {
    const row = Array.isArray(matrix[i]) ? matrix[i] : [];
    const rowText = row.map((c) => String(c ?? '').toLowerCase()).join(' ');
    const hasDate = rowText.includes('date') || rowText.includes('दिनांक');
    const hasAmtOrDesc = keys.some((k) => rowText.includes(k));
    if (hasDate && hasAmtOrDesc) return i;
  }
  return 0;
}

function rowsMatrixToStatement(matrix) {
  const parseErrors = [];
  if (!Array.isArray(matrix) || matrix.length < 2) {
    return { rows: [], parseErrors: ['Statement has no data rows.'] };
  }

  const headerIdx = findHeaderRowIndex(matrix);
  const rawHeaders = Array.isArray(matrix[headerIdx]) ? matrix[headerIdx] : [];
  const headers = rawHeaders.map((h) => String(h ?? '').trim().toLowerCase());
  const findCol = (list) =>
    headers.findIndex(
      (h) => typeof h === 'string' && h.length > 0 && list.some((k) => h.includes(k))
    );

  const dateIdx = findCol(['transaction date', 'txn date', 'value date', 'date', 'दिनांक']);
  const timeIdx = findCol(['transaction time', 'time']);
  const descIdx = findCol([
    'particulars',
    'narration',
    'description',
    'remark',
    'details',
    'तपशील',
  ]);
  const refIdx = findCol(['utr', 'chq', 'cheque', 'reference', 'ref']);
  const creditIdx = findCol(['credit', 'deposit', 'cr', 'जमा']);
  const debitIdx = findCol(['debit', 'withdrawal', 'dr', 'खर्च']);
  const amtIdx = findCol(['amount', 'amt', 'रक्कम']);
  const balIdx = findCol(['balance', 'closing']);

  const seen = new Set();
  const rows = [];

  matrix.slice(headerIdx + 1).forEach((cols, idx) => {
    if (!Array.isArray(cols) || cols.every((c) => String(c ?? '').trim() === '')) return;
    const lineNo = headerIdx + idx + 2;

    const rawDate = dateIdx >= 0 ? cols[dateIdx] : cols[0];
    const date = normalizeStatementDate(rawDate);
    const time = timeIdx >= 0 ? String(cols[timeIdx] ?? '').trim() : '';
    const narration = String((descIdx >= 0 ? cols[descIdx] : cols[1]) ?? '').trim();
    const explicitRef = refIdx >= 0 ? String(cols[refIdx] ?? '').trim() : '';
    const balance = balIdx >= 0 ? parseBankNumber(cols[balIdx]) : null;

    const cr = creditIdx >= 0 ? Math.abs(parseBankNumber(cols[creditIdx])) : 0;
    const dr = debitIdx >= 0 ? Math.abs(parseBankNumber(cols[debitIdx])) : 0;

    let signedAmount = 0;
    if (cr > 0 && dr === 0) signedAmount = cr;
    else if (dr > 0 && cr === 0) signedAmount = -dr;
    else if (cr > 0 || dr > 0) signedAmount = cr - dr;
    else signedAmount = amtIdx >= 0 ? parseBankNumber(cols[amtIdx]) : 0;

    const issues = [];
    if (!date) issues.push(`Row ${lineNo}: Invalid date`);
    if (Math.abs(signedAmount) === 0) issues.push(`Row ${lineNo}: Zero amount`);

    const refs = extractRefsFromNarration(narration, explicitRef);
    const sig = `${date}|${signedAmount}|${refs[0] || narration.toLowerCase()}`;
    if (seen.has(sig)) issues.push(`Row ${lineNo}: Possible duplicate`);
    seen.add(sig);

    if (issues.length) parseErrors.push(...issues);

    rows.push({
      bankId: `stmt-${idx + 1}-${Date.now().toString(36)}`,
      lineNo,
      date,
      time,
      narration,
      ref: refs[0] || explicitRef,
      refs,
      amount: signedAmount,
      balance,
      type: signedAmount >= 0 ? 'Income' : 'Expense',
      matchStatus: 'MISSING',
      matchedTxId: '',
      matchedTxIds: [],
      matchScore: 0,
      matchReason: '',
      ledgerGroupSum: null,
      ledgerDiff: null,
      issues,
    });
  });

  return { rows, parseErrors };
}

export async function parseBankStatementFile(file) {
  const name = String(file?.name || '').toLowerCase();
  const text = await file.text();

  if (name.endsWith('.xls') || name.endsWith('.html') || /<table[\s>]/i.test(text)) {
    const matrix = parseHtmlTableMatrix(text);
    if (matrix.length >= 2) return rowsMatrixToStatement(matrix);
  }

  if (name.endsWith('.xlsx')) {
    return {
      rows: [],
      parseErrors: [
        'Binary .xlsx requires "xlsx" package (npm install xlsx) or save statement as .csv / HTML-.xls.',
      ],
    };
  }

  const lines = text
    .replace(/^\uFEFF/, '')
    .split(/\r?\n/)
    .filter((l) => l.trim() !== '');
  const delimiter = detectDelimiter(lines[0] || '');
  const matrix = lines.map((l) => parseDelimitedLine(l, delimiter));
  return rowsMatrixToStatement(matrix);
}

export function buildLedgerRefGroups(ledgerRows = []) {
  const groups = new Map();
  for (const tx of Array.isArray(ledgerRows) ? ledgerRows : []) {
    if (!tx || tx.status === 'Deleted') continue;
    const ref = String(tx.transaction_ref || '').trim().toUpperCase();
    if (!ref) continue;
    if (!groups.has(ref)) {
      groups.set(ref, { ref, ids: [], rows: [], total: 0, paidTotal: 0 });
    }
    const g = groups.get(ref);
    const amt = Math.abs(Number(tx.amount) || 0);
    const signed = tx.type === 'Expense' ? -amt : amt;
    g.ids.push(String(tx.id));
    g.rows.push(tx);
    g.total = Math.round((g.total + signed) * 100) / 100;
    if (tx.status === 'Paid') {
      g.paidTotal = Math.round((g.paidTotal + signed) * 100) / 100;
    }
  }
  return groups;
}

export function matchStatementToLedger(stmtRows, ledgerRows) {
  const usedTxIds = new Set();
  const byRef = buildLedgerRefGroups(ledgerRows);

  const isTransfer = (tx) => {
    const t = String(tx?.type || '').trim().toLowerCase();
    return t === 'transfer' || t === 'contra';
  };

  const daysBetween = (a, b) => {
    if (!a || !b) return 999;
    const tA = new Date(`${a}T00:00:00`).getTime();
    const tB = new Date(`${b}T00:00:00`).getTime();
    return Number.isNaN(tA) || Number.isNaN(tB) ? 999 : Math.abs(Math.round((tA - tB) / 86400000));
  };

  return stmtRows.map((b) => {
    const absAmt = Math.abs(Number(b.amount) || 0);
    const bankType = b.amount >= 0 ? 'Income' : 'Expense';
    const bankRefs = (b.refs || []).map((x) => String(x).toUpperCase());

    // 1) Transaction Ref 1-to-1 / 1-to-Many (Merged) match
    for (const ref of bankRefs) {
      const group = byRef.get(ref);
      if (!group || !Array.isArray(group.rows) || group.rows.length === 0) continue;

      const candidates = group.rows.filter(
        (tx) => !usedTxIds.has(String(tx.id)) && (!tx.type || isTransfer(tx) || tx.type === bankType)
      );
      if (candidates.length === 0) continue;

      const exactSingle = candidates.find(
        (tx) => Math.abs(Math.abs(Number(tx.amount) || 0) - absAmt) <= 0.01
      );
      if (exactSingle) {
        const id = String(exactSingle.id);
        usedTxIds.add(id);
        return {
          ...b,
          matchStatus: 'MATCHED',
          matchedTxId: id,
          matchedTxIds: [id],
          matchScore: 100,
          matchReason: `Ref ${ref} (1:1)`,
          ledgerGroupSum: Math.abs(Number(exactSingle.amount) || 0) * (bankType === 'Expense' ? -1 : 1),
          ledgerDiff: 0,
        };
      }

      const groupSum = candidates.reduce((s, tx) => {
        const amt = Math.abs(Number(tx.amount) || 0);
        return s + (tx.type === 'Expense' ? -amt : amt);
      }, 0);

      const signedBankAmt = b.amount >= 0 ? absAmt : -absAmt;
      const diff = Math.round((groupSum - signedBankAmt) * 100) / 100;
      const ids = candidates.map((tx) => String(tx.id));

      if (candidates.length > 1 && Math.abs(diff) <= 0.01) {
        ids.forEach((id) => usedTxIds.add(id));
        return {
          ...b,
          matchStatus: 'MATCHED',
          matchedTxId: ids[0],
          matchedTxIds: ids,
          matchScore: 98,
          matchReason: `Ref ${ref} (Merged x${ids.length})`,
          ledgerGroupSum: groupSum,
          ledgerDiff: 0,
        };
      }

      return {
        ...b,
        matchStatus: 'DIFF',
        matchedTxId: '',
        matchedTxIds: ids,
        matchScore: 0,
        ledgerGroupSum: groupSum,
        ledgerDiff: diff,
        matchReason: `Ref ${ref} (x${ids.length}) Diff ${diff >= 0 ? '+' : ''}${diff}`,
      };
    }

    // 2) Fallback: Amount + Date (when Ref is missing)
    let best = null;
    let bestScore = 0;
    for (const tx of ledgerRows) {
      const txId = String(tx.id);
      if (usedTxIds.has(txId)) continue;
      if (tx.type && !isTransfer(tx) && tx.type !== bankType) continue;
      if (Math.abs(Math.abs(Number(tx.amount) || 0) - absAmt) > 0.01) continue;

      const diff = daysBetween(b.date, tx.date);
      const score = diff === 0 ? 80 : diff <= 3 ? 75 : 0;
      if (score > bestScore) {
        bestScore = score;
        best = tx;
      }
    }

    if (best && bestScore >= 75) {
      const id = String(best.id);
      usedTxIds.add(id);
      return {
        ...b,
        matchStatus: 'MATCHED',
        matchedTxId: id,
        matchedTxIds: [id],
        matchScore: bestScore,
        matchReason: 'Amt + Date',
        ledgerGroupSum: Math.abs(Number(best.amount) || 0) * (bankType === 'Expense' ? -1 : 1),
        ledgerDiff: 0,
      };
    }

    return {
      ...b,
      matchStatus: 'MISSING',
      matchedTxId: '',
      matchedTxIds: [],
      matchScore: 0,
      matchReason: 'Missing in App',
      ledgerGroupSum: null,
      ledgerDiff: null,
    };
  });
}
