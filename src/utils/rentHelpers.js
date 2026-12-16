// src/utils/rentHelpers.js

const MS_PER_DAY = 1000 * 60 * 60 * 24;

function toYmd(dateObj) {
  const yyyy = dateObj.getFullYear();
  const mm = String(dateObj.getMonth() + 1).padStart(2, '0');
  const dd = String(dateObj.getDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
}

export function normalizeVehicleNumber(raw) {
  return String(raw || '')
    .replace(/[^a-zA-Z0-9]/g, '')
    .toUpperCase()
    .trim();
}

/**
 * Default 11-month period (Jan to Nov of target year) when agreement
 * has not overridden custom dates.
 */
export function getDefaultElevenMonthPeriod(year = new Date().getFullYear()) {
  const yr = Number(year) || new Date().getFullYear();
  return {
    startDate: `${yr}-01-01`,
    endDate: `${yr}-11-30`,
  };
}

/**
 * Computes an 11-month end date from a given start date (YYYY-MM-DD).
 */
export function calculateElevenMonthEndDate(startDateStr) {
  if (!startDateStr) return '';
  const parts = String(startDateStr).split('-');
  if (parts.length !== 3) return '';

  const year = Number(parts[0]);
  const monthIdx = Number(parts[1]) - 1;
  const day = Number(parts[2]);
  if (!year || monthIdx < 0 || monthIdx > 11 || !day) return '';

  const targetFirstOfNext = new Date(year, monthIdx + 12, 1);
  const lastDayOfTargetMonth = new Date(
    targetFirstOfNext.getFullYear(),
    targetFirstOfNext.getMonth(),
    0
  ).getDate();

  const safeDay = Math.min(day, lastDayOfTargetMonth);
  const endObj = new Date(
    targetFirstOfNext.getFullYear(),
    targetFirstOfNext.getMonth(),
    safeDay
  );
  return toYmd(endObj);
}

/**
 * Returns remaining days from today until endDateStr.
 * Negative value means already expired.
 */
export function getDaysRemaining(endDateStr) {
  if (!endDateStr) return null;
  const endObj = new Date(`${String(endDateStr).slice(0, 10)}T23:59:59`);
  if (Number.isNaN(endObj.getTime())) return null;

  const now = new Date();
  const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  return Math.ceil((endObj.getTime() - todayStart.getTime()) / MS_PER_DAY);
}

/**
 * Checks whether tenant details or agreement document are still pending/incomplete.
 */
export function hasMissingRentInfo(record) {
  if (!record) return true;
  const hasTenantName = Boolean(String(record.rent_person_name || '').trim());
  const hasTenantMobile = Boolean(String(record.rent_person_mobile || '').trim());
  const hasAgreement =
    record.agreement_submit === true ||
    record.agreement_submit === 'Yes' ||
    Boolean(String(record.agreement_file_link || '').trim());

  return !hasTenantName || !hasTenantMobile || !hasAgreement;
}

/**
 * Derives expiry & completeness flags for filtering and dashboard alerts.
 */
export function analyzeRentRecord(record, expiringThresholdDays = 30) {
  const daysLeft = getDaysRemaining(record?.end_date);
  const isLeaseActive = (record?.status || 'Active') === 'Active';
  const isExpired = isLeaseActive && daysLeft !== null && daysLeft < 0;
  const isExpiringSoon =
    isLeaseActive && daysLeft !== null && daysLeft >= 0 && daysLeft <= expiringThresholdDays;
  const isMissingInfo = hasMissingRentInfo(record);

  return {
    daysLeft,
    isLeaseActive,
    isExpired,
    isExpiringSoon,
    isMissingInfo,
  };
}

/**
 * Returns tenant vehicles only while the lease is Active and not expired.
 */
export function getActiveTenantVehicles(record) {
  if (!record) return { twoWheeler: '', fourWheeler: '', isActiveTenant: false };
  const { isLeaseActive, isExpired } = analyzeRentRecord(record);
  const isActiveTenant = isLeaseActive && !isExpired;

  if (!isActiveTenant) {
    return { twoWheeler: '', fourWheeler: '', isActiveTenant: false };
  }

  return {
    twoWheeler: normalizeVehicleNumber(record.tenant_two_wheeler),
    fourWheeler: normalizeVehicleNumber(record.tenant_four_wheeler),
    isActiveTenant: true,
  };
}

/**
 * Builds the `society_accounts` row for automated Pending NOC income
 * when a new rent entry is created.
 */
export function buildNocPendingAccountPayload(rentRecord, actorName = 'System') {
  const amount = Number(rentRecord.noc_amount) || 2000;
  const periodLabel =
    rentRecord.start_date && rentRecord.end_date
      ? `${rentRecord.start_date} to ${rentRecord.end_date}`
      : '11 Months';

  const yearStr = String(rentRecord.financial_year || new Date().getFullYear())
    .split(',')[0]
    .trim();

  const parsedYear = Number(yearStr);

  return {
    date: rentRecord.start_date || toYmd(new Date()),
    year: Number.isNaN(parsedYear) || parsedYear <= 0 ? new Date().getFullYear() : parsedYear,
    payment_year: null,
    flat_no: String(rentRecord.flat_no || '').trim(),
    type: 'Income',
    category: 'NOC Charges',
    amount,
    mode: 'Pending',
    status: 'Pending',
    description: `Rent NOC (${periodLabel}) - ${rentRecord.rent_person_name || 'Tenant Pending'}`,
    note: `Auto-generated from Rent Record ${rentRecord.record_code || ''}`.trim(),
    created_by: actorName,
  };
}
