// src/utils/emailTemplateEngine.js
import { supabase } from '../config/supabaseClient';

/**
 * Replaces {{placeholder}} tokens in subject or body using a data map.
 * Any missing key safely becomes '' so broken tokens never leak into emails.
 */
export function renderTemplateString(templateStr = '', variables = {}) {
  return String(templateStr || '').replace(/\{\{\s*([a-zA-Z0-9_]+)\s*\}\}/g, (_, key) => {
    const val = variables[key];
    return val === undefined || val === null ? '' : String(val);
  });
}

function plainTextToSimpleHtml(text = '') {
  const escaped = String(text || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');

  return `<div style="font-family:Arial,sans-serif;white-space:pre-line;line-height:1.6;color:#0f172a;">${escaped}</div>`;
}

/**
 * Fetches active template by key from Supabase `email_templates`.
 */
export async function getEmailTemplateByKey(templateKey) {
  const { data, error } = await supabase
    .from('email_templates')
    .select('*')
    .eq('template_key', templateKey)
    .eq('is_active', true)
    .maybeSingle();

  if (error) {
    throw new Error(`Template fetch failed (${templateKey}): ${error.message}`);
  }
  return data || null;
}

/**
 * Builds rendered { subject, bodyText, bodyHtml, template } for any module.
 */
export async function buildRenderedEmail({ templateKey, variables = {} }) {
  const tpl = await getEmailTemplateByKey(templateKey);
  if (!tpl) {
    throw new Error(`Active email template not found for key: "${templateKey}"`);
  }

  const rawHtml =
    tpl.body_html && String(tpl.body_html).trim()
      ? tpl.body_html
      : plainTextToSimpleHtml(tpl.body_text);

  return {
    template: tpl,
    subject: renderTemplateString(tpl.subject, variables),
    bodyText: renderTemplateString(tpl.body_text, variables),
    bodyHtml: renderTemplateString(rawHtml, variables),
  };
}
