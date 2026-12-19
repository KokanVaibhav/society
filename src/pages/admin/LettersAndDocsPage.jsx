// src/pages/admin/LettersAndDocsPage.jsx
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Mail,
  Plus,
  RefreshCw,
  Search,
  FolderOpen,
  X,
  ExternalLink,
  UserCheck,
  ZoomIn,
  ZoomOut,
  RotateCcw,
  FileClock,
  Trash2,
} from 'lucide-react';
import { supabase } from '../../config/supabaseClient';
import { useAuth } from '../../context/AuthContext';
import { useLanguage } from '../../context/LanguageContext';
import { confirmAction, showError, showSuccess, showWarning } from '../../utils/alert';
import { DRIVE_FOLDERS, uploadToGoogleDriveViaScript } from '../../utils/directDriveUpload';
import LetterCardList from '../../components/letters/LetterCardList';
import LetterFormModal from '../../components/letters/LetterFormModal';
import DocumentsTab from '../../components/letters/DocumentsTab';

const ALWAYS_ELIGIBLE_ROLES = new Set(['superadmin', 'admin']);
const DRAFT_STORAGE_KEY = 'kv_letter_draft_v1';

function readSavedDraft() {
  try {
    const raw = localStorage.getItem(DRAFT_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') return null;
    const hasMeaningfulData = Boolean(
      String(parsed.ref_no || '').trim() ||
        String(parsed.party_name || '').trim() ||
        String(parsed.subject || '').trim() ||
        String(parsed.description || '').trim() ||
        String(parsed.doc_url || '').trim()
    );
    return hasMeaningfulData ? parsed : null;
  } catch {
    return null;
  }
}

function getDriveFileId(url = '') {
  const str = String(url || '').trim();
  if (!str) return '';
  const dMatch = str.match(/\/d\/([a-zA-Z0-9_-]{10,})/);
  if (dMatch) return dMatch[1];
  const idMatch = str.match(/[?&]id=([a-zA-Z0-9_-]{10,})/);
  if (idMatch) return idMatch[1];
  return '';
}

function getEmbedUrl(rawUrl = '') {
  const str = String(rawUrl || '').trim();
  if (!str) return { url: '', type: 'none' };

  const driveId = getDriveFileId(str);
  if (driveId) {
    return {
      url: `https://drive.google.com/file/d/${driveId}/preview`,
      type: 'drive',
    };
  }

  const lower = str.toLowerCase();
  if (/\.(png|jpe?g|webp|gif)(\?.*)?$/.test(lower)) {
    return { url: str, type: 'image' };
  }

  return { url: str, type: 'iframe' };
}

export default function LettersAndDocsPage() {
  const { user, profile, activeRole } = useAuth();
  const { isMarathi } = useLanguage();
  const actorName = profile?.full_name || user?.email || activeRole || 'Admin';

  const [viewMode, setViewMode] = useState('ALL'); // 'ALL' | 'OUTWARD' | 'INWARD' | 'ASSIGNED' | 'PENDING' | 'DOCS'
  const [search, setSearch] = useState('');
  const [letters, setLetters] = useState([]);
  const [documents, setDocuments] = useState([]);
  const [users, setUsers] = useState([]);
  const [loading, setLoading] = useState(false);

  const [modalOpen, setModalOpen] = useState(false);
  const [editingLetter, setEditingLetter] = useState(null);
  const [reminderSource, setReminderSource] = useState(null);
  const [savedDraft, setSavedDraft] = useState(() => readSavedDraft());
  const [preview, setPreview] = useState(null); // { url, title }
  const [zoom, setZoom] = useState(1);

  const syncDraftState = useCallback(() => {
    setSavedDraft(readSavedDraft());
  }, []);

  const openPreview = useCallback((url, title) => {
    if (!url) return;
    setZoom(1);
    setPreview({ url, title });
  }, []);

  const loadAll = useCallback(async () => {
    setLoading(true);
    const [lettersRes, docsRes, profilesRes, flatsRes, permsRes] = await Promise.all([
      supabase
        .from('society_letters')
        .select('*')
        .order('letter_date', { ascending: false })
        .order('created_at', { ascending: false }),
      supabase
        .from('society_documents')
        .select('*')
        .order('doc_date', { ascending: false })
        .order('created_at', { ascending: false }),
      supabase
        .from('user_profiles')
        .select('id, full_name, global_role, designation, status')
        .eq('status', 'active')
        .order('full_name', { ascending: true }),
      supabase
        .from('user_flats')
        .select('user_id, flat_no, flat_role, is_primary')
        .order('is_primary', { ascending: false }),
      supabase
        .from('role_permissions')
        .select('role_name, module_key, can_view')
        .in('module_key', ['letters'])
        .eq('can_view', true),
    ]);
    setLoading(false);

    if (lettersRes.error) {
      showError(
        isMarathi ? 'पत्र नोंदणी लोड झाली नाही' : 'Failed to load letters',
        lettersRes.error.message
      );
    } else {
      setLetters(Array.isArray(lettersRes.data) ? lettersRes.data : []);
    }

    if (!docsRes.error && Array.isArray(docsRes.data)) {
      setDocuments(docsRes.data);
    }

    if (!profilesRes.error && Array.isArray(profilesRes.data)) {
      const eligibleRoles = new Set(ALWAYS_ELIGIBLE_ROLES);
      if (!permsRes.error && Array.isArray(permsRes.data)) {
        permsRes.data.forEach((p) => {
          if (p?.role_name) eligibleRoles.add(String(p.role_name).trim().toLowerCase());
        });
      }

      const flatByUser = new Map();
      if (!flatsRes.error && Array.isArray(flatsRes.data)) {
        flatsRes.data.forEach((f) => {
          if (f?.user_id && !flatByUser.has(f.user_id)) {
            flatByUser.set(f.user_id, f);
          }
        });
      }

      const mergedUsers = profilesRes.data.map((p) => {
        const flat = flatByUser.get(p.id);
        const role = flat?.flat_role || p.global_role || '';
        const roleKey = String(role).trim().toLowerCase();
        const globalKey = String(p.global_role || '').trim().toLowerCase();
        const isEligible = eligibleRoles.has(roleKey) || eligibleRoles.has(globalKey);

        return {
          id: p.id,
          full_name: p.full_name,
          role,
          designation: p.designation || '',
          flat_no: flat?.flat_no || '',
          is_eligible: isEligible,
        };
      });

      setUsers(mergedUsers);
    }
  }, [isMarathi]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const uploadToDriveFolder = useCallback(
    async (
      file,
      folderName = DRIVE_FOLDERS.LETTERS,
      { existingUrl = '', skipConfirm = false } = {}
    ) => {
      if (!import.meta.env.VITE_GAS_WEBAPP_URL) {
        showWarning(
          isMarathi
            ? 'VITE_GAS_WEBAPP_URL सेट नाही; कृपया Drive लिंक टाका.'
            : 'VITE_GAS_WEBAPP_URL not configured; paste Drive URL.'
        );
        return '';
      }

      if (existingUrl && !skipConfirm) {
        const ok = await confirmAction({
          title: isMarathi ? 'आधीच फाइल जोडलेली आहे' : 'File already attached',
          text: isMarathi
            ? 'या रेकॉर्डसाठी आधीच दस्तऐवज आहे. नवीन फाइल अपलोड करून तीच वापरायची का?'
            : 'A document is already attached to this record. Upload and replace it?',
          confirmText: isMarathi ? 'हो, अपलोड करा' : 'Upload & Replace',
          cancelText: isMarathi ? 'रद्द करा' : 'Cancel',
        });
        if (!ok) return '';
      }

      const safeName = `${Date.now()}_${String(file?.name || 'letter.pdf').replace(
        /[^a-zA-Z0-9._-]/g,
        '_'
      )}`;
      const result = await uploadToGoogleDriveViaScript({
        blob: file,
        fileName: safeName,
        mimeType: file?.type || 'application/pdf',
        subFolderName: folderName || DRIVE_FOLDERS.LETTERS,
        moduleKey: 'letters',
        makeAnyoneView: false,
      });

      const finalUrl = result?.previewUrl || result?.webViewLink || '';
      if (!finalUrl) {
        throw new Error('Drive upload succeeded without a link');
      }
      showSuccess(isMarathi ? 'Drive मध्ये अपलोड झाले' : 'Uploaded to Drive');
      return finalUrl;
    },
    [isMarathi]
  );

  const notifyAssignedUser = useCallback(
    async (savedRow, cleanPayload) => {
      const assigneeId = cleanPayload.assigned_to_user_id;
      if (!assigneeId || !savedRow?.id) return;

      const title = isMarathi ? 'नवीन पत्र असाइन झाले' : 'New Letter Assigned';
      const body = isMarathi
        ? `${cleanPayload.subject} — ${actorName} यांनी तुम्हाला ड्राफ्ट/कारवाईसाठी असाइन केले आहे.`
        : `${cleanPayload.subject} — assigned to you by ${actorName}.`;

      const { error } = await supabase.from('notifications').insert({
        title,
        body,
        category: 'letters',
        target_type: 'USER',
        target_value: String(assigneeId),
        route_to: '/admin/letters',
        reference_key: `letter_assign_${savedRow.id}_${assigneeId}`,
      });

      if (error && error.code !== '23505') {
        console.warn('Assignment notification failed:', error.message);
      }
    },
    [actorName, isMarathi]
  );

  const filteredLetters = useMemo(() => {
    const q = String(search || '').trim().toLowerCase();
    return letters.filter((item) => {
      const dir = String(item.direction || 'OUTWARD').toUpperCase();
      const status = String(item.status || '').toUpperCase();

      if (viewMode === 'OUTWARD' && dir !== 'OUTWARD') return false;
      if (viewMode === 'INWARD' && dir !== 'INWARD') return false;
      if (viewMode === 'ASSIGNED') {
        const matchUser = user?.id && String(item.assigned_to_user_id) === String(user.id);
        const matchName =
          actorName &&
          String(item.assigned_to_name || '').trim().toLowerCase() ===
            actorName.trim().toLowerCase();
        if (!matchUser && !matchName) return false;
      }
      if (viewMode === 'PENDING' && (status === 'REPLIED' || status === 'CLOSED')) return false;

      if (!q) return true;
      const hay = `${item.ref_no || ''} ${item.party_name || ''} ${item.subject || ''} ${item.category || ''} ${item.assigned_to_name || ''} ${item.reminder_ref_no || ''} ${item.reply_ref_no || ''} ${item.search_tags || ''}`.toLowerCase();
      return hay.includes(q);
    });
  }, [letters, viewMode, search, user?.id, actorName]);

  const handleSaveLetter = async (payload, { keepOpen = false } = {}) => {
    const clean = {
      direction: payload.direction,
      ref_no: String(payload.ref_no || '').trim() || null,
      letter_date: payload.letter_date,
      category: payload.category,
      party_name: String(payload.party_name || '').trim(),
      subject: String(payload.subject || '').trim(),
      description: String(payload.description || '').trim() || null,
      status: payload.status,
      doc_url: String(payload.doc_url || '').trim() || null,
      assigned_to_user_id: payload.assigned_to_user_id || null,
      assigned_to_name: payload.assigned_to_name || null,
      remarks_history: Array.isArray(payload.remarks_history) ? payload.remarks_history : [],
      parent_letter_id: payload.parent_letter_id || null,
      reminder_ref_no: String(payload.reminder_ref_no || '').trim() || null,
      follow_up_date: payload.follow_up_date || null,
      reply_ref_no: String(payload.reply_ref_no || '').trim() || null,
      reply_date: payload.reply_date || null,
      reply_details: String(payload.reply_details || '').trim() || null,
      reply_doc_url: String(payload.reply_doc_url || '').trim() || null,
      search_tags: String(payload.search_tags || '').trim() || null,
      updated_by: actorName,
      updated_at: new Date().toISOString(),
    };

    const existingLetter = reminderSource ? null : editingLetter;
    const existingId = payload.id || existingLetter?.id;
    const prevAssigneeId = existingLetter?.assigned_to_user_id || '';
    const assigneeChanged =
      Boolean(clean.assigned_to_user_id) &&
      String(clean.assigned_to_user_id) !== String(prevAssigneeId);

    if (existingId) {
      const { data, error } = await supabase
        .from('society_letters')
        .update(clean)
        .eq('id', existingId)
        .select('*')
        .single();
      if (error) {
        showError(isMarathi ? 'अपडेट झाले नाही' : 'Update failed', error.message);
        return null;
      }
      if (assigneeChanged) {
        await notifyAssignedUser(data, clean);
      }
      showSuccess(isMarathi ? 'पत्र नोंद अपडेट झाली' : 'Letter updated');
      if (keepOpen) {
        setReminderSource(null);
        setEditingLetter(data);
      } else {
        setModalOpen(false);
        setEditingLetter(null);
        setReminderSource(null);
      }
      loadAll();
      return data;
    }

    const { data, error } = await supabase
      .from('society_letters')
      .insert({
        ...clean,
        created_by: actorName,
      })
      .select('*')
      .single();
    if (error) {
      showError(isMarathi ? 'नोंद जतन झाली नाही' : 'Save failed', error.message);
      return null;
    }
    if (clean.assigned_to_user_id) {
      await notifyAssignedUser(data, clean);
    }
    showSuccess(isMarathi ? 'पत्र नोंद जतन झाली' : 'Letter saved');
    try {
      localStorage.removeItem(DRAFT_STORAGE_KEY);
    } catch {
      // ignore
    }
    setSavedDraft(null);
    if (keepOpen) {
      setReminderSource(null);
      setEditingLetter(data);
    } else {
      setModalOpen(false);
      setEditingLetter(null);
      setReminderSource(null);
    }
    loadAll();
    return data;
  };

  const handleDeleteLetter = async (item) => {
    const ok = await confirmAction({
      title: isMarathi ? 'नोंद हटवायची का?' : 'Delete letter entry?',
      text: item.subject || item.ref_no || '',
      confirmText: isMarathi ? 'हो, हटवा' : 'Delete',
      cancelText: isMarathi ? 'रद्द करा' : 'Cancel',
    });
    if (!ok) return;
    const { error } = await supabase.from('society_letters').delete().eq('id', item.id);
    if (error) {
      showError(isMarathi ? 'हटवता आले नाही' : 'Delete failed', error.message);
      return;
    }
    showSuccess(isMarathi ? 'नोंद हटवली' : 'Deleted');
    loadAll();
  };

  const handleAddDocument = async (docForm) => {
    const { error } = await supabase.from('society_documents').insert({
      doc_title: String(docForm.doc_title || '').trim(),
      doc_category: docForm.doc_category,
      doc_year: String(docForm.doc_year || '').trim() || null,
      doc_date: docForm.doc_date,
      file_url: String(docForm.file_url || '').trim(),
      file_type: docForm.file_type || 'PDF',
      notes: String(docForm.notes || '').trim() || null,
      uploaded_by: actorName,
    });
    if (error) {
      showError(isMarathi ? 'दस्तऐवज जतन झाला नाही' : 'Document save failed', error.message);
      return;
    }
    showSuccess(isMarathi ? 'दस्तऐवज जतन झाला' : 'Document saved');
    loadAll();
  };

  const handleDeleteDocument = async (doc) => {
    const ok = await confirmAction({
      title: isMarathi ? 'दस्तऐवज हटवायचा का?' : 'Delete document?',
      text: doc.doc_title || '',
      confirmText: isMarathi ? 'हो, हटवा' : 'Delete',
      cancelText: isMarathi ? 'रद्द करा' : 'Cancel',
    });
    if (!ok) return;
    const { error } = await supabase.from('society_documents').delete().eq('id', doc.id);
    if (error) {
      showError(isMarathi ? 'हटवता आले नाही' : 'Delete failed', error.message);
      return;
    }
    showSuccess(isMarathi ? 'दस्तऐवज हटवला' : 'Document deleted');
    loadAll();
  };

  const handleDiscardDraft = () => {
    try {
      localStorage.removeItem(DRAFT_STORAGE_KEY);
    } catch {
      // ignore
    }
    setSavedDraft(null);
  };

  const embedInfo = preview ? getEmbedUrl(preview.url) : null;

  return (
    <div className="space-y-2.5 text-xs">
      {/* Compact Single-Line Header */}
      <div className="bg-white rounded-2xl border border-slate-200 px-3 py-2 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <div className="w-7 h-7 rounded-lg bg-indigo-50 text-indigo-700 flex items-center justify-center shrink-0">
            <Mail className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <h1 className="text-xs sm:text-sm font-extrabold text-slate-900 truncate">
              {isMarathi ? 'पत्र व्यवहार व कागदपत्रे' : 'Letters & Documents'}
            </h1>
            <p className="hidden sm:block text-[11px] text-slate-500 truncate">
              {isMarathi
                ? 'आवक-जावक नोंद, ड्राफ्ट असाइनमेंट, रिमार्क हिस्ट्री व Drive दस्तऐवज'
                : 'Outward/Inward register, draft assignment, remarks timeline & Drive docs'}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={loadAll}
            className="p-1.5 rounded-xl border border-slate-200 text-slate-700 hover:bg-slate-50 cursor-pointer"
            title={isMarathi ? 'रिफ्रेश' : 'Refresh'}
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          </button>
          <button
            type="button"
            onClick={() => {
              setEditingLetter(null);
              setReminderSource(null);
              setModalOpen(true);
            }}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-extrabold whitespace-nowrap cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>{isMarathi ? 'नवीन' : 'New'}</span>
          </button>
        </div>
      </div>

      {/* Saved Draft Resume Bar (survives modal close / browser tab switch) */}
      {savedDraft && !modalOpen && (
        <div className="bg-amber-50 border border-amber-200 rounded-2xl px-3 py-2 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0 text-amber-950">
            <FileClock className="w-4 h-4 text-amber-700 shrink-0" />
            <div className="truncate">
              <span className="font-extrabold">
                {isMarathi ? 'अपूर्ण ड्राफ्ट जतन आहे:' : 'Saved Draft:'}
              </span>{' '}
              <span className="font-semibold">
                {savedDraft.ref_no || savedDraft.subject || savedDraft.party_name}
              </span>
            </div>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => {
                setEditingLetter(null);
                setReminderSource(null);
                setModalOpen(true);
              }}
              className="px-2.5 py-1 rounded-xl bg-amber-600 hover:bg-amber-700 text-white font-extrabold cursor-pointer"
            >
              {isMarathi ? 'पुढे सुरू करा' : 'Resume'}
            </button>
            <button
              type="button"
              onClick={handleDiscardDraft}
              className="p-1 rounded-xl border border-amber-300 text-amber-900 hover:bg-amber-100 cursor-pointer"
              title={isMarathi ? 'ड्राफ्ट हटवा' : 'Discard draft'}
            >
              <Trash2 className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      )}

      {/* Filters + Tabs */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        {viewMode !== 'DOCS' ? (
          <div className="relative flex-1 min-w-[180px]">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={
                isMarathi
                  ? 'संदर्भ क्र., विषय, नाव किंवा असाइन केलेली व्यक्ती शोधा...'
                  : 'Search ref no, party, subject or assignee...'
              }
              className="w-full pl-8 pr-3 py-1.5 rounded-xl border border-slate-200 bg-white"
            />
          </div>
        ) : null}

        <div className="flex gap-1 overflow-x-auto no-scrollbar">
          {[
            { k: 'ALL', mr: 'सर्व', en: 'All' },
            { k: 'OUTWARD', mr: 'जावक', en: 'Outward' },
            { k: 'INWARD', mr: 'आवक', en: 'Inward' },
            { k: 'ASSIGNED', mr: 'मला दिलेले', en: 'Assigned', icon: UserCheck },
            { k: 'PENDING', mr: 'प्रलंबित', en: 'Pending' },
            { k: 'DOCS', mr: 'Docs', en: 'Docs', icon: FolderOpen },
          ].map((tab) => (
            <button
              key={tab.k}
              type="button"
              onClick={() => setViewMode(tab.k)}
              className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl font-extrabold whitespace-nowrap cursor-pointer ${
                viewMode === tab.k
                  ? 'bg-indigo-600 text-white'
                  : 'bg-white text-slate-700 border border-slate-200 hover:bg-slate-50'
              }`}
            >
              {tab.icon ? <tab.icon className="w-3.5 h-3.5" /> : null}
              <span>{isMarathi ? tab.mr : tab.en}</span>
            </button>
          ))}
        </div>
      </div>

      {/* Body */}
      {viewMode === 'DOCS' ? (
        <DocumentsTab
          documents={documents}
          onAddDocument={handleAddDocument}
          onDeleteDocument={handleDeleteDocument}
          onUploadFile={uploadToDriveFolder}
          onPreview={openPreview}
          isMarathi={isMarathi}
        />
      ) : (
        <LetterCardList
          letters={filteredLetters}
          onPreview={openPreview}
          onEdit={(item) => {
            setReminderSource(null);
            setEditingLetter(item);
            setModalOpen(true);
          }}
          onReminder={(item) => {
            setEditingLetter(null);
            setReminderSource(item);
            setModalOpen(true);
          }}
          onDelete={handleDeleteLetter}
          isMarathi={isMarathi}
        />
      )}

      {/* Letter Form Modal */}
      <LetterFormModal
        open={modalOpen}
        initialData={editingLetter}
        reminderSource={reminderSource}
        users={users}
        actorName={actorName}
        onClose={() => {
          setModalOpen(false);
          setEditingLetter(null);
          setReminderSource(null);
          syncDraftState();
        }}
        onSave={handleSaveLetter}
        onUploadFile={(file, folder, opts) =>
          uploadToDriveFolder(file, folder, {
            existingUrl: opts?.existingUrl ?? editingLetter?.doc_url ?? '',
            skipConfirm: opts?.skipConfirm ?? false,
          })
        }
        isMarathi={isMarathi}
      />

      {/* In-App Preview Modal (TenantHistoryPage style) */}
      {preview && embedInfo && (
        <div className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-2xs flex items-center justify-center p-2.5 sm:p-4">
          <div className="w-full max-w-4xl h-[88vh] rounded-2xl bg-white shadow-2xl border border-slate-300 flex flex-col overflow-hidden">
            <div className="px-3.5 py-2.5 bg-slate-900 text-white flex flex-wrap items-center justify-between gap-2 text-xs">
              <div className="font-extrabold truncate flex-1 min-w-0">
                {preview.title}
              </div>

              <div className="flex items-center gap-1.5 shrink-0">
                {embedInfo.type === 'image' && (
                  <>
                    <button
                      type="button"
                      onClick={() => setZoom((z) => Math.max(0.5, Number((z - 0.25).toFixed(2))))}
                      className="p-1.5 rounded-lg bg-white/15 hover:bg-white/25 cursor-pointer"
                      title="Zoom Out"
                    >
                      <ZoomOut className="w-3.5 h-3.5" />
                    </button>
                    <span className="px-1.5 text-[11px] font-bold tabular-nums">
                      {Math.round(zoom * 100)}%
                    </span>
                    <button
                      type="button"
                      onClick={() => setZoom((z) => Math.min(3, Number((z + 0.25).toFixed(2))))}
                      className="p-1.5 rounded-lg bg-white/15 hover:bg-white/25 cursor-pointer"
                      title="Zoom In"
                    >
                      <ZoomIn className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setZoom(1)}
                      className="p-1.5 rounded-lg bg-white/15 hover:bg-white/25 cursor-pointer"
                      title="Reset Zoom"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                    </button>
                  </>
                )}

                <a
                  href={preview.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white font-bold"
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">
                    {isMarathi ? 'नवीन टॅब' : 'Open'}
                  </span>
                </a>

                <button
                  type="button"
                  onClick={() => setPreview(null)}
                  className="p-1.5 rounded-lg bg-white/15 hover:bg-rose-600 cursor-pointer"
                  title={isMarathi ? 'बंद करा' : 'Close'}
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div className="flex-1 bg-slate-100 overflow-auto flex items-center justify-center">
              {embedInfo.type === 'image' ? (
                <div className="p-4 overflow-auto w-full h-full flex items-start justify-center">
                  <img
                    src={embedInfo.url}
                    alt={preview.title}
                    style={{
                      transform: `scale(${zoom})`,
                      transformOrigin: 'top center',
                    }}
                    className="max-w-full rounded-lg shadow transition-transform duration-150"
                  />
                </div>
              ) : (
                <iframe
                  src={embedInfo.url}
                  title={preview.title}
                  className="w-full h-full border-0 bg-white"
                  allow="autoplay"
                />
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
