//src/utils/pdfPrintUtils.js (Global Marathi-Safe PDF / Receipt Print)
export function printHtmlDocument(elementId, title = 'कोकण वैभव डिजिटल सोसायटी') {
  const target = document.getElementById(elementId);
  if (!target) return false;

  const win = window.open('', '_blank', 'width=850,height=650');
  if (!win) return false;

  win.document.write(`
    <!doctype html>
    <html lang="mr">
      <head>
        <meta charset="utf-8" />
        <title>${title}</title>
        <style>
          body { font-family: 'Noto Sans Devanagari', Arial, sans-serif; padding: 24px; color: #111; }
          table { width: 100%; border-collapse: collapse; margin-top: 12px; }
          th, td { border: 1px solid #cbd5e1; padding: 8px; text-align: left; font-size: 13px; }
          th { background: #f1f5f9; }
          @media print { body { padding: 0; } }
        </style>
      </head>
      <body>${target.innerHTML}</body>
    </html>
  `);
  win.document.close();
  win.focus();
  setTimeout(() => {
    win.print();
    win.close();
  }, 350);
  return true;
}
