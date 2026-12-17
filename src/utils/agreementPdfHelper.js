// src/utils/agreementPdfHelper.js
import { jsPDF } from 'jspdf';

export const MAX_AGREEMENT_BYTES = 2 * 1024 * 1024; // Strict 2 MB cap

function readFileAsDataUrl(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = () => reject(new Error('Failed to read file'));
    reader.readAsDataURL(file);
  });
}

function blobToBase64(blob) {
  return new Promise((resolve, reject) => {
    if (!blob) {
      reject(new Error('No blob available for base64 conversion'));
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const raw = String(reader.result || '');
      resolve(raw.includes(',') ? raw.split(',')[1] : raw);
    };
    reader.onerror = () => reject(new Error('Failed to convert blob to base64'));
    reader.readAsDataURL(blob);
  });
}

function loadImage(dataUrl) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Failed to load image'));
    img.src = dataUrl;
  });
}

function formatSizeKb(bytes) {
  return `${(Number(bytes || 0) / 1024).toFixed(1)} KB (${(
    Number(bytes || 0) /
    (1024 * 1024)
  ).toFixed(2)} MB)`;
}

/**
 * Compresses an image file in the browser so text stays readable
 * while keeping size lightweight.
 */
export async function compressAgreementImage(
  file,
  { maxWidth = 1350, quality = 0.72 } = {}
) {
  const rawDataUrl = await readFileAsDataUrl(file);
  const img = await loadImage(rawDataUrl);

  const scale = img.width > maxWidth ? maxWidth / img.width : 1;
  const targetW = Math.max(1, Math.round(img.width * scale));
  const targetH = Math.max(1, Math.round(img.height * scale));

  const canvas = document.createElement('canvas');
  canvas.width = targetW;
  canvas.height = targetH;

  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, targetW, targetH);
  ctx.drawImage(img, 0, 0, targetW, targetH);

  const dataUrl = canvas.toDataURL('image/jpeg', quality);

  console.log('[AgreementPDF] Compressed image:', {
    originalName: file.name,
    originalSize: formatSizeKb(file.size),
    dimensions: `${targetW}x${targetH}`,
    quality,
    compressedDataUrlKb: ((dataUrl.length * 0.75) / 1024).toFixed(1),
  });

  return { dataUrl, width: targetW, height: targetH };
}

/**
 * Builds naming format matching Drive records:
 * Agreement_<Year>_Flat-<FlatNo>_ID-<RecordCode>.pdf
 */
export function buildAgreementPdfName({
  year,
  flatNo,
  recordCode,
  prefix = 'Agreement',
}) {
  const cleanPrefix =
    String(prefix || 'Agreement')
      .trim()
      .replace(/[^a-zA-Z0-9_-]/g, '') || 'Agreement';

  const cleanYear =
    String(year || new Date().getFullYear())
      .split(',')[0]
      .trim()
      .replace(/[^0-9]/g, '') || String(new Date().getFullYear());

  const cleanFlat = String(flatNo || 'General')
    .trim()
    .replace(/\s+/g, '-')
    .replace(/[^a-zA-Z0-9_-]/g, '');

  const cleanCode = String(recordCode || `R-${cleanFlat}-${Date.now()}`)
    .trim()
    .replace(/\s+/g, '-')
    .replace(/[^a-zA-Z0-9_-]/g, '');

  return `${cleanPrefix}_${cleanYear}_Flat-${cleanFlat}_ID-${cleanCode}.pdf`;
}

async function renderImagesToPdfBlob(imageFiles, { maxWidth, quality }) {
  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4',
  });

  const pageW = doc.internal.pageSize.getWidth();
  const pageH = doc.internal.pageSize.getHeight();
  const margin = 8;
  const maxW = pageW - margin * 2;
  const maxH = pageH - margin * 2;

  for (let i = 0; i < imageFiles.length; i += 1) {
    if (i > 0) doc.addPage();

    const { dataUrl, width, height } = await compressAgreementImage(imageFiles[i], {
      maxWidth,
      quality,
    });

    const ratio = Math.min(maxW / width, maxH / height);
    const drawW = width * ratio;
    const drawH = height * ratio;
    const x = (pageW - drawW) / 2;
    const y = margin;

    doc.addImage(dataUrl, 'JPEG', x, y, drawW, drawH, undefined, 'FAST');
  }

  return doc.output('blob');
}

