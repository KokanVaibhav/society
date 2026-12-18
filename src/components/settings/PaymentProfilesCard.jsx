// src/components/settings/PaymentProfilesCard.jsx
import React, { useCallback, useEffect, useState } from 'react';
import {
  Landmark,
  Plus,
  Save,
  Trash2,
  Pencil,
  CheckCircle2,
  XCircle,
  X,
  Copy,
  RefreshCw,
} from 'lucide-react';
import { supabase } from '../../config/supabaseClient';
import { showError, showSuccess, showWarning } from '../../utils/alert';

const UPI_STORAGE_KEY = 'kv_society_upi_settings_v1';
const DRAFT_STORAGE_KEY = 'kv_payment_profile_modal_draft_v1';

function buildEmptyProfile(profileKey = '') {
  return {
    id: null,
    profile_key: profileKey,
    label: '',
    payee_name: '',
    mobile_no: '',
    upi_id: '',
    bank_name: '',
    account_no: '',
    ifsc_code: '',
    whatsapp_no: '',
    is_active: true,
  };
}

function readSavedDraft() {
  try {
    const raw = sessionStorage.getItem(DRAFT_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object' || !parsed.modalOpen) return null;
    return {
      modalOpen: true,
      editingKey: parsed.editingKey || null,
      draft: { ...buildEmptyProfile(''), ...(parsed.draft || {}) },
    };
  } catch {
    return null;
  }
}

function writeSavedDraft(payload) {
  try {
    if (!payload) {
      sessionStorage.removeItem(DRAFT_STORAGE_KEY);
      return;
    }
    sessionStorage.setItem(DRAFT_STORAGE_KEY, JSON.stringify(payload));
  } catch {
    // ignore storage quota/privacy errors
  }
}

function readLocalFallback() {
  try {
    const raw = localStorage.getItem(UPI_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!parsed?.upiId && !parsed?.payeeName) return [];
    return [
      {
        ...buildEmptyProfile('default'),
        label: 'Default (All Dues)',
        payee_name: parsed.payeeName || 'KV Society',
        upi_id: parsed.upiId || '',
        whatsapp_no: parsed.whatsappNo || '',
      },
    ];
  } catch {
    return [];
  }
}

export default function PaymentProfilesCard({ isMarathi, isSuperadmin }) {
  const savedDraft = readSavedDraft();

  const [profiles, setProfiles] = useState([]);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [dbReady, setDbReady] = useState(true);

  const [modalOpen, setModalOpen] = useState(() => Boolean(savedDraft?.modalOpen));
  const [editingKey, setEditingKey] = useState(() => savedDraft?.editingKey || null);
  const [draft, setDraft] = useState(() => savedDraft?.draft || buildEmptyProfile(''));

  const loadProfiles = useCallback(async () => {
    setLoading(true);
    const { data, error } = await supabase
      .from('payment_profiles')
      .select('*')
      .order('profile_key', { ascending: true });
    setLoading(false);

    if (error) {
      setDbReady(false);
      setProfiles(readLocalFallback());
      return;
    }

    setDbReady(true);
    setProfiles(Array.isArray(data) ? data : []);
  }, []);

  useEffect(() => {
    loadProfiles();
  }, [loadProfiles]);

  // Persist open modal & draft across tab/app switches so copy-paste never closes/loses work
  useEffect(() => {
    if (!modalOpen) {
      writeSavedDraft(null);
      return;
    }
    writeSavedDraft({
      modalOpen: true,
      editingKey,
      draft,
    });
  }, [modalOpen, editingKey, draft]);

  const openCreateModal = () => {
    if (!isSuperadmin) return;
    const hasDefault = profiles.some((p) => p.profile_key === 'default');
    const nextDraft = buildEmptyProfile(hasDefault ? '' : 'default');
    setEditingKey(null);
    setDraft(nextDraft);
    setModalOpen(true);
    writeSavedDraft({ modalOpen: true, editingKey: null, draft: nextDraft });
  };

  const openEditModal = (item) => {
    if (!isSuperadmin) return;
    const nextDraft = { ...buildEmptyProfile(item.profile_key), ...item };
    setEditingKey(item.profile_key);
    setDraft(nextDraft);
    setModalOpen(true);
    writeSavedDraft({ modalOpen: true, editingKey: item.profile_key, draft: nextDraft });
  };

  const closeModal = () => {
    if (saving) return;
    setModalOpen(false);
    setEditingKey(null);
    writeSavedDraft(null);
  };

  const handleCopy = (val) => {
    if (!val) return;
    navigator.clipboard?.writeText(val);
    showSuccess(isMarathi ? 'कॉपी झाले' : 'Copied', val);
  };

  const handleSave = async (e) => {
    e.preventDefault();
    if (!isSuperadmin) {
      showError(
        isMarathi ? 'परवानगी नाही' : 'Permission Denied',
        isMarathi
          ? 'फक्त Superadmin UPI व बँक तपशील सेव्ह करू शकतात.'
          : 'Only Superadmin can save UPI & bank profiles.'
      );
      return;
    }

    const cleanKey = String(draft.profile_key || '')
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9_]+/g, '_')
      .replace(/^_+|_+$/g, '');
    const cleanUpi = String(draft.upi_id || '').trim();
    const cleanPayee = String(draft.payee_name || '').trim();

    if (!cleanKey || !cleanUpi || !cleanPayee) {
      showWarning(
        isMarathi ? 'माहिती अपूर्ण आहे' : 'Missing Fields',
        isMarathi
          ? 'Profile Key, Payee Name आणि UPI ID आवश्यक आहे.'
          : 'Profile Key, Payee Name, and UPI ID are required.'
      );
      return;
    }

    setSaving(true);
    const payload = {
      profile_key: cleanKey,
      label: String(draft.label || '').trim() || cleanKey,
      payee_name: cleanPayee,
      mobile_no: String(draft.mobile_no || '').trim() || null,
      upi_id: cleanUpi,
      bank_name: String(draft.bank_name || '').trim() || null,
      account_no: String(draft.account_no || '').trim() || null,
      ifsc_code: String(draft.ifsc_code || '').trim().toUpperCase() || null,
      whatsapp_no: String(draft.whatsapp_no || '').trim() || null,
      is_active: Boolean(draft.is_active),
      updated_at: new Date().toISOString(),
    };

    const { error } = await supabase
      .from('payment_profiles')
      .upsert(payload, { onConflict: 'profile_key' });
    setSaving(false);

    if (error) {
      if (cleanKey === 'default') {
        localStorage.setItem(
          UPI_STORAGE_KEY,
          JSON.stringify({
            upiId: cleanUpi,
            payeeName: cleanPayee,
            whatsappNo: payload.whatsapp_no || '',
          })
        );
      }
      showError(isMarathi ? 'DB मध्ये सेव्ह झाले नाही' : 'DB Save Failed', error.message);
      return;
    }

    if (cleanKey === 'default') {
      localStorage.setItem(
        UPI_STORAGE_KEY,
        JSON.stringify({
          upiId: cleanUpi,
          payeeName: cleanPayee,
          whatsappNo: payload.whatsapp_no || '',
        })
      );
    }

    showSuccess(
      isMarathi ? 'प्रोफाइल सेव्ह झाले' : 'Profile Saved',
      `${payload.label} (${cleanKey})`
    );
    setModalOpen(false);
    setEditingKey(null);
    writeSavedDraft(null);
    loadProfiles();
  };

  const handleDelete = async (item) => {
    if (!isSuperadmin || !item?.id || item.profile_key === 'default') return;

    setSaving(true);
    const { error } = await supabase
      .from('payment_profiles')
      .delete()
      .eq('id', item.id);
    setSaving(false);

    if (error) {
      showError(isMarathi ? 'डिलीट झाले नाही' : 'Delete Failed', error.message);
      return;
    }

    showSuccess(isMarathi ? 'प्रोफाइल हटवले' : 'Profile Deleted');
    loadProfiles();
  };

  return (
    <div className="bg-white rounded-2xl border border-slate-200 p-3.5 sm:p-4 space-y-3 text-xs">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-9 h-9 rounded-xl bg-emerald-50 text-emerald-700 flex items-center justify-center shrink-0">
            <Landmark className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <h2 className="text-sm font-extrabold text-slate-900 truncate">
              {isMarathi ? 'UPI व बँक प्रोफाइल्स' : 'UPI & Bank Profiles'}
            </h2>
            <p className="text-[11px] text-slate-500 truncate">
              {isMarathi
                ? 'गरजेनुसार नवीन प्रोफाइल जोडा किंवा एडिट करा (Default + Category-wise)'
                : 'Add or edit payment profiles anytime using the modal'}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={loadProfiles}
            className="p-2 rounded-xl border border-slate-200 text-slate-600 hover:bg-slate-50 cursor-pointer"
            title={isMarathi ? 'रिफ्रेश' : 'Refresh'}
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          </button>

          {isSuperadmin && (
            <button
              type="button"
              onClick={openCreateModal}
              className="inline-flex items-center gap-1 px-3 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-extrabold cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>{isMarathi ? 'नवीन प्रोफाइल' : 'New Profile'}</span>
            </button>
          )}
        </div>
      </div>

      {!dbReady && (
        <div className="px-3 py-2 rounded-xl bg-amber-50 border border-amber-200 text-amber-900 text-[11px] font-semibold">
          {isMarathi
            ? 'Supabase मध्ये payment_profiles टेबल सापडला नाही—SQL रन केल्यावर सर्व प्रोफाइल्स सेव्ह होतील.'
            : 'payment_profiles table not found yet—run the SQL migration to save profiles.'}
        </div>
      )}

      {/* Full-width Card List */}
      {loading ? (
        <div className="py-8 text-center text-slate-500">
          {isMarathi ? 'लोड होत आहे...' : 'Loading profiles...'}
        </div>
      ) : profiles.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-300 p-6 text-center space-y-2">
          <div className="font-bold text-slate-700">
            {isMarathi ? 'अजून कोणतेही Payment Profile नाही.' : 'No payment profiles configured yet.'}
          </div>
          {isSuperadmin && (
            <button
              type="button"
              onClick={openCreateModal}
              className="inline-flex items-center gap-1 px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-extrabold cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>{isMarathi ? 'पहिलं प्रोफाइल जोडा' : 'Add First Profile'}</span>
            </button>
          )}
        </div>
      ) : (
        <div className="space-y-2">
          {profiles.map((item) => (
            <div
              key={item.profile_key}
              className="w-full rounded-2xl border border-slate-200 bg-slate-50/60 hover:bg-white transition p-3.5 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3"
            >
              <div className="min-w-0 flex-1 space-y-1.5">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-sm font-extrabold text-slate-900">
                    {item.label || item.profile_key}
                  </span>
                  <span className="px-2 py-0.5 rounded-md bg-slate-200/80 text-slate-700 text-[10px] font-mono font-bold">
                    {item.profile_key}
                  </span>
                  <span
                    className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-extrabold ${
                      item.is_active
                        ? 'bg-emerald-100 text-emerald-800'
                        : 'bg-slate-200 text-slate-600'
                    }`}
                  >
                    {item.is_active ? (
                      <CheckCircle2 className="w-3 h-3" />
                    ) : (
                      <XCircle className="w-3 h-3" />
                    )}
                    {item.is_active ? (isMarathi ? 'सक्रिय' : 'Active') : (isMarathi ? 'बंद' : 'Inactive')}
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-x-4 gap-y-1 text-[11px] text-slate-700">
                  <div>
                    <span className="text-slate-400 font-semibold">Payee: </span>
                    <span className="font-bold text-slate-900">{item.payee_name || '-'}</span>
                  </div>
                  <div className="flex items-center gap-1 min-w-0">
                    <span className="text-slate-400 font-semibold shrink-0">UPI: </span>
                    <span className="font-extrabold text-indigo-700 truncate">
                      {item.upi_id || '-'}
                    </span>
                    {item.upi_id && (
                      <button
                        type="button"
                        onClick={() => handleCopy(item.upi_id)}
                        className="p-0.5 text-slate-400 hover:text-indigo-600 cursor-pointer shrink-0"
                        title="Copy UPI ID"
                      >
                        <Copy className="w-3 h-3" />
                      </button>
                    )}
                  </div>
                  <div>
                    <span className="text-slate-400 font-semibold">WhatsApp: </span>
                    <span className="font-semibold">{item.whatsapp_no || item.mobile_no || '-'}</span>
                  </div>
                  <div className="truncate">
                    <span className="text-slate-400 font-semibold">Bank: </span>
                    <span className="font-semibold">
                      {[item.bank_name, item.account_no, item.ifsc_code].filter(Boolean).join(' • ') || '-'}
                    </span>
                  </div>
                </div>
              </div>

              {isSuperadmin && (
                <div className="flex items-center justify-end gap-1.5 shrink-0 pt-2 lg:pt-0 border-t lg:border-t-0 border-slate-200/70">
                  <button
                    type="button"
                    onClick={() => openEditModal(item)}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-white hover:bg-indigo-50 border border-slate-200 text-indigo-700 font-extrabold cursor-pointer"
                  >
                    <Pencil className="w-3.5 h-3.5" />
                    <span>{isMarathi ? 'एडिट' : 'Edit'}</span>
                  </button>

                  {item.id && item.profile_key !== 'default' && (
                    <button
                      type="button"
                      disabled={saving}
                      onClick={() => handleDelete(item)}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-700 font-bold cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span className="hidden sm:inline">{isMarathi ? 'हटवा' : 'Delete'}</span>
                    </button>
                  )}
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      {/* Add / Edit Modal (Section-wise inputs, persistent across tab/app switches) */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-2xs flex items-center justify-center p-3 overflow-y-auto">
          <form
            onSubmit={handleSave}
            className="w-full max-w-xl rounded-3xl bg-white border border-slate-200 shadow-2xl overflow-hidden my-auto text-xs"
          >
            <div className="px-4 py-3 bg-slate-900 text-white flex items-center justify-between">
              <div>
                <div className="text-sm font-extrabold">
                  {editingKey
                    ? isMarathi ? 'पेमेंट प्रोफाइल एडिट करा' : 'Edit Payment Profile'
                    : isMarathi ? 'नवीन पेमेंट प्रोफाइल' : 'New Payment Profile'}
                </div>
                <div className="text-[10px] text-slate-300">
                  {isMarathi
                    ? 'दुसऱ्या ॲप/टॅबवरून परत आल्यावरही ड्राफ्ट सुरक्षित राहील'
                    : 'Draft stays open even if you switch tabs or apps to copy details'}
                </div>
              </div>
              <button
                type="button"
                onClick={closeModal}
                className="p-1 rounded-full bg-white/15 hover:bg-white/25 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-4 space-y-4 max-h-[75vh] overflow-y-auto">
              {/* Section 1: Identity */}
              <div className="space-y-2">
                <div className="text-[11px] font-extrabold uppercase tracking-wider text-indigo-700">
                  {isMarathi ? '१. प्रोफाइल माहिती' : '1. Profile Identity'}
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <div>
                    <label className="block font-bold text-slate-700 mb-1">Profile Key *</label>
                    <input
                      type="text"
                      disabled={editingKey === 'default'}
                      value={draft.profile_key}
                      onChange={(e) => setDraft((d) => ({ ...d, profile_key: e.target.value }))}
                      placeholder="default / noc_charges / annual_fee"
                      className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 font-bold disabled:opacity-60"
                    />
                  </div>
                  <div>
                    <label className="block font-bold text-slate-700 mb-1">
                      {isMarathi ? 'लेबल / नाव' : 'Display Label'}
                    </label>
                    <input
                      type="text"
                      value={draft.label}
                      onChange={(e) => setDraft((d) => ({ ...d, label: e.target.value }))}
                      placeholder="NOC Charges (Rent)"
                      className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-slate-50"
                    />
                  </div>
                </div>
              </div>

              {/* Section 2: UPI & Contact */}
              <div className="space-y-2 pt-2 border-t border-slate-100">
                <div className="text-[11px] font-extrabold uppercase tracking-wider text-emerald-700">
                  {isMarathi ? '२. UPI व संपर्क' : '2. UPI & Contact'}
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <div>
                    <label className="block font-bold text-slate-700 mb-1">
                      {isMarathi ? 'खातेधारकाचे नाव *' : 'Payee Name *'}
                    </label>
                    <input
                      type="text"
                      value={draft.payee_name}
                      onChange={(e) => setDraft((d) => ({ ...d, payee_name: e.target.value }))}
                      placeholder="Kokan Vaibhav Society"
                      className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 font-bold"
                    />
                  </div>
                  <div>
                    <label className="block font-bold text-slate-700 mb-1">UPI ID *</label>
                    <input
                      type="text"
                      value={draft.upi_id}
                      onChange={(e) => setDraft((d) => ({ ...d, upi_id: e.target.value }))}
                      placeholder="society@okaxis"
                      className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 font-bold"
                    />
                  </div>
                  <div>
                    <label className="block font-bold text-slate-700 mb-1">
                      {isMarathi ? 'मोबाईल नंबर' : 'Mobile No.'}
                    </label>
                    <input
                      type="text"
                      value={draft.mobile_no || ''}
                      onChange={(e) => setDraft((d) => ({ ...d, mobile_no: e.target.value }))}
                      placeholder="98XXXXXXXX"
                      className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-slate-50"
                    />
                  </div>
                  <div>
                    <label className="block font-bold text-slate-700 mb-1">WhatsApp No.</label>
                    <input
                      type="text"
                      value={draft.whatsapp_no || ''}
                      onChange={(e) => setDraft((d) => ({ ...d, whatsapp_no: e.target.value }))}
                      placeholder="9198XXXXXXXX"
                      className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-slate-50"
                    />
                  </div>
                </div>
              </div>

              {/* Section 3: Bank Details */}
              <div className="space-y-2 pt-2 border-t border-slate-100">
                <div className="text-[11px] font-extrabold uppercase tracking-wider text-slate-700">
                  {isMarathi ? '३. बँक तपशील (ऐच्छिक)' : '3. Bank Details (Optional)'}
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  <div>
                    <label className="block font-bold text-slate-700 mb-1">
                      {isMarathi ? 'बँकेचे नाव' : 'Bank Name'}
                    </label>
                    <input
                      type="text"
                      value={draft.bank_name || ''}
                      onChange={(e) => setDraft((d) => ({ ...d, bank_name: e.target.value }))}
                      placeholder="HDFC / SBI"
                      className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-slate-50"
                    />
                  </div>
                  <div>
                    <label className="block font-bold text-slate-700 mb-1">
                      {isMarathi ? 'खाते क्रमांक' : 'Account No.'}
                    </label>
                    <input
                      type="text"
                      value={draft.account_no || ''}
                      onChange={(e) => setDraft((d) => ({ ...d, account_no: e.target.value }))}
                      placeholder="50100XXXXXXXX"
                      className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-slate-50"
                    />
                  </div>
                  <div>
                    <label className="block font-bold text-slate-700 mb-1">IFSC Code</label>
                    <input
                      type="text"
                      value={draft.ifsc_code || ''}
                      onChange={(e) =>
                        setDraft((d) => ({ ...d, ifsc_code: e.target.value.toUpperCase() }))
                      }
                      placeholder="HDFC000XXXX"
                      className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 uppercase"
                    />
                  </div>
                </div>
              </div>

              <label className="inline-flex items-center gap-2 font-bold text-slate-700 cursor-pointer pt-1">
                <input
                  type="checkbox"
                  checked={Boolean(draft.is_active)}
                  onChange={(e) => setDraft((d) => ({ ...d, is_active: e.target.checked }))}
                  className="rounded border-slate-300"
                />
                <span>{isMarathi ? 'सक्रिय (Active)' : 'Active Profile'}</span>
              </label>
            </div>

            <div className="px-4 py-3 bg-slate-50 border-t border-slate-200 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={closeModal}
                className="px-3.5 py-2 rounded-xl bg-white border border-slate-300 text-slate-700 font-bold cursor-pointer"
              >
                {isMarathi ? 'रद्द करा' : 'Cancel'}
              </button>
              <button
                type="submit"
                disabled={saving}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white font-extrabold cursor-pointer"
              >
                <Save className="w-3.5 h-3.5" />
                <span>
                  {saving
                    ? isMarathi ? 'सेव्ह होत आहे...' : 'Saving...'
                    : isMarathi ? 'सेव्ह करा' : 'Save Profile'}
                </span>
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
