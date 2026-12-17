// src/utils/directDriveUpload.js
import { MAX_AGREEMENT_BYTES } from './agreementPdfHelper';

import { buildRenderedEmail } from './emailTemplateEngine';

export const SOCIETY_DRIVE_ROOT_ID =
  import.meta.env.VITE_SOCIETY_DRIVE_ROOT_ID ||
  import.meta.env.VITE_RENT_DRIVE_FOLDER_ID ||
  '1_BhsTxRtEEFN4jZfdjAxMhrhsnjH-d1x';

export const DRIVE_FOLDERS = Object.freeze({
  RENT_AGREEMENT: 'Rent Agreement',
  OWNER_NAME_CHANGE: 'Owner Name Change',
  LETTERS: 'Letters',
  SOCIETY_DOCUMENTS: 'Society Documents',
  GENERAL: 'General',
});

const GAS_WEBAPP_URL = import.meta.env.VITE_GAS_WEBAPP_URL || '';

function blobToBase64(blob) {
  return new Promise((resolve, reject) => {
    if (!blob) {
      reject(new Error('File blob is missing'));
      return;
    }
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
 * Builds clean subfolder path inside Kokan_Vaibhav_Society_App root folder.
 * Example: buildDriveSubPath(DRIVE_FOLDERS.RENT_AGREEMENT, '2026') -> "Rent Agreement/2026"
 */
export function buildDriveSubPath(folderName, year = '') {
  const cleanFolder = String(folderName || DRIVE_FOLDERS.GENERAL).trim();
  const cleanYear = String(year || '')
    .split(',')[0]
    .trim()
    .replace(/[^0-9]/g, '');

  return cleanYear ? `${cleanFolder}/${cleanYear}` : cleanFolder;
}

/**
 * Global Google Apps Script Drive + Email bridge.
 */
export async function uploadToGoogleDriveViaScript({
  blob = null,
  base64 = '',
  fileName,
  mimeType = 'application/pdf',
  folderId = '',
  parentFolderId = '',
  subFolderName = '',
  moduleKey = 'general',
  makeAnyoneView = false,
  email = null,
}) {
  if (!GAS_WEBAPP_URL) {
    throw new Error('VITE_GAS_WEBAPP_URL is not set in environment variables');
  }

  if (blob && blob.size > MAX_AGREEMENT_BYTES) {
    throw new Error(
      `Upload blocked: file size (${(blob.size / (1024 * 1024)).toFixed(
        2
      )} MB) exceeds the strict 2 MB limit.`
    );
  }

  const finalBase64 = base64 || (blob ? await blobToBase64(blob) : '');
  if (!finalBase64) {
    throw new Error('Missing base64 data for upload.');
  }

  const resolvedParentFolderId = String(
    parentFolderId || folderId || SOCIETY_DRIVE_ROOT_ID
  ).trim();

  const response = await fetch(GAS_WEBAPP_URL, {
    method: 'POST',
    headers: {
      'Content-Type': 'text/plain;charset=utf-8',
    },
    body: JSON.stringify({
      action: email ? 'upload_and_notify' : 'upload',
      moduleKey,
      parentFolderId: resolvedParentFolderId,
      subFolderName: subFolderName || undefined,
      fileName,
      mimeType,
      base64: finalBase64,
      makeAnyoneView,
      email,
    }),
  });

  const rawText = await response.text();
  let data;
  try {
    data = JSON.parse(rawText);
  } catch {
    throw new Error('Invalid JSON response from Google Apps Script Web App');
  }

  if (!response.ok || !data?.ok) {
    throw new Error(data?.error || 'Google Drive upload failed via Apps Script');
  }

  const uploadInfo = data.upload || data;
  return {
    ...uploadInfo,
    id: uploadInfo?.id || null,
    name: uploadInfo?.name || fileName,
    folderId: uploadInfo?.folderId || resolvedParentFolderId,
    webViewLink: uploadInfo?.webViewLink || null,
    previewUrl:
      uploadInfo?.previewUrl ||
      (uploadInfo?.id
        ? `https://drive.google.com/file/d/${uploadInfo.id}/preview`
        : uploadInfo?.webViewLink || null),
  };
}

export async function uploadAgreementViaEdgeFunction({
  blob,
  base64 = '',
  fileName,
  mimeType = 'application/pdf',
  folderId = SOCIETY_DRIVE_ROOT_ID,
  subFolderName = '',
  moduleKey = 'rent',
}) {
  return uploadToGoogleDriveViaScript({
    blob,
    base64,
    fileName,
    mimeType,
    parentFolderId: folderId,
    subFolderName,
    moduleKey,
  });
}

export async function uploadAgreementPdfDirect({
  blob,
  base64 = '',
  fileName,
  mimeType = 'application/pdf',
  folderId = SOCIETY_DRIVE_ROOT_ID,
  subFolderName = '',
  moduleKey = 'rent',
}) {
  return uploadToGoogleDriveViaScript({
    blob,
    base64,
    fileName,
    mimeType,
    parentFolderId: folderId,
    subFolderName,
    moduleKey,
  });
}

/**
 * Renders a saved template from Supabase and sends via Google Apps Script (`VITE_GAS_WEBAPP_URL`).
 * Intended for Superadmin / controlled reminder flows.
 */
export async function sendTemplatedEmailViaScript({
  templateKey,
  to,
  cc = '',
  variables = {},
  moduleKey = 'general',
}) {
  if (!GAS_WEBAPP_URL) {
    throw new Error('VITE_GAS_WEBAPP_URL is not set in environment variables');
  }
  if (!to || !String(to).includes('@')) {
    throw new Error('Valid recipient email address is required');
  }

  const rendered = await buildRenderedEmail({ templateKey, variables });

  const response = await fetch(GAS_WEBAPP_URL, {
    method: 'POST',
    headers: {
      'Content-Type': 'text/plain;charset=utf-8',
    },
    body: JSON.stringify({
      action: 'email',
      moduleKey,
      email: {
        to: String(to).trim(),
        cc: cc ? String(cc).trim() : undefined,
        subject: rendered.subject,
        body: rendered.bodyText,
        htmlBody: rendered.bodyHtml || undefined,
      },
    }),
  });

  const rawText = await response.text();
  let data;
  try {
    data = JSON.parse(rawText);
  } catch {
    throw new Error('Invalid JSON response from Google Apps Script Web App');
  }

  if (!response.ok || !data?.ok) {
    throw new Error(data?.error || 'Failed to send email via Google Apps Script');
  }

  return data.email || { sent: true, to };
}