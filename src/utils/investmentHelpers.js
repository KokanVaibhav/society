// src/utils/investmentHelpers.js
import { formatINR, toMarathiDigits } from './formatters';

export function normalizeStatus(rawStatus) {
  const s = String(rawStatus || 'ACTIVE').trim().toUpperCase();
  if (s === 'CLOSED') return 'CLOSED';
  if (s === 'IN-PROCESS' || s === 'IN_PROCESS' || s === 'IN PROCESS') {
    return 'IN-PROCESS';
  }
  return 'ACTIVE';
}

export function getDaysRemaining(maturityDateStr) {
  if (!maturityDateStr) return null;
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const target = new Date(`${String(maturityDateStr).slice(0, 10)}T00:00:00`);
  if (Number.isNaN(target.getTime())) return null;
  return Math.round((target.getTime() - today.getTime()) / (1000 * 60 * 60 * 24));
}

export function formatCountdownLabel(maturityDateStr, status, isMarathi = false) {
  const norm = normalizeStatus(status);
  if (norm === 'CLOSED') {
    return isMarathi ? 'बंद (Closed)' : 'Closed';
  }
  const days = getDaysRemaining(maturityDateStr);
  if (days === null) return '-';
  if (days < 0) {
    const overdue = Math.abs(days);
    const val = isMarathi ? toMarathiDigits(overdue) : overdue;
    return isMarathi ? `${val} दिवस उलटले` : `${val} days overdue`;
  }
  if (days === 0) {
    return isMarathi ? 'आज मुदत संपत आहे' : 'Matures today';
  }
  if (days <= 45) {
    const val = isMarathi ? toMarathiDigits(days) : days;
    return isMarathi ? `${val} दिवस बाकी` : `${val} days left`;
  }
  const months = Math.round(days / 30);
  const val = isMarathi ? toMarathiDigits(months) : months;
  return isMarathi ? `${val} महिने बाकी` : `${val} months left`;
}

export function getTenureText(startDateStr, maturityDateStr, isMarathi = false) {
  if (!startDateStr || !maturityDateStr) return '';
  const start = new Date(`${String(startDateStr).slice(0, 10)}T00:00:00`);
  const end = new Date(`${String(maturityDateStr).slice(0, 10)}T00:00:00`);
  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) return '';
  const diffDays = Math.max(0, Math.round((end.getTime() - start.getTime()) / (1000 * 60 * 60 * 24)));
  const years = (diffDays / 365).toFixed(1);
  const val = isMarathi ? toMarathiDigits(years) : years;
  return isMarathi ? `${val} वर्षे` : `${val} yrs`;
}

