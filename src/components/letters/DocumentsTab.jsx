// src/components/letters/DocumentsTab.jsx
import React, { useMemo, useState } from 'react';
import {
  FolderOpen,
  Plus,
  Search,
  Eye,
  Trash2,
  FileText,
  FileUp,
  X,
  Loader2,
  Calendar,
} from 'lucide-react';
import { formatShortDate } from '../../utils/formatters';
import { showWarning } from '../../utils/alert';

const DOC_CATEGORIES = ['REGISTRATION', 'AUDIT', 'LEGAL', 'MINUTES', 'AGREEMENT', 'OTHER'];
const MAX_PDF_BYTES = 2 * 1024 * 1024;

async function imageFileToCompressedPdf(file) {
  const bitmap = await createImageBitmap(file);
  const maxDim = 1600;
  let { width, height } = bitmap;

  if (width > maxDim || height > maxDim) {
    const scale = Math.min(maxDim / width, maxDim / height);
    width = Math.round(width * scale);
    height = Math.round(height * scale);
  }

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  ctx.drawImage(bitmap, 0, 0, width, height);

  let quality = 0.82;
  let dataUrl = canvas.toDataURL('image/jpeg', quality);
  while (dataUrl.length * 0.75 > MAX_PDF_BYTES && quality > 0.35) {
    quality -= 0.1;
    dataUrl = canvas.toDataURL('image/jpeg', quality);
  }

  const base64 = dataUrl.split(',')[1];
  const binary = atob(base64);
  const jpgBytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) jpgBytes[i] = binary.charCodeAt(i);

  const pageW = 595.28;
  const pageH = 841.89;
  const margin = 24;
  const scale = Math.min((pageW - margin * 2) / width, (pageH - margin * 2) / height);
  const drawW = Math.round(width * scale);
  const drawH = Math.round(height * scale);
  const x = Math.round((pageW - drawW) / 2);
  const y = Math.round((pageH - drawH) / 2);

  const encoder = new TextEncoder();
  const chunks = [];
  const offsets = [0];
  let totalLen = 0;

  const pushStr = (s) => {
    const b = encoder.encode(s);
    chunks.push(b);
    totalLen += b.length;
  };
  const pushBytes = (b) => {
    chunks.push(b);
    totalLen += b.length;
  };

  pushStr('%PDF-1.4\n');
  const addObj = (id, bodyFn) => {
    offsets[id] = totalLen;
    pushStr(`${id} 0 obj\n`);
    bodyFn();
    pushStr('\nendobj\n');
  };

  addObj(1, () => pushStr('<< /Type /Catalog /Pages 2 0 R >>'));
  addObj(2, () => pushStr('<< /Type /Pages /Kids [3 0 R] /Count 1 >>'));
  addObj(3, () =>
    pushStr(
      `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${pageW} ${pageH}] /Resources << /XObject << /Im0 4 0 R >> >> /Contents 5 0 R >>`
    )
  );
  addObj(4, () => {
    pushStr(
      `<< /Type /XObject /Subtype /Image /Width ${width} /Height ${height} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${jpgBytes.length} >>\nstream\n`
    );
    pushBytes(jpgBytes);
    pushStr('\nendstream');
  });
  const streamCmd = `q ${drawW} 0 0 ${drawH} ${x} ${y} cm /Im0 Do Q`;
  addObj(5, () =>
    pushStr(`<< /Length ${streamCmd.length} >>\nstream\n${streamCmd}\nendstream`)
  );

  const xrefStart = totalLen;
  pushStr(`xref\n0 6\n0000000000 65535 f \n`);
  for (let i = 1; i <= 5; i += 1) {
    pushStr(`${String(offsets[i]).padStart(10, '0')} 00000 n \n`);
  }
  pushStr(`trailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n${xrefStart}\n%%EOF`);

  const out = new Uint8Array(totalLen);
  let pos = 0;
  for (const c of chunks) {
    out.set(c, pos);
    pos += c.length;
  }
  return new File([out], 'document.pdf', { type: 'application/pdf' });
}

