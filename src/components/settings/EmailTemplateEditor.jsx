// src/components/settings/EmailTemplateEditor.jsx
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  Eye,
  FileText,
  Mail,
  Plus,
  RefreshCw,
  Save,
  Tag,
} from 'lucide-react';
import { supabase } from '../../config/supabaseClient';
import { useAuth } from '../../context/AuthContext';
import { useLanguage } from '../../context/LanguageContext';
import { renderTemplateString } from '../../utils/emailTemplateEngine';
import { showError, showSuccess, showWarning } from '../../utils/alert';

const MODULE_PLACEHOLDERS = {
  dues: [
    '{{society_name}}',
    '{{flat_no}}',
    '{{owner_name}}',
    '{{total_pending}}',
    '{{details_list}}',
  ],
  rent: [
    '{{society_name}}',
    '{{flat_no}}',
    '{{owner_name}}',
    '{{tenant_name}}',
    '{{end_date}}',
    '{{days_left}}',
    '{{period_label}}',
    '{{summary_list}}',
    '{{total_count}}',
  ],
  investments: [
    '{{society_name}}',
    '{{investment_title}}',
    '{{maturity_date}}',
    '{{days_left}}',
    '{{amount}}',
  ],
  general: [
    '{{society_name}}',
    '{{flat_no}}',
    '{{owner_name}}',
    '{{date}}',
    '{{details_list}}',
  ],
};

const SAMPLE_VARS = {
  society_name: 'Kokan Vaibhav Society',
  flat_no: '104',
  owner_name: 'Rajesh Kulkarni',
  tenant_name: 'Amit Deshmukh',
  total_pending: '₹2,000',
  details_list: '• NOC Charges: ₹2,000 (Pending)',
  end_date: '2026-12-31',
  days_left: '14',
  period_label: 'December 2026 (Next 15 Days)',
  summary_list: '• Flat 103 — Expires 2026-12-24\n• Flat 104 — Expires 2026-12-29',
  total_count: '2',
  investment_title: 'SBI Fixed Deposit #FD-108',
  maturity_date: '2027-01-15',
  amount: '₹2,50,000',
  date: '2026-12-17',
};

function createEmptyTemplate() {
  return {
    id: null,
    template_key: '',
    module_key: 'dues',
    title: '',
    subject: '',
    body_text: '',
    body_html: '',
    is_active: true,
  };
}

