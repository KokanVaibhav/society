// src/components/letters/LetterFormModal.jsx
import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  X,
  FileUp,
  CheckCircle2,
  Loader2,
  ArrowRight,
  Save,
  MessageSquarePlus,
  UserCheck,
  Clock,
  Search,
  ExternalLink,
  Copy,
} from 'lucide-react';
import { showSuccess, showWarning } from '../../utils/alert';
import { buildAgreementPdfFromInputs, MAX_AGREEMENT_BYTES } from '../../utils/agreementPdfHelper';

const CATEGORIES = ['REQUEST', 'COMPLAINT', 'RTI', 'NOTICE', 'REMINDER', 'GENERAL'];
const STATUSES = ['DRAFT', 'DISPATCHED', 'PENDING_REPLY', 'REPLIED', 'CLOSED'];
const DRAFT_STORAGE_KEY = 'kv_letter_draft_v1';

function formatRemarkTime(iso) {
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

function buildReadablePdfName({ direction, refNo, partyName, subject, isReminder }) {
  const cleanPart = (val, fallback) =>
    String(val || fallback)
      .trim()
      .replace(/\s+/g, '-')
      .replace(/[^a-zA-Z0-9_-]/g, '')
      .slice(0, 28) || fallback;

  const prefix = isReminder ? 'REMINDER' : cleanPart(direction, 'LETTER');
  const ref = cleanPart(refNo, 'NoRef');
  const party = cleanPart(partyName, 'Authority');
  const subj = cleanPart(subject, 'Doc');
  return `${prefix}_${ref}_${party}_${subj}.pdf`;
}

async function tryExtractTextPdfHints(file) {
  if (!file || file.type !== 'application/pdf') return null;
  try {
    const buf = await file.arrayBuffer();
    const raw = new TextDecoder('latin1').decode(buf);
    const chunks = [];
    const parenMatches = raw.match(/\(([^()\\]{2,140})\)/g) || [];
    for (const m of parenMatches) {
      const txt = m.slice(1, -1).replace(/\\[nrt()\\]/g, ' ').trim();
      if (/[A-Za-z\u0900-\u097F]/.test(txt)) chunks.push(txt);
    }
    const text = chunks.join(' ').replace(/\s+/g, ' ').trim();
    if (text.length < 15) return null;

    const hints = {};
    const refMatch = text.match(
      /(?:जावक\s*(?:क्र\.?|क्रमांक|नं\.?)?|Ref\.?\s*(?:No\.?)?)\s*[:\-]?\s*([A-Za-z0-9/_-]{3,30})/i
    );
    if (refMatch?.[1]) hints.ref_no = refMatch[1].trim();

    const dateMatch = text.match(
      /(?:दिनांक|दि\.?|Date)\s*[:\-]?\s*(\d{1,2}[./-]\d{1,2}[./-]\d{2,4})/i
    );
    if (dateMatch?.[1]) {
      const parts = dateMatch[1].split(/[./-]/);
      if (parts.length === 3) {
        const [d, m, y] = parts;
        const yyyy = y.length === 2 ? `20${y}` : y;
        hints.letter_date = `${yyyy}-${m.padStart(2, '0')}-${d.padStart(2, '0')}`;
      }
    }

    const subjMatch = text.match(/(?:विषय|Subject)\s*[:\-]?\s*([^\n]{4,110})/i);
    if (subjMatch?.[1]) hints.subject = subjMatch[1].trim();

    return Object.keys(hints).length ? hints : null;
  } catch {
    return null;
  }
}

const EMPTY_FORM = {
  id: null,
  direction: 'OUTWARD',
  ref_no: '',
  letter_date: new Date().toISOString().slice(0, 10),
  category: 'REQUEST',
  party_name: '',
  subject: '',
  description: '',
  status: 'DRAFT',
  doc_url: '',
  assigned_to_user_id: '',
  assigned_to_name: '',
  remarks_history: [],
  parent_letter_id: null,
  reminder_ref_no: '',
  follow_up_date: '',
  reply_ref_no: '',
  reply_date: '',
  reply_details: '',
  reply_doc_url: '',
  search_tags: '',
};

export default function LetterFormModal({
  open,
  initialData = null,
  reminderSource = null,
  users = [],
  actorName = 'Admin',
  onClose,
  onSave,
  onUploadFile,
  isMarathi = false,
}) {
  const [section, setSection] = useState('BASIC'); // 'BASIC' | 'DETAILS'
  const [form, setForm] = useState(EMPTY_FORM);
  const [userSearch, setUserSearch] = useState('');
  const [newRemark, setNewRemark] = useState('');
  const [pendingFiles, setPendingFiles] = useState({ doc_url: null, reply_doc_url: null });
  const [preparingField, setPreparingField] = useState('');
  const [uploadHint, setUploadHint] = useState('');
  const [saving, setSaving] = useState(false);

  const wasOpenRef = useRef(false);
  const recordKeyRef = useRef('');

  const isReminderFlow = Boolean(reminderSource || form.category === 'REMINDER');
  const isNewEntry = !initialData?.id && !reminderSource;

  useEffect(() => {
    if (!open) {
      wasOpenRef.current = false;
      recordKeyRef.current = '';
      return;
    }

    const incomingKey = reminderSource
      ? `rem:${reminderSource.id}`
      : initialData?.id
      ? `edit:${initialData.id}`
      : 'new';

    if (wasOpenRef.current && recordKeyRef.current === incomingKey) {
      return;
    }
    wasOpenRef.current = true;
    recordKeyRef.current = incomingKey;

    setSection('BASIC');
    setUserSearch('');
    setNewRemark('');
    setPendingFiles({ doc_url: null, reply_doc_url: null });
    setUploadHint('');

    if (reminderSource) {
      setForm({
        ...EMPTY_FORM,
        direction: 'OUTWARD',
        category: 'REMINDER',
        party_name: reminderSource.party_name || '',
        subject: `Reminder: ${reminderSource.subject || ''}`,
        parent_letter_id: reminderSource.id || null,
        reminder_ref_no: reminderSource.ref_no || '',
        status: 'DRAFT',
      });
      return;
    }

    if (initialData) {
      setForm({
        ...EMPTY_FORM,
        ...initialData,
        ref_no: initialData.ref_no || '',
        party_name: initialData.party_name || '',
        subject: initialData.subject || '',
        description: initialData.description || '',
        doc_url: initialData.doc_url || '',
        reminder_ref_no: initialData.reminder_ref_no || '',
        reply_ref_no: initialData.reply_ref_no || '',
        reply_details: initialData.reply_details || '',
        reply_doc_url: initialData.reply_doc_url || '',
        search_tags: initialData.search_tags || '',
        assigned_to_user_id: initialData.assigned_to_user_id || '',
        assigned_to_name: initialData.assigned_to_name || '',
        remarks_history: Array.isArray(initialData.remarks_history)
          ? initialData.remarks_history
          : [],
        letter_date: initialData.letter_date || new Date().toISOString().slice(0, 10),
        follow_up_date: initialData.follow_up_date || '',
        reply_date: initialData.reply_date || '',
      });
      return;
    }

    try {
      const savedDraft = localStorage.getItem(DRAFT_STORAGE_KEY);
      if (savedDraft) {
        const parsed = JSON.parse(savedDraft);
        if (parsed && typeof parsed === 'object') {
          setForm({ ...EMPTY_FORM, ...parsed, id: null });
          return;
        }
      }
    } catch {
      // ignore storage errors
    }

    setForm({
      ...EMPTY_FORM,
      letter_date: new Date().toISOString().slice(0, 10),
    });
  }, [open, initialData, reminderSource]);

  // Auto-save draft across tab/browser switches & blur
  useEffect(() => {
    if (!open || !isNewEntry) return;

    const flushDraft = () => {
      try {
        localStorage.setItem(DRAFT_STORAGE_KEY, JSON.stringify(form));
      } catch {
        // ignore storage errors
      }
    };

    flushDraft();
    window.addEventListener('blur', flushDraft);
    document.addEventListener('visibilitychange', flushDraft);

    return () => {
      window.removeEventListener('blur', flushDraft);
      document.removeEventListener('visibilitychange', flushDraft);
    };
  }, [open, isNewEntry, form]);

  const filteredUsers = useMemo(() => {
    const q = userSearch.trim().toLowerCase();
    if (!q) {
      return users.filter(
        (u) =>
          u.is_eligible ||
          (form.assigned_to_user_id && String(u.id) === String(form.assigned_to_user_id))
      );
    }
    return users.filter((u) => {
      const hay = `${u.full_name || ''} ${u.role || ''} ${u.flat_no || ''} ${u.designation || ''}`.toLowerCase();
      return hay.includes(q);
    });
  }, [users, userSearch, form.assigned_to_user_id]);

  if (!open) return null;

  const setField = (k, v) => setForm((prev) => ({ ...prev, [k]: v }));

  const handleCopyUrl = async (url) => {
    if (!url) return;
    try {
      await navigator.clipboard.writeText(url);
      showSuccess(isMarathi ? 'लिंक कॉपी झाली' : 'Link copied');
    } catch {
      showWarning(isMarathi ? 'कॉपी करता आले नाही' : 'Could not copy link');
    }
  };

  const handleAssignChange = (userId) => {
    const selected = users.find((u) => String(u.id) === String(userId));
    setForm((prev) => ({
      ...prev,
      assigned_to_user_id: userId || '',
      assigned_to_name: selected?.full_name || '',
    }));
  };

  const handleAddRemark = () => {
    const text = String(newRemark || '').trim();
    if (!text) return;
    const entry = {
      id: `${Date.now()}`,
      by: actorName,
      status: form.status,
      text,
      at: new Date().toISOString(),
    };
    setForm((prev) => ({
      ...prev,
      remarks_history: [entry, ...(Array.isArray(prev.remarks_history) ? prev.remarks_history : [])],
    }));
    setNewRemark('');
  };

  // Prepare PDF locally only; upload happens on Save so Cancel never leaves orphan files
  const handleFilePick = async (e, targetField) => {
    const files = Array.from(e.target.files || []);
    e.target.value = '';
    if (!files.length) return;

    setPreparingField(targetField);
    setUploadHint('');
    try {
      const readableName = buildReadablePdfName({
        direction: form.direction,
        refNo: targetField === 'reply_doc_url' ? form.reminder_ref_no || form.ref_no : form.ref_no,
        partyName: form.party_name,
        subject: form.subject,
        isReminder: targetField === 'reply_doc_url' || isReminderFlow,
      });

      let uploadBlob = files[0];
      let mimeType = files[0].type || 'application/pdf';
      let fileName = readableName;

      if (files[0].type === 'application/pdf' && files.length === 1) {
        if (files[0].size > MAX_AGREEMENT_BYTES) {
          showWarning(
            isMarathi
              ? 'PDF 2MB पेक्षा मोठी आहे; कृपया लहान PDF निवडा.'
              : 'PDF exceeds 2MB; please choose a smaller PDF.'
          );
          return;
        }
        const hints = await tryExtractTextPdfHints(files[0]);
        if (hints && targetField === 'doc_url') {
          setForm((prev) => ({
            ...prev,
            ref_no: prev.ref_no || hints.ref_no || '',
            letter_date: hints.letter_date || prev.letter_date,
            subject: prev.subject || hints.subject || '',
          }));
          setUploadHint(
            isMarathi ? 'PDF मधून काही माहिती सुचवली आहे.' : 'Hints suggested from PDF.'
          );
        }
      } else {
        const built = await buildAgreementPdfFromInputs({
          files,
          year: form.letter_date?.slice(0, 4),
          flatNo: readableName.replace(/\.pdf$/i, ''),
          recordCode: form.ref_no || 'Letter',
          prefix: targetField === 'reply_doc_url' ? 'Reminder' : 'Letter',
        });
        uploadBlob = built.blob;
        mimeType = built.mimeType;
        fileName = readableName;
      }

      const fileObj = new File([uploadBlob], fileName, { type: mimeType });
      setPendingFiles((prev) => ({ ...prev, [targetField]: fileObj }));
    } catch (err) {
      showWarning(err?.message || (isMarathi ? 'फाइल तयार झाली नाही' : 'File prep failed'));
    } finally {
      setPreparingField('');
    }
  };

  const validateRequired = () => {
    const party = String(form.party_name || '').trim();
    const subject = String(form.subject || '').trim();
    const refNo = String(form.ref_no || '').trim();
    const reminderRef = String(form.reminder_ref_no || '').trim();

    if (!party || !subject) {
      showWarning(
        isMarathi
          ? 'नाव/प्राधिकरण आणि विषय भरणे आवश्यक आहे.'
          : 'Party name and subject are required.'
      );
      setSection('BASIC');
      return false;
    }
    if (!refNo) {
      showWarning(
        isMarathi
          ? 'जावक / संदर्भ क्रमांक (Ref No.) भरणे आवश्यक आहे.'
          : 'Ref / Outward number is mandatory.'
      );
      setSection('BASIC');
      return false;
    }
    if (isReminderFlow && !reminderRef) {
      showWarning(
        isMarathi
          ? 'रिमाइंडर पत्राचा संदर्भ क्रमांक आवश्यक आहे.'
          : 'Reminder reference number is mandatory.'
      );
      setSection('DETAILS');
      return false;
    }
    return true;
  };

  const persistForm = async ({ closeAfter, nextSection, overrideStatus }) => {
    if (!validateRequired()) return;

    let remarksToSave = Array.isArray(form.remarks_history) ? [...form.remarks_history] : [];
    if (String(newRemark || '').trim()) {
      remarksToSave = [
        {
          id: `${Date.now()}`,
          by: actorName,
          status: overrideStatus || form.status,
          text: String(newRemark || '').trim(),
          at: new Date().toISOString(),
        },
        ...remarksToSave,
      ];
      setNewRemark('');
    }

    setSaving(true);
    try {
      let docUrl = String(form.doc_url || '').trim();
      let replyDocUrl = String(form.reply_doc_url || '').trim();

      if (pendingFiles.doc_url && onUploadFile) {
        const uploadedUrl = await onUploadFile(pendingFiles.doc_url, 'Letters', {
          existingUrl: initialData?.doc_url || '',
        });
        if (!uploadedUrl) return;
        docUrl = uploadedUrl;
      }

      if (pendingFiles.reply_doc_url && onUploadFile) {
        const uploadedReplyUrl = await onUploadFile(pendingFiles.reply_doc_url, 'Letters', {
          existingUrl: initialData?.reply_doc_url || '',
        });
        if (!uploadedReplyUrl) return;
        replyDocUrl = uploadedReplyUrl;
      }

      const payload = {
        ...form,
        doc_url: docUrl,
        reply_doc_url: replyDocUrl,
        status: overrideStatus || form.status,
        assigned_to_user_id: form.assigned_to_user_id || null,
        assigned_to_name: form.assigned_to_name || null,
        remarks_history: remarksToSave,
        follow_up_date: form.follow_up_date || null,
        reply_date: form.reply_date || null,
        parent_letter_id: form.parent_letter_id || null,
      };

      const savedRow = await onSave?.(payload, { keepOpen: !closeAfter });
      if (!savedRow) return;

      setPendingFiles({ doc_url: null, reply_doc_url: null });
      if (isNewEntry) {
        try {
          localStorage.removeItem(DRAFT_STORAGE_KEY);
        } catch {
          // ignore
        }
      }

      recordKeyRef.current = `edit:${savedRow.id}`;
      setForm((prev) => ({
        ...prev,
        id: savedRow.id,
        doc_url: savedRow.doc_url || docUrl,
        reply_doc_url: savedRow.reply_doc_url || replyDocUrl,
        status: savedRow.status || payload.status,
        remarks_history: remarksToSave,
      }));

      if (nextSection) setSection(nextSection);
      if (closeAfter) onClose?.();
    } finally {
      setSaving(false);
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    await persistForm({ closeAfter: true });
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/50 flex items-center justify-center p-1.5 sm:p-3">
      <div className="bg-white rounded-2xl border border-slate-200 w-full max-w-3xl flex flex-col shadow-xl overflow-hidden text-[11px] sm:text-xs">
        {/* Header */}
        <div className="px-3 py-1.5 border-b border-slate-100 flex items-center justify-between shrink-0">
          <div className="font-extrabold text-xs sm:text-sm text-slate-900 truncate">
            {reminderSource
              ? isMarathi ? 'नवीन रिमाइंडर पत्र' : 'New Reminder Letter'
              : form.id
              ? isMarathi ? 'पत्र नोंद बदला' : 'Edit Letter Entry'
              : isMarathi ? 'नवीन पत्र नोंद' : 'New Letter Entry'}
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1 rounded-lg text-slate-500 hover:bg-slate-100 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* 2 Tabs */}
        <div className="px-3 pt-1 flex gap-1.5 border-b border-slate-100 bg-slate-50/70 shrink-0">
          {[
            { id: 'BASIC', mr: '१. मूलभूत व फाइल', en: '1. Basic & Doc' },
            { id: 'DETAILS', mr: '२. रिमाइंडर, उत्तर व रिमार्क्स', en: '2. Reminder, Reply & Remarks' },
          ].map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setSection(t.id)}
              className={`px-2.5 py-1 rounded-t-xl font-extrabold cursor-pointer ${
                section === t.id
                  ? 'bg-white text-indigo-700 border border-b-0 border-slate-200'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {isMarathi ? t.mr : t.en}
            </button>
          ))}
        </div>

        <form onSubmit={handleSubmit} className="flex flex-col">
          <div className="p-2.5 sm:p-3 overflow-hidden space-y-2">
            {section === 'BASIC' && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <div className="grid grid-cols-2 gap-1.5">
                  <div>
                    <label className="block text-[10px] font-bold text-slate-600 mb-0.5">
                      {isMarathi ? 'जावक / संदर्भ क्र. *' : 'Ref No. *'}
                    </label>
                    <input
                      type="text"
                      value={form.ref_no}
                      onChange={(e) => setField('ref_no', e.target.value)}
                      placeholder="KV/2026/01"
                      className="w-full px-2 py-1 rounded-lg border border-indigo-200 font-bold"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] font-bold text-slate-600 mb-0.5">
                      {isMarathi ? 'दिनांक' : 'Date'}
                    </label>
                    <input
                      type="date"
                      value={form.letter_date}
                      onChange={(e) => setField('letter_date', e.target.value)}
                      className="w-full px-1.5 py-1 rounded-lg border border-slate-200"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-3 gap-1.5">
                  <div>
                    <label className="block text-[10px] font-bold text-slate-600 mb-0.5">
                      {isMarathi ? 'प्रकार' : 'Dir'}
                    </label>
                    <select
                      value={form.direction}
                      onChange={(e) => setField('direction', e.target.value)}
                      className="w-full px-1.5 py-1 rounded-lg border border-slate-200 bg-white"
                    >
                      <option value="OUTWARD">OUTWARD</option>
                      <option value="INWARD">INWARD</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-[10px] font-bold text-slate-600 mb-0.5">
                      {isMarathi ? 'श्रेणी' : 'Cat'}
                    </label>
                    <select
                      value={form.category}
                      onChange={(e) => setField('category', e.target.value)}
                      className="w-full px-1.5 py-1 rounded-lg border border-slate-200 bg-white"
                    >
                      {CATEGORIES.map((c) => (
                        <option key={c} value={c}>{c}</option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-[10px] font-bold text-slate-600 mb-0.5">
                      {isMarathi ? 'स्थिती' : 'Status'}
                    </label>
                    <select
                      value={form.status}
                      onChange={(e) => setField('status', e.target.value)}
                      className="w-full px-1.5 py-1 rounded-lg border border-slate-200 bg-white"
                    >
                      {STATUSES.map((s) => (
                        <option key={s} value={s}>{s.replace('_', ' ')}</option>
                      ))}
                    </select>
                  </div>
                </div>

                <div className="sm:col-span-2">
                  <label className="block text-[10px] font-bold text-slate-600 mb-0.5">
                    {isMarathi ? 'कोणाला / कोणाकडून *' : 'To Whom / From Whom *'}
                  </label>
                  <input
                    type="text"
                    value={form.party_name}
                    onChange={(e) => setField('party_name', e.target.value)}
                    placeholder="BMC / Ward Officer / Registrar..."
                    className="w-full px-2.5 py-1 rounded-lg border border-slate-200"
                  />
                </div>

                {/* Subject + Note together */}
                <div className="sm:col-span-2 rounded-xl border border-slate-200 bg-slate-50/60 p-2 space-y-1">
                  <div>
                    <label className="block text-[10px] font-bold text-slate-700 mb-0.5">
                      {isMarathi ? 'विषय *' : 'Subject *'}
                    </label>
                    <input
                      type="text"
                      value={form.subject}
                      onChange={(e) => setField('subject', e.target.value)}
                      className="w-full px-2 py-1 rounded-lg border border-slate-200 bg-white"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] font-bold text-slate-600 mb-0.5">
                      {isMarathi ? 'नोंद / सूचना (Note)' : 'Note / Instructions'}
                    </label>
                    <input
                      type="text"
                      value={form.description}
                      onChange={(e) => setField('description', e.target.value)}
                      placeholder={
                        isMarathi
                          ? 'पत्राचा तपशील किंवा Secretary ला सूचना...'
                          : 'Letter note or drafting instructions...'
                      }
                      className="w-full px-2 py-1 rounded-lg border border-slate-200 bg-white"
                    />
                  </div>
                </div>

                {/* Separate Assign To */}
                <div className="sm:col-span-2 rounded-xl border border-indigo-100 bg-indigo-50/40 p-2 grid grid-cols-1 sm:grid-cols-2 gap-1.5 items-center">
                  <div className="flex items-center gap-1.5">
                    <UserCheck className="w-3.5 h-3.5 text-indigo-700 shrink-0" />
                    <select
                      value={form.assigned_to_user_id}
                      onChange={(e) => handleAssignChange(e.target.value)}
                      className="w-full px-2 py-1 rounded-lg border border-indigo-200 bg-white"
                    >
                      <option value="">{isMarathi ? '-- Assign To --' : '-- Unassigned --'}</option>
                      {filteredUsers.map((u) => (
                        <option key={u.id} value={u.id}>
                          {u.full_name}
                          {u.flat_no ? ` (${u.flat_no})` : ''}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="relative">
                    <Search className="w-3 h-3 text-slate-400 absolute left-2 top-1.5" />
                    <input
                      type="text"
                      value={userSearch}
                      onChange={(e) => setUserSearch(e.target.value)}
                      placeholder={isMarathi ? 'नाव/फ्लॅट शोधा...' : 'Search user/flat...'}
                      className="w-full pl-6 pr-2 py-1 rounded-lg border border-indigo-200 bg-white"
                    />
                  </div>
                </div>

                {/* Letter Doc Upload (deferred until Save) + Existing URL */}
                <div className="sm:col-span-2 space-y-1">
                  <div className="flex items-center gap-1.5">
                    <input
                      type="text"
                      value={form.doc_url}
                      onChange={(e) => setField('doc_url', e.target.value)}
                      placeholder={
                        pendingFiles.doc_url
                          ? `Ready: ${pendingFiles.doc_url.name}`
                          : 'Drive URL (or pick PDF/image)...'
                      }
                      className="flex-1 min-w-0 px-2 py-1 rounded-lg border border-slate-200"
                    />
                    <label className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-indigo-50 text-indigo-700 font-bold cursor-pointer shrink-0">
                      {preparingField === 'doc_url' ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <FileUp className="w-3.5 h-3.5" />
                      )}
                      <span>Select</span>
                      <input
                        type="file"
                        accept="application/pdf,image/*"
                        multiple
                        className="hidden"
                        onChange={(e) => handleFilePick(e, 'doc_url')}
                      />
                    </label>
                  </div>

                  {(form.doc_url || uploadHint) && (
                    <div className="flex items-center justify-between gap-2 text-[10px] text-slate-600">
                      <span className="truncate">{uploadHint || form.doc_url}</span>
                      {form.doc_url && (
                        <div className="flex items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            onClick={() => handleCopyUrl(form.doc_url)}
                            className="inline-flex items-center gap-0.5 font-bold cursor-pointer"
                          >
                            <Copy className="w-3 h-3" />
                            <span>Copy</span>
                          </button>
                          <a
                            href={form.doc_url}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center gap-0.5 text-indigo-700 font-bold"
                          >
                            <ExternalLink className="w-3 h-3" />
                            <span>Open</span>
                          </a>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              </div>
            )}

            {section === 'DETAILS' && (
              <div className="space-y-2">
                <div className="grid grid-cols-3 gap-1.5">
                  <div>
                    <label className="block text-[10px] font-bold text-slate-600 mb-0.5">
                      {isMarathi
                        ? `रिमाइंडर क्र. ${isReminderFlow ? '*' : ''}`
                        : `Rem Ref ${isReminderFlow ? '*' : ''}`}
                    </label>
                    <input
                      type="text"
                      value={form.reminder_ref_no}
                      onChange={(e) => setField('reminder_ref_no', e.target.value)}
                      placeholder="REM/2026/01"
                      className="w-full px-2 py-1 rounded-lg border border-slate-200"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] font-bold text-slate-600 mb-0.5">
                      {isMarathi ? 'फॉलो-अप' : 'Follow-up'}
                    </label>
                    <input
                      type="date"
                      value={form.follow_up_date}
                      onChange={(e) => setField('follow_up_date', e.target.value)}
                      className="w-full px-1.5 py-1 rounded-lg border border-slate-200"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] font-bold text-slate-600 mb-0.5">
                      {isMarathi ? 'उत्तर क्र.' : 'Reply Ref'}
                    </label>
                    <input
                      type="text"
                      value={form.reply_ref_no}
                      onChange={(e) => setField('reply_ref_no', e.target.value)}
                      className="w-full px-2 py-1 rounded-lg border border-slate-200"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                  <div>
                    <label className="block text-[10px] font-bold text-slate-600 mb-0.5">
                      {isMarathi ? 'उत्तर तारीख' : 'Reply Date'}
                    </label>
                    <input
                      type="date"
                      value={form.reply_date}
                      onChange={(e) => setField('reply_date', e.target.value)}
                      className="w-full px-2 py-1 rounded-lg border border-slate-200"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] font-bold text-slate-600 mb-0.5">
                      {isMarathi ? 'रिमाइंडर / उत्तर प्रत' : 'Reminder / Reply Doc'}
                    </label>
                    <div className="flex items-center gap-1.5">
                      <input
                        type="text"
                        value={form.reply_doc_url}
                        onChange={(e) => setField('reply_doc_url', e.target.value)}
                        placeholder={
                          pendingFiles.reply_doc_url
                            ? `Ready: ${pendingFiles.reply_doc_url.name}`
                            : 'Drive URL...'
                        }
                        className="flex-1 min-w-0 px-2 py-1 rounded-lg border border-slate-200"
                      />
                      <label className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-emerald-50 text-emerald-700 font-bold cursor-pointer shrink-0">
                        {preparingField === 'reply_doc_url' ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : (
                          <FileUp className="w-3.5 h-3.5" />
                        )}
                        <span>Select</span>
                        <input
                          type="file"
                          accept="application/pdf,image/*"
                          multiple
                          className="hidden"
                          onChange={(e) => handleFilePick(e, 'reply_doc_url')}
                        />
                      </label>
                    </div>
                  </div>
                </div>

                {/* Compact Remarks */}
                <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-2 space-y-1.5">
                  <div className="flex items-center gap-1.5">
                    <Clock className="w-3 h-3 text-slate-600 shrink-0" />
                    <input
                      type="text"
                      value={newRemark}
                      onChange={(e) => setNewRemark(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          handleAddRemark();
                        }
                      }}
                      placeholder={isMarathi ? 'नवीन रिमार्क लिहा...' : 'Add status remark...'}
                      className="flex-1 px-2 py-1 rounded-lg border border-slate-200 bg-white"
                    />
                    <button
                      type="button"
                      onClick={handleAddRemark}
                      className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-slate-800 text-white font-bold cursor-pointer shrink-0"
                    >
                      <MessageSquarePlus className="w-3.5 h-3.5" />
                      <span>Add</span>
                    </button>
                  </div>
                  {form.remarks_history[0] && (
                    <div className="text-[10px] text-slate-600 truncate">
                      <strong>{form.remarks_history[0].by}:</strong> {form.remarks_history[0].text}{' '}
                      <span className="text-slate-400">
                        ({formatRemarkTime(form.remarks_history[0].at)})
                      </span>
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>

          {/* Footer */}
          <div className="px-3 py-1.5 border-t border-slate-100 bg-white flex items-center justify-between gap-2 shrink-0">
            <button
              type="button"
              onClick={onClose}
              className="px-2.5 py-1 rounded-lg border border-slate-200 text-slate-700 font-bold cursor-pointer"
            >
              {isMarathi ? 'रद्द' : 'Cancel'}
            </button>

            <div className="flex items-center gap-1.5">
              {section === 'BASIC' ? (
                <>
                  <button
                    type="button"
                    disabled={saving || Boolean(preparingField)}
                    onClick={() => persistForm({ closeAfter: true })}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-slate-300 text-slate-800 hover:bg-slate-50 font-bold cursor-pointer disabled:opacity-60"
                  >
                    <Save className="w-3.5 h-3.5" />
                    <span>{isMarathi ? 'जतन करा' : 'Save'}</span>
                  </button>
                  <button
                    type="button"
                    disabled={saving || Boolean(preparingField)}
                    onClick={() => persistForm({ closeAfter: false, nextSection: 'DETAILS' })}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white font-extrabold cursor-pointer disabled:opacity-60"
                  >
                    <span>{isMarathi ? 'Save & Next' : 'Save & Next'}</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                </>
              ) : (
                <button
                  type="submit"
                  disabled={saving || Boolean(preparingField)}
                  className="inline-flex items-center gap-1 px-3 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-extrabold cursor-pointer disabled:opacity-60"
                >
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  <span>
                    {saving
                      ? isMarathi ? 'जतन होत आहे...' : 'Saving...'
                      : isMarathi ? 'Save & Finish' : 'Save & Finish'}
                  </span>
                </button>
              )}
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}
