// src/components/permissions/CustomRoleModal.jsx
import React, { useState } from 'react';
import { UserPlus, X } from 'lucide-react';
import { supabase } from '../../config/supabaseClient';
import { ROLES } from '../../config/modulePermissions';
import { showError, showSuccess, showWarning } from '../../utils/alert';

export default function CustomRoleModal({
  open,
  onClose,
  existingRoleNames = [],
  isMarathi,
  isSuperadmin,
  onRoleCreated,
}) {
  const [roleName, setRoleName] = useState('');
  const [labelMr, setLabelMr] = useState('');
  const [labelEn, setLabelEn] = useState('');
  const [description, setDescription] = useState('');
  const [saving, setSaving] = useState(false);

  if (!open) return null;

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!isSuperadmin) {
      showError(
        isMarathi ? 'परवानगी नाही' : 'Permission Denied',
        isMarathi ? 'फक्त Superadmin नवीन रोल तयार करू शकतात.' : 'Only Superadmin can create custom roles.'
      );
      return;
    }

    const cleanSlug = roleName
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9_]+/g, '_')
      .replace(/^_+|_+$/g, '');

    if (!cleanSlug) {
      showWarning(
        isMarathi ? 'रोलचे नाव आवश्यक आहे' : 'Role Name Required',
        isMarathi ? 'उदा. letters_handler किंवा dues_collector असे नाव टाका.' : 'Enter a role slug like letters_handler.'
      );
      return;
    }

    const reservedLower = new Set([
      ...Object.values(ROLES).map((r) => String(r).toLowerCase()),
      ...existingRoleNames.map((r) => String(r).toLowerCase()),
    ]);

    if (reservedLower.has(cleanSlug)) {
      showWarning(
        isMarathi ? 'रोल आधीच अस्तित्वात आहे' : 'Role Already Exists',
        isMarathi ? 'कृपया वेगळे रोल नाव निवडा.' : 'Please choose a different role name.'
      );
      return;
    }

    setSaving(true);
    const { data, error } = await supabase
      .from('custom_roles')
      .insert({
        role_name: cleanSlug,
        label_mr: labelMr.trim() || cleanSlug,
        label_en: labelEn.trim() || cleanSlug,
        description: description.trim() || null,
        is_system: false,
      })
      .select()
      .single();

    setSaving(false);

    if (error) {
      showError(isMarathi ? 'रोल तयार झाला नाही' : 'Failed to Create Role', error.message);
      return;
    }

    setRoleName('');
    setLabelMr('');
    setLabelEn('');
    setDescription('');
    showSuccess(
      isMarathi ? 'नवीन रोल तयार झाला' : 'Custom Role Created',
      cleanSlug
    );
    onClose();
    if (typeof onRoleCreated === 'function') onRoleCreated(data);
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-2xs flex items-center justify-center p-3">
      <form
        onSubmit={handleSubmit}
        className="w-full max-w-md rounded-3xl bg-white border-2 border-indigo-400 shadow-2xl overflow-hidden text-xs"
      >
        <div className="px-4 py-3 bg-gradient-to-r from-indigo-600 to-violet-600 text-white flex items-center justify-between">
          <div className="flex items-center gap-2">
            <UserPlus className="w-4 h-4" />
            <span className="text-sm font-extrabold">
              {isMarathi ? 'नवीन कस्टम रोल तयार करा' : 'Create Custom Role'}
            </span>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1 rounded-full bg-white/20 hover:bg-white/30 text-white cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-4 space-y-2.5">
          <div>
            <label className="block font-bold text-slate-700 mb-1">
              {isMarathi ? 'रोल की / नाव (इंग्रजी slug) *' : 'Role Key / Slug *'}
            </label>
            <input
              type="text"
              autoFocus
              value={roleName}
              onChange={(e) => setRoleName(e.target.value)}
              placeholder="letters_handler / dues_collector"
              className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 font-bold"
            />
          </div>

          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="block font-bold text-slate-700 mb-1">
                {isMarathi ? 'मराठी नाव' : 'Marathi Label'}
              </label>
              <input
                type="text"
                value={labelMr}
                onChange={(e) => setLabelMr(e.target.value)}
                placeholder="पत्रव्यवहार प्रतिनिधी"
                className="w-full px-3 py-1.5 rounded-xl border border-slate-200 bg-slate-50"
              />
            </div>

            <div>
              <label className="block font-bold text-slate-700 mb-1">
                {isMarathi ? 'इंग्रजी नाव' : 'English Label'}
              </label>
              <input
                type="text"
                value={labelEn}
                onChange={(e) => setLabelEn(e.target.value)}
                placeholder="Letters Staff"
                className="w-full px-3 py-1.5 rounded-xl border border-slate-200 bg-slate-50"
              />
            </div>
          </div>

          <div>
            <label className="block font-bold text-slate-700 mb-1">
              {isMarathi ? 'वर्णन (ऐच्छिक)' : 'Description (Optional)'}
            </label>
            <input
              type="text"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder={
                isMarathi
                  ? 'उदा. फक्त Letters मॉड्यूल View/Edit साठी'
                  : 'e.g. View/Edit access for Letters module only'
              }
              className="w-full px-3 py-1.5 rounded-xl border border-slate-200 bg-slate-50"
            />
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="px-3.5 py-1.5 rounded-xl bg-slate-100 text-slate-700 font-bold cursor-pointer"
            >
              {isMarathi ? 'रद्द करा' : 'Cancel'}
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-4 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 disabled:opacity-60 text-white font-extrabold cursor-pointer"
            >
              {saving
                ? isMarathi ? 'तयार होत आहे...' : 'Creating...'
                : isMarathi ? 'रोल तयार करा' : 'Create Role'}
            </button>
          </div>
        </div>
      </form>
    </div>
  );
}
