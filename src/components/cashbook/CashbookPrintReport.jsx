// src/components/cashbook/CashbookPrintReport.jsx
import React from 'react';
import { formatCategoryLabel, formatShortDate, toMarathiDigits } from '../../utils/formatters';
import {
  isBankToBankMode,
  isBankToCashMode,
  isBankToInvestmentMode,
  isCashMode,
  isCashToBankMode,
  isInvestmentToBankMode,
  isOnlineMode,
} from '../../utils/accounts/accountsHelpers';

// [SECTION: CONSTANTS & MODE CLASSIFICATION START]
const BORDER_DARK = '1.5px solid #1f2937';
const BORDER_LIGHT = '1px solid #cbd5e1';
const ROW_HEIGHT = '30px';

function classifyRowMode(rowOrMode) {
  const isObj = rowOrMode && typeof rowOrMode === 'object';
  const modeVal = isObj ? rowOrMode.mode : rowOrMode;
  const fromAcc = isObj ? String(rowOrMode.from_account || '').trim().toUpperCase() : '';
  const toAcc = isObj ? String(rowOrMode.to_account || '').trim().toUpperCase() : '';
  const cat = isObj ? String(rowOrMode.category || '').trim().toLowerCase() : '';
  const m = String(modeVal ?? '').trim().toLowerCase();

  if (m === 'cash bl' || m === 'cash_bl' || m === 'backlog') {
    return {
      key: 'cash_bl',
      label: 'Cash BL',
      bg: '#fff3cd',
      color: '#664d03',
      border: '#ffc107',
    };
  }
  if (toAcc === 'MEMBER_ADVANCE' || (cat.includes('advance') && !cat.includes('return'))) {
    return {
      key: 'adv_issue',
      label: 'ADV→M',
      bg: '#e0e7ff',
      color: '#3730a3',
      border: '#6366f1',
    };
  }
  if (fromAcc === 'MEMBER_ADVANCE' || cat.includes('return')) {
    return {
      key: 'adv_return',
      label: 'M→RET',
      bg: '#d1fae5',
      color: '#065f46',
      border: '#10b981',
    };
  }
  if (isBankToInvestmentMode(m) || toAcc === 'INVESTMENT_FD') {
    return {
      key: 'transfer_b2i',
      label: 'B→I',
      bg: '#ede9fe',
      color: '#5b21b6',
      border: '#7c3aed',
    };
  }
  if (isInvestmentToBankMode(m) || fromAcc === 'INVESTMENT_FD') {
    return {
      key: 'transfer_i2b',
      label: 'I→B',
      bg: '#ede9fe',
      color: '#5b21b6',
      border: '#7c3aed',
    };
  }
  if (isBankToBankMode(m)) {
    return {
      key: 'transfer_b2b',
      label: 'B→B',
      bg: '#e0f2fe',
      color: '#0369a1',
      border: '#0284c7',
    };
  }
  if (isCashToBankMode(m)) {
    return {
      key: 'transfer_c2b',
      label: 'C→B',
      bg: '#e0f2fe',
      color: '#0369a1',
      border: '#0284c7',
    };
  }
  if (isBankToCashMode(m)) {
    return {
      key: 'transfer_b2c',
      label: 'B→C',
      bg: '#e0f2fe',
      color: '#0369a1',
      border: '#0284c7',
    };
  }
  if (isCashMode(m) || m.startsWith('cash') || m.includes('रोख')) {
    return {
      key: 'cash',
      label: 'Cash',
      bg: '#d1e7dd',
      color: '#0f5132',
      border: '#198754',
    };
  }
  const cleanLabel = String(modeVal ?? '').trim() || 'Online';
  return {
    key: isOnlineMode(m) ? 'online' : 'other',
    label: cleanLabel,
    bg: '#cfe2ff',
    color: '#084298',
    border: '#0d6efd',
  };
}

function sumGroupModes(rows = []) {
  let cash = 0;
  let cashBl = 0;
  let online = 0;

  rows.forEach((d) => {
    const amt = Number(String(d.amount ?? 0).replace(/,/g, '')) || 0;
    const info = classifyRowMode(d);
    if (info.key === 'cash') cash += amt;
    else if (info.key === 'cash_bl') cashBl += amt;
    else if (info.key === 'online' || info.key === 'other') online += amt;
  });

  return { cash, cashBl, online, total: cash + cashBl + online };
}
// [SECTION: CONSTANTS & MODE CLASSIFICATION END]

