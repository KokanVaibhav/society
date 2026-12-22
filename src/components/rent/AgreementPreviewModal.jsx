// src/components/rent/AgreementPreviewModal.jsx
import React, { useState, useEffect } from 'react';
import { ExternalLink, RotateCcw, X, ZoomIn, ZoomOut } from 'lucide-react';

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

export default function AgreementPreviewModal({ previewDoc, onClose, isMarathi }) {
  const [zoom, setZoom] = useState(1);

  useEffect(() => {
    setZoom(1);
  }, [previewDoc?.url]);

  if (!previewDoc) return null;

  const embedInfo = getEmbedUrl(previewDoc.url);

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-2xs flex items-center justify-center p-2.5 sm:p-4">
      <div className="w-full max-w-4xl h-[88vh] rounded-2xl bg-white shadow-2xl border border-slate-300 flex flex-col overflow-hidden">
        <div className="px-3.5 py-2.5 bg-slate-900 text-white flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="font-extrabold truncate flex-1 min-w-0">
            {previewDoc.title}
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
              href={previewDoc.url}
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
              onClick={onClose}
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
                alt={previewDoc.title}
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
              title={previewDoc.title}
              className="w-full h-full border-0 bg-white"
              allow="autoplay"
            />
          )}
        </div>
      </div>
    </div>
  );
}
