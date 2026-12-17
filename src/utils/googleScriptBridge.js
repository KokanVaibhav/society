// src/utils/googleScriptBridge.js

const GLOBAL_SCRIPT_URL = import.meta.env.VITE_GAS_WEBAPP_URL || '';

/**
 * Global bridge to upload files (and/or send email) via Google Apps Script.
 * Frontend controls folderId, subFolderName, fileName, base64, and optional email payload.
 */
export async function uploadToGoogleDriveViaScript({
  moduleKey = 'general',
  folderId = '',
  parentFolderId = '',
  subFolderName = '',
  fileName,
  mimeType = 'application/pdf',
  base64,
  makeAnyoneView = false,
  email = null,
}) {
  if (!GLOBAL_SCRIPT_URL) {
    throw new Error('VITE_GAS_WEBAPP_URL is not configured in environment variables.');
  }
  if (!base64) {
    throw new Error('Missing base64 data for upload.');
  }

  // Note: Apps Script web apps respond best with text/plain to avoid unnecessary preflight blocks
  const res = await fetch(GLOBAL_SCRIPT_URL, {
    method: 'POST',
    headers: {
      'Content-Type': 'text/plain;charset=utf-8',
    },
    body: JSON.stringify({
      action: email ? 'upload_and_notify' : 'upload',
      moduleKey,
      folderId: folderId || undefined,
      parentFolderId: parentFolderId || undefined,
      subFolderName: subFolderName || undefined,
      fileName,
      mimeType,
      base64,
      makeAnyoneView,
      email,
    }),
  });

  const text = await res.text();
  let json;
  try {
    json = JSON.parse(text);
  } catch {
    throw new Error('Invalid response from Google Script Web App.');
  }

  if (!res.ok || !json?.ok) {
    throw new Error(json?.error || 'Google Script upload failed.');
  }

  return json.upload;
}

/**
 * Global helper to send email via Google Apps Script without file upload.
 */
export async function sendEmailViaGoogleScript({
  moduleKey = 'general',
  to,
  cc = '',
  subject,
  body,
  htmlBody = '',
}) {
  if (!GLOBAL_SCRIPT_URL) {
    throw new Error('VITE_GAS_WEBAPP_URL is not configured in environment variables.');
  }

  const res = await fetch(GLOBAL_SCRIPT_URL, {
    method: 'POST',
    headers: {
      'Content-Type': 'text/plain;charset=utf-8',
    },
    body: JSON.stringify({
      action: 'email',
      moduleKey,
      email: { to, cc, subject, body, htmlBody },
    }),
  });

  const text = await res.text();
  const json = JSON.parse(text);
  if (!res.ok || !json?.ok) {
    throw new Error(json?.error || 'Google Script email failed.');
  }
  return json.email;
}