export function formatShortDate(dateStr) {
  if (!dateStr) return '-';
  const d = new Date(`${String(dateStr).slice(0, 10)}T00:00:00`);
  if (Number.isNaN(d.getTime())) return String(dateStr);
  return d.toLocaleDateString('en-GB', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

/**
 * Sorting Rule:
 * 1. Non-CLOSED investments first, CLOSED investments always at the very bottom.
 * 2. Within each group, latest start_date at the top (descending).
 */
export function sortInvestments(list = []) {
  return [...list].sort((a, b) => {
    const aClosed = normalizeStatus(a.inv_status) === 'CLOSED';
    const bClosed = normalizeStatus(b.inv_status) === 'CLOSED';
    if (aClosed !== bClosed) {
      return aClosed ? 1 : -1;
    }
    const aTime = a.start_date ? new Date(a.start_date).getTime() : 0;
    const bTime = b.start_date ? new Date(b.start_date).getTime() : 0;
    if (bTime !== aTime) {
      return bTime - aTime;
    }
    return String(b.inv_id || '').localeCompare(String(a.inv_id || ''));
  });
}

export function computeInvestmentSummaries(list = []) {
  const activeOrInProcess = list.filter(
    (item) => normalizeStatus(item.inv_status) !== 'CLOSED'
  );

  const totalPrincipal = activeOrInProcess.reduce(
    (sum, item) => sum + (Number(item.principal_amount) || 0),
    0
  );
  const totalMaturity = activeOrInProcess.reduce(
    (sum, item) => sum + (Number(item.maturity_amount) || 0),
    0
  );

  const bankMap = new Map();
  const holderMap = new Map();

  activeOrInProcess.forEach((item) => {
    const bankKey = String(item.bank_name || 'Other').trim();
    const prevBank = bankMap.get(bankKey) || { label: bankKey, amount: 0, count: 0 };
    prevBank.amount += Number(item.principal_amount) || 0;
    prevBank.count += 1;
    bankMap.set(bankKey, prevBank);

    const holderKey = String(item.name_on_fd || 'Unknown').trim();
    const prevHolder = holderMap.get(holderKey) || { label: holderKey, amount: 0, count: 0 };
    prevHolder.amount += Number(item.principal_amount) || 0;
    prevHolder.count += 1;
    holderMap.set(holderKey, prevHolder);
  });

  return {
    totalPrincipal,
    totalMaturity,
    activeCount: activeOrInProcess.length,
    byBank: Array.from(bankMap.values()).sort((a, b) => b.amount - a.amount),
    byHolder: Array.from(holderMap.values()).sort((a, b) => b.amount - a.amount),
  };
}

export function generateNextInvId(existingList = []) {
  const year = new Date().getFullYear();
  let maxSeq = 0;
  existingList.forEach((row) => {
    const match = String(row.inv_id || '').match(/(\d+)$/);
    if (match) {
      const n = Number(match[1]);
      if (!Number.isNaN(n) && n > maxSeq) maxSeq = n;
    }
  });
  return `INV-${year}-${String(maxSeq + 1).padStart(3, '0')}`;
}

export function openInvestmentPrintView(records = [], isMarathi = false) {
  const sorted = sortInvestments(records);
  const { totalPrincipal, totalMaturity } = computeInvestmentSummaries(sorted);

  const rowsHtml = sorted
    .map(
      (r, idx) => `
      <tr>
        <td>${idx + 1}</td>
        <td><strong>${r.bank_name || '-'}</strong><br/><small>${r.inv_type || 'FD'} • ${r.fd_receipt_no || '-'}</small></td>
        <td>${r.name_on_fd || '-'}${r.nominies_on_fd ? `<br/><small>N: ${r.nominies_on_fd}</small>` : ''}</td>
        <td style="text-align:right;">${formatINR(r.principal_amount, { marathiDigits: isMarathi })}</td>
        <td style="text-align:right;">${formatINR(r.maturity_amount, { marathiDigits: isMarathi })}</td>
        <td style="text-align:center;">${r.interest_rate || 0}%</td>
        <td>${formatShortDate(r.start_date)}</td>
        <td>${formatShortDate(r.maturity_date)}</td>
        <td>${normalizeStatus(r.inv_status)}</td>
      </tr>`
    )
    .join('');

  const win = window.open('', '_blank', 'width=1024,height=768');
  if (!win) return;

  win.document.write(`
    <!doctype html>
    <html>
      <head>
        <title>Kokan Vaibhav Society - Investments</title>
        <style>
          body { font-family: system-ui, -apple-system, sans-serif; padding: 24px; color: #0f172a; }
          h1 { margin: 0 0 4px; font-size: 20px; }
          .meta { color: #475569; font-size: 12px; margin-bottom: 16px; }
          .cards { display: flex; gap: 16px; margin-bottom: 16px; }
          .card { border: 1px solid #cbd5e1; border-radius: 10px; padding: 10px 14px; }
          table { width: 100%; border-collapse: collapse; font-size: 12px; }
          th, td { border: 1px solid #cbd5e1; padding: 8px; vertical-align: top; }
          th { background: #f1f5f9; text-align: left; }
        </style>
      </head>
      <body>
        <h1>Kokan Vaibhav Co-op Housing Society — Investment Register</h1>
        <div class="meta">Generated on ${new Date().toLocaleDateString('en-GB')}</div>
        <div class="cards">
          <div class="card"><small>Active Principal</small><br/><strong>${formatINR(totalPrincipal, { marathiDigits: isMarathi })}</strong></div>
          <div class="card"><small>Expected Maturity</small><br/><strong>${formatINR(totalMaturity, { marathiDigits: isMarathi })}</strong></div>
        </div>
        <table>
          <thead>
            <tr>
              <th>#</th>
              <th>Bank / Receipt</th>
              <th>Holder / Nominee</th>
              <th>Principal</th>
              <th>Maturity</th>
              <th>Rate</th>
              <th>Start Date</th>
              <th>Maturity Date</th>
              <th>Status</th>
            </tr>
          </thead>
          <tbody>${rowsHtml}</tbody>
        </table>
        <script>window.onload = function() { window.print(); };</script>
      </body>
    </html>
  `);
  win.document.close();
}
