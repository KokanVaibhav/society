// src/components/accounts/AccountsEntryRow.jsx
import React from 'react';
import { CheckCircle2, Pencil, Trash2 } from 'lucide-react';
import RequestedApprovalActions from './RequestedApprovalActions';
import { formatAdvanceShortCode } from '../../utils/accounts/accountEntryFormHelpers';
import {
  getAccountEndpointLabel,
  getRowPaymentYear,
  getRowYear,
  isCashMode,
  normalizeInvoiceNo,
  toProperCase,
} from '../../utils/accounts/accountsHelpers';
import { formatINR, toMarathiDigits } from '../../utils/formatters';

export default function AccountsEntryRow({
  row,
  isMarathi,
  isSuperadmin,
  canApproveRow = false,
  actorEmail,
  getSystemYear,
  creatorDisplay,
  allowEdit,
  allowMarkPaid,
  canDeleteRow,
  onMarkPaid,
  onEdit,
  onDelete,
  onReload,
}) {
  // [SECTION: ROW DERIVED VALUES START]
  const isTransfer = String(row?.type || '').toLowerCase() === 'transfer';
  const isIncome = row?.type === 'Income';
  const isPending = row?.status === 'Pending';
  const isRequested = row?.status === 'Requested';
  const cash = isCashMode(row?.mode);
  const canApprove = Boolean(isSuperadmin || canApproveRow);

  const invoiceUpper = normalizeInvoiceNo(row?.invoice_no);
  const txnRefUpper = normalizeInvoiceNo(row?.transaction_ref);
  const entryYear = getRowYear(row);
  const paymentYear = getRowPaymentYear(row);
  const isCarryForwardPayYear = Boolean(entryYear && paymentYear && entryYear !== paymentYear);

  const fromLabel = getAccountEndpointLabel(row?.from_account, { marathi: isMarathi });
  const toLabel = getAccountEndpointLabel(row?.to_account, { marathi: isMarathi });

  const fmtAmt = (val) => formatINR(val, { marathiDigits: isMarathi });
  const fmtNum = (val) => (isMarathi ? toMarathiDigits(val) : val);

  const typeBadgeClass = isTransfer
    ? 'bg-sky-50 text-sky-700'
    : isIncome
    ? 'bg-emerald-50 text-emerald-700'
    : 'bg-rose-50 text-rose-700';

  const amountToneClass = isTransfer
    ? 'text-sky-700'
    : isIncome
    ? 'text-emerald-700'
    : 'text-rose-700';
  // [SECTION: ROW DERIVED VALUES END]

  return (
    <div className="bg-white rounded-xl border border-slate-200/90 px-3 py-2 md:px-3 md:py-1.5 flex flex-col md:flex-row md:items-center justify-between gap-1.5 md:gap-3 text-xs shadow-2xs">
      {/* [SECTION: ROW DETAILS START] */}
      <div className="min-w-0 flex-1 space-y-0.5">
        <div className="flex items-center gap-1.5 flex-wrap">
          <span className={`px-1.5 py-0.5 rounded text-[10px] font-extrabold ${typeBadgeClass}`}>
            {row.type}
          </span>
          <span className="font-extrabold text-slate-900">{toProperCase(row.category)}</span>
          {isTransfer && (fromLabel || toLabel) && (
            <span className="px-1.5 py-0.5 rounded bg-sky-100 text-sky-900 text-[10px] font-bold">
              {fromLabel || '?'} → {toLabel || '?'}
            </span>
          )}
          {!isTransfer && isIncome && !cash && toLabel && (
            <span className="px-1.5 py-0.5 rounded bg-emerald-100 text-emerald-900 text-[10px] font-bold">
              To: {toLabel}
            </span>
          )}
          {!isTransfer && !isIncome && !cash && fromLabel && (
            <span className="px-1.5 py-0.5 rounded bg-rose-100 text-rose-900 text-[10px] font-bold">
              From: {fromLabel}
            </span>
          )}
          {row.parent_advance_id && (
            <span className="px-1.5 py-0.5 rounded bg-indigo-100 text-indigo-900 text-[10px] font-bold">
              {formatAdvanceShortCode(row.parent_advance_id)}
            </span>
          )}
          {row.flat_no && (
            <span className="px-1.5 py-0.5 rounded bg-indigo-50 text-indigo-700 text-[10px] font-bold">
              {isMarathi ? `फ्लॅट ${fmtNum(row.flat_no)}` : `Flat ${row.flat_no}`}
            </span>
          )}
          {entryYear && (
            <span className="px-1.5 py-0.5 rounded bg-slate-100 text-slate-700 text-[10px] font-bold tabular-nums">
              {isMarathi ? `वर्ष ${fmtNum(entryYear)}` : `Yr ${entryYear}`}
            </span>
          )}
          {paymentYear && (
            <span
              className={`px-1.5 py-0.5 rounded text-[10px] font-bold tabular-nums ${
                isCarryForwardPayYear
                  ? 'bg-amber-100 text-amber-900'
                  : 'bg-slate-50 text-slate-600 border border-slate-200'
              }`}
            >
              {isMarathi ? `पेमेंट ${fmtNum(paymentYear)}` : `Pay ${paymentYear}`}
            </span>
          )}
          {txnRefUpper && (
            <span className="px-1.5 py-0.5 rounded bg-slate-100 text-slate-700 text-[10px] font-bold">
              Ref: {txnRefUpper}
            </span>
          )}
          <span className="text-[10px] text-slate-400 font-semibold">
            {row.date || '-'}
            {invoiceUpper ? ` • ${invoiceUpper}` : ''}
            {creatorDisplay ? ` • ${creatorDisplay}` : ''}
          </span>
        </div>

        {(row.description || row.note) && (
          <div className="text-[11px] text-slate-600 flex flex-col md:flex-row md:items-center gap-0.5 md:gap-3">
            {row.description && (
              <span className="text-slate-700 md:truncate">{toProperCase(row.description)}</span>
            )}
            {row.note && (
              <span className="text-slate-500 md:truncate">
                <strong className="font-bold text-slate-600">
                  {isMarathi ? 'टीप:' : 'Note:'}
                </strong>{' '}
                {toProperCase(row.note)}
              </span>
            )}
          </div>
        )}
      </div>
      {/* [SECTION: ROW DETAILS END] */}

      {/* [SECTION: AMOUNT, STATUS & ACTIONS START] */}
      <div className="flex items-center justify-between md:justify-end gap-2 shrink-0 border-t md:border-t-0 pt-1.5 md:pt-0 border-slate-100">
        <div className="flex items-center gap-1.5 sm:gap-2">
          <span
            className={`text-xs sm:text-sm font-black tabular-nums whitespace-nowrap md:w-[100px] md:text-right ${amountToneClass}`}
          >
            {isTransfer ? '⇄' : isIncome ? '+' : '-'} {fmtAmt(row.amount)}
          </span>

          <span
            className={`px-1.5 py-0.5 rounded text-[10px] font-bold md:w-[64px] md:text-center whitespace-nowrap ${
              cash ? 'bg-amber-50 text-amber-800' : 'bg-indigo-50 text-indigo-700'
            }`}
          >
            {row.mode || '-'}
          </span>

          <span
            className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold md:w-[76px] md:text-center whitespace-nowrap ${
              isRequested
                ? 'bg-amber-100 text-amber-900'
                : isPending
                ? 'bg-rose-100 text-rose-800'
                : 'bg-emerald-100 text-emerald-800'
            }`}
          >
            {row.status || 'Paid'}
          </span>
        </div>

        {isRequested && canApprove && (
          <RequestedApprovalActions
            row={row}
            isMarathi={isMarathi}
            isSuperadmin={isSuperadmin}
            getSystemYear={getSystemYear}
            actorName={actorEmail}
            onSuccess={onReload}
          />
        )}

        <div className="flex items-center gap-1 md:w-[88px] md:justify-end">
          {allowMarkPaid && (
            <button
              type="button"
              onClick={() => onMarkPaid(row)}
              className="p-1 rounded-lg bg-emerald-50 hover:bg-emerald-100 text-emerald-700 cursor-pointer"
              title={isMarathi ? 'Paid करा' : 'Mark Paid'}
            >
              <CheckCircle2 className="w-3.5 h-3.5" />
            </button>
          )}
          {allowEdit && (
            <button
              type="button"
              onClick={() => onEdit(row)}
              className="p-1 rounded-lg bg-slate-100 hover:bg-indigo-50 text-slate-700 hover:text-indigo-700 cursor-pointer"
              title={isMarathi ? 'एडिट' : 'Edit'}
            >
              <Pencil className="w-3.5 h-3.5" />
            </button>
          )}
          {canDeleteRow && (
            <button
              type="button"
              onClick={() => onDelete(row)}
              className="p-1 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-600 cursor-pointer"
              title={isMarathi ? 'डिलीट' : 'Soft Delete'}
            >
              <Trash2 className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>
      {/* [SECTION: AMOUNT, STATUS & ACTIONS END] */}
    </div>
  );
}
