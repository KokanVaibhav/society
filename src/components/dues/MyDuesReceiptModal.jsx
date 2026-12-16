// src/components/dues/MyDuesReceiptModal.jsx
import React, { useMemo } from 'react';
import { Printer, ImageDown, X } from 'lucide-react';
import { formatShortDate, toMarathiDigits } from '../../utils/formatters';
import { printHtmlDocument } from '../../utils/pdfPrintUtils';
import { exportElementAsImage } from '../../utils/imagePrintUtils';

function numberToMarathiWords(num) {
  const n = Math.floor(Number(num) || 0);
  if (n === 0) return 'शून्य रुपये फक्त';

  const ones = [
    '',
    'एक',
    'दोन',
    'तीन',
    'चार',
    'पाच',
    'सहा',
    'सात',
    'आठ',
    'नऊ',
    'दहा',
    'अकरा',
    'बारा',
    'तेरा',
    'चौदा',
    'पंधरा',
    'सोळा',
    'सतरा',
    'अठरा',
    'एकोणीस',
  ];
  const tens = [
    '',
    '',
    'वीस',
    'तीस',
    'चाळीस',
    'पन्नास',
    'साठ',
    'सत्तर',
    'ऐंशी',
    'नव्वद',
  ];

  const twoDigits = (val) => {
    if (val < 20) return ones[val];
    const t = Math.floor(val / 10);
    const o = val % 10;
    return o === 0 ? tens[t] : `${tens[t]} ${ones[o]}`;
  };

  const inWords = (val) => {
    if (val === 0) return '';
    if (val < 100) return twoDigits(val);
    if (val < 1000) {
      const h = Math.floor(val / 100);
      const rem = val % 100;
      return `${ones[h]}शे${rem ? ` ${inWords(rem)}` : ''}`;
    }
    if (val < 100000) {
      const th = Math.floor(val / 1000);
      const rem = val % 1000;
      return `${inWords(th)} हजार${rem ? ` ${inWords(rem)}` : ''}`;
    }
    if (val < 10000000) {
      const lk = Math.floor(val / 100000);
      const rem = val % 100000;
      return `${inWords(lk)} लाख${rem ? ` ${inWords(rem)}` : ''}`;
    }
    const cr = Math.floor(val / 10000000);
    const rem = val % 10000000;
    return `${inWords(cr)} कोटी${rem ? ` ${inWords(rem)}` : ''}`;
  };

  return `${inWords(n).trim()} रुपये फक्त`;
}

