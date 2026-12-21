// src/pages/admin/MembersManagementPage.jsx
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import Swal from 'sweetalert2';
import {
  Users,
  UserPlus,
  Search,
  Building2,
  CheckCircle2,
  XCircle,
  Trash2,
  MessageCircle,
  Pencil,
  Check,
  X,
  Award,
} from 'lucide-react';
import { supabase } from '../../config/supabaseClient';
import { ROLES } from '../../config/modulePermissions';
import { useLanguage } from '../../context/LanguageContext';
import { normalizeRoleName } from '../../utils/accessControlHelpers';
import { formatDesignationLabel, toMarathiDigits } from '../../utils/formatters';
import { showError, showSuccess, showWarning } from '../../utils/alert';
import {
  BASE_ROLE_OPTIONS,
  DESIGNATION_PRESETS_EN,
  MEMBER_TYPE_OPTIONS,
  buildCredentialsWhatsAppMessage,
  generateTempPassword,
  getMemberType,
  sanitizeWhatsAppPhone,
} from '../../utils/memberHelpers';
import MemberFormModal from '../../components/members/MemberFormModal';

const SOCIETY_APP_URL = 'https://kokanvaibhav.github.io/society/#';

export default function MembersManagementPage() {
  const { isMarathi, t } = useLanguage();
  const [profiles, setProfiles] = useState([]);
  const [flats, setFlats] = useState([]);
  const [customRoles, setCustomRoles] = useState([]);
  const [loading, setLoading] = useState(false);
  const [resettingUserId, setResettingUserId] = useState(null);
  const [search, setSearch] = useState('');
  const [typeFilter, setTypeFilter] = useState('ALL');

  const [modalOpen, setModalOpen] = useState(false);
  const [editingMember, setEditingMember] = useState(null);

  const [editingMobileId, setEditingMobileId] = useState(null);
  const [mobileDraft, setMobileDraft] = useState('');

  // Stores temporary credentials { [userId]: { email, password } } for WhatsApp sharing
  const [credsByUser, setCredsByUser] = useState({});

  const loadData = useCallback(async () => {
    setLoading(true);
    const [
      { data: profData, error: profErr },
      { data: flatData, error: flatErr },
      { data: roleRows },
    ] = await Promise.all([
      supabase
        .from('user_profiles')
        .select('*')
        .neq('status', 'deleted')
        .order('full_name', { ascending: true }),
      supabase.from('user_flats').select('*'),
      supabase.from('custom_roles').select('*'),
    ]);
    setLoading(false);

    if (profErr) {
      showError(isMarathi ? 'यादी लोड झाली नाही' : 'Failed to load members', profErr.message);
      return;
    }
    if (!flatErr && Array.isArray(flatData)) setFlats(flatData);
    if (Array.isArray(roleRows)) setCustomRoles(roleRows);
    setProfiles(Array.isArray(profData) ? profData : []);
  }, [isMarathi]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const roleOptions = useMemo(() => {
    const merged = [...BASE_ROLE_OPTIONS];
    customRoles.forEach((cr) => {
      const name = normalizeRoleName(cr.role_name);
      if (name && !merged.some((r) => r.toLowerCase() === name.toLowerCase())) {
        merged.push(name);
      }
    });
    return merged;
  }, [customRoles]);

  const designationList = useMemo(() => {
    const set = new Set(DESIGNATION_PRESETS_EN);
    profiles.forEach((p) => {
      if (p.designation && String(p.designation).trim()) {
        set.add(String(p.designation).trim());
      }
    });
    return Array.from(set);
  }, [profiles]);

  const flatsByUser = useMemo(() => {
    const map = {};
    flats.forEach((f) => {
      if (!map[f.user_id]) map[f.user_id] = [];
      map[f.user_id].push(f);
    });
    return map;
  }, [flats]);

  const filteredProfiles = useMemo(() => {
    const q = search.trim().toLowerCase();
    return profiles.filter((p) => {
      const mType = getMemberType(p);
      const matchesType = typeFilter === 'ALL' || mType === typeFilter;
      const userFlatNos = (flatsByUser[p.id] || [])
        .map((x) => String(x.flat_no).toLowerCase())
        .join(' ');
      const desEn = String(p.designation || '').toLowerCase();
      const desMr = formatDesignationLabel(p.designation, { marathi: true }).toLowerCase();
      const matchesQuery =
        !q ||
        (p.full_name || '').toLowerCase().includes(q) ||
        (p.email || '').toLowerCase().includes(q) ||
        (p.mobile || '').toLowerCase().includes(q) ||
        desEn.includes(q) ||
        desMr.includes(q) ||
        userFlatNos.includes(q);
      return matchesType && matchesQuery;
    });
  }, [profiles, flatsByUser, search, typeFilter]);

  const committeeCount = useMemo(
    () => profiles.filter((p) => getMemberType(p) === 'Committee').length,
    [profiles]
  );

  const handleSavedMember = ({ member, email, password }) => {
    if (member?.id && (email || member.email) && password) {
      setCredsByUser((prev) => ({
        ...prev,
        [member.id]: {
          email: email || member.email,
          password,
        },
      }));
    }
    loadData();
  };

  const handleRoleChange = async (userId, nextRole) => {
    const { error } = await supabase
      .from('user_profiles')
      .update({ global_role: nextRole })
      .eq('id', userId);

    if (error) {
      showError(isMarathi ? 'रोल बदलला नाही' : 'Role update failed', error.message);
      return;
    }

    // Keep flat_role in sync on user_flats as well
    const { error: flatErr } = await supabase
      .from('user_flats')
      .update({ flat_role: nextRole })
      .eq('user_id', userId);

    if (flatErr) {
      showWarning(
        isMarathi
          ? 'प्रोफाईल रोल बदलला, पण फ्लॅट रोल अपडेट झाला नाही'
          : 'Profile role updated, flat role failed',
        flatErr.message
      );
    }

    setProfiles((prev) =>
      prev.map((p) => (p.id === userId ? { ...p, global_role: nextRole } : p))
    );

    if (!flatErr) {
      setFlats((prev) =>
        prev.map((f) => (f.user_id === userId ? { ...f, flat_role: nextRole } : f))
      );
    }

    showSuccess(isMarathi ? 'रोल अपडेट झाला' : 'Role updated');
  };

  const handleMemberTypeChange = async (userId, nextType) => {
    const { error } = await supabase
      .from('user_profiles')
      .update({ member_type: nextType })
      .eq('id', userId);
    if (error) {
      showError(isMarathi ? 'प्रकार बदलला नाही' : 'Type update failed', error.message);
      return;
    }
    setProfiles((prev) =>
      prev.map((p) => (p.id === userId ? { ...p, member_type: nextType } : p))
    );
    showSuccess(isMarathi ? 'प्रकार अपडेट झाला' : 'Member type updated');
  };

  const handleStatusToggle = async (userId, currentStatus) => {
    const nextStatus = currentStatus === 'active' ? 'inactive' : 'active';
    const { error } = await supabase
      .from('user_profiles')
      .update({ status: nextStatus })
      .eq('id', userId);
    if (error) {
      showError(isMarathi ? 'स्टेटस बदलला नाही' : 'Status update failed', error.message);
      return;
    }
    setProfiles((prev) =>
      prev.map((p) => (p.id === userId ? { ...p, status: nextStatus } : p))
    );
  };

  const startInlineMobileEdit = (member) => {
    setEditingMobileId(member.id);
    setMobileDraft(member.mobile || '');
  };

  const saveInlineMobile = async (userId) => {
    const cleanMobile = mobileDraft.trim() || null;
    const { error } = await supabase
      .from('user_profiles')
      .update({ mobile: cleanMobile })
      .eq('id', userId);
    if (error) {
      showError(isMarathi ? 'मोबाईल अपडेट झाला नाही' : 'Mobile update failed', error.message);
      return;
    }
    setProfiles((prev) =>
      prev.map((p) => (p.id === userId ? { ...p, mobile: cleanMobile } : p))
    );
    setEditingMobileId(null);
    showSuccess(isMarathi ? 'मोबाईल नंबर सेव्ह झाला' : 'Mobile updated');
  };

  const handleSendWhatsAppCredentials = async (member) => {
    const targetEmail = (member.email || credsByUser[member.id]?.email || '').trim().toLowerCase();
    if (!targetEmail) {
      showWarning(
        isMarathi ? 'ईमेल उपलब्ध नाही' : 'Email Missing',
        isMarathi
          ? 'WhatsApp वर लॉगिन माहिती पाठवण्यासाठी सभासदाचा ईमेल आवश्यक आहे.'
          : 'Member email is required to send login details via WhatsApp.'
      );
      return;
    }

    const primaryFlatNo = (flatsByUser[member.id] || [])[0]?.flat_no || '';
    const defaultSuggested = credsByUser[member.id]?.password || generateTempPassword(primaryFlatNo);

    const promptRes = await Swal.fire({
      title: isMarathi ? 'तात्पुरता पासवर्ड रीसेट करा' : 'Reset Temporary Password',
      input: 'text',
      inputLabel: isMarathi
        ? `${member.full_name} (${targetEmail}) साठी Auth मध्ये सेट करून WhatsApp वर पाठवायचा पासवर्ड:`
        : `Password to set in Auth & send via WhatsApp for ${member.full_name} (${targetEmail}):`,
      inputValue: defaultSuggested,
      showCancelButton: true,
      confirmButtonText: isMarathi ? 'रीसेट व WhatsApp उघडा' : 'Reset & Open WhatsApp',
      cancelButtonText: isMarathi ? 'रद्द करा' : 'Cancel',
      inputValidator: (value) => {
        if (!value || value.trim().length < 6) {
          return isMarathi
            ? 'पासवर्ड किमान ६ अक्षरांचा असावा.'
            : 'Password must be at least 6 characters.';
        }
        return null;
      },
    });

    if (!promptRes.isConfirmed || !promptRes.value) return;
    const tempPassword = promptRes.value.trim();

    setResettingUserId(member.id);
    const { data: fnData, error: fnErr } = await supabase.functions.invoke(
      'reset-member-password',
      {
        body: {
          user_id: member.id,
          email: targetEmail,
          new_password: tempPassword,
        },
      }
    );
    setResettingUserId(null);

    if (fnErr || fnData?.ok === false) {
      showError(
        isMarathi ? 'पासवर्ड रीसेट झाला नाही' : 'Password Reset Failed',
        fnErr?.message || fnData?.error || 'Could not update auth password.'
      );
      return;
    }

    setCredsByUser((prev) => ({
      ...prev,
      [member.id]: { email: targetEmail, password: tempPassword },
    }));

    const msg = buildCredentialsWhatsAppMessage({
      fullName: member.full_name,
      email: targetEmail,
      password: tempPassword,
      appUrl: SOCIETY_APP_URL,
      appName: t('appName') || 'Kokan Vaibhav',
      isMarathi,
    });

    const phone = sanitizeWhatsAppPhone(member.mobile);
    const url = phone
      ? `https://wa.me/${phone}?text=${encodeURIComponent(msg)}`
      : `https://wa.me/?text=${encodeURIComponent(msg)}`;

    window.open(url, '_blank', 'noopener,noreferrer');
    showSuccess(
      isMarathi ? 'पासवर्ड अपडेट झाला' : 'Password Updated',
      isMarathi
        ? 'Auth पासवर्ड बदलला आहे; WhatsApp उघडला आहे.'
        : 'Auth password updated; WhatsApp opened.'
    );
  };

  const handleSoftDeleteProfile = async (userId, name) => {
    const result = await Swal.fire({
      title: isMarathi ? 'खात्री आहे का?' : 'Confirm Soft Delete',
      text: isMarathi
        ? `${name} यांची नोंद निष्क्रिय/डिलीट (soft delete) केली जाईल, मूळ डेटा सुरक्षित राहील.`
        : `${name} will be soft-deleted while preserving underlying records.`,
      icon: 'warning',
      showCancelButton: true,
      confirmButtonColor: '#4f46e5',
      cancelButtonColor: '#64748b',
      confirmButtonText: isMarathi ? 'हो, डिलीट करा' : 'Yes, Soft Delete',
      cancelButtonText: isMarathi ? 'रद्द करा' : 'Cancel',
    });

    if (!result.isConfirmed) return;

    const { error } = await supabase
      .from('user_profiles')
      .update({ status: 'deleted' })
      .eq('id', userId);

    if (error) {
      showError(isMarathi ? 'डिलीट झाले नाही' : 'Soft delete failed', error.message);
      return;
    }

    setProfiles((prev) => prev.filter((p) => p.id !== userId));
    showSuccess(
      isMarathi ? 'सॉफ्ट डिलीट पूर्ण' : 'Soft Deleted',
      isMarathi
        ? `${name} यांची नोंद सुरक्षितपणे काढली आहे.`
        : `${name} has been soft-deleted.`
    );
  };

  const fmtNum = (val) => (isMarathi ? toMarathiDigits(val) : val);
  const editingFlats = editingMember ? flatsByUser[editingMember.id] || [] : [];

  return (
    <div className="space-y-3">
      {/* Header */}
      <div className="bg-white rounded-2xl border border-slate-200 p-3.5 sm:p-4 flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex items-center gap-2.5">
          <div className="w-10 h-10 rounded-xl bg-indigo-50 text-indigo-600 flex items-center justify-center">
            <Users className="w-5 h-5" />
          </div>
          <div>
            <h1 className="text-base sm:text-lg font-extrabold text-slate-900">
              {isMarathi ? 'सभासद व कमिटी व्यवस्थापन' : 'Members & Committee Management'}
            </h1>
            <p className="text-xs text-slate-500">
              {isMarathi
                ? `एकूण सभासद: ${fmtNum(profiles.length)} • कमिटी सदस्य: ${fmtNum(committeeCount)}`
                : `Total Members: ${profiles.length} • Committee: ${committeeCount}`}
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => {
            setEditingMember(null);
            setModalOpen(true);
          }}
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-extrabold shadow-xs transition cursor-pointer"
        >
          <UserPlus className="w-4 h-4" />
          <span>{isMarathi ? 'नवीन सभासद' : 'Add Member'}</span>
        </button>
      </div>

      {/* Search + Type Filter */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="relative flex-1 min-w-[190px]">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={
              isMarathi
                ? 'नाव, ईमेल, मोबाईल, पद किंवा फ्लॅट शोधा...'
                : 'Search name, email, mobile, designation or flat...'
            }
            className="w-full pl-9 pr-3 py-2 rounded-xl border border-slate-200 bg-white text-xs focus:outline-none focus:ring-2 focus:ring-indigo-500"
          />
        </div>

        <div className="flex gap-1.5 overflow-x-auto">
          {[
            { key: 'ALL', mr: 'सर्व', en: 'All' },
            { key: 'Committee', mr: 'कमिटी', en: 'Committee' },
            { key: 'Resident', mr: 'रहिवासी', en: 'Resident' },
            { key: 'Tenant', mr: 'भाडेकरू', en: 'Tenant' },
          ].map((tf) => (
            <button
              key={tf.key}
              type="button"
              onClick={() => setTypeFilter(tf.key)}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold whitespace-nowrap cursor-pointer ${
                typeFilter === tf.key
                  ? 'bg-indigo-600 text-white'
                  : 'bg-white text-slate-600 border border-slate-200'
              }`}
            >
              {isMarathi ? tf.mr : tf.en}
            </button>
          ))}
        </div>
      </div>

      {/* Members Card List */}
      <div className="bg-white rounded-2xl border border-slate-200 divide-y divide-slate-100">
        {loading ? (
          <div className="p-6 text-center text-xs text-slate-500">
            {isMarathi ? 'रेकॉर्ड्स लोड होत आहेत...' : 'Loading records...'}
          </div>
        ) : filteredProfiles.length === 0 ? (
          <div className="p-6 text-center text-xs text-slate-500">
            {isMarathi ? 'कोणतेही रेकॉर्ड आढळले नाही.' : 'No records found.'}
          </div>
        ) : (
          filteredProfiles.map((member) => {
            const uFlats = flatsByUser[member.id] || [];
            const isActive = member.status === 'active';
            const mType = getMemberType(member);
            const hasSavedTempPass = Boolean(credsByUser[member.id]?.password);
            const isResetting = resettingUserId === member.id;
            const designationDisplay = formatDesignationLabel(member.designation, {
              marathi: isMarathi,
            });

            return (
              <div
                key={member.id}
                className="p-3.5 sm:px-4 flex flex-wrap items-center justify-between gap-3 text-xs"
              >
                <div className="min-w-0 space-y-1">
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <span className="font-extrabold text-slate-900 text-sm truncate">
                      {member.full_name}
                    </span>

                    {uFlats.length > 0 && (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-indigo-50 text-indigo-700 text-[11px] font-bold">
                        <Building2 className="w-3 h-3" />
                        {uFlats.map((f) => fmtNum(f.flat_no)).join(', ')}
                      </span>
                    )}

                    {designationDisplay && (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-amber-50 text-amber-800 text-[11px] font-extrabold border border-amber-200/70">
                        <Award className="w-3 h-3" />
                        {designationDisplay}
                      </span>
                    )}
                  </div>

                  {member.email && (
                    <div className="text-[11px] text-slate-400 truncate">{member.email}</div>
                  )}

                  {editingMobileId === member.id ? (
                    <div className="flex items-center gap-1.5 pt-0.5">
                      <input
                        type="text"
                        value={mobileDraft}
                        onChange={(e) => setMobileDraft(e.target.value)}
                        placeholder={isMarathi ? 'नवीन मोबाईल' : 'New mobile'}
                        className="px-2.5 py-1 rounded-lg border border-indigo-300 bg-indigo-50/40 text-xs w-36 focus:outline-none"
                      />
                      <button
                        type="button"
                        onClick={() => saveInlineMobile(member.id)}
                        className="p-1 rounded-lg bg-emerald-600 text-white cursor-pointer"
                        title={isMarathi ? 'सेव्ह' : 'Save'}
                      >
                        <Check className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setEditingMobileId(null)}
                        className="p-1 rounded-lg bg-slate-100 text-slate-600 cursor-pointer"
                        title={isMarathi ? 'रद्द' : 'Cancel'}
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => startInlineMobileEdit(member)}
                      className="inline-flex items-center gap-1 text-[11px] font-semibold text-slate-500 hover:text-indigo-600 cursor-pointer"
                    >
                      <Pencil className="w-3 h-3" />
                      <span>
                        {member.mobile
                          ? `${member.mobile} • ${isMarathi ? 'बदला' : 'Edit'}`
                          : isMarathi
                          ? 'मोबाईल जोडा'
                          : 'Add Mobile'}
                      </span>
                    </button>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
                  {/* Member Type */}
                  <select
                    value={mType}
                    onChange={(e) => handleMemberTypeChange(member.id, e.target.value)}
                    className="px-2 py-1.5 rounded-xl border border-slate-200 bg-slate-50 font-bold text-slate-700 cursor-pointer"
                    title={isMarathi ? 'सदस्याचा प्रकार' : 'Member Type'}
                  >
                    {MEMBER_TYPE_OPTIONS.map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {isMarathi ? opt.mr : opt.en}
                      </option>
                    ))}
                  </select>

                  {/* Access Role */}
                  <select
                    value={member.global_role || ROLES.MEMBERS}
                    onChange={(e) => handleRoleChange(member.id, e.target.value)}
                    className="px-2.5 py-1.5 rounded-xl border border-slate-200 bg-slate-50 font-bold text-slate-800 cursor-pointer"
                    title={isMarathi ? 'अ‍ॅक्सेस रोल' : 'Access Role'}
                  >
                    {roleOptions.map((r) => (
                      <option key={r} value={r}>
                        {r}
                      </option>
                    ))}
                  </select>

                  <button
                    type="button"
                    onClick={() => handleStatusToggle(member.id, member.status)}
                    className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl font-bold cursor-pointer ${
                      isActive ? 'bg-emerald-50 text-emerald-700' : 'bg-amber-50 text-amber-700'
                    }`}
                  >
                    {isActive ? (
                      <CheckCircle2 className="w-3.5 h-3.5" />
                    ) : (
                      <XCircle className="w-3.5 h-3.5" />
                    )}
                    <span>
                      {isActive ? (isMarathi ? 'सक्रिय' : 'Active') : isMarathi ? 'बंद' : 'Inactive'}
                    </span>
                  </button>

                  <button
                    type="button"
                    disabled={isResetting}
                    onClick={() => handleSendWhatsAppCredentials(member)}
                    className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl font-bold cursor-pointer disabled:opacity-60 ${
                      hasSavedTempPass
                        ? 'bg-emerald-600 hover:bg-emerald-700 text-white'
                        : 'bg-emerald-50 hover:bg-emerald-100 text-emerald-800'
                    }`}
                    title={
                      isMarathi
                        ? 'Auth पासवर्ड रीसेट करून WhatsApp वर पाठवा'
                        : 'Reset auth password & send via WhatsApp'
                    }
                  >
                    <MessageCircle className="w-3.5 h-3.5" />
                    <span>
                      {isResetting
                        ? isMarathi
                          ? 'रीसेट...'
                          : 'Resetting...'
                        : isMarathi
                        ? 'WhatsApp पासवर्ड'
                        : 'WhatsApp Pass'}
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setEditingMember(member);
                      setModalOpen(true);
                    }}
                    className="px-2.5 py-1.5 rounded-xl bg-slate-100 hover:bg-indigo-50 text-slate-700 hover:text-indigo-700 font-bold cursor-pointer"
                  >
                    {isMarathi ? 'एडिट' : 'Edit'}
                  </button>

                  <button
                    type="button"
                    onClick={() => handleSoftDeleteProfile(member.id, member.full_name)}
                    className="p-1.5 rounded-xl text-rose-600 hover:bg-rose-50 cursor-pointer"
                    aria-label="Soft delete member"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            );
          })
        )}
      </div>

      <MemberFormModal
        open={modalOpen}
        onClose={() => {
          setModalOpen(false);
          setEditingMember(null);
        }}
        onSaved={handleSavedMember}
        supabase={supabase}
        record={editingMember}
        memberFlats={editingFlats}
        roleOptions={roleOptions}
        designationList={designationList}
        isMarathi={isMarathi}
      />
    </div>
  );
}
