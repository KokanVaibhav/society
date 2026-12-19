// src/components/letters/LetterCardList.jsx
import React, { useState } from 'react';
import {
  ArrowUpRight,
  ArrowDownLeft,
  Eye,
  BellPlus,
  Pencil,
  Trash2,
  Calendar,
  AlertCircle,
  MessageSquareReply,
  Info,
  UserCheck,
  Clock,
  X,
  ExternalLink,
  FileCheck2,
  FileX2,
} from 'lucide-react';
import { formatShortDate } from '../../utils/formatters';

const STATUS_STYLE = {
  DRAFT: 'bg-slate-100 text-slate-700',
  DISPATCHED: 'bg-blue-100 text-blue-800',
  PENDING_REPLY: 'bg-amber-100 text-amber-800',
  REPLIED: 'bg-emerald-100 text-emerald-800',
  CLOSED: 'bg-slate-200 text-slate-700',
};

function isOverdue(followUpDate, status) {
  if (!followUpDate) return false;
  const s = String(status || '').toUpperCase();
  if (s === 'REPLIED' || s === 'CLOSED') return false;
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const due = new Date(followUpDate);
  due.setHours(0, 0, 0, 0);
  return due < today;
}

function getLatestSnippet(item) {
  const remarks = Array.isArray(item?.remarks_history) ? item.remarks_history : [];
  if (remarks.length > 0 && remarks[0]?.text) {
    return `${remarks[0].by ? `${remarks[0].by}: ` : ''}${remarks[0].text}`;
  }
  return item?.description || '';
}