export default function MyDuesReceiptModal({
  receipt,
  flatNo,
  memberName,
  isMarathi,
  onClose,
}) {
  if (!receipt) return null;

  const rawAmount = Number(receipt.amount) || 0;
  const rupeesPart = Math.floor(rawAmount);
  const paisePart = Math.round((rawAmount - rupeesPart) * 100);

  const fmtNum = (val) => (isMarathi ? toMarathiDigits(val) : String(val ?? ''));
  const displayFlat = flatNo || receipt.flat_no || '-';
  const displayMember = memberName || receipt.member_name || '-';
  const displayReceiptNo = receipt.invoice_no || String(receipt.id || '').slice(0, 8) || '-';
  const displayDate = receipt.date ? formatShortDate(receipt.date) : '-';
  const detailsText =
    receipt.description ||
    (receipt.year ? `${receipt.category} (${fmtNum(receipt.year)})` : receipt.category);

  const wordsMarathi = useMemo(() => numberToMarathiWords(rupeesPart), [rupeesPart]);

  const nowStr = useMemo(() => {
    const d = new Date();
    const dd = String(d.getDate()).padStart(2, '0');
    const mm = String(d.getMonth() + 1).padStart(2, '0');
    const yyyy = d.getFullYear();
    const hh = String(d.getHours()).padStart(2, '0');
    const min = String(d.getMinutes()).padStart(2, '0');
    const datePart = isMarathi ? toMarathiDigits(`${dd}/${mm}/${yyyy}`) : `${dd}/${mm}/${yyyy}`;
    const timePart = isMarathi ? toMarathiDigits(`${hh}:${min}`) : `${hh}:${min}`;
    return `${datePart} | ${timePart}`;
  }, [isMarathi]);

  const receiptDomId = 'kv-original-receipt-sheet';

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/65 backdrop-blur-2xs flex items-center justify-center p-2.5 sm:p-4 overflow-y-auto">
      <div className="w-full max-w-md rounded-2xl bg-white shadow-2xl border border-slate-300 overflow-hidden my-auto">
        {/* Original Receipt Sheet */}
        <div
          id={receiptDomId}
          className="relative bg-white text-slate-900 px-5 pt-5 pb-4 select-none overflow-hidden"
        >
          {/* Subtle Diagonal Watermark */}
          <div className="pointer-events-none absolute inset-0 flex items-center justify-center opacity-[0.06] -rotate-24">
            <span className="text-xl font-black tracking-widest uppercase text-sky-900 whitespace-nowrap">
              KVC OFFICIAL RECEIPT
            </span>
          </div>

          {/* Committee Header */}
          <div className="relative text-center border-b border-sky-200 pb-2.5">
            <h2 className="text-lg sm:text-xl font-black text-sky-800 tracking-tight">
              कोकण वैभव चाळ कमिटी
            </h2>
            <p className="text-[11px] font-semibold text-sky-700 mt-0.5">
              ००३, कोकण वैभव, लोअर परेल (प.), मुंबई - ४०० ०१३.
            </p>
          </div>

          {/* Receipt No, Date & VERIFIED Stamp */}
          <div className="relative flex items-center justify-between gap-2 mt-3 text-xs font-bold text-slate-800">
            <div className="flex items-baseline gap-1 min-w-0">
              <span className="text-sky-800 shrink-0">पावती क्र. :</span>
              <span className="border-b border-dotted border-slate-500 px-1.5 font-extrabold text-sky-900">
                {fmtNum(displayReceiptNo)}
              </span>
            </div>

            <div className="relative flex items-baseline gap-1 shrink-0">
              <span className="text-sky-800">दिनांक:</span>
              <span className="border-b border-dotted border-slate-500 px-1.5 font-extrabold text-sky-900">
                {fmtNum(displayDate)}
              </span>

              {receipt.status === 'Paid' && (
                <span className="ml-1 inline-flex items-center px-2 py-0.5 rounded border-2 border-emerald-600/80 text-emerald-700 text-[10px] font-black tracking-wider rotate-6 bg-emerald-50/80">
                  ✓ VERIFIED
                </span>
              )}
            </div>
          </div>

          {/* Member Name & Room No */}
          <div className="relative mt-2.5 space-y-2 text-xs font-bold">
            <div className="flex items-baseline gap-2">
              <span className="text-sky-800 shrink-0">श्री./श्रीमती:</span>
              <span className="flex-1 border-b border-dotted border-slate-500 px-1.5 font-extrabold text-slate-900">
                {displayMember}
              </span>
            </div>

            <div className="flex items-baseline gap-2">
              <span className="text-sky-800 shrink-0">खोली क्रमांक:</span>
              <span className="border-b border-dotted border-slate-500 px-3 font-extrabold text-sky-900">
                {fmtNum(displayFlat)}
              </span>
            </div>
          </div>

          {/* Particulars / Rupees / Paise Table */}
          <div className="relative mt-3.5 border-2 border-sky-700 rounded-sm overflow-hidden">
            <table className="w-full border-collapse text-xs">
              <thead>
                <tr className="bg-sky-50/80 text-sky-900 font-extrabold border-b-2 border-sky-700">
                  <th className="py-1.5 px-2.5 text-center border-r-2 border-sky-700 w-3/5">
                    तपशील
                  </th>
                  <th className="py-1.5 px-2 text-center border-r-2 border-sky-700 w-1/5">
                    रुपये
                  </th>
                  <th className="py-1.5 px-2 text-center w-1/5">पैसे</th>
                </tr>
              </thead>
              <tbody>
                <tr className="h-28 align-top border-b-2 border-sky-700">
                  <td className="p-2.5 border-r-2 border-sky-700 font-bold text-slate-900">
                    <div>{detailsText}</div>
                    {receipt.note && !String(receipt.note).toLowerCase().startsWith('rejected:') && (
                      <div className="text-[10px] text-slate-500 font-medium mt-1">
                        {receipt.note}
                      </div>
                    )}
                  </td>
                  <td className="p-2.5 border-r-2 border-sky-700 text-right font-black text-sky-900 tabular-nums text-sm">
                    {fmtNum(rupeesPart)}
                  </td>
                  <td className="p-2.5 text-center font-bold text-slate-700 tabular-nums text-[11px]">
                    {paisePart > 0 ? fmtNum(String(paisePart).padStart(2, '0')) : '००'}
                  </td>
                </tr>
                <tr className="bg-sky-50/40 font-extrabold text-sky-900">
                  <td className="py-1.5 px-2.5 text-right border-r-2 border-sky-700">एकूण</td>
                  <td className="py-1.5 px-2.5 text-right border-r-2 border-sky-700 font-black tabular-nums">
                    {fmtNum(rupeesPart)}
                  </td>
                  <td className="py-1.5 px-2 text-center font-bold tabular-nums text-[11px]">
                    {paisePart > 0 ? fmtNum(String(paisePart).padStart(2, '0')) : '००'}
                  </td>
                </tr>
              </tbody>
            </table>
          </div>

          {/* Amount in Words */}
          <div className="relative mt-2.5 flex items-baseline gap-1.5 text-xs font-bold">
            <span className="text-sky-800 shrink-0">(अक्षरी रुपये:</span>
            <span className="flex-1 border-b border-dotted border-slate-500 px-1 font-extrabold text-sky-950">
              {wordsMarathi}
            </span>
            <span className="text-sky-800 shrink-0">)</span>
          </div>

          {/* 3 Signatory Lines */}
          <div className="relative mt-7 grid grid-cols-3 gap-2 text-center text-[11px] font-bold text-sky-900">
            <div className="border-t border-slate-600 pt-1">सरचिटणीस</div>
            <div className="border-t border-slate-600 pt-1">अध्यक्ष</div>
            <div className="border-t border-slate-600 pt-1">वसूल करणार</div>
          </div>

          {/* Official Footer Notes */}
          <div className="relative mt-4 pt-2 border-t border-slate-200 space-y-0.5 text-[9.5px] text-slate-600 leading-tight">
            <div>* ही संगणकीय व्युत्पन्न पावती आहे (System Generated Receipt).</div>
            <div>* यामध्ये कोणताही फेरफार केल्यास ती अवैध मानली जाईल.</div>
            <div>* पावतीची सत्यता पडताळण्यासाठी कमिटीच्या अधिकृत अ‍ॅपचा वापर करावा.</div>
          </div>

          <div className="relative mt-2 pt-1.5 border-t border-slate-100 flex items-center justify-between gap-2 text-[9px] text-slate-400">
            <span>
              {isMarathi ? 'जनरेट वेळ:' : 'Generated:'} {nowStr}
            </span>
            <span className="truncate">Printed via Kokan Vaibhav Digital Society App</span>
          </div>
        </div>

        {/* Bottom Action Bar (बंद करा / प्रिंट / PDF / इमेज) */}
        <div className="px-4 py-2.5 bg-slate-50 border-t border-slate-200 flex items-center justify-end gap-2 text-xs">
          <button
            type="button"
            onClick={onClose}
            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-white border border-slate-300 hover:bg-slate-100 text-slate-800 font-bold cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
            <span>बंद करा</span>
          </button>

          <button
            type="button"
            onClick={() =>
              exportElementAsImage(receiptDomId, `pavati-${displayReceiptNo || displayFlat}`)
            }
            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-indigo-50 hover:bg-indigo-100 text-indigo-700 font-extrabold cursor-pointer"
          >
            <ImageDown className="w-3.5 h-3.5" />
            <span>इमेज</span>
          </button>

          <button
            type="button"
            onClick={() => printHtmlDocument(receiptDomId, `पावती - ${displayReceiptNo}`)}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-extrabold cursor-pointer"
          >
            <Printer className="w-3.5 h-3.5" />
            <span>प्रिंट / PDF</span>
          </button>
        </div>
      </div>
    </div>
  );
}
