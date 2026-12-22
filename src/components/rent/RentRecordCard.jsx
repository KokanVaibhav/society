// src/components/rent/RentRecordCard.jsx
import React from 'react';
import {
  AlertCircle,
  CalendarClock,
  CheckCircle2,
  Clock,
  Eye,
  FileText,
  MessageCircle,
  Pencil,
  ShieldCheck,
  UserCheck,
} from 'lucide-react';
import { formatShortDate } from '../../utils/formatters';

export default function RentRecordCard({
  rec,
  isMarathi,
  fmtAmt,
  fmtNum,
  markingPaidId,
  onMarkPaid,
  onRemind,
  onEdit,
  onPreviewDoc,
}) {
  const hasAgreement =
    rec.agreement_submit === true ||
    rec.agreement_submit === 'Yes' ||
    Boolean(rec.agreement_file_link);
  const hasPolice =
    rec.police_verification === true || rec.police_verification === 'Yes';

  return (
    <div className="p-3 sm:px-4 sm:py-2.5 flex flex-col lg:flex-row lg:items-center justify-between gap-2.5">
      <div className="space-y-1 min-w-0">
        <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
          <span className="text-sm font-black text-slate-900">
            {isMarathi ? 'खोली' : 'Flat'} {fmtNum(rec.flat_no)}
          </span>

          <span className="px-2 py-0.5 rounded-md bg-slate-100 text-slate-700 font-bold text-[10px]">
            {fmtNum(rec.financial_year)}
          </span>

          <span
            className={`px-2 py-0.5 rounded-full font-extrabold text-[10px] ${
              rec.isCurrentlyActive
                ? 'bg-emerald-50 text-emerald-700'
                : 'bg-slate-100 text-slate-600'
            }`}
          >
            {rec.status || 'Active'}
          </span>

          {rec.ref_id && (
            <span className="px-1.5 py-0.5 rounded bg-indigo-50 text-indigo-700 font-mono text-[10px] font-bold">
              Ref: {rec.ref_id}
            </span>
          )}

          {rec.isExpiringSoon && !rec.isExpired && (
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-orange-100 text-orange-800 font-extrabold text-[10px]">
              <Clock className="w-3 h-3" />
              {rec.daysLeft === 0
                ? isMarathi
                  ? 'आज संपत आहे'
                  : 'Expires today'
                : isMarathi
                ? `${fmtNum(rec.daysLeft)} दिवस बाकी`
                : `${rec.daysLeft}d left`}
            </span>
          )}

          {rec.isExpired && (
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-rose-100 text-rose-800 font-extrabold text-[10px]">
              <AlertCircle className="w-3 h-3" />
              {isMarathi ? 'मुदत संपली' : 'Expired'}
            </span>
          )}
        </div>

        <div className="text-slate-700 font-semibold flex flex-wrap items-center gap-x-3 gap-y-0.5">
          <span>
            {isMarathi ? 'मालक:' : 'Owner:'}{' '}
            <strong className="text-slate-900">{rec.owner_name || '-'}</strong>
          </span>
          <span>
            {isMarathi ? 'भाडेकरू:' : 'Tenant:'}{' '}
            <strong className="text-indigo-900">
              {rec.rent_person_name || (isMarathi ? 'अपूर्ण' : 'Pending')}
            </strong>
            {rec.rent_person_mobile ? ` (${rec.rent_person_mobile})` : ''}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 sm:gap-3 text-[11px] text-slate-500">
          <span className="inline-flex items-center gap-1 font-semibold text-slate-700">
            <CalendarClock className="w-3.5 h-3.5 text-indigo-600" />
            {formatShortDate(rec.start_date, {
              marathi: isMarathi,
              marathiDigits: isMarathi,
            })}{' '}
            →{' '}
            {formatShortDate(rec.end_date, {
              marathi: isMarathi,
              marathiDigits: isMarathi,
            })}
          </span>

          <span
            className={`inline-flex items-center gap-1 font-bold ${
              hasAgreement ? 'text-emerald-700' : 'text-rose-600'
            }`}
          >
            <FileText className="w-3 h-3" />
            Agreement {hasAgreement ? '✓' : '✕'}
          </span>

          <span
            className={`inline-flex items-center gap-1 font-bold ${
              hasPolice ? 'text-emerald-700' : 'text-rose-600'
            }`}
          >
            <ShieldCheck className="w-3 h-3" />
            Police {hasPolice ? '✓' : '✕'}
          </span>

          {rec.owner_confirmation === 'Submitted' && (
            <span className="inline-flex items-center gap-1 text-emerald-700 font-bold">
              <UserCheck className="w-3 h-3" />
              {isMarathi ? 'मालकाने भरले' : 'Owner Submitted'}
            </span>
          )}

          {rec.agreement_file_link && rec.agreement_file_link.startsWith('http') && (
            <button
              type="button"
              onClick={() => onPreviewDoc(rec)}
              className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-indigo-50 hover:bg-indigo-100 text-indigo-700 font-extrabold cursor-pointer transition"
            >
              <Eye className="w-3 h-3" />
              <span>{isMarathi ? 'करार प्रत' : 'Doc'}</span>
            </button>
          )}
        </div>

        {(rec.admin_remarks || rec.owner_remarks) && (
          <div className="text-[11px] text-slate-500">
            {rec.admin_remarks && <span>• {rec.admin_remarks} </span>}
            {rec.owner_remarks && (
              <span className="text-amber-800">• {rec.owner_remarks}</span>
            )}
          </div>
        )}
      </div>

      {/* Right: NOC Status, Pay Action, Reminder & Edit */}
      <div className="flex flex-wrap items-center gap-1.5 sm:gap-2 shrink-0">
        <div className="text-right mr-1">
          <div className="text-xs font-black text-slate-900 tabular-nums">
            NOC: {fmtAmt(rec.noc_amount || 2000)}
          </div>
          <span
            className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-extrabold ${
              rec.isPaid
                ? 'bg-emerald-50 text-emerald-700'
                : 'bg-amber-50 text-amber-800'
            }`}
          >
            <CheckCircle2 className="w-3 h-3" />
            {rec.isPaid
              ? isMarathi
                ? 'जमा (Paid)'
                : 'Paid'
              : isMarathi
              ? 'थकीत (Pending)'
              : 'Pending'}
          </span>
        </div>

        {!rec.isPaid && (
          <button
            type="button"
            disabled={markingPaidId === rec.id}
            onClick={() => onMarkPaid(rec)}
            className="px-2.5 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white font-extrabold cursor-pointer"
          >
            {markingPaidId === rec.id
              ? '...'
              : isMarathi
              ? 'NOC जमा करा'
              : 'Mark Paid'}
          </button>
        )}

        <button
          type="button"
          onClick={() => onRemind(rec)}
          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-emerald-50 hover:bg-emerald-100 text-emerald-800 font-bold cursor-pointer"
          title={isMarathi ? 'WhatsApp रिमाइंडर' : 'Send WhatsApp Reminder'}
        >
          <MessageCircle className="w-3.5 h-3.5" />
          <span>{isMarathi ? 'रिमाइंडर' : 'Remind'}</span>
        </button>

        <button
          type="button"
          onClick={() => onEdit(rec)}
          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-slate-100 hover:bg-indigo-50 text-slate-700 hover:text-indigo-700 font-bold cursor-pointer"
        >
          <Pencil className="w-3.5 h-3.5" />
          <span>{isMarathi ? 'एडिट' : 'Edit'}</span>
        </button>
      </div>
    </div>
  );
}
