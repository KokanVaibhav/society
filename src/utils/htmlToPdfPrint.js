// src/utils/htmlToPdfPrint.js

export function printHtmlToPdf(elementId, docTitle = 'Report') {
  const el = document.getElementById(elementId);
  if (!el) return false;

  const now = new Date();
  const footerStamp = `Generated on: ${now.toLocaleDateString('en-GB')} at ${now.toLocaleTimeString([], {
    hour: '2-digit',
    minute: '2-digit',
  })} | Kokan Vaibhav Digital App`;

  const printWindow = window.open('', '_blank', 'height=820,width=1100');
  if (!printWindow) {
    window.print();
    return false;
  }

  const printContent = `<!DOCTYPE html>
<html lang="mr">
<head>
  <meta charset="UTF-8" />
  <title>${String(docTitle || 'Report').replace(/</g, '&lt;')}</title>
  <style>
    * {
      box-sizing: border-box;
      -webkit-print-color-adjust: exact !important;
      print-color-adjust: exact !important;
    }
    body {
      font-family: Arial, "Noto Sans Devanagari", "Nirmala UI", sans-serif;
      padding: 12px 16px;
      color: #111827;
      margin: 0;
      background: #ffffff;
      font-size: 11.5px;
      line-height: 1.4;
    }
    table {
      width: 100%;
      border-collapse: collapse;
      font-size: 11px;
    }
    .cb-ledger-outer {
      width: 100%;
      border-collapse: collapse;
      border: 1.5px solid #1f2937;
    }
    .cb-ledger-half {
      width: 50%;
      vertical-align: top;
      padding: 0;
    }
    .cb-ledger-half.left-col {
      padding-right: 4px;
    }
    .cb-ledger-half.right-col {
      padding-left: 4px;
    }
    .cb-inner-table {
      width: 100%;
      border-collapse: collapse;
      border: 1.5px solid #1f2937;
      font-size: 11px;
    }
    .cb-inner-table th,
    .cb-inner-table td,
    .cb-box-table th,
    .cb-box-table td {
      border: 1.2px solid #1f2937;
      padding: 5px 7px;
    }
    .cb-box-table {
      width: 100%;
      border-collapse: collapse;
      border: 1.5px solid #1f2937;
      font-size: 11px;
    }
    .cb-row-between {
      display: flex;
      justify-content: space-between;
      align-items: center;
      gap: 12px;
    }
    .cb-sign-grid {
      display: flex;
      justify-content: space-between;
      align-items: flex-end;
      gap: 24px;
      margin-top: 38px;
    }
    .cb-sign-col {
      flex: 1;
      text-align: center;
      border-top: 1.5px solid #1f2937;
      padding-top: 5px;
      font-size: 11px;
      font-weight: 700;
    }
    .footer-stamp {
      text-align: right;
      font-size: 10px;
      color: #6b7280;
      margin-bottom: 10px;
      font-style: italic;
    }
    .page-break-after {
      page-break-after: always;
    }
    .page-break-before {
      page-break-before: always;
      padding-top: 8px;
    }
    @media print {
      @page { size: A4 portrait; margin: 10mm; }
      .no-print { display: none !important; }
    }
  </style>
</head>
<body>
  <div class="footer-stamp">${footerStamp}</div>
  ${el.innerHTML}
  <div style="text-align:center; margin-top:20px;" class="no-print">
    <button onclick="window.print()" style="padding:10px 22px; background:#0284c7; color:white; border:none; cursor:pointer; border-radius:6px; font-weight:bold;">
      PDF / Print
    </button>
  </div>
</body>
</html>`;

  printWindow.document.open();
  printWindow.document.write(printContent);
  printWindow.document.close();
  return true;
}
