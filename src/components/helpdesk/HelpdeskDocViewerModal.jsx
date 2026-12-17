// src/components/helpdesk/HelpdeskDocViewerModal.jsx
import React from 'react';
import { Eye, X } from 'lucide-react';
import { useLanguage } from '../../context/LanguageContext';

function toEmbeddablePreviewUrl(rawUrl) {
  const url = String(rawUrl || '').trim();
  if (!url) return '';

  // Convert Google Drive view/open URL to /preview for inline viewing
  const fileMatch = url.match(/\/file\/d\/([^/]+)/);
  if (fileMatch?.[1]) {
    return `https://drive.google.com/file/d/${fileMatch[1]}/preview`;
  }
  const idParamMatch = url.match(/[?&]id=([^&]+)/);
  if (idParamMatch?.[1]) {
    return `https://drive.google.com/file/d/${idParamMatch[1]}/preview`;
  }
  return url;
}

export default function HelpdeskDocViewerModal({
  open,
  onClose,
  docUrl = '',
  title = '',
}) {
  const { isMarathi } = useLanguage();

  if (!open || !docUrl) return null;

  const embedUrl = toEmbeddablePreviewUrl(docUrl);

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-2xs flex items-center justify-center p-2 sm:p-4">
      <div className="w-full max-w-3xl h-[82vh] rounded-2xl bg-white border border-slate-200 shadow-2xl overflow-hidden flex flex-col text-xs">
        <div className="px-4 py-2.5 bg-slate-900 text-white flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <Eye className="w-4 h-4 text-sky-400 shrink-0" />
            <span className="font-extrabold truncate">
              {title || (isMarathi ? 'दस्तऐवज पाहणी' : 'Document Viewer')}
            </span>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1 rounded-full bg-white/15 hover:bg-white/25 cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 bg-slate-100">
          <iframe
            src={embedUrl}
            title={title || 'Helpdesk Document'}
            className="w-full h-full border-0"
            allow="autoplay"
          />
        </div>
      </div>
    </div>
  );
}