/**
 * Prepares a single PDF <= 2 MB from either:
 * - 1 existing PDF file (<= 2 MB), OR
 * - 1 or more page photos (JPG/PNG) compressed & combined onto A4 pages (<= 2 MB).
 */
export async function buildAgreementPdfFromInputs({
  files,
  year,
  flatNo,
  recordCode,
  prefix = 'Agreement',
  maxBytes = MAX_AGREEMENT_BYTES,
}) {
  const list = Array.from(files || []);
  console.log('[AgreementPDF] Selected inputs:', {
    count: list.length,
    flatNo,
    year,
    recordCode,
    maxBytes,
    files: list.map((f) => ({ name: f.name, type: f.type, size: formatSizeKb(f.size) })),
  });

  if (list.length === 0) {
    throw new Error('No document or page photos selected');
  }

  const fileName = buildAgreementPdfName({ year, flatNo, recordCode, prefix });

  // Direct PDF upload: enforce strict 2 MB limit
  if (list.length === 1 && list[0].type === 'application/pdf') {
    const pdfFile = list[0];
    if (pdfFile.size > maxBytes) {
      console.warn('[AgreementPDF] Blocked PDF > 2 MB:', {
        fileName,
        size: formatSizeKb(pdfFile.size),
      });
      throw new Error(
        `PDF size (${formatSizeKb(pdfFile.size)}) exceeds the 2 MB limit. Please compress the PDF to under 2 MB.`
      );
    }

    const dataUrl = await readFileAsDataUrl(pdfFile);
    const base64 = String(dataUrl).split(',')[1] || '';

    console.log('[AgreementPDF] Ready direct PDF (<= 2 MB):', {
      fileName,
      size: formatSizeKb(pdfFile.size),
    });

    return {
      fileName,
      mimeType: 'application/pdf',
      blob: pdfFile,
      base64,
      sizeBytes: pdfFile.size,
      pageCount: 1,
      sourceType: 'pdf',
    };
  }

  // Image photos -> compress & merge into A4 PDF within 2 MB
  const imageFiles = list.filter((f) => String(f.type || '').startsWith('image/'));
  if (imageFiles.length === 0) {
    throw new Error('Please choose a PDF or image files (JPG/PNG)');
  }

  const attempts = [
    { maxWidth: 1350, quality: 0.72 },
    { maxWidth: 1150, quality: 0.62 },
    { maxWidth: 960, quality: 0.52 },
    { maxWidth: 800, quality: 0.45 },
  ];

  let finalBlob = null;
  for (let idx = 0; idx < attempts.length; idx += 1) {
    const cfg = attempts[idx];
    const candidateBlob = await renderImagesToPdfBlob(imageFiles, cfg);
    console.log(`[AgreementPDF] Attempt ${idx + 1} (${cfg.maxWidth}px, q=${cfg.quality}):`, {
      fileName,
      size: formatSizeKb(candidateBlob.size),
      within2Mb: candidateBlob.size <= maxBytes,
    });

    finalBlob = candidateBlob;
    if (candidateBlob.size <= maxBytes) {
      break;
    }
  }

  if (!finalBlob || finalBlob.size > maxBytes) {
    throw new Error(
      `Even after compression, file size (${formatSizeKb(
        finalBlob?.size || 0
      )}) exceeds the strict 2 MB limit. Please select fewer pages or lower-resolution photos.`
    );
  }

  const base64 = await blobToBase64(finalBlob);

  return {
    fileName,
    mimeType: 'application/pdf',
    blob: finalBlob,
    base64,
    sizeBytes: finalBlob.size,
    pageCount: imageFiles.length,
    sourceType: 'images_to_pdf',
  };
}
