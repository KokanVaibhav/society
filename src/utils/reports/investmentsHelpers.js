// src/utils/reports/investmentsHelpers.js
import { formatShortDate } from '../formatters';

export const INVESTMENTS_PAGE_SIZE = 15;

export function isClosedStatus(status) {
  const s = String(status || '').trim().toLowerCase();
  return s === 'closed' || s === 'matured' || s === 'completed' || s === 'inactive';
}

export function formatDateShortSafe(d) {
  try {
    return formatShortDate(d);
  } catch {
    return String(d || '-');
  }
}

export function escapeHtml(val = '') {
  return String(val ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function parseDateTimestamp(val) {
  if (!val) return 0;
  const t = new Date(val).getTime();
  return Number.isFinite(t) ? t : 0;
}

export function getMaturityBadge(maturityDate, closed) {
  if (closed || !maturityDate) return null;
  const target = new Date(maturityDate);
  if (!Number.isFinite(target.getTime())) return null;

  const now = new Date();
  const diffDays = Math.ceil((target.getTime() - now.getTime()) / (1000 * 60 * 60 * 24));

  if (diffDays < 0) return { tone: 'overdue', label: 'Overdue' };
  if (diffDays <= 30) return { tone: 'soon', label: `${diffDays}d left` };
  return null;
}

export function buildInvestmentsDataset({
  investments = [],
  records = [],
  search = '',
  statusFilter = 'ALL',
}) {
  const investmentLedgerRows = (Array.isArray(records) ? records : []).filter((r) => {
    if (!r || r.status === 'Deleted') return false;
    const hay = `${r.category || ''} ${r.description || ''} ${r.note || ''}`.toLowerCase();
    return (
      hay.includes('invest') ||
      hay.includes('fd') ||
      hay.includes('deposit') ||
      hay.includes('bond') ||
      hay.includes('गुंतवणूक')
    );
  });

  const ledgerInvestmentTotal = investmentLedgerRows.reduce((sum, r) => {
    if (r.status === 'Pending' || r.status === 'Requested') return sum;
    const amt = Number(r.amount) || 0;
    return r.type === 'Expense' ? sum + amt : sum - amt;
  }, 0);

  const q = String(search || '').trim().toLowerCase();

  const sortedRows = (Array.isArray(investments) ? investments : [])
    .map((inv) => {
      const statusRaw = inv.inv_status ?? inv.status ?? 'ACTIVE';
      const closed = isClosedStatus(statusRaw);

      const invId = String(inv.inv_id || '').trim();
      const invType = String(inv.inv_type || inv.type || 'FD').trim();
      const bankName = String(
        inv.bank_name || inv.institution || inv.title || inv.name || ''
      ).trim();
      const receiptNo = String(inv.fd_receipt_no || '').trim();
      const holderName = String(inv.name_on_fd || '').trim();
      const noteText = String(inv.inv_note || '').trim();

      const title = [invId, invType].filter(Boolean).join(' • ') || bankName || '-';
      const subtitle = [receiptNo, holderName].filter(Boolean).join(' • ') || noteText || '-';

      const principal = Number(inv.principal_amount ?? inv.amount ?? 0) || 0;
      const maturityAmt =
        Number(inv.maturity_amount ?? inv.expected_maturity ?? principal) || principal;
      const startDate = inv.start_date || inv.date || '';
      const maturityDate = inv.maturity_date || inv.end_date || '';

      const hasLedgerMatch = investmentLedgerRows.some((tx) => {
        const txAmt = Math.abs(Number(tx.amount) || 0);
        const txText = `${tx.category || ''} ${tx.description || ''} ${tx.note || ''}`.toLowerCase();
        const idOrReceiptHit =
          (invId && txText.includes(invId.toLowerCase())) ||
          (receiptNo && txText.includes(receiptNo.toLowerCase()));
        const bankAndAmtHit =
          bankName &&
          txText.includes(bankName.toLowerCase()) &&
          Math.abs(txAmt - principal) <= 1;
        return idOrReceiptHit || bankAndAmtHit;
      });

      return {
        ...inv,
        statusRaw,
        closed,
        invId,
        invType,
        bankName: bankName || '-',
        receiptNo,
        holderName,
        title,
        subtitle,
        principal,
        maturityAmt,
        startDate,
        maturityDate,
        hasLedgerMatch,
        maturityBadge: getMaturityBadge(maturityDate, closed),
      };
    })
    .filter((r) => {
      if (statusFilter === 'ACTIVE' && r.closed) return false;
      if (statusFilter === 'CLOSED' && !r.closed) return false;
      if (!q) return true;
      const hay =
        `${r.invId} ${r.invType} ${r.bankName} ${r.receiptNo} ${r.holderName} ${r.statusRaw}`.toLowerCase();
      return hay.includes(q);
    })
    .sort((a, b) => {
      if (a.closed !== b.closed) return a.closed ? 1 : -1;
      const tA = parseDateTimestamp(a.startDate);
      const tB = parseDateTimestamp(b.startDate);
      if (tB !== tA) return tB - tA;
      return String(b.id || b.invId || '').localeCompare(String(a.id || a.invId || ''));
    });

  const activeRows = sortedRows.filter((r) => !r.closed);
  const closedRows = sortedRows.filter((r) => r.closed);

  const activePrincipal = activeRows.reduce((s, r) => s + r.principal, 0);
  const expectedMaturity = activeRows.reduce((s, r) => s + r.maturityAmt, 0);
  const closedPrincipal = closedRows.reduce((s, r) => s + r.principal, 0);

  return {
    sortedRows,
    ledgerInvestmentTotal,
    metrics: {
      activeCount: activeRows.length,
      closedCount: closedRows.length,
      activePrincipal,
      expectedMaturity,
      closedPrincipal,
      ledgerDiff: activePrincipal - ledgerInvestmentTotal,
    },
  };
}

export function buildInvestmentsExportRows(rows = []) {
  return (Array.isArray(rows) ? rows : []).map((r) => ({
    Inv_ID: r.invId || '-',
    Type: r.invType || 'FD',
    Bank_Name: r.bankName || '-',
    Receipt_No: r.receiptNo || '-',
    Name_On_FD: r.holderName || '-',
    Status: r.statusRaw || (r.closed ? 'CLOSED' : 'ACTIVE'),
    Start_Date: r.startDate || '',
    Maturity_Date: r.maturityDate || '',
    Interest_Rate: r.interest_rate ?? '',
    Principal: r.principal,
    Maturity_Amount: r.maturityAmt,
    Ledger_Match: r.hasLedgerMatch ? 'Matched' : 'Check',
  }));
}