function formatRemarkTime(iso) {
  if (!iso) return '';
  try {
    return new Date(iso).toLocaleString('en-IN', {
      day: '2-digit',
      month: 'short',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return '';
  }
}

export default function LetterCardList({
  letters = [],
  onPreview,
  onEdit,
  onDelete,
  onReminder,
  isMarathi = false,
}) {
  const [infoItem, setInfoItem] = useState(null);

  if (!letters.length) {
    return (
      <div className="bg-white rounded-2xl border border-slate-200 p-6 text-center text-xs text-slate-400">
        {isMarathi ? 'कोणत्याही पत्र नोंदी सापडल्या नाहीत.' : 'No letter records found.'}
      </div>
    );
  }

  return (
    <div className="space-y-2 text-xs">
      {/* Desktop Table View */}
      <div className="hidden md:block bg-white rounded-2xl border border-slate-200 overflow-x-auto">
        <table className="w-full text-left border-collapse">
          <thead className="bg-slate-50 text-slate-600 font-extrabold border-b border-slate-200 text-[11px]">
            <tr>
              <th className="px-3 py-2.5">{isMarathi ? 'प्रकार / संदर्भ' : 'Type / Ref'}</th>
              <th className="px-3 py-2.5">{isMarathi ? 'दिनांक व प्राधिकरण' : 'Date & Party'}</th>
              <th className="px-3 py-2.5">{isMarathi ? 'विषय व शेरा' : 'Subject & Note'}</th>
              <th className="px-3 py-2.5">{isMarathi ? 'Assigned To' : 'Assigned To'}</th>
              <th className="px-3 py-2.5 text-center">{isMarathi ? 'स्थिती / Doc' : 'Status / Doc'}</th>
              <th className="px-3 py-2.5 text-right">{isMarathi ? 'कृती' : 'Action'}</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {letters.map((item) => {
              const isOutward = String(item.direction || 'OUTWARD').toUpperCase() === 'OUTWARD';
              const statusKey = String(item.status || 'DISPATCHED').toUpperCase();
              const statusClass = STATUS_STYLE[statusKey] || 'bg-slate-100 text-slate-700';
              const overdue = isOverdue(item.follow_up_date, statusKey);
              const snippet = getLatestSnippet(item);
              const remarksCount = Array.isArray(item.remarks_history) ? item.remarks_history.length : 0;
              const hasExtraInfo = Boolean(item.description || remarksCount > 0 || item.assigned_to_name);
              const hasDoc = Boolean(item.doc_url);

              return (
                <tr key={item.id} className="hover:bg-slate-50/70 align-top">
                  <td className="px-3 py-2.5 whitespace-nowrap">
                    <div className="flex items-center gap-2">
                      <span
                        className={`w-6 h-6 rounded-lg flex items-center justify-center shrink-0 ${
                          isOutward ? 'bg-blue-50 text-blue-700' : 'bg-cyan-50 text-cyan-700'
                        }`}
                        title={isOutward ? 'Outward (जावक)' : 'Inward (आवक)'}
                      >
                        {isOutward ? (
                          <ArrowUpRight className="w-3.5 h-3.5" />
                        ) : (
                          <ArrowDownLeft className="w-3.5 h-3.5" />
                        )}
                      </span>
                      <div>
                        <div className="font-extrabold text-slate-900">
                          {item.ref_no || (isMarathi ? 'संदर्भ नाही' : 'No Ref')}
                        </div>
                        <div className="text-[10px] font-bold text-slate-500">
                          {item.category || 'REQUEST'}
                        </div>
                      </div>
                    </div>
                  </td>

                  <td className="px-3 py-2.5">
                    <div className="font-bold text-slate-800">{item.party_name || '-'}</div>
                    <div className="text-[10px] text-slate-500 flex items-center gap-1 mt-0.5">
                      <Calendar className="w-3 h-3" />
                      <span>{item.letter_date ? formatShortDate(item.letter_date) : '-'}</span>
                    </div>
                  </td>

                  <td className="px-3 py-2.5 max-w-md">
                    <div className="flex items-center gap-1.5">
                      <span className="font-bold text-slate-900 line-clamp-1">
                        {item.subject || '-'}
                      </span>
                      {hasExtraInfo && (
                        <button
                          type="button"
                          onClick={() => setInfoItem(item)}
                          className="p-0.5 rounded-full text-indigo-600 hover:bg-indigo-50 shrink-0 cursor-pointer"
                          title={isMarathi ? 'तपशील व रिमार्क्स पहा' : 'View details & remarks'}
                        >
                          <Info className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-[10px] text-slate-500 mt-0.5">
                      {item.reminder_ref_no ? (
                        <span className="font-semibold text-indigo-700">
                          Rem: {item.reminder_ref_no}
                        </span>
                      ) : null}
                      {item.reply_ref_no ? (
                        <span className="inline-flex items-center gap-0.5 font-semibold text-emerald-700">
                          <MessageSquareReply className="w-3 h-3" />
                          Reply: {item.reply_ref_no}
                        </span>
                      ) : null}
                      {item.follow_up_date && statusKey !== 'REPLIED' && statusKey !== 'CLOSED' ? (
                        <span
                          className={`inline-flex items-center gap-0.5 font-bold ${
                            overdue ? 'text-rose-700' : 'text-amber-700'
                          }`}
                        >
                          <AlertCircle className="w-3 h-3" />
                          {overdue ? 'Overdue' : 'Due'} {formatShortDate(item.follow_up_date)}
                        </span>
                      ) : null}
                    </div>

                    {snippet ? (
                      <div className="text-[10px] text-slate-500 line-clamp-1 mt-0.5">
                        {snippet}
                        {remarksCount > 1 ? ` (+${remarksCount - 1})` : ''}
                      </div>
                    ) : null}
                  </td>

                  <td className="px-3 py-2.5 whitespace-nowrap">
                    {item.assigned_to_name ? (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-indigo-50 text-indigo-700 text-[10px] font-bold">
                        <UserCheck className="w-3 h-3 shrink-0" />
                        <span className="truncate max-w-[130px]">{item.assigned_to_name}</span>
                      </span>
                    ) : (
                      <span className="text-[10px] text-slate-400">-</span>
                    )}
                  </td>

                  <td className="px-3 py-2.5 text-center whitespace-nowrap">
                    <div className="flex flex-col items-center gap-1">
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold ${statusClass}`}
                      >
                        {statusKey.replace('_', ' ')}
                      </span>
                      {hasDoc ? (
                        <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-emerald-50 text-emerald-700 text-[9px] font-extrabold">
                          <FileCheck2 className="w-3 h-3" />
                          <span>Doc ✓</span>
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-slate-100 text-slate-500 text-[9px] font-bold">
                          <FileX2 className="w-3 h-3" />
                          <span>{isMarathi ? 'Doc नाही' : 'No Doc'}</span>
                        </span>
                      )}
                    </div>
                  </td>

                  <td className="px-3 py-2.5 text-right whitespace-nowrap">
                    <div className="inline-flex items-center gap-1">
                      {hasDoc ? (
                        <button
                          type="button"
                          onClick={() => onPreview?.(item.doc_url, item.subject || item.ref_no)}
                          className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-indigo-50 hover:bg-indigo-100 text-indigo-800 text-[10px] font-bold cursor-pointer"
                          title={isMarathi ? 'पत्र पहा' : 'View Doc'}
                        >
                          <Eye className="w-3.5 h-3.5" />
                          <span>View</span>
                        </button>
                      ) : null}
                      {item.reply_doc_url ? (
                        <button
                          type="button"
                          onClick={() =>
                            onPreview?.(item.reply_doc_url, `Reply: ${item.reply_ref_no || ''}`)
                          }
                          className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-emerald-50 hover:bg-emerald-100 text-emerald-800 text-[10px] font-bold cursor-pointer"
                          title={isMarathi ? 'उत्तर पहा' : 'View Reply Doc'}
                        >
                          <Eye className="w-3.5 h-3.5" />
                          <span>Reply</span>
                        </button>
                      ) : null}
                      {isOutward && statusKey !== 'REPLIED' && statusKey !== 'CLOSED' ? (
                        <button
                          type="button"
                          onClick={() => onReminder?.(item)}
                          className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-amber-50 hover:bg-amber-100 text-amber-800 text-[10px] font-extrabold cursor-pointer"
                          title={isMarathi ? 'रिमाइंडर जोडा' : 'Create Reminder'}
                        >
                          <BellPlus className="w-3 h-3" />
                          <span>{isMarathi ? 'रिमाइंडर' : 'Remind'}</span>
                        </button>
                      ) : null}
                      <button
                        type="button"
                        onClick={() => onEdit?.(item)}
                        className="inline-flex items-center gap-1 px-2 py-1 rounded-lg border border-slate-200 text-slate-700 hover:bg-slate-50 font-bold cursor-pointer"
                      >
                        <Pencil className="w-3 h-3" />
                        <span>Edit</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => onDelete?.(item)}
                        className="p-1.5 rounded-lg border border-rose-200 text-rose-600 hover:bg-rose-50 cursor-pointer"
                        title={isMarathi ? 'हटवा' : 'Delete'}
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {/* Mobile Compact Card View */}
      <div className="md:hidden space-y-2">
        {letters.map((item) => {
          const isOutward = String(item.direction || 'OUTWARD').toUpperCase() === 'OUTWARD';
          const statusKey = String(item.status || 'DISPATCHED').toUpperCase();
          const statusClass = STATUS_STYLE[statusKey] || 'bg-slate-100 text-slate-700';
          const overdue = isOverdue(item.follow_up_date, statusKey);
          const snippet = getLatestSnippet(item);
          const remarksCount = Array.isArray(item.remarks_history) ? item.remarks_history.length : 0;
          const hasExtraInfo = Boolean(item.description || remarksCount > 0 || item.assigned_to_name);
          const hasDoc = Boolean(item.doc_url);

          return (
            <div
              key={item.id}
              className="bg-white rounded-2xl border border-slate-200 p-3 flex flex-col gap-2"
            >
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <div
                    className={`w-7 h-7 rounded-lg flex items-center justify-center shrink-0 ${
                      isOutward ? 'bg-blue-50 text-blue-700' : 'bg-cyan-50 text-cyan-700'
                    }`}
                  >
                    {isOutward ? (
                      <ArrowUpRight className="w-4 h-4" />
                    ) : (
                      <ArrowDownLeft className="w-4 h-4" />
                    )}
                  </div>
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <span className="font-black text-slate-900 text-xs truncate">
                        {item.ref_no || (isMarathi ? 'संदर्भ नाही' : 'No Ref')}
                      </span>
                      <span className="px-1.5 py-0.5 rounded bg-slate-100 text-slate-700 text-[10px] font-bold">
                        {item.category || 'REQUEST'}
                      </span>
                    </div>
                    <div className="flex items-center gap-2 text-[10px] text-slate-500 mt-0.5">
                      <span className="inline-flex items-center gap-0.5">
                        <Calendar className="w-3 h-3" />
                        {item.letter_date ? formatShortDate(item.letter_date) : '-'}
                      </span>
                      <span className="truncate font-semibold text-slate-700">
                        {item.party_name || '-'}
                      </span>
                    </div>
                  </div>
                </div>

                <div className="flex flex-col items-end gap-1 shrink-0">
                  <span
                    className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold ${statusClass}`}
                  >
                    {statusKey.replace('_', ' ')}
                  </span>
                  {hasDoc ? (
                    <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-emerald-50 text-emerald-700 text-[9px] font-extrabold">
                      <FileCheck2 className="w-3 h-3" />
                      <span>Doc ✓</span>
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-slate-100 text-slate-500 text-[9px] font-bold">
                      <FileX2 className="w-3 h-3" />
                      <span>{isMarathi ? 'Doc नाही' : 'No Doc'}</span>
                    </span>
                  )}
                </div>
              </div>

              <div className="flex items-start justify-between gap-1.5">
                <div className="text-xs font-bold text-slate-900 line-clamp-2">
                  {item.subject || '-'}
                </div>
                {hasExtraInfo && (
                  <button
                    type="button"
                    onClick={() => setInfoItem(item)}
                    className="p-1 rounded-lg text-indigo-600 bg-indigo-50 shrink-0 cursor-pointer"
                    title={isMarathi ? 'तपशील व रिमार्क्स' : 'Details & Remarks'}
                  >
                    <Info className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>

              {(item.assigned_to_name || snippet || item.follow_up_date) && (
                <div className="space-y-0.5 text-[10px] text-slate-600">
                  <div className="flex flex-wrap items-center gap-x-2.5 gap-y-0.5">
                    {item.assigned_to_name ? (
                      <span className="inline-flex items-center gap-0.5 font-bold text-indigo-700">
                        <UserCheck className="w-3 h-3" />
                        {item.assigned_to_name}
                      </span>
                    ) : null}
                    {item.follow_up_date && statusKey !== 'REPLIED' && statusKey !== 'CLOSED' ? (
                      <span className={`font-bold ${overdue ? 'text-rose-700' : 'text-amber-700'}`}>
                        {overdue ? 'Overdue: ' : 'Due: '}
                        {formatShortDate(item.follow_up_date)}
                      </span>
                    ) : null}
                  </div>
                  {snippet ? (
                    <div className="line-clamp-1 text-slate-500">
                      {snippet}
                      {remarksCount > 1 ? ` (+${remarksCount - 1})` : ''}
                    </div>
                  ) : null}
                </div>
              )}

              <div className="flex items-center justify-between gap-2 pt-1.5 border-t border-slate-100">
                <div className="flex items-center gap-1.5">
                  {hasDoc ? (
                    <button
                      type="button"
                      onClick={() => onPreview?.(item.doc_url, item.subject || item.ref_no)}
                      className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-indigo-50 text-indigo-800 text-[10px] font-bold"
                    >
                      <Eye className="w-3 h-3" />
                      <span>View</span>
                    </button>
                  ) : null}
                  {item.reply_doc_url ? (
                    <button
                      type="button"
                      onClick={() =>
                        onPreview?.(item.reply_doc_url, `Reply: ${item.reply_ref_no || ''}`)
                      }
                      className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-emerald-50 text-emerald-800 text-[10px] font-bold"
                    >
                      <Eye className="w-3 h-3" />
                      <span>Reply</span>
                    </button>
                  ) : null}
                </div>

                <div className="flex items-center gap-1">
                  {isOutward && statusKey !== 'REPLIED' && statusKey !== 'CLOSED' ? (
                    <button
                      type="button"
                      onClick={() => onReminder?.(item)}
                      className="p-1.5 rounded-lg bg-amber-50 text-amber-800"
                      title="Remind"
                    >
                      <BellPlus className="w-3.5 h-3.5" />
                    </button>
                  ) : null}
                  <button
                    type="button"
                    onClick={() => onEdit?.(item)}
                    className="p-1.5 rounded-lg border border-slate-200 text-slate-700"
                    title="Edit"
                  >
                    <Pencil className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => onDelete?.(item)}
                    className="p-1.5 rounded-lg border border-rose-200 text-rose-600"
                    title="Delete"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {/* Info Modal (Full Description + Remarks Timeline) */}
      {infoItem && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 flex items-center justify-center p-3">
          <div className="bg-white rounded-2xl border border-slate-200 w-full max-w-lg max-h-[82vh] flex flex-col overflow-hidden shadow-xl">
            <div className="px-4 py-2.5 border-b border-slate-100 flex items-center justify-between gap-2">
              <div className="font-extrabold text-sm text-slate-900 truncate">
                {infoItem.subject || infoItem.ref_no || (isMarathi ? 'तपशील' : 'Details')}
              </div>
              <button
                type="button"
                onClick={() => setInfoItem(null)}
                className="p-1 rounded-lg text-slate-500 hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-4 overflow-y-auto space-y-3 text-xs">
              <div className="flex flex-wrap items-center gap-2 text-[11px] text-slate-600">
                {infoItem.party_name && (
                  <span className="font-bold text-slate-800">{infoItem.party_name}</span>
                )}
                {infoItem.assigned_to_name && (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-indigo-50 text-indigo-800 font-bold">
                    <UserCheck className="w-3 h-3" />
                    {infoItem.assigned_to_name}
                  </span>
                )}
              </div>

              {infoItem.description && (
                <div className="rounded-xl bg-slate-50 border border-slate-200 p-3 space-y-1">
                  <div className="text-[10px] font-extrabold text-slate-500 uppercase">
                    {isMarathi ? 'तपशील / सूचना' : 'Description / Instructions'}
                  </div>
                  <p className="text-slate-800 whitespace-pre-wrap leading-relaxed">
                    {infoItem.description}
                  </p>
                </div>
              )}

              <div className="space-y-1.5">
                <div className="text-[10px] font-extrabold text-slate-500 uppercase flex items-center gap-1">
                  <Clock className="w-3 h-3" />
                  <span>{isMarathi ? 'रिमार्क्स हिस्ट्री' : 'Remarks History'}</span>
                </div>
                {Array.isArray(infoItem.remarks_history) && infoItem.remarks_history.length > 0 ? (
                  <div className="space-y-1.5">
                    {infoItem.remarks_history.map((rem) => (
                      <div
                        key={rem.id || rem.at}
                        className="rounded-xl border border-slate-200 bg-white px-3 py-2"
                      >
                        <div className="flex items-center justify-between gap-2 text-[10px] text-slate-500">
                          <span className="font-bold text-slate-700">{rem.by || 'User'}</span>
                          <span>
                            {rem.status ? `${rem.status} • ` : ''}
                            {formatRemarkTime(rem.at)}
                          </span>
                        </div>
                        <div className="text-slate-900 mt-0.5 whitespace-pre-wrap">{rem.text}</div>
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="text-[11px] text-slate-400">
                    {isMarathi ? 'कोणतेही रिमार्क्स नाहीत.' : 'No remarks recorded yet.'}
                  </div>
                )}
              </div>

              {(infoItem.doc_url || infoItem.reply_doc_url) && (
                <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-slate-100">
                  {infoItem.doc_url && (
                    <button
                      type="button"
                      onClick={() => {
                        const url = infoItem.doc_url;
                        const title = infoItem.subject || infoItem.ref_no;
                        setInfoItem(null);
                        onPreview?.(url, title);
                      }}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-indigo-600 text-white font-bold cursor-pointer"
                    >
                      <ExternalLink className="w-3.5 h-3.5" />
                      <span>{isMarathi ? 'पत्र पहा' : 'View Letter'}</span>
                    </button>
                  )}
                  {infoItem.reply_doc_url && (
                    <button
                      type="button"
                      onClick={() => {
                        const url = infoItem.reply_doc_url;
                        const title = `Reply: ${infoItem.reply_ref_no || ''}`;
                        setInfoItem(null);
                        onPreview?.(url, title);
                      }}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-emerald-600 text-white font-bold cursor-pointer"
                    >
                      <ExternalLink className="w-3.5 h-3.5" />
                      <span>{isMarathi ? 'उत्तर पहा' : 'View Reply'}</span>
                    </button>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
