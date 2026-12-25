// src/utils/reportExportUtils.js
export function formatReportTimestamp() {
  const now = new Date();
  return now.toLocaleString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function escapeXml(val = '') {
  return String(val ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function escapeHtml(val = '') {
  return String(val ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function sanitizeCellForExcel(val) {
  if (val === null || val === undefined) return '';
  if (typeof val === 'number') return Number.isFinite(val) ? val : 0;
  const cleaned = String(val)
    .replace(/\r\n|\r|\n/g, ' | ') // line breaks काढून एकाच cell मध्ये सुरक्षित ठेवतो
    .replace(/\s+\|\s+/g, ' | ')
    .trim();
  if (/^[=+\-@\t\r]/.test(cleaned)) {
    return `'${cleaned}`;
  }
  return cleaned;
}

/**
 * Exports rows as a real Excel-openable SpreadsheetML (.xls) file with UTF-8/Marathi
 * support and line-break sanitization so Text-to-Columns / row-split issues never happen.
 */
export function exportRowsToExcelCsv(rows = [], baseFilename = 'report') {
  if (!Array.isArray(rows) || rows.length === 0) return false;

  const headers = Object.keys(rows[0]);

  const headerCells = headers
    .map(
      (h) =>
        `<Cell ss:StyleID="Header"><Data ss:Type="String">${escapeXml(h)}</Data></Cell>`
    )
    .join('');

  const bodyRowsXml = rows
    .map((row) => {
      const cells = headers
        .map((key) => {
          const clean = sanitizeCellForExcel(row[key]);
          const isNum = typeof clean === 'number';
          const type = isNum ? 'Number' : 'String';
          const style = isNum ? 'Num' : 'Text';
          return `<Cell ss:StyleID="${style}"><Data ss:Type="${type}">${escapeXml(clean)}</Data></Cell>`;
        })
        .join('');
      return `<Row>${cells}</Row>`;
    })
    .join('');

  const workbookXml = `<?xml version="1.0" encoding="UTF-8"?>
<?mso-application progid="Excel.Sheet"?>
<Workbook xmlns="urn:schemas-microsoft-com:office:spreadsheet"
  xmlns:o="urn:schemas-microsoft-com:office:office"
  xmlns:x="urn:schemas-microsoft-com:office:excel"
  xmlns:ss="urn:schemas-microsoft-com:office:spreadsheet">
  <Styles>
    <Style ss:ID="Default" ss:Name="Normal">
      <Alignment ss:Vertical="Top" ss:WrapText="1"/>
      <Font ss:FontName="Calibri" ss:Size="10"/>
    </Style>
    <Style ss:ID="Header">
      <Alignment ss:Vertical="Center" ss:WrapText="1"/>
      <Font ss:FontName="Calibri" ss:Size="10" ss:Bold="1" ss:Color="#0F172A"/>
      <Interior ss:Color="#E2E8F0" ss:Pattern="Solid"/>
    </Style>
    <Style ss:ID="Text">
      <Alignment ss:Vertical="Top" ss:WrapText="1"/>
    </Style>
    <Style ss:ID="Num">
      <Alignment ss:Horizontal="Right" ss:Vertical="Top"/>
      <NumberFormat ss:Format="#,##0.##"/>
    </Style>
  </Styles>
  <Worksheet ss:Name="Sheet1">
    <Table>
      <Row>${headerCells}</Row>
      ${bodyRowsXml}
    </Table>
  </Worksheet>
</Workbook>`;

  const blob = new Blob(['\uFEFF' + workbookXml], {
    type: 'application/vnd.ms-excel;charset=utf-8;',
  });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  const stamp = new Date().toISOString().slice(0, 10);
  link.href = url;
  link.download = `${baseFilename}-${stamp}.xls`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
  return true;
}

/**
 * Builds standalone printable HTML for the Accounts Statement (A4 landscape).
 */
export function buildAccountsPrintHtml({
  rows = [],
  summary = {},
  scopeText = '',
  actorEmail = '',
  formatINR,
  toProperCase,
  normalizeInvoiceNo,
  normalizeTransactionRef,
  getRowYear,
  getRowPaymentYear,
  isTransferMode,
}) {
  const stamp = formatReportTimestamp();
  const fmtAmt = (val) => (typeof formatINR === 'function' ? formatINR(val) : String(val ?? 0));
  const fmtCase = (val) => (typeof toProperCase === 'function' ? toProperCase(val) : String(val ?? ''));
  const fmtInv = (val) =>
    typeof normalizeInvoiceNo === 'function' ? normalizeInvoiceNo(val) : String(val ?? '');
  const fmtRef = (val) =>
    typeof normalizeTransactionRef === 'function' ? normalizeTransactionRef(val) : String(val ?? '');
  const fmtYr = (r) => (typeof getRowYear === 'function' ? getRowYear(r) : String(r?.year ?? ''));
  const fmtPayYr = (r) =>
    typeof getRowPaymentYear === 'function' ? getRowPaymentYear(r) : String(r?.payment_year ?? '');
  const checkTransfer = (r) =>
    String(r?.type || '').toLowerCase() === 'transfer' ||
    (typeof isTransferMode === 'function' && isTransferMode(r?.mode));

  const bodyRows = rows
    .map((r) => {
      const isTransfer = checkTransfer(r);
      const isIncome = r.type === 'Income';
      const prefix = isTransfer ? '⇄ ' : isIncome ? '+ ' : '- ';
      const desc = fmtCase(r.description || '');
      const note = fmtCase(r.note || '');
      const detailParts = [];
      if (desc) detailParts.push(escapeHtml(desc));
      if (note) detailParts.push(`<strong>Note:</strong> ${escapeHtml(note)}`);
      const detailsHtml =
        detailParts.length > 0
          ? `<div class="tx-sub">${detailParts.join(' • ')}</div>`
          : '';

      return `
        <tr>
          <td>${escapeHtml(r.date || '-')}</td>
          <td style="text-align:center;">${escapeHtml(fmtYr(r) || '-')}</td>
          <td style="text-align:center;">${escapeHtml(fmtPayYr(r) || '-')}</td>
          <td>${r.flat_no ? `Flat ${escapeHtml(r.flat_no)}` : '-'}</td>
          <td>${escapeHtml(fmtInv(r.invoice_no) || '-')}</td>
          <td>${escapeHtml(fmtRef(r.transaction_ref) || '-')}</td>
          <td>${escapeHtml(r.type || '-')}</td>
          <td>
            <div>${escapeHtml(fmtCase(r.category || '-'))}</div>
            ${detailsHtml}
          </td>
          <td>${escapeHtml(r.mode || '-')}</td>
          <td>${escapeHtml(r.status || '-')}</td>
          <td style="text-align:right; font-weight:700;">${prefix}${escapeHtml(fmtAmt(r.amount))}</td>
        </tr>
      `;
    })
    .join('');

  const transferTotal = Number(summary?.transferTotal) || 0;
  const c2b = Number(summary?.transferCashToBank) || 0;
  const b2c = Number(summary?.transferBankToCash) || 0;
  const b2b = Number(summary?.transferBankToBank) || 0;

  return `
    <!doctype html>
    <html lang="mr">
      <head>
        <meta charset="utf-8" />
        <title>Accounts Statement</title>
        <style>
          @page { size: A4 landscape; margin: 10mm; }
          body { font-family: 'Noto Sans Devanagari', Arial, sans-serif; color:#0f172a; margin:0; }
          h2 { margin:0 0 2px; color:#1e3a8a; font-size:17px; }
          .sub { font-size:10.5px; color:#475569; margin-bottom:8px; }
          .kpis { display:flex; flex-wrap:wrap; gap:14px; font-size:11px; margin-bottom:10px; font-weight:700; }
          table { width:100%; border-collapse:collapse; font-size:9.5px; }
          th, td { border:1px solid #cbd5e1; padding:4px 5px; vertical-align:top; }
          th { background:#f1f5f9; text-align:left; }
          tr { break-inside:avoid; page-break-inside:avoid; }
          .tx-sub { margin-top:2px; font-size:8.5px; color:#475569; line-height:1.35; word-break:break-word; }
          .footer { margin-top:10px; font-size:9px; color:#64748b; display:flex; justify-content:space-between; }
        </style>
      </head>
      <body>
        <h2>कोकण वैभव चाळ कमिटी — Accounts Statement</h2>
        <div class="sub">${escapeHtml(scopeText)} • Rows: ${rows.length}</div>
        <div class="kpis">
          <span>Income: ${escapeHtml(fmtAmt(summary?.incomeTotal || 0))}</span>
          <span>Expense: ${escapeHtml(fmtAmt(summary?.expenseTotal || 0))}</span>
          <span>Pending: ${escapeHtml(fmtAmt(summary?.pendingTotal || 0))}</span>
          <span>Transfers: ${escapeHtml(fmtAmt(transferTotal))} (C→B: ${escapeHtml(fmtAmt(c2b))} | B→C: ${escapeHtml(fmtAmt(b2c))} | B→B: ${escapeHtml(fmtAmt(b2b))})</span>
        </div>
        <table>
          <thead>
            <tr>
              <th>Date</th>
              <th style="text-align:center;">Year</th>
              <th style="text-align:center;">Pay Yr</th>
              <th>Flat</th>
              <th>INV</th>
              <th>Ref</th>
              <th>Type</th>
              <th>Category / Description / Note</th>
              <th>Mode</th>
              <th>Status</th>
              <th style="text-align:right;">Amount</th>
            </tr>
          </thead>
          <tbody>${bodyRows}</tbody>
        </table>
        <div class="footer">
          <span>Generated: ${escapeHtml(stamp)} • By: ${escapeHtml(actorEmail)}</span>
          <span>Kokan Vaibhav Digital Society</span>
        </div>
      </body>
    </html>
  `;
}
