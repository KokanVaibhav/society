// src/components/notices/BatchEmailModal.jsx
import React, { useEffect, useMemo, useState } from 'react';
import { CheckCircle2, Mail, Send, Users, X } from 'lucide-react';
import {
  buildEmailBatches,
  formatNoticeDate,
  getAudienceLabel,
  getNoticeTypeMeta,
  openGmailComposeForBatch,
} from '../../utils/noticeHelpers';

export default function BatchEmailModal({
  open,
  onClose,
  notice,
  recipients = [],
  supabase,
  actorName = 'Admin',
  isMarathi = false,
  onSentUpdate,
}) {
  const [groupMode, setGroupMode] = useState('FLOOR'); // 'FLOOR' | 'BATCH'
  const [sentBatchLabels, setSentBatchLabels] = useState(new Set());
  const [busyLabel, setBusyLabel] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

  useEffect(() => {
    if (!open || !notice?.id) return;
    setErrorMsg('');

    let active = true;
    (async () => {
      const { data } = await supabase
        .from('notice_email_batches')
        .select('batch_label')
        .eq('notice_id', notice.id);

      if (active && Array.isArray(data)) {
        setSentBatchLabels(new Set(data.map((d) => d.batch_label)));
      }
    })();

    return () => {
      active = false;
    };
  }, [open, notice?.id, supabase]);

  const batches = useMemo(() => {
    return buildEmailBatches(recipients, groupMode, 24);
  }, [recipients, groupMode]);

  if (!open || !notice) return null;

  const typeMeta = getNoticeTypeMeta(notice.notice_type, isMarathi);

  const handleOpenAndLogBatch = async (batch) => {
    setErrorMsg('');
    setBusyLabel(batch.batchLabel);

    try {
      openGmailComposeForBatch({
        bccEmails: batch.emails,
        notice,
      });

      const { error } = await supabase.from('notice_email_batches').upsert(
        {
          notice_id: notice.id,
          batch_label: batch.batchLabel,
          recipients_count: batch.emails.length,
          sent_by: actorName,
          sent_at: new Date().toISOString(),
        },
        { onConflict: 'notice_id,batch_label' }
      );

      if (error) throw error;

      const updatedSet = new Set(sentBatchLabels);
      updatedSet.add(batch.batchLabel);
      setSentBatchLabels(updatedSet);

      const totalSentEmails = batches.reduce(
        (sum, b) => (updatedSet.has(b.batchLabel) ? sum + b.emails.length : sum),
        0
      );

      await supabase
        .from('notices')
        .update({
          email_sent_count: totalSentEmails,
          last_email_sent_at: new Date().toISOString(),
        })
        .eq('id', notice.id);

      onSentUpdate?.();
    } catch (err) {
      setErrorMsg(
        err?.message || (isMarathi ? 'बॅच लॉग करताना अडचण आली.' : 'Failed to log batch.')
      );
    } finally {
      setBusyLabel('');
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-[1px] flex items-center justify-center p-3 sm:p-4 overflow-y-auto">
      <div className="w-full max-w-2xl bg-white rounded-3xl border border-slate-200 shadow-xl overflow-hidden my-auto">
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-100">
          <div>
            <h2 className="text-base sm:text-lg font-extrabold text-slate-900 flex items-center gap-2">
              <Mail className="w-4 h-4 text-indigo-600" />
              <span>{isMarathi ? 'Gmail बॅच ईमेल पाठवा' : 'Gmail Batch Email'}</span>
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              {typeMeta.label} • {getAudienceLabel(notice.audience, isMarathi)}
              {notice.due_date ? ` • Due: ${formatNoticeDate(notice.due_date)}` : ''}
            </p>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-xl text-slate-500 hover:bg-slate-100 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-5 space-y-4 max-h-[82vh] overflow-y-auto">
          <div className="rounded-2xl bg-amber-50 border border-amber-200 px-3.5 py-2.5 text-xs text-amber-900">
            {isMarathi
              ? 'स्पॅम व मर्यादा टाळण्यासाठी एकाच वेळी सर्व ईमेल न पाठवता २४ ईमेलच्या बॅचमध्ये Gmail BCC उघडले जाईल.'
              : 'Opens Gmail Compose with BCC in safe batches (max 24 per batch) to protect sender reputation.'}
          </div>

          {errorMsg && (
            <div className="p-3 rounded-2xl bg-rose-50 border border-rose-200 text-xs font-bold text-rose-700">
              {errorMsg}
            </div>
          )}

          {/* Grouping Mode Switch */}
          <div className="flex items-center justify-between flex-wrap gap-2">
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setGroupMode('FLOOR')}
                className={`px-3.5 py-1.5 rounded-xl text-xs font-extrabold border cursor-pointer ${
                  groupMode === 'FLOOR'
                    ? 'bg-indigo-600 text-white border-indigo-600'
                    : 'bg-white text-slate-700 border-slate-200'
                }`}
              >
                {isMarathi ? 'मजल्यानुसार (Floor-wise)' : 'Floor-wise'}
              </button>
              <button
                type="button"
                onClick={() => setGroupMode('BATCH')}
                className={`px-3.5 py-1.5 rounded-xl text-xs font-extrabold border cursor-pointer ${
                  groupMode === 'BATCH'
                    ? 'bg-indigo-600 text-white border-indigo-600'
                    : 'bg-white text-slate-700 border-slate-200'
                }`}
              >
                {isMarathi ? '२४ च्या बॅचमध्ये' : 'Chunks (Max 24)'}
              </button>
            </div>

            <div className="text-xs font-bold text-slate-600 flex items-center gap-1">
              <Users className="w-3.5 h-3.5 text-slate-400" />
              <span>
                {isMarathi
                  ? `एकूण ईमेल: ${recipients.length} • बॅच: ${batches.length}`
                  : `Total Emails: ${recipients.length} • Batches: ${batches.length}`}
              </span>
            </div>
          </div>

          {/* Batches List */}
          {batches.length === 0 ? (
            <div className="rounded-2xl border border-slate-200 p-6 text-center text-xs text-slate-500">
              {isMarathi
                ? 'निवडलेल्या गटासाठी कोणतेही ईमेल पत्ते उपलब्ध नाहीत.'
                : 'No recipient emails found for this audience.'}
            </div>
          ) : (
            <div className="space-y-2.5">
              {batches.map((batch) => {
                const alreadySent = sentBatchLabels.has(batch.batchLabel);
                const isBusy = busyLabel === batch.batchLabel;

                return (
                  <div
                    key={batch.batchLabel}
                    className="rounded-2xl border border-slate-200 bg-slate-50/60 px-4 py-3 flex items-center justify-between gap-3"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="text-xs sm:text-sm font-extrabold text-slate-900">
                          {batch.batchLabel}
                        </span>
                        <span className="px-2 py-0.5 rounded-full bg-indigo-100 text-indigo-800 text-[10px] font-extrabold">
                          {batch.emails.length} {isMarathi ? 'ईमेल' : 'emails'}
                        </span>
                        {alreadySent && (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 text-[10px] font-extrabold">
                            <CheckCircle2 className="w-3 h-3" />
                            <span>{isMarathi ? 'पाठवले' : 'Opened'}</span>
                          </span>
                        )}
                      </div>
                      <div className="text-[11px] text-slate-500 truncate mt-0.5">
                        {batch.emails.join(', ')}
                      </div>
                    </div>

                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => handleOpenAndLogBatch(batch)}
                      className="px-3.5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-extrabold inline-flex items-center gap-1.5 shrink-0 cursor-pointer disabled:opacity-60"
                    >
                      <Send className="w-3.5 h-3.5" />
                      <span>{isMarathi ? 'Gmail उघडा' : 'Open Gmail'}</span>
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