export default function DocumentsTab({
  documents = [],
  onAddDocument,
  onDeleteDocument,
  onUploadFile,
  onPreview,
  isMarathi = false,
}) {
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('ALL');
  const [modalOpen, setModalOpen] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [saving, setSaving] = useState(false);

  const [form, setForm] = useState({
    doc_title: '',
    doc_category: 'REGISTRATION',
    doc_year: String(new Date().getFullYear()),
    doc_date: new Date().toISOString().slice(0, 10),
    file_url: '',
    file_type: 'PDF',
    notes: '',
  });

  const filteredDocs = useMemo(() => {
    const q = search.trim().toLowerCase();
    return (Array.isArray(documents) ? documents : []).filter((d) => {
      if (categoryFilter !== 'ALL' && d.doc_category !== categoryFilter) return false;
      if (!q) return true;
      return `${d.doc_title || ''} ${d.doc_category || ''} ${d.doc_year || ''} ${d.notes || ''}`
        .toLowerCase()
        .includes(q);
    });
  }, [documents, categoryFilter, search]);

  const handleFileChange = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (!onUploadFile) {
      showWarning(isMarathi ? 'Drive अपलोड उपलब्ध नाही' : 'Drive upload handler missing');
      return;
    }

    setUploading(true);
    try {
      let uploadFile = file;
      if (file.type.startsWith('image/')) {
        uploadFile = await imageFileToCompressedPdf(file);
      } else if (file.size > MAX_PDF_BYTES) {
        showWarning(
          isMarathi ? 'PDF 2MB पेक्षा लहान असावी.' : 'PDF must be 2MB or smaller.'
        );
        return;
      }

      const url = await onUploadFile(uploadFile, 'Documents');
      if (url) {
        setForm((prev) => ({
          ...prev,
          file_url: url,
          file_type: 'PDF',
        }));
      }
    } finally {
      setUploading(false);
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!form.doc_title.trim() || !form.file_url.trim()) {
      showWarning(
        isMarathi
          ? 'दस्तऐवजाचे नाव आणि फाइल लिंक आवश्यक आहे.'
          : 'Document title and file URL are required.'
      );
      return;
    }
    setSaving(true);
    try {
      await onAddDocument?.(form);
      setModalOpen(false);
      setForm({
        doc_title: '',
        doc_category: 'REGISTRATION',
        doc_year: String(new Date().getFullYear()),
        doc_date: new Date().toISOString().slice(0, 10),
        file_url: '',
        file_type: 'PDF',
        notes: '',
      });
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-2.5 text-xs">
      {/* Compact Filter + Add Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="relative flex-1 min-w-[180px]">
          <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={isMarathi ? 'दस्तऐवज शोधा...' : 'Search documents...'}
            className="w-full pl-8 pr-3 py-1.5 rounded-xl border border-slate-200 bg-white"
          />
        </div>

        <select
          value={categoryFilter}
          onChange={(e) => setCategoryFilter(e.target.value)}
          className="px-2.5 py-1.5 rounded-xl border border-slate-200 bg-white font-bold text-slate-700 cursor-pointer"
        >
          <option value="ALL">{isMarathi ? 'सर्व प्रकार' : 'All Types'}</option>
          {DOC_CATEGORIES.map((c) => (
            <option key={c} value={c}>{c}</option>
          ))}
        </select>

        <button
          type="button"
          onClick={() => setModalOpen(true)}
          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-extrabold cursor-pointer"
        >
          <Plus className="w-3.5 h-3.5" />
          <span>{isMarathi ? 'नवीन Doc' : 'Add Doc'}</span>
        </button>
      </div>

      {/* Cards Grid */}
      {filteredDocs.length === 0 ? (
        <div className="bg-white rounded-2xl border border-slate-200 p-6 text-center text-slate-400">
          <FolderOpen className="w-6 h-6 mx-auto mb-1 opacity-60" />
          {isMarathi ? 'कोणतेही दस्तऐवज नाहीत.' : 'No documents found.'}
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
          {filteredDocs.map((doc) => (
            <div
              key={doc.id}
              className="bg-white rounded-2xl border border-slate-200 p-3 flex flex-col justify-between gap-2"
            >
              <div className="flex items-start gap-2.5">
                <div className="w-8 h-8 rounded-xl bg-indigo-50 text-indigo-700 flex items-center justify-center shrink-0">
                  <FileText className="w-4 h-4" />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="font-extrabold text-slate-900 truncate">{doc.doc_title}</div>
                  <div className="flex items-center gap-2 text-[10px] text-slate-500 mt-0.5">
                    <span className="px-1.5 py-0.5 rounded bg-slate-100 font-bold text-slate-700">
                      {doc.doc_category || 'OTHER'}
                    </span>
                    {doc.doc_year ? <span>{doc.doc_year}</span> : null}
                    {doc.doc_date ? (
                      <span className="inline-flex items-center gap-0.5">
                        <Calendar className="w-3 h-3" />
                        {formatShortDate(doc.doc_date)}
                      </span>
                    ) : null}
                  </div>
                  {doc.notes ? (
                    <p className="text-[10px] text-slate-500 mt-1 line-clamp-1">{doc.notes}</p>
                  ) : null}
                </div>
              </div>

              <div className="flex items-center justify-between pt-2 border-t border-slate-100">
                {doc.file_url ? (
                  <button
                    type="button"
                    onClick={() => onPreview?.(doc.file_url, doc.doc_title)}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-800 text-[10px] font-bold cursor-pointer"
                  >
                    <Eye className="w-3 h-3" />
                    <span>{isMarathi ? 'पहा' : 'Preview'}</span>
                  </button>
                ) : (
                  <span className="text-[10px] text-slate-400">No file</span>
                )}

                <button
                  type="button"
                  onClick={() => onDeleteDocument?.(doc)}
                  className="p-1.5 rounded-lg border border-rose-200 text-rose-600 hover:bg-rose-50 cursor-pointer"
                  title={isMarathi ? 'हटवा' : 'Delete'}
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Compact Upload Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/50 flex items-center justify-center p-2.5">
          <div className="bg-white rounded-2xl border border-slate-200 w-full max-w-md shadow-xl overflow-hidden">
            <div className="px-4 py-2.5 border-b border-slate-100 flex items-center justify-between">
              <div className="font-extrabold text-sm text-slate-900">
                {isMarathi ? 'नवीन दस्तऐवज जोडा' : 'Add Society Document'}
              </div>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="p-1 rounded-lg text-slate-500 hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="p-4 space-y-2.5">
              <div>
                <label className="block text-[10px] font-bold text-slate-600 mb-1">
                  {isMarathi ? 'दस्तऐवजाचे नाव *' : 'Document Title *'}
                </label>
                <input
                  type="text"
                  value={form.doc_title}
                  onChange={(e) => setForm((p) => ({ ...p, doc_title: e.target.value }))}
                  placeholder="Registration Certificate / Audit Report..."
                  className="w-full px-2.5 py-1.5 rounded-xl border border-slate-200"
                />
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-[10px] font-bold text-slate-600 mb-1">
                    {isMarathi ? 'प्रकार' : 'Category'}
                  </label>
                  <select
                    value={form.doc_category}
                    onChange={(e) => setForm((p) => ({ ...p, doc_category: e.target.value }))}
                    className="w-full px-2.5 py-1.5 rounded-xl border border-slate-200"
                  >
                    {DOC_CATEGORIES.map((c) => (
                      <option key={c} value={c}>{c}</option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-[10px] font-bold text-slate-600 mb-1">
                    {isMarathi ? 'वर्ष' : 'Year'}
                  </label>
                  <input
                    type="text"
                    value={form.doc_year}
                    onChange={(e) => setForm((p) => ({ ...p, doc_year: e.target.value }))}
                    className="w-full px-2.5 py-1.5 rounded-xl border border-slate-200"
                  />
                </div>
              </div>

              <div>
                <label className="block text-[10px] font-bold text-slate-600 mb-1">
                  {isMarathi ? 'PDF / फोटो (Auto PDF ≤2MB)' : 'PDF / Image (Auto PDF ≤2MB)'}
                </label>
                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    value={form.file_url}
                    onChange={(e) => setForm((p) => ({ ...p, file_url: e.target.value }))}
                    placeholder="Drive URL..."
                    className="flex-1 px-2.5 py-1.5 rounded-xl border border-slate-200"
                  />
                  <label className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-indigo-50 text-indigo-700 font-bold cursor-pointer shrink-0">
                    {uploading ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <FileUp className="w-3.5 h-3.5" />
                    )}
                    <span>Upload</span>
                    <input
                      type="file"
                      accept="application/pdf,image/*"
                      className="hidden"
                      onChange={handleFileChange}
                    />
                  </label>
                </div>
              </div>

              <div>
                <label className="block text-[10px] font-bold text-slate-600 mb-1">
                  {isMarathi ? 'नोंद' : 'Notes'}
                </label>
                <input
                  type="text"
                  value={form.notes}
                  onChange={(e) => setForm((p) => ({ ...p, notes: e.target.value }))}
                  className="w-full px-2.5 py-1.5 rounded-xl border border-slate-200"
                />
              </div>

              <div className="pt-2 border-t border-slate-100 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="px-3 py-1.5 rounded-xl border border-slate-200 text-slate-700 font-bold cursor-pointer"
                >
                  {isMarathi ? 'रद्द' : 'Cancel'}
                </button>
                <button
                  type="submit"
                  disabled={saving || uploading}
                  className="px-4 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-extrabold cursor-pointer disabled:opacity-60"
                >
                  {saving ? (isMarathi ? 'जतन होत आहे...' : 'Saving...') : (isMarathi ? 'जतन करा' : 'Save')}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
