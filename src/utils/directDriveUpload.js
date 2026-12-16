// src/utils/directDriveUpload.js
import { supabase } from '../config/supabaseClient';
import { MAX_AGREEMENT_BYTES } from './agreementPdfHelper';

const DEFAULT_FOLDER_ID =
  import.meta.env.VITE_RENT_DRIVE_FOLDER_ID || '1_BhsTxRtEEFN4jZfdjAxMhrhsnjH-d1x';
const FUNCTION_NAME = 'google-workspace-bridge';

function blobToBase64(blob) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = String(reader.result || '');
      resolve(result.includes(',') ? result.split(',')[1] : result);
    };
    reader.onerror = () => reject(new Error('Failed to read file blob as base64'));
    reader.readAsDataURL(blob);
  });
}

/**
 * Uploads a PDF/file (<= 2 MB) to Google Drive via the deployed Supabase Edge Function
 * (`google-workspace-bridge`) using server-side Google OAuth Refresh Token.
 */
export async function uploadAgreementViaEdgeFunction({
  blob,
  base64 = '',
  fileName,
  mimeType = 'application/pdf',
  folderId = DEFAULT_FOLDER_ID,
}) {
  if (!blob) {
    throw new Error('File blob is missing');
  }

  if (blob.size > MAX_AGREEMENT_BYTES) {
    throw new Error(
      `Upload blocked: file size (${(blob.size / (1024 * 1024)).toFixed(
        2
      )} MB) exceeds the strict 2 MB limit.`
    );
  }

  const finalBase64 = base64 || (await blobToBase64(blob));
  const targetFolderId = String(folderId || DEFAULT_FOLDER_ID).trim();

  console.log('[DriveUpload] Invoking Edge Function:', {
    functionName: FUNCTION_NAME,
    fileName,
    mimeType,
    targetFolderId,
    sizeBytes: blob.size,
    sizeKb: (blob.size / 1024).toFixed(1),
  });

  const { data, error } = await supabase.functions.invoke(FUNCTION_NAME, {
    body: {
      action: 'upload_pdf',
      folderId: targetFolderId,
      fileName,
      mimeType,
      base64: finalBase64,
    },
  });

  if (error) {
    console.error('[DriveUpload] Edge Function invoke error:', {
      error,
      targetFolderId,
      fileName,
    });
    throw new Error(error.message || 'Edge Function invocation failed');
  }

  console.log('[DriveUpload] Edge Function response:', {
    ok: data?.ok,
    fileId: data?.id,
    fileName: data?.name,
    requestedFolderId: targetFolderId,
    returnedFolderId: data?.folderId,
    actualParentsOnDrive: data?.actualParents,
    matchedTargetFolder: Array.isArray(data?.actualParents)
      ? data.actualParents.includes(targetFolderId)
      : data?.folderId === targetFolderId,
    webViewLink: data?.webViewLink,
    rawError: data?.error,
  });

  if (!data?.ok) {
    throw new Error(data?.error || 'Google Drive upload failed via Edge Function');
  }

  return {
    ...data,
    folderId: data.folderId || targetFolderId,
  };
}

/**
 * Backward-compatible wrapper so existing callers of `uploadAgreementPdfDirect`
 * route through the Edge Function without needing browser OAuth accessToken.
 */
export async function uploadAgreementPdfDirect({
  blob,
  base64 = '',
  fileName,
  mimeType = 'application/pdf',
  folderId = DEFAULT_FOLDER_ID,
}) {
  return uploadAgreementViaEdgeFunction({
    blob,
    base64,
    fileName,
    mimeType,
    folderId,
  });
}