export default function EmailTemplateEditor() {
  const { user, profile } = useAuth();
  const { isMarathi } = useLanguage();

  const [templates, setTemplates] = useState([]);
  const [selectedKey, setSelectedKey] = useState('');
  const [form, setForm] = useState(createEmptyTemplate);
  const [isNew, setIsNew] = useState(false);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [showPreview, setShowPreview] = useState(false);

  const actorName = profile?.full_name || user?.email || 'Superadmin';

  const loadTemplates = useCallback(async () => {
    setLoading(true);
    const { data, error } = await supabase
      .from('email_templates')
      .select('*')
      .order('module_key', { ascending: true })
      .order('title', { ascending: true });

    setLoading(false);
    if (error) {
      showError(
        isMarathi ? 'टेम्पलेट्स लोड झाली नाहीत' : 'Failed to load templates',
        error.message
      );
      return;
    }

    const list = Array.isArray(data) ? data : [];
    setTemplates(list);

    if (list.length > 0 && !isNew) {
      const current =
        list.find((t) => t.template_key === selectedKey) || list[0];
      setSelectedKey(current.template_key);
      setForm({
        id: current.id,
        template_key: current.template_key || '',
        module_key: current.module_key || 'general',
        title: current.title || '',
        subject: current.subject || '',
        body_text: current.body_text || '',
        body_html: current.body_html || '',
        is_active: current.is_active !== false,
      });
    }
  }, [isMarathi, isNew, selectedKey]);

  useEffect(() => {
    loadTemplates();
  }, [loadTemplates]);

  const handleSelectTemplate = (tpl) => {
    setIsNew(false);
    setSelectedKey(tpl.template_key);
    setForm({
      id: tpl.id,
      template_key: tpl.template_key || '',
      module_key: tpl.module_key || 'general',
      title: tpl.title || '',
      subject: tpl.subject || '',
      body_text: tpl.body_text || '',
      body_html: tpl.body_html || '',
      is_active: tpl.is_active !== false,
    });
  };

  const handleStartNew = () => {
    setIsNew(true);
    setSelectedKey('');
    setForm(createEmptyTemplate());
  };

  const insertPlaceholder = (token) => {
    setForm((prev) => ({
      ...prev,
      body_text: prev.body_text ? `${prev.body_text} ${token}` : token,
    }));
  };

  const handleSave = async (e) => {
    e.preventDefault();

    const cleanKey = String(form.template_key || '')
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9_]+/g, '_')
      .replace(/^_+|_+$/g, '');

    if (!cleanKey || !form.title.trim() || !form.subject.trim() || !form.body_text.trim()) {
      showWarning(
        isMarathi ? 'माहिती अपूर्ण आहे' : 'Missing Fields',
        isMarathi
          ? 'Template Key, नाव, Subject आणि Body आवश्यक आहे.'
          : 'Template Key, Title, Subject, and Body are required.'
      );
      return;
    }

    setSaving(true);
    const payload = {
      template_key: cleanKey,
      module_key: form.module_key || 'general',
      title: form.title.trim(),
      subject: form.subject.trim(),
      body_text: form.body_text,
      body_html: form.body_html || '',
      is_active: Boolean(form.is_active),
      updated_by: actorName,
      updated_date: new Date().toISOString(),
    };

    const query = form.id
      ? supabase
          .from('email_templates')
          .update(payload)
          .eq('id', form.id)
          .select()
          .single()
      : supabase
          .from('email_templates')
          .insert(payload)
          .select()
          .single();

    const { data: saved, error } = await query;
    setSaving(false);

    if (error) {
      showError(
        isMarathi ? 'टेम्पलेट सेव्ह झाले नाही' : 'Save Failed',
        error.message
      );
      return;
    }

    setIsNew(false);
    setSelectedKey(saved.template_key);
    showSuccess(
      isMarathi ? 'ईमेल टेम्पलेट सेव्ह झाले' : 'Email template saved'
    );
    loadTemplates();
  };

  const placeholderList = useMemo(
    () => MODULE_PLACEHOLDERS[form.module_key] || MODULE_PLACEHOLDERS.general,
    [form.module_key]
  );

  const previewSubject = useMemo(
    () => renderTemplateString(form.subject, SAMPLE_VARS),
    [form.subject]
  );
  const previewBody = useMemo(
    () => renderTemplateString(form.body_text, SAMPLE_VARS),
    [form.body_text]
  );

  const labelCls = 'block text-[10px] font-bold text-slate-600 mb-0.5';
  const inputCls =
    'w-full px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-500/40';

  return (
    <div className="space-y-2.5 text-xs">
      {/* Top Bar */}
      <div className="bg-white rounded-xl border border-slate-200 px-3 py-2 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Mail className="w-4 h-4 text-indigo-600 shrink-0" />
          <span className="text-sm font-extrabold text-slate-900">
            {isMarathi ? 'ईमेल टेम्पलेट्स (Superadmin)' : 'Email Templates (Superadmin)'}
          </span>
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setShowPreview((p) => !p)}
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-700 font-bold cursor-pointer"
          >
            <Eye className="w-3.5 h-3.5" />
            <span>{isMarathi ? 'प्रिव्ह्यू' : 'Preview'}</span>
          </button>

          <button
            type="button"
            onClick={handleStartNew}
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white font-extrabold cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>{isMarathi ? 'नवीन' : 'New'}</span>
          </button>

          <button
            type="button"
            onClick={loadTemplates}
            className="p-1.5 rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50 cursor-pointer"
            title={isMarathi ? 'रिफ्रेश' : 'Refresh'}
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-2.5">
        {/* Template Selector List */}
        <div className="lg:col-span-4 bg-white rounded-xl border border-slate-200 p-2 space-y-1">
          <div className="text-[10px] font-extrabold text-slate-500 px-1.5 py-0.5 uppercase">
            {isMarathi ? 'उपलब्ध टेम्पलेट्स' : 'Saved Templates'}
          </div>

          {templates.length === 0 && !loading ? (
            <div className="p-4 text-center text-slate-400">
              {isMarathi ? 'कोणतेही टेम्पलेट नाही' : 'No templates found'}
            </div>
          ) : (
            templates.map((tpl) => {
              const active = !isNew && tpl.template_key === selectedKey;
              return (
                <button
                  key={tpl.id || tpl.template_key}
                  type="button"
                  onClick={() => handleSelectTemplate(tpl)}
                  className={`w-full text-left px-2.5 py-2 rounded-lg border transition flex items-center justify-between gap-2 cursor-pointer ${
                    active
                      ? 'bg-indigo-50 border-indigo-300 text-indigo-900'
                      : 'bg-white border-transparent hover:bg-slate-50 text-slate-800'
                  }`}
                >
                  <div className="min-w-0">
                    <div className="font-extrabold truncate flex items-center gap-1.5">
                      <FileText className="w-3.5 h-3.5 text-indigo-600 shrink-0" />
                      <span className="truncate">{tpl.title}</span>
                    </div>
                    <div className="text-[10px] text-slate-500 truncate mt-0.5">
                      {tpl.module_key} • {tpl.template_key}
                    </div>
                  </div>
                  {tpl.is_active !== false && (
                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                  )}
                </button>
              );
            })
          )}
        </div>

        {/* Editor / Preview Panel */}
        <div className="lg:col-span-8 bg-white rounded-xl border border-slate-200 p-3">
          {showPreview ? (
            <div className="space-y-2.5">
              <div className="flex items-center justify-between border-b border-slate-100 pb-2">
                <span className="font-extrabold text-slate-800">
                  {isMarathi ? 'सॅम्पल डेटासह प्रिव्ह्यू' : 'Live Preview (Sample Data)'}
                </span>
                <button
                  type="button"
                  onClick={() => setShowPreview(false)}
                  className="text-indigo-600 font-bold cursor-pointer"
                >
                  {isMarathi ? 'एडिटवर जा' : 'Back to Editor'}
                </button>
              </div>
              <div>
                <div className="text-[10px] font-bold text-slate-500">Subject</div>
                <div className="p-2 rounded-lg bg-slate-50 border border-slate-200 font-bold text-slate-900">
                  {previewSubject}
                </div>
              </div>
              <div>
                <div className="text-[10px] font-bold text-slate-500">Body</div>
                <pre className="p-2.5 rounded-lg bg-slate-50 border border-slate-200 whitespace-pre-wrap font-sans text-slate-800">
                  {previewBody}
                </pre>
              </div>
            </div>
          ) : (
            <form onSubmit={handleSave} className="space-y-2.5">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                <div>
                  <label className={labelCls}>Template Key *</label>
                  <input
                    type="text"
                    disabled={!isNew && Boolean(form.id)}
                    value={form.template_key}
                    onChange={(e) =>
                      setForm((f) => ({ ...f, template_key: e.target.value }))
                    }
                    placeholder="dues_reminder"
                    className={`${inputCls} font-mono disabled:bg-slate-100`}
                  />
                </div>

                <div>
                  <label className={labelCls}>
                    {isMarathi ? 'मॉड्यूल' : 'Module'}
                  </label>
                  <select
                    value={form.module_key}
                    onChange={(e) =>
                      setForm((f) => ({ ...f, module_key: e.target.value }))
                    }
                    className={`${inputCls} font-bold`}
                  >
                    <option value="dues">Dues</option>
                    <option value="rent">Rent / Expiry</option>
                    <option value="investments">Investments / FD</option>
                    <option value="general">General</option>
                  </select>
                </div>

                <div>
                  <label className={labelCls}>
                    {isMarathi ? 'टेम्पलेटचे नाव *' : 'Display Title *'}
                  </label>
                  <input
                    type="text"
                    value={form.title}
                    onChange={(e) => setForm((f) => ({ ...f, title: e.target.value }))}
                    placeholder="Pending Dues Reminder"
                    className={inputCls}
                  />
                </div>
              </div>

              <div>
                <label className={labelCls}>Subject *</label>
                <input
                  type="text"
                  value={form.subject}
                  onChange={(e) => setForm((f) => ({ ...f, subject: e.target.value }))}
                  placeholder="Pending Dues - Flat {{flat_no}}"
                  className={`${inputCls} font-semibold`}
                />
              </div>

              {/* Placeholders */}
              <div>
                <div className="flex items-center gap-1 text-[10px] font-bold text-slate-600 mb-1">
                  <Tag className="w-3 h-3 text-indigo-600" />
                  <span>
                    {isMarathi
                      ? 'क्लिक करून Placeholder जोडा:'
                      : 'Click to insert placeholder:'}
                  </span>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {placeholderList.map((token) => (
                    <button
                      key={token}
                      type="button"
                      onClick={() => insertPlaceholder(token)}
                      className="px-2 py-0.5 rounded-md bg-indigo-50 hover:bg-indigo-100 text-indigo-800 font-mono text-[10px] font-bold border border-indigo-200 cursor-pointer"
                    >
                      {token}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className={labelCls}>Body *</label>
                <textarea
                  rows={7}
                  value={form.body_text}
                  onChange={(e) => setForm((f) => ({ ...f, body_text: e.target.value }))}
                  className={`${inputCls} font-sans`}
                />
              </div>

              <div className="flex items-center justify-between pt-1">
                <label className="inline-flex items-center gap-1.5 font-bold text-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={form.is_active}
                    onChange={(e) =>
                      setForm((f) => ({ ...f, is_active: e.target.checked }))
                    }
                    className="rounded border-slate-300 text-indigo-600"
                  />
                  <span>{isMarathi ? 'सक्रिय (Active)' : 'Active'}</span>
                </label>

                <button
                  type="submit"
                  disabled={saving}
                  className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 disabled:opacity-60 text-white font-extrabold cursor-pointer"
                >
                  <Save className="w-3.5 h-3.5" />
                  <span>
                    {saving
                      ? isMarathi
                        ? 'सेव्ह होत आहे...'
                        : 'Saving...'
                      : isMarathi
                      ? 'टेम्पलेट जतन करा'
                      : 'Save Template'}
                  </span>
                </button>
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
