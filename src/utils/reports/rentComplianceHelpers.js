// src/utils/reports/rentComplianceHelpers.js
import { analyzeRentRecord } from '../rentHelpers';
import { formatShortDate } from '../formatters';

export const RENT_COMPLIANCE_PAGE_SIZE = 15;

export const RENT_COMPLIANCE_FILTERS = [
  { key: 'ALL', mr: 'सर्व', en: 'All' },
  { key: 'PENDING', mr: 'NOC थकीत', en: 'Pending' },
  { key: 'PAID', mr: 'NOC जमा (Paid)', en: 'Paid' },
  { key: 'EXPIRING', mr: 'लवकरच संपणारे', en: 'Expiring Soon' },
  { key: 'MISSING_DOC', mr: 'करार/पोलीस बाकी', en: 'Missing Docs' },
];

export function escapeHtml(val = '') {
  return String(val ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function formatDateShortSafe(d) {
  try {
    return formatShortDate(d);
  } catch {
    return String(d || '-');
  }
}

export function buildRentComplianceDataset({
  leases = [],
  yearFilter = 'ALL',
  chip = 'ALL',
  search = '',
  viewMode = 'LIST', // 'LIST' | 'FLAT_SUM'
  sortBy = 'FLAT_ASC', // 'FLAT_ASC' | 'AMOUNT_DESC' | 'AMOUNT_ASC'
}) {
  const q = String(search || '').trim().toLowerCase();

  const enriched = (Array.isArray(leases) ? leases : [])
    .map((rec) => {
      const analysis = analyzeRentRecord(rec, 30);
      const agreementDone =
        rec.agreement_submit === true ||
        rec.agreement_submit === 'Yes' ||
        Boolean(rec.agreement_file_link);
      const policeDone =
        rec.police_verification === true || rec.police_verification === 'Yes';
      const nocPaid = String(rec.payment_status || '').toLowerCase() === 'paid';
      const nocAmount = Number(rec.noc_amount) || 2000;

      return {
        ...rec,
        ...analysis,
        agreementDone,
        policeDone,
        nocPaid,
        nocAmount,
      };
    })
    .filter((r) => {
      if (yearFilter !== 'ALL') {
        const yrs = String(r.financial_year || '')
          .split(',')
          .map((y) => y.trim());
        if (!yrs.includes(String(yearFilter).trim())) return false;
      }

      if (chip === 'PENDING' && r.nocPaid) return false;
      if (chip === 'PAID' && !r.nocPaid) return false;
      if (chip === 'EXPIRING' && !r.isExpiringSoon && !r.isExpired) return false;
      if (chip === 'MISSING_DOC' && r.agreementDone && r.policeDone) return false;

      if (!q) return true;
      const hay = `${r.flat_no || ''} ${r.owner_name || ''} ${r.rent_person_name || ''} ${
        r.record_code || ''
      }`.toLowerCase();
      return hay.includes(q);
    });

  const sortRows = (list) =>
    [...list].sort((a, b) => {
      if (viewMode === 'FLAT_SUM') {
        if (sortBy === 'AMOUNT_DESC') {
          const diff = (b.totalNocAmt ?? b.nocAmount) - (a.totalNocAmt ?? a.nocAmount);
          if (diff !== 0) return diff;
        }
        if (sortBy === 'AMOUNT_ASC') {
          const diff = (a.totalNocAmt ?? a.nocAmount) - (b.totalNocAmt ?? b.nocAmount);
          if (diff !== 0) return diff;
        }
      } else {
        if (sortBy === 'AMOUNT_DESC') {
          const diff = (b.nocAmount || 0) - (a.nocAmount || 0);
          if (diff !== 0) return diff;
        }
        if (sortBy === 'AMOUNT_ASC') {
          const diff = (a.nocAmount || 0) - (b.nocAmount || 0);
          if (diff !== 0) return diff;
        }
      }

      const flatCmp = String(a.flat_no || '').localeCompare(String(b.flat_no || ''), undefined, {
        numeric: true,
      });
      if (flatCmp !== 0) return flatCmp;
      const endCmp = String(b.end_date || '').localeCompare(String(a.end_date || ''));
      if (endCmp !== 0) return endCmp;
      return String(b.id || '').localeCompare(String(a.id || ''));
    });

  const listRows = sortRows(enriched);

  const flatMap = new Map();
  enriched.forEach((r) => {
    const flatNo = String(r.flat_no || '').trim() || '-';
    if (!flatMap.has(flatNo)) {
      flatMap.set(flatNo, {
        id: `flat-${flatNo}`,
        flat_no: flatNo,
        owner_name: r.owner_name || '',
        rent_person_name: r.rent_person_name || '',
        leaseCount: 0,
        paidCount: 0,
        pendingCount: 0,
        paidNocAmt: 0,
        pendingNocAmt: 0,
        totalNocAmt: 0,
        nocAmount: 0,
        agreementDone: true,
        policeDone: true,
        nocPaid: true,
        isExpired: false,
        isExpiringSoon: false,
        daysLeft: null,
        end_date: r.end_date || '',
        items: [],
      });
    }
    const g = flatMap.get(flatNo);
    g.leaseCount += 1;
    g.totalNocAmt += r.nocAmount;
    g.nocAmount = g.totalNocAmt;
    if (r.nocPaid) {
      g.paidCount += 1;
      g.paidNocAmt += r.nocAmount;
    } else {
      g.pendingCount += 1;
      g.pendingNocAmt += r.nocAmount;
      g.nocPaid = false;
    }
    if (!r.agreementDone) g.agreementDone = false;
    if (!r.policeDone) g.policeDone = false;
    if (r.isExpired) g.isExpired = true;
    if (r.isExpiringSoon) g.isExpiringSoon = true;
    if (String(r.end_date || '') > String(g.end_date || '')) g.end_date = r.end_date || '';
    g.items.push(r);
  });

  const flatSummaryRows = sortRows(Array.from(flatMap.values()));

  const activeRows = viewMode === 'FLAT_SUM' ? flatSummaryRows : listRows;

  const activeCount = enriched.filter((r) => r.isLeaseActive).length;
  const expiringCount = enriched.filter((r) => r.isExpiringSoon || r.isExpired).length;
  const missingDocCount = enriched.filter((r) => !r.agreementDone || !r.policeDone).length;
  const totalNocAmt = enriched.reduce((s, r) => s + r.nocAmount, 0);
  const nocPendingAmt = enriched
    .filter((r) => !r.nocPaid)
    .reduce((s, r) => s + r.nocAmount, 0);
  const nocPaidAmt = enriched
    .filter((r) => r.nocPaid)
    .reduce((s, r) => s + r.nocAmount, 0);

  return {
    rows: activeRows,
    listRows,
    flatSummaryRows,
    metrics: {
      activeCount,
      expiringCount,
      missingDocCount,
      totalNocAmt,
      nocPendingAmt,
      nocPaidAmt,
    },
  };
}

export function buildRentComplianceExportRows(rows = [], viewMode = 'LIST') {
  return (Array.isArray(rows) ? rows : []).map((r) =>
    viewMode === 'FLAT_SUM'
      ? {
          Flat_No: r.flat_no || '',
          Leases: r.leaseCount || 1,
          Owner: r.owner_name || '',
          Tenant: r.rent_person_name || '',
          Paid_NOC_Amount: Number(r.paidNocAmt) || 0,
          Pending_NOC_Amount: Number(r.pendingNocAmt) || 0,
          Total_NOC_Amount: Number(r.totalNocAmt) || 0,
          Agreement: r.agreementDone ? 'Submitted' : 'Pending',
          Police_Verification: r.policeDone ? 'Done' : 'Pending',
        }
      : {
          Flat_No: r.flat_no || '',
          Financial_Year: r.financial_year || '',
          Owner: r.owner_name || '',
          Tenant: r.rent_person_name || '',
          Start_Date: r.start_date || '',
          End_Date: r.end_date || '',
          Agreement: r.agreementDone ? 'Submitted' : 'Pending',
          Police_Verification: r.policeDone ? 'Done' : 'Pending',
          NOC_Amount: Number(r.nocAmount) || 0,
          NOC_Status: r.nocPaid ? 'Paid' : 'Pending',
          Expiry_Flag: r.isExpired ? 'Expired' : r.isExpiringSoon ? 'Expiring Soon' : 'OK',
        }
  );
}