export default function CashbookPrintReport({
  id = 'cashbook-print-sheet',
  selectedYear,
  eventLabel,
  ledger,
  investmentSummary,
  advanceSummary = null,
  includeDetails = true,
  isMarathi,
}) {
  const useMarathiLabels = isMarathi !== false;

  const fmtAmt = (n) => {
    const str = (Number(n) || 0).toLocaleString('en-IN');
    return useMarathiLabels ? toMarathiDigits(str) : str;
  };

  const fmtSignedAmt = (n) => {
    const num = Number(n) || 0;
    const absStr = Math.abs(num).toLocaleString('en-IN');
    const formatted = useMarathiLabels ? toMarathiDigits(absStr) : absStr;
    return num < 0 ? `-${formatted}` : `+${formatted}`;
  };

  const fmtPlain = (v) => {
    const clean = String(v ?? '').replace(/,/g, '');
    return useMarathiLabels ? toMarathiDigits(clean) : clean;
  };

  const catLabel = (cat) => formatCategoryLabel(cat, { marathi: useMarathiLabels });

  // [SECTION: DERIVED REPORT TOTALS START]
  const allInStats = sumGroupModes(ledger.receipts);
  const allOutStats = sumGroupModes(ledger.payments);

  const hasSplitOpening =
    ledger.effectiveCashOpening !== undefined || ledger.effectiveOnlineOpening !== undefined;
  const openCash = Number(ledger.effectiveCashOpening ?? 0) || 0;
  const openBank = Number(ledger.effectiveOnlineOpening ?? 0) || 0;
  const effectiveOpening = Number(ledger.effectiveOpening ?? openCash + openBank) || 0;

  const cashTransferDelta = Number(ledger.cashTransferDelta ?? 0) || 0;
  const onlineTransferDelta = Number(ledger.onlineTransferDelta ?? 0) || 0;

  const cashBal =
    ledger.cashClosingBalance !== undefined
      ? Number(ledger.cashClosingBalance) || 0
      : openCash + allInStats.cash - allOutStats.cash + cashTransferDelta;
  const bankBal =
    ledger.onlineClosingBalance !== undefined
      ? Number(ledger.onlineClosingBalance) || 0
      : openBank + allInStats.online - allOutStats.online + onlineTransferDelta;

  const invOpening =
    Number(investmentSummary?.opening ?? ledger.openingInvestmentBalance ?? 0) || 0;
  const invClosing = Number(investmentSummary?.closing ?? 0) || 0;
  const invCount = Number(investmentSummary?.count ?? 0) || 0;

  const openAdvanceTotal = Number(advanceSummary?.totalBalance ?? 0) || 0;
  const grandTotal =
    Number(
      investmentSummary?.grandTotal ??
        cashBal + bankBal + openAdvanceTotal + invClosing
    ) || 0;

  const transferRows = Array.isArray(ledger.transfers) ? ledger.transfers : [];
  const transferTotal = Number(ledger.transferTotal ?? 0) || 0;

  let b2iTotal = 0;
  let i2bTotal = 0;

  transferRows.forEach((r) => {
    const amt = Number(String(r?.amount ?? 0).replace(/,/g, '')) || 0;
    const toAcc = String(r?.to_account || '').trim().toUpperCase();
    const fromAcc = String(r?.from_account || '').trim().toUpperCase();
    if (isBankToInvestmentMode(r?.mode) || toAcc === 'INVESTMENT_FD') {
      b2iTotal += amt;
    } else if (isInvestmentToBankMode(r?.mode) || fromAcc === 'INVESTMENT_FD') {
      i2bTotal += amt;
    }
  });

  const totalIn = Number(ledger.totalIn) || 0;
  const totalOut = Number(ledger.totalOut) || 0;
  const totalAvailableIncome = Math.round((effectiveOpening + totalIn) * 100) / 100;
  const balanceThisYear = Math.round((totalAvailableIncome - totalOut) * 100) / 100;
  const diffForFdCheck = Math.round((balanceThisYear - cashBal - bankBal) * 100) / 100;
  const calculatedInvClosing = Math.round((invOpening + b2iTotal - i2bTotal) * 100) / 100;
  const netFdAdded = Math.round((b2iTotal - i2bTotal) * 100) / 100;

  const formatModeLine = (st) =>
    `रोख: ${fmtAmt(st.cash)} | बँक/ऑनलाइन: ${fmtAmt(st.online)}`;

  const maxSummaryRows = Math.max(
    ledger.incomeGroups.length,
    ledger.expenseGroups.length,
    1
  );

  const orderedDetailGroups = [...ledger.incomeGroups, ...ledger.expenseGroups];
  // [SECTION: DERIVED REPORT TOTALS END]

  return (
    <div
      id={id}
      style={{
        backgroundColor: '#ffffff',
        color: '#111827',
        padding: '18px',
        borderRadius: '16px',
        border: '1px solid #cbd5e1',
        fontSize: '12px',
        lineHeight: 1.4,
      }}
    >
      {/* Page 1: Main Summary Ledger */}
      <div className={includeDetails ? 'page-break-after' : ''}>
        <div style={{ textAlign: 'center', marginBottom: '14px' }}>
          <h2
            style={{
              margin: 0,
              fontSize: '20px',
              fontWeight: 900,
              color: '#111827',
            }}
          >
            कोकण वैभव चाळ कमिटी
          </h2>
          <div
            style={{
              marginTop: '4px',
              fontSize: '13.5px',
              fontWeight: 800,
              color: '#1f2937',
            }}
          >
            ({eventLabel}) जमा-खर्च अहवाल: {fmtPlain(selectedYear)}
          </div>
        </div>

        {/* Opening Balance Bar (Cash + Bank) */}
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            gap: '12px',
            backgroundColor: '#f8fafc',
            border: BORDER_DARK,
            padding: '8px 10px',
            marginBottom: '10px',
            fontWeight: 800,
            fontSize: '12px',
          }}
        >
          <div>
            <span>मागील शिल्लक (Opening Cash + Bank):</span>
            {hasSplitOpening && (
              <span
                style={{
                  marginLeft: '8px',
                  fontSize: '10px',
                  fontWeight: 600,
                  color: '#4b5563',
                }}
              >
                (रोख: {fmtAmt(openCash)} • बँक: {fmtAmt(openBank)} • Inv: {fmtAmt(invOpening)})
              </span>
            )}
          </div>
          <span style={{ fontVariantNumeric: 'tabular-nums' }}>
            रु. {fmtAmt(effectiveOpening)}
          </span>
        </div>

        {/* Side-by-Side Income & Expense Tables */}
        <table
          style={{
            width: '100%',
            borderCollapse: 'collapse',
            border: BORDER_DARK,
          }}
        >
          <tbody>
            <tr>
              <td
                style={{
                  width: '50%',
                  verticalAlign: 'top',
                  padding: '6px',
                  borderRight: BORDER_DARK,
                }}
              >
                <table
                  style={{
                    width: '100%',
                    borderCollapse: 'collapse',
                    border: BORDER_DARK,
                    fontSize: '11.5px',
                    tableLayout: 'fixed',
                  }}
                >
                  <thead>
                    <tr style={{ backgroundColor: '#198754', color: '#ffffff', height: ROW_HEIGHT }}>
                      <th
                        style={{
                          textAlign: 'left',
                          padding: '6px 8px',
                          border: BORDER_DARK,
                          fontWeight: 700,
                        }}
                      >
                        जमा बाबी
                      </th>
                      <th
                        style={{
                          textAlign: 'right',
                          padding: '6px 8px',
                          border: BORDER_DARK,
                          fontWeight: 700,
                          width: '96px',
                        }}
                      >
                        रक्कम
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {Array.from({ length: maxSummaryRows }).map((_, idx) => {
                      const inc = ledger.incomeGroups[idx];
                      return (
                        <tr key={idx} style={{ height: ROW_HEIGHT }}>
                          <td
                            style={{
                              padding: '5px 8px',
                              border: BORDER_LIGHT,
                              fontWeight: 600,
                              color: '#1f2937',
                              verticalAlign: 'middle',
                              whiteSpace: 'nowrap',
                              overflow: 'hidden',
                              textOverflow: 'ellipsis',
                            }}
                          >
                            {inc ? catLabel(inc.category) : '\u00A0'}
                          </td>
                          <td
                            style={{
                              padding: '5px 8px',
                              border: BORDER_LIGHT,
                              textAlign: 'right',
                              fontWeight: 700,
                              fontVariantNumeric: 'tabular-nums',
                              color: '#111827',
                              verticalAlign: 'middle',
                              whiteSpace: 'nowrap',
                            }}
                          >
                            {inc ? fmtAmt(inc.total) : '\u00A0'}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                  <tfoot>
                    <tr style={{ backgroundColor: '#f1f5f9', fontWeight: 800, height: '34px' }}>
                      <td
                        style={{
                          padding: '6px 8px',
                          border: BORDER_DARK,
                          textAlign: 'right',
                          verticalAlign: 'middle',
                        }}
                      >
                        एकूण जमा (अ):
                      </td>
                      <td
                        style={{
                          padding: '6px 8px',
                          border: BORDER_DARK,
                          textAlign: 'right',
                          fontVariantNumeric: 'tabular-nums',
                          color: '#198754',
                          verticalAlign: 'middle',
                          whiteSpace: 'nowrap',
                        }}
                      >
                        {fmtAmt(totalIn)}
                      </td>
                    </tr>
                  </tfoot>
                </table>
              </td>

              <td
                style={{
                  width: '50%',
                  verticalAlign: 'top',
                  padding: '6px',
                }}
              >
                <table
                  style={{
                    width: '100%',
                    borderCollapse: 'collapse',
                    border: BORDER_DARK,
                    fontSize: '11.5px',
                    tableLayout: 'fixed',
                  }}
                >
                  <thead>
                    <tr style={{ backgroundColor: '#dc3545', color: '#ffffff', height: ROW_HEIGHT }}>
                      <th
                        style={{
                          textAlign: 'left',
                          padding: '6px 8px',
                          border: BORDER_DARK,
                          fontWeight: 700,
                        }}
                      >
                        खर्च बाबी
                      </th>
                      <th
                        style={{
                          textAlign: 'right',
                          padding: '6px 8px',
                          border: BORDER_DARK,
                          fontWeight: 700,
                          width: '96px',
                        }}
                      >
                        रक्कम
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {Array.from({ length: maxSummaryRows }).map((_, idx) => {
                      const exp = ledger.expenseGroups[idx];
                      return (
                        <tr key={idx} style={{ height: ROW_HEIGHT }}>
                          <td
                            style={{
                              padding: '5px 8px',
                              border: BORDER_LIGHT,
                              fontWeight: 600,
                              color: '#1f2937',
                              verticalAlign: 'middle',
                              whiteSpace: 'nowrap',
                              overflow: 'hidden',
                              textOverflow: 'ellipsis',
                            }}
                          >
                            {exp ? catLabel(exp.category) : '\u00A0'}
                          </td>
                          <td
                            style={{
                              padding: '5px 8px',
                              border: BORDER_LIGHT,
                              textAlign: 'right',
                              fontWeight: 700,
                              fontVariantNumeric: 'tabular-nums',
                              color: '#111827',
                              verticalAlign: 'middle',
                              whiteSpace: 'nowrap',
                            }}
                          >
                            {exp ? fmtAmt(exp.total) : '\u00A0'}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                  <tfoot>
                    <tr style={{ backgroundColor: '#f1f5f9', fontWeight: 800, height: '34px' }}>
                      <td
                        style={{
                          padding: '6px 8px',
                          border: BORDER_DARK,
                          textAlign: 'right',
                          verticalAlign: 'middle',
                        }}
                      >
                        एकूण खर्च (ब):
                      </td>
                      <td
                        style={{
                          padding: '6px 8px',
                          border: BORDER_DARK,
                          textAlign: 'right',
                          fontVariantNumeric: 'tabular-nums',
                          color: '#dc3545',
                          verticalAlign: 'middle',
                          whiteSpace: 'nowrap',
                        }}
                      >
                        {fmtAmt(totalOut)}
                      </td>
                    </tr>
                  </tfoot>
                </table>
              </td>
            </tr>
          </tbody>
        </table>

        {/* Single-line Notes for Cash BL & Transfers */}
        <div
          style={{
            marginTop: '8px',
            display: 'flex',
            flexWrap: 'wrap',
            justifyContent: 'space-between',
            gap: '8px',
            fontSize: '10px',
            color: '#4b5563',
            fontWeight: 600,
          }}
        >
          <span>* बॅकलॉग (Cash BL) जमा (Income) बाजूला घेतला आहे.</span>
          {transferRows.length > 0 && (
            <span style={{ color: '#0369a1', fontWeight: 700 }}>
              * ट्रान्सफर / कॉन्ट्रा: {fmtPlain(transferRows.length)} नोंदी (रु. {fmtAmt(transferTotal)}) जमा-खर्चात नाहीत.
            </span>
          )}
        </div>

        {/* Reconciliation Summary Table (Cash & Bank shown once with In / Out / T) */}
        <table
          style={{
            width: '100%',
            borderCollapse: 'collapse',
            border: BORDER_DARK,
            marginTop: '10px',
            fontSize: '11.5px',
          }}
        >
          <tbody>
            <tr>
              <td style={{ padding: '6px 10px', border: BORDER_LIGHT, width: '72%', fontWeight: 700 }}>
                एकूण जमा (मागील Cash + Bank शिल्लक + या वर्षाची जमा):
              </td>
              <td
                style={{
                  padding: '6px 10px',
                  border: BORDER_LIGHT,
                  textAlign: 'right',
                  fontWeight: 800,
                  fontVariantNumeric: 'tabular-nums',
                  color: '#198754',
                }}
              >
                रु. {fmtAmt(totalAvailableIncome)}
              </td>
            </tr>
            <tr>
              <td style={{ padding: '6px 10px', border: BORDER_LIGHT, fontWeight: 700 }}>
                एकूण खर्च (Cash + Bank):
              </td>
              <td
                style={{
                  padding: '6px 10px',
                  border: BORDER_LIGHT,
                  textAlign: 'right',
                  fontWeight: 800,
                  fontVariantNumeric: 'tabular-nums',
                  color: '#dc3545',
                }}
              >
                रु. {fmtAmt(totalOut)}
              </td>
            </tr>
            <tr style={{ backgroundColor: '#f1f5f9', fontWeight: 800 }}>
              <td style={{ padding: '7px 10px', border: BORDER_DARK }}>
                शिल्लक (Balance this year = एकूण जमा − एकूण खर्च):
              </td>
              <td
                style={{
                  padding: '7px 10px',
                  border: BORDER_DARK,
                  textAlign: 'right',
                  fontVariantNumeric: 'tabular-nums',
                }}
              >
                रु. {fmtAmt(balanceThisYear)}
              </td>
            </tr>
            <tr>
              <td style={{ padding: '6px 10px', border: BORDER_LIGHT, fontWeight: 700 }}>
                <span>रोख शिल्लक (Cash in Hand):</span>
                <span style={{ marginLeft: '8px', fontSize: '10px', fontWeight: 600, color: '#4b5563' }}>
                  In {fmtAmt(allInStats.cash)} − Out {fmtAmt(allOutStats.cash)} • T {fmtSignedAmt(cashTransferDelta)}
                </span>
              </td>
              <td
                style={{
                  padding: '6px 10px',
                  border: BORDER_LIGHT,
                  textAlign: 'right',
                  fontWeight: 800,
                  fontVariantNumeric: 'tabular-nums',
                }}
              >
                रु. {fmtAmt(cashBal)}
              </td>
            </tr>
            <tr>
              <td style={{ padding: '6px 10px', border: BORDER_LIGHT, fontWeight: 700 }}>
                <span>बँक शिल्लक (Cash in Bank):</span>
                <span style={{ marginLeft: '8px', fontSize: '10px', fontWeight: 600, color: '#4b5563' }}>
                  In {fmtAmt(allInStats.online)} − Out {fmtAmt(allOutStats.online)} • T {fmtSignedAmt(onlineTransferDelta)}
                </span>
              </td>
              <td
                style={{
                  padding: '6px 10px',
                  border: BORDER_LIGHT,
                  textAlign: 'right',
                  fontWeight: 800,
                  fontVariantNumeric: 'tabular-nums',
                }}
              >
                रु. {fmtAmt(bankBal)}
              </td>
            </tr>
            <tr style={{ backgroundColor: '#fef3c7', fontWeight: 800 }}>
              <td style={{ padding: '7px 10px', border: BORDER_DARK }}>
                फरक (शिल्लक − Cash in Hand − Cash in Bank):
              </td>
              <td
                style={{
                  padding: '7px 10px',
                  border: BORDER_DARK,
                  textAlign: 'right',
                  fontVariantNumeric: 'tabular-nums',
                }}
              >
                रु. {fmtAmt(diffForFdCheck)}
              </td>
            </tr>
            <tr style={{ backgroundColor: '#ede9fe', fontWeight: 900, color: '#3b0764' }}>
              <td style={{ padding: '7px 10px', border: BORDER_DARK }}>
                निव्वळ नवीन FD / वाढ (B→I − I→B):
                <span style={{ marginLeft: '8px', fontSize: '10px', fontWeight: 600, color: '#5b21b6' }}>
                  (B→I: रु. {fmtAmt(b2iTotal)} − I→B: रु. {fmtAmt(i2bTotal)})
                </span>
              </td>
              <td
                style={{
                  padding: '7px 10px',
                  border: BORDER_DARK,
                  textAlign: 'right',
                  fontVariantNumeric: 'tabular-nums',
                }}
              >
                रु. {fmtAmt(netFdAdded)}
              </td>
            </tr>
            <tr style={{ backgroundColor: '#0f172a', color: '#ffffff', fontWeight: 900 }}>
              <td style={{ padding: '9px 10px', border: BORDER_DARK, fontSize: '12.5px' }}>
                एकूण संपत्ती (Cash in Hand + Cash in Bank + Open Advances + Closing Investment):
                <div style={{ fontSize: '9.5px', fontWeight: 500, color: '#cbd5e1', marginTop: '2px' }}>
                  Cash: {fmtAmt(cashBal)} | Bank: {fmtAmt(bankBal)} | Adv: {fmtAmt(openAdvanceTotal)} | Inv:{' '}
                  {fmtAmt(invClosing)} (Opening Inv: {fmtAmt(invOpening)} • Calc: {fmtAmt(calculatedInvClosing)}
                  {invCount > 0 ? ` • ${fmtPlain(invCount)} active` : ''})
                </div>
              </td>
              <td
                style={{
                  padding: '9px 10px',
                  border: BORDER_DARK,
                  textAlign: 'right',
                  fontSize: '15px',
                  fontVariantNumeric: 'tabular-nums',
                  color: '#6ee7b7',
                }}
              >
                रु. {fmtAmt(grandTotal)}
              </td>
            </tr>
          </tbody>
        </table>

        {/* Committee Signatures */}
        <div style={{ marginTop: '26px', padding: '0 4px' }}>
          <div
            style={{
              textAlign: 'center',
              textDecoration: 'underline',
              fontSize: '13px',
              fontWeight: 800,
              color: '#111827',
            }}
          >
            प्रमाणित: कोकण वैभव चाळ कमिटी
          </div>
          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              gap: '20px',
              marginTop: '32px',
            }}
          >
            <div
              style={{
                flex: 1,
                textAlign: 'center',
                borderTop: BORDER_DARK,
                paddingTop: '5px',
                fontSize: '11.5px',
                fontWeight: 700,
              }}
            >
              सरचिटणीस
            </div>
            <div
              style={{
                flex: 1,
                textAlign: 'center',
                borderTop: BORDER_DARK,
                paddingTop: '5px',
                fontSize: '11.5px',
                fontWeight: 700,
              }}
            >
              खजिनदार
            </div>
            <div
              style={{
                flex: 1,
                textAlign: 'center',
                borderTop: BORDER_DARK,
                paddingTop: '5px',
                fontSize: '11.5px',
                fontWeight: 700,
              }}
            >
              अध्यक्ष
            </div>
          </div>
        </div>

        {includeDetails && (
          <p
            style={{
              textAlign: 'center',
              fontSize: '10.5px',
              color: '#6b7280',
              marginTop: '18px',
              marginBottom: 0,
            }}
          >
            (सविस्तर तपशील पुढील पानावर पहा...)
          </p>
        )}
      </div>

      {/* Category-wise Detailed Sections (Arrears + Current Year) */}
      {includeDetails &&
        orderedDetailGroups.map((group) => {
          const isIncome = group.items?.[0]?.type === 'Income';
          const themeColor = isIncome ? '#198754' : '#dc3545';
          const typeLabel = isIncome ? 'जमा (Income)' : 'खर्च (Expense)';
          const categoryDisplay = catLabel(group.category);
          const arrearsStats = sumGroupModes(group.arrears);
          const currentStats = sumGroupModes(group.current);
          const groupStats = sumGroupModes(group.items);

          const renderDetailRows = (rows, sectionTitle, stats) => {
            if (!rows || rows.length === 0) return null;
            return (
              <>
                <tr style={{ backgroundColor: '#f8fafc', fontWeight: 700, fontStyle: 'italic' }}>
                  <td colSpan={3} style={{ padding: '5px 8px', border: BORDER_DARK, color: '#374151' }}>
                    {sectionTitle}
                  </td>
                </tr>
                {rows.map((d) => {
                  const mInfo = classifyRowMode(d);
                  const entryYr = Number(d.year) || Number(selectedYear);
                  const isArrearsRow = entryYr < Number(selectedYear);
                  const mainLine = d.flat_no
                    ? `खोली क्र. ${fmtPlain(d.flat_no)} - ${categoryDisplay}`
                    : d.description || categoryDisplay;

                  return (
                    <tr key={d.id} style={{ verticalAlign: 'top' }}>
                      <td
                        style={{
                          padding: '6px 8px',
                          border: BORDER_LIGHT,
                          textAlign: 'center',
                          fontWeight: 600,
                          whiteSpace: 'nowrap',
                        }}
                      >
                        {formatShortDate(d.date, {
                          marathi: useMarathiLabels,
                          marathiDigits: useMarathiLabels,
                        })}
                      </td>
                      <td style={{ padding: '6px 8px', border: BORDER_LIGHT }}>
                        <div style={{ fontWeight: 700, fontSize: '11px', color: '#111827' }}>
                          {mainLine}
                          {isArrearsRow ? ` (${fmtPlain(entryYr)} ची)` : ''}
                          <span
                            style={{
                              display: 'inline-block',
                              padding: '1px 6px',
                              marginLeft: '6px',
                              borderRadius: '4px',
                              fontSize: '9px',
                              fontWeight: 700,
                              backgroundColor: mInfo.bg,
                              color: mInfo.color,
                              border: `1px solid ${mInfo.border}`,
                              verticalAlign: 'middle',
                            }}
                          >
                            {mInfo.label}
                          </span>
                        </div>
                        {(d.description && d.flat_no) || d.note ? (
                          <div style={{ fontSize: '9.5px', color: '#4b5563', marginTop: '2px' }}>
                            {d.description && d.flat_no ? `${d.description} ` : ''}
                            {d.note || ''}
                          </div>
                        ) : null}
                      </td>
                      <td
                        style={{
                          padding: '6px 8px',
                          border: BORDER_LIGHT,
                          textAlign: 'right',
                          fontWeight: 700,
                          fontVariantNumeric: 'tabular-nums',
                          whiteSpace: 'nowrap',
                        }}
                      >
                        {fmtAmt(d.amount)}
                      </td>
                    </tr>
                  );
                })}
                <tr style={{ backgroundColor: '#ffffff', fontWeight: 700, fontSize: '10.5px' }}>
                  <td colSpan={2} style={{ padding: '6px 8px', border: BORDER_DARK, textAlign: 'right' }}>
                    <div>पोट एकूण ({sectionTitle}):</div>
                    <div style={{ fontSize: '9.5px', fontWeight: 400, color: '#4b5563', marginTop: '2px' }}>
                      {formatModeLine(stats)}
                    </div>
                  </td>
                  <td
                    style={{
                      padding: '6px 8px',
                      border: BORDER_DARK,
                      textAlign: 'right',
                      fontVariantNumeric: 'tabular-nums',
                      verticalAlign: 'middle',
                    }}
                  >
                    {fmtAmt(stats.total)}
                  </td>
                </tr>
              </>
            );
          };

          return (
            <div key={group.category} className="page-break-before" style={{ marginTop: '18px' }}>
              <h3
                style={{
                  textAlign: 'center',
                  fontWeight: 800,
                  fontSize: '14px',
                  paddingBottom: '5px',
                  marginBottom: '10px',
                  borderBottom: `2px solid ${themeColor}`,
                  color: '#111827',
                }}
              >
                सविस्तर तपशील ({typeLabel}): {categoryDisplay}
              </h3>

              <table
                style={{
                  width: '100%',
                  borderCollapse: 'collapse',
                  border: BORDER_DARK,
                  fontSize: '11px',
                }}
              >
                <thead>
                  <tr style={{ backgroundColor: themeColor, color: '#ffffff' }}>
                    <th style={{ padding: '6px 8px', border: BORDER_DARK, width: '96px', fontWeight: 700 }}>
                      तारीख
                    </th>
                    <th style={{ padding: '6px 8px', border: BORDER_DARK, fontWeight: 700 }}>
                      तपशील / नोंद
                    </th>
                    <th style={{ padding: '6px 8px', border: BORDER_DARK, width: '100px', fontWeight: 700 }}>
                      रक्कम
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {renderDetailRows(
                    group.arrears,
                    'मागील थकबाकी (Arrears Recovery)',
                    arrearsStats
                  )}
                  {renderDetailRows(
                    group.current,
                    `या वर्षाचा भरणा (${fmtPlain(selectedYear)})`,
                    currentStats
                  )}
                </tbody>
                <tfoot>
                  <tr style={{ backgroundColor: '#e2e8f0', fontWeight: 800, fontSize: '11.5px' }}>
                    <td colSpan={2} style={{ padding: '8px', border: BORDER_DARK, textAlign: 'right' }}>
                      <div>एकूण {categoryDisplay} (थकीत + चालू):</div>
                      <div style={{ fontSize: '9.5px', color: '#1f2937', marginTop: '2px' }}>
                        {formatModeLine(groupStats)}
                      </div>
                    </td>
                    <td
                      style={{
                        padding: '8px',
                        border: BORDER_DARK,
                        textAlign: 'right',
                        fontVariantNumeric: 'tabular-nums',
                        verticalAlign: 'middle',
                      }}
                    >
                      रु. {fmtAmt(group.total)}
                    </td>
                  </tr>
                </tfoot>
              </table>
            </div>
          );
        })}

      {/* Transfer / Contra Detailed Section */}
      {includeDetails && transferRows.length > 0 && (
        <div className="page-break-before" style={{ marginTop: '18px' }}>
          <h3
            style={{
              textAlign: 'center',
              fontWeight: 800,
              fontSize: '14px',
              paddingBottom: '5px',
              marginBottom: '10px',
              borderBottom: '2px solid #0284c7',
              color: '#0c4a6e',
            }}
          >
            सविस्तर तपशील (Transfers / Contra)
          </h3>

          <table
            style={{
              width: '100%',
              borderCollapse: 'collapse',
              border: BORDER_DARK,
              fontSize: '11px',
            }}
          >
            <thead>
              <tr style={{ backgroundColor: '#0284c7', color: '#ffffff' }}>
                <th style={{ padding: '6px 8px', border: BORDER_DARK, width: '96px', fontWeight: 700 }}>
                  तारीख
                </th>
                <th style={{ padding: '6px 8px', border: BORDER_DARK, fontWeight: 700 }}>
                  तपशील / नोंद
                </th>
                <th style={{ padding: '6px 8px', border: BORDER_DARK, width: '100px', fontWeight: 700 }}>
                  रक्कम
                </th>
              </tr>
            </thead>
            <tbody>
              {transferRows.map((d) => {
                const mInfo = classifyRowMode(d);
                return (
                  <tr key={d.id} style={{ verticalAlign: 'top' }}>
                    <td
                      style={{
                        padding: '6px 8px',
                        border: BORDER_LIGHT,
                        textAlign: 'center',
                        fontWeight: 600,
                        whiteSpace: 'nowrap',
                      }}
                    >
                      {formatShortDate(d.date, {
                        marathi: useMarathiLabels,
                        marathiDigits: useMarathiLabels,
                      })}
                    </td>
                    <td style={{ padding: '6px 8px', border: BORDER_LIGHT }}>
                      <div style={{ fontWeight: 700, fontSize: '11px', color: '#111827' }}>
                        {catLabel(d.category || 'Transfer')}
                        <span
                          style={{
                            display: 'inline-block',
                            padding: '1px 6px',
                            marginLeft: '6px',
                            borderRadius: '4px',
                            fontSize: '9px',
                            fontWeight: 700,
                            backgroundColor: mInfo.bg,
                            color: mInfo.color,
                            border: `1px solid ${mInfo.border}`,
                            verticalAlign: 'middle',
                          }}
                        >
                          {mInfo.label}
                        </span>
                      </div>
                      {d.description || d.note ? (
                        <div style={{ fontSize: '9.5px', color: '#4b5563', marginTop: '2px' }}>
                          {d.description ? `${d.description} ` : ''}
                          {d.note || ''}
                        </div>
                      ) : null}
                    </td>
                    <td
                      style={{
                        padding: '6px 8px',
                        border: BORDER_LIGHT,
                        textAlign: 'right',
                        fontWeight: 700,
                        fontVariantNumeric: 'tabular-nums',
                        whiteSpace: 'nowrap',
                      }}
                    >
                      {fmtAmt(d.amount)}
                    </td>
                  </tr>
                );
              })}
            </tbody>
            <tfoot>
              <tr style={{ backgroundColor: '#e0f2fe', fontWeight: 800, fontSize: '11.5px' }}>
                <td colSpan={2} style={{ padding: '8px', border: BORDER_DARK, textAlign: 'right' }}>
                  एकूण ट्रान्सफर (B→I: {fmtAmt(b2iTotal)} | I→B: {fmtAmt(i2bTotal)}):
                </td>
                <td
                  style={{
                    padding: '8px',
                    border: BORDER_DARK,
                    textAlign: 'right',
                    fontVariantNumeric: 'tabular-nums',
                    verticalAlign: 'middle',
                  }}
                >
                  रु. {fmtAmt(transferTotal)}
                </td>
              </tr>
            </tfoot>
          </table>
        </div>
      )}
    </div>
  );
}
