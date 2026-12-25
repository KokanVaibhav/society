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
} from '../../utils/accountsHelpers';

const BORDER_DARK = '1.5px solid #1f2937';
const BORDER_LIGHT = '1px solid #cbd5e1';
const ROW_HEIGHT = '30px';

function classifyRowMode(modeVal) {
  const m = String(modeVal ?? '').trim().toLowerCase();
  if (m === 'cash bl' || m === 'cash_bl') {
    return {
      key: 'cash_bl',
      label: 'Cash BL',
      bg: '#fff3cd',
      color: '#664d03',
      border: '#ffc107',
    };
  }
  if (isBankToInvestmentMode(m)) {
    return {
      key: 'transfer_b2i',
      label: 'B→I',
      bg: '#ede9fe',
      color: '#5b21b6',
      border: '#7c3aed',
    };
  }
  if (isInvestmentToBankMode(m)) {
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
    const info = classifyRowMode(d.mode);
    if (info.key === 'cash') cash += amt;
    else if (info.key === 'cash_bl') cashBl += amt;
    else if (info.key === 'online' || info.key === 'other') online += amt;
  });

  return { cash, cashBl, online, total: cash + cashBl + online };
}

export default function CashbookPrintReport({
  id = 'cashbook-print-sheet',
  selectedYear,
  eventLabel,
  ledger,
  investmentSummary,
  includeDetails = true,
  isMarathi,
}) {
  const useMarathiLabels = isMarathi !== false;

  const fmtAmt = (n) => {
    const str = (Number(n) || 0).toLocaleString('en-IN');
    return useMarathiLabels ? toMarathiDigits(str) : str;
  };

  const fmtPlain = (v) => {
    const clean = String(v ?? '').replace(/,/g, '');
    return useMarathiLabels ? toMarathiDigits(clean) : clean;
  };

  const catLabel = (cat) => formatCategoryLabel(cat, { marathi: useMarathiLabels });

  const allInStats = sumGroupModes(ledger.receipts);
  const allOutStats = sumGroupModes(ledger.payments);

  const hasSplitOpening =
    ledger.effectiveCashOpening !== undefined || ledger.effectiveOnlineOpening !== undefined;
  const openCash = Number(ledger.effectiveCashOpening ?? 0) || 0;
  const openBank = Number(ledger.effectiveOnlineOpening ?? 0) || 0;

  const cashTransferDelta = Number(ledger.cashTransferDelta ?? 0) || 0;
  const onlineTransferDelta = Number(ledger.onlineTransferDelta ?? 0) || 0;

  const cashBal =
    ledger.cashClosingBalance !== undefined
      ? Number(ledger.cashClosingBalance) || 0
      : openCash + allInStats.cash - allOutStats.cash + cashTransferDelta;
  const cashBlBal = allInStats.cashBl - allOutStats.cashBl;
  const bankBal =
    ledger.onlineClosingBalance !== undefined
      ? Number(ledger.onlineClosingBalance) || 0
      : openBank + allInStats.online - allOutStats.online + onlineTransferDelta;

  const invOpening =
    Number(investmentSummary?.opening ?? ledger.openingInvestmentBalance ?? 0) || 0;
  const invClosing = Number(investmentSummary?.closing ?? 0) || 0;
  const invCount = Number(investmentSummary?.count ?? 0) || 0;
  const grandTotal =
    Number(investmentSummary?.grandTotal ?? cashBal + bankBal + invClosing) || 0;

  const transferRows = Array.isArray(ledger.transfers) ? ledger.transfers : [];
  const transferTotal = Number(ledger.transferTotal ?? 0) || 0;
  const c2bTotal = Number(ledger.transferCashToBank ?? 0) || 0;
  const b2cTotal = Number(ledger.transferBankToCash ?? 0) || 0;
  const b2bTotal = Number(ledger.transferBankToBank ?? 0) || 0;

  let b2iTotal = 0;
  let i2bTotal = 0;
  transferRows.forEach((r) => {
    const amt = Number(String(r?.amount ?? 0).replace(/,/g, '')) || 0;
    const toAcc = String(r?.to_account || '').trim().toUpperCase();
    const fromAcc = String(r?.from_account || '').trim().toUpperCase();
    if (isBankToInvestmentMode(r?.mode) || toAcc === 'INVESTMENT_FD') b2iTotal += amt;
    else if (isInvestmentToBankMode(r?.mode) || fromAcc === 'INVESTMENT_FD') i2bTotal += amt;
  });

  const formatModeLine = (st) =>
    `रोख: ${fmtAmt(st.cash)} | Cash BL: ${fmtAmt(st.cashBl)} | बँक/ऑनलाइन: ${fmtAmt(st.online)}`;

  const maxSummaryRows = Math.max(
    ledger.incomeGroups.length,
    ledger.expenseGroups.length,
    1
  );

  const totalIn = Number(ledger.totalIn) || 0;
  const totalOut = Number(ledger.totalOut) || 0;
  const netDiff = totalIn - totalOut;

  const orderedDetailGroups = [...ledger.incomeGroups, ...ledger.expenseGroups];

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
                (रोख: {fmtAmt(openCash)} • बँक: {fmtAmt(openBank)})
              </span>
            )}
          </div>
          <span style={{ fontVariantNumeric: 'tabular-nums' }}>
            रु. {fmtAmt(ledger.effectiveOpening || 0)}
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

        {/* Cash / Cash BL / Bank Breakdown (with Transfer Delta) */}
        <table
          style={{
            width: '100%',
            borderCollapse: 'collapse',
            border: BORDER_DARK,
            marginTop: '12px',
            fontSize: '11px',
          }}
        >
          <thead>
            <tr style={{ backgroundColor: '#f1f5f9', color: '#111827', fontWeight: 700 }}>
              <th style={{ textAlign: 'left', padding: '6px 8px', border: BORDER_DARK }}>
                माध्यम / विभाग
              </th>
              <th style={{ textAlign: 'right', padding: '6px 8px', border: BORDER_DARK, width: '95px' }}>
                जमा (In)
              </th>
              <th style={{ textAlign: 'right', padding: '6px 8px', border: BORDER_DARK, width: '95px' }}>
                खर्च (Out)
              </th>
              <th style={{ textAlign: 'right', padding: '6px 8px', border: BORDER_DARK, width: '105px' }}>
                ट्रान्सफर (±)
              </th>
              <th style={{ textAlign: 'right', padding: '6px 8px', border: BORDER_DARK, width: '115px' }}>
                अंतिम शिल्लक
              </th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td style={{ padding: '6px 8px', border: BORDER_LIGHT, fontWeight: 700 }}>
                रोख (Cash in Hand)
              </td>
              <td
                style={{
                  padding: '6px 8px',
                  border: BORDER_LIGHT,
                  textAlign: 'right',
                  fontWeight: 700,
                  fontVariantNumeric: 'tabular-nums',
                  color: '#198754',
                }}
              >
                {fmtAmt(allInStats.cash)}
              </td>
              <td
                style={{
                  padding: '6px 8px',
                  border: BORDER_LIGHT,
                  textAlign: 'right',
                  fontWeight: 700,
                  fontVariantNumeric: 'tabular-nums',
                  color: '#dc3545',
                }}
              >
                {fmtAmt(allOutStats.cash)}
              </td>
              <td
                style={{
                  padding: '6px 8px',
                  border: BORDER_LIGHT,
                  textAlign: 'right',
                  fontWeight: 700,
                  fontVariantNumeric: 'tabular-nums',
                  color: '#0369a1',
                }}
              >
                {cashTransferDelta >= 0 ? `+${fmtAmt(cashTransferDelta)}` : fmtAmt(cashTransferDelta)}
              </td>
              <td
                style={{
                  padding: '6px 8px',
                  border: BORDER_LIGHT,
                  textAlign: 'right',
                  fontWeight: 700,
                  fontVariantNumeric: 'tabular-nums',
                }}
              >
                {fmtAmt(cashBal)}
              </td>
            </tr>
            <tr style={{ backgroundColor: '#fff9db' }}>
              <td style={{ padding: '6px 8px', border: BORDER_LIGHT, fontWeight: 700 }}>
                बॅकलॉग (Cash BL){' '}
                <span style={{ fontSize: '9.5px', fontWeight: 400, color: '#4b5563' }}>
                  (सेक्रेटरी तपासणीसाठी वेगळे)
                </span>
              </td>
              <td
                style={{
                  padding: '6px 8px',
                  border: BORDER_LIGHT,
                  textAlign: 'right',
                  fontWeight: 700,
                  fontVariantNumeric: 'tabular-nums',
                  color: '#198754',
                }}
              >
                {fmtAmt(allInStats.cashBl)}
              </td>
              <td
                style={{
                  padding: '6px 8px',
                  border: BORDER_LIGHT,
                  textAlign: 'right',
                  fontWeight: 700,
                  fontVariantNumeric: 'tabular-nums',
                  color: '#dc3545',
                }}
              >
                {fmtAmt(allOutStats.cashBl)}
              </td>
              <td
                style={{
                  padding: '6px 8px',
                  border: BORDER_LIGHT,
                  textAlign: 'right',
                  fontWeight: 700,
                  fontVariantNumeric: 'tabular-nums',
                  color: '#64748b',
                }}
              >
                —
              </td>
              <td
                style={{
                  padding: '6px 8px',
                  border: BORDER_LIGHT,
                  textAlign: 'right',
                  fontWeight: 700,
                  fontVariantNumeric: 'tabular-nums',
                }}
              >
                {fmtAmt(cashBlBal)}
              </td>
            </tr>
            <tr>
              <td style={{ padding: '6px 8px', border: BORDER_LIGHT, fontWeight: 700 }}>
                बँक / ऑनलाइन (Cash in Bank)
              </td>
              <td
                style={{
                  padding: '6px 8px',
                  border: BORDER_LIGHT,
                  textAlign: 'right',
                  fontWeight: 700,
                  fontVariantNumeric: 'tabular-nums',
                  color: '#198754',
                }}
              >
                {fmtAmt(allInStats.online)}
              </td>
              <td
                style={{
                  padding: '6px 8px',
                  border: BORDER_LIGHT,
                  textAlign: 'right',
                  fontWeight: 700,
                  fontVariantNumeric: 'tabular-nums',
                  color: '#dc3545',
                }}
              >
                {fmtAmt(allOutStats.online)}
              </td>
              <td
                style={{
                  padding: '6px 8px',
                  border: BORDER_LIGHT,
                  textAlign: 'right',
                  fontWeight: 700,
                  fontVariantNumeric: 'tabular-nums',
                  color: '#0369a1',
                }}
              >
                {onlineTransferDelta >= 0 ? `+${fmtAmt(onlineTransferDelta)}` : fmtAmt(onlineTransferDelta)}
              </td>
              <td
                style={{
                  padding: '6px 8px',
                  border: BORDER_LIGHT,
                  textAlign: 'right',
                  fontWeight: 700,
                  fontVariantNumeric: 'tabular-nums',
                }}
              >
                {fmtAmt(bankBal)}
              </td>
            </tr>
          </tbody>
        </table>

        {/* Transfers / Contra Summary Box */}
        {transferRows.length > 0 && (
          <div
            style={{
              marginTop: '10px',
              backgroundColor: '#f0f9ff',
              border: '1px solid #7dd3fc',
              padding: '7px 10px',
              fontSize: '10.5px',
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              gap: '10px',
              fontWeight: 700,
              color: '#0c4a6e',
            }}
          >
            <div>
              ट्रान्सफर / कॉन्ट्रा ({fmtPlain(transferRows.length)} नोंदी — जमा/खर्चात मोजलेले नाही):{' '}
              <span style={{ fontWeight: 600 }}>
                C→B: {fmtAmt(c2bTotal)} | B→C: {fmtAmt(b2cTotal)} | B→B: {fmtAmt(b2bTotal)} | B→I:{' '}
                {fmtAmt(b2iTotal)} | I→B: {fmtAmt(i2bTotal)}
              </span>
            </div>
            <div style={{ fontVariantNumeric: 'tabular-nums' }}>रु. {fmtAmt(transferTotal)}</div>
          </div>
        )}

        {/* Net Difference, Closing Balance (C+B), Investment & Total Balance */}
        <table
          style={{
            width: '100%',
            borderCollapse: 'collapse',
            border: BORDER_DARK,
            marginTop: '12px',
            fontSize: '12px',
          }}
        >
          <tbody>
            <tr style={{ backgroundColor: '#ffffff', fontWeight: 700 }}>
              <td style={{ padding: '7px 10px', border: BORDER_DARK, width: '72%' }}>
                या वर्षाचा निव्वळ फरक (अ - ब):
              </td>
              <td
                style={{
                  padding: '7px 10px',
                  border: BORDER_DARK,
                  textAlign: 'right',
                  fontWeight: 800,
                  fontVariantNumeric: 'tabular-nums',
                }}
              >
                <div>रु. {fmtAmt(netDiff)}</div>
                <div
                  style={{
                    fontSize: '9.5px',
                    fontWeight: 600,
                    color: '#4b5563',
                    marginTop: '1px',
                  }}
                >
                  अ: {fmtAmt(totalIn)} − ब: {fmtAmt(totalOut)}
                </div>
              </td>
            </tr>
            <tr style={{ backgroundColor: '#198754', color: '#ffffff', fontWeight: 900 }}>
              <td style={{ padding: '8px 10px', border: BORDER_DARK, fontSize: '13px' }}>
                अंतिम शिल्लक (Closing Cash + Bank):
              </td>
              <td
                style={{
                  padding: '8px 10px',
                  border: BORDER_DARK,
                  textAlign: 'right',
                  fontSize: '14.5px',
                  fontVariantNumeric: 'tabular-nums',
                }}
              >
                रु. {fmtAmt(ledger.closingBalance || 0)}
              </td>
            </tr>
            <tr style={{ backgroundColor: '#f5f3ff', color: '#3b0764', fontWeight: 800 }}>
              <td style={{ padding: '7px 10px', border: BORDER_DARK }}>
                गुंतवणूक (Investment Closing — Active + In-Process
                {invCount > 0 ? ` ${fmtPlain(invCount)}` : ''}):
                <span style={{ marginLeft: '8px', fontSize: '10px', fontWeight: 600, color: '#6b21a8' }}>
                  (Opening Inv: रु. {fmtAmt(invOpening)})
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
                रु. {fmtAmt(invClosing)}
              </td>
            </tr>
            <tr style={{ backgroundColor: '#0f172a', color: '#ffffff', fontWeight: 900 }}>
              <td style={{ padding: '9px 10px', border: BORDER_DARK, fontSize: '13px' }}>
                एकूण संपत्ती (Cash in Hand + Cash in Bank + Closing Investment):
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
        <div style={{ marginTop: '28px', padding: '0 4px' }}>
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
              marginTop: '34px',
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
              marginTop: '20px',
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
                  const mInfo = classifyRowMode(d.mode);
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
                const mInfo = classifyRowMode(d.mode);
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
                  <div>
                    एकूण ट्रान्सफर (C→B: {fmtAmt(c2bTotal)} | B→C: {fmtAmt(b2cTotal)} | B→B: {fmtAmt(b2bTotal)} | B→I: {fmtAmt(b2iTotal)} | I→B: {fmtAmt(i2bTotal)}):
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
