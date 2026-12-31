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
  KeyRound,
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

const FLOOR_FILTERS = [
  { key: 'ALL', mr: 'सर्व मजले', en: 'All Floors' },
  { key: '0', mr: 'तळमजला (१-२२)', en: 'Ground (1-22)' },
  { key: '1', mr: '१ ला मजला (१०१-१२२)', en: '1st (101-122)' },
  { key: '2', mr: '२ रा मजला (२०१-२२२)', en: '2nd (201-222)' },
  { key: '3', mr: '३ रा मजला (३०१-३२२)', en: '3rd (301-322)' },
];

function extractFlatNumber(flatNo) {
  const m = String(flatNo || '').match(/\d+/);
  return m ? Number(m[0]) : 999999;
}

function getFloorFromFlatNo(flatNo) {
  const num = extractFlatNumber(flatNo);
  if (num >= 1 && num <= 22) return '0';
  if (num >= 101 && num <= 122) return '1';
  if (num >= 201 && num <= 222) return '2';
  if (num >= 301 && num <= 322) return '3';
  return 'OTHER';
}

function compareFlatNo(a, b) {
  const na = extractFlatNumber(a);
  const nb = extractFlatNumber(b);
  if (na !== nb) return na - nb;
  return String(a || '').localeCompare(String(b || ''), undefined, { numeric: true });
}

function isUsableMemberEmail(email, duplicateEmailSet) {
  const clean = String(email || '').trim().toLowerCase();
  if (!clean || !clean.includes('@') || !clean.includes('.')) return false;
  if (duplicateEmailSet.has(clean)) return false;
  if (
    clean.startsWith('noemail') ||
    clean.startsWith('dummy') ||
    clean.endsWith('.local') ||
    clean.endsWith('.invalid') ||
    clean.endsWith('.example')
  ) {
    return false;
  }
  return true;
}

async function extractEdgeFunctionError(fnErr, fnData) {
  if (fnData?.error) return String(fnData.error);
  if (!fnErr) return 'Edge Function failed';

  const ctx = fnErr.context;
  if (ctx && typeof ctx.json === 'function') {
    try {
      const body = await ctx.json();
      if (body?.error || body?.message) {
        return `${body.error || body.message} (HTTP ${ctx.status || ''})`.trim();
      }
    } catch {
      // ignore json parse error
    }
  }
  if (ctx && typeof ctx.text === 'function') {
    try {
      const txt = await ctx.text();
      if (txt) return `${txt} (HTTP ${ctx.status || ''})`.trim();
    } catch {
      // ignore text parse error
    }
  }
  return fnErr.message || 'Edge Function returned a non-2xx status code';
}

export default function MembersManagementPage() {
  const { isMarathi, t } = useLanguage();
  const [profiles, setProfiles] = useState([]);
  const [flats, setFlats] = useState([]);
  const [customRoles, setCustomRoles] = useState([]);
  const [loading, setLoading] = useState(false);
  const [authActionUserId, setAuthActionUserId] = useState(null);

  const [search, setSearch] = useState('');
  const [typeFilter, setTypeFilter] = useState('ALL');
  const [statusFilter, setStatusFilter] = useState('ALL'); // 'ALL' | 'ACTIVE' | 'INACTIVE' | 'DUMMY' | 'REAL_LOGIN'
  const [roleFilter, setRoleFilter] = useState('ALL');
  const [floorFilter, setFloorFilter] = useState('ALL');

  const [modalOpen, setModalOpen] = useState(false);
  const [editingMember, setEditingMember] = useState(null);

  const [editingMobileId, setEditingMobileId] = useState(null);
  const [mobileDraft, setMobileDraft] = useState('');

  const [credsByUser, setCredsByUser] = useState({});
  const [authCreatedIds, setAuthCreatedIds] = useState({});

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

  const duplicateEmailSet = useMemo(() => {
    const counts = new Map();
    profiles.forEach((p) => {
      const em = String(p.email || '').trim().toLowerCase();
      if (!em) return;
      counts.set(em, (counts.get(em) || 0) + 1);
    });
    const dupes = new Set();
    counts.forEach((cnt, em) => {
      if (cnt > 1) dupes.add(em);
    });
    return dupes;
  }, [profiles]);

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
    Object.keys(map).forEach((uid) => {
      map[uid].sort((a, b) => compareFlatNo(a.flat_no, b.flat_no));
    });
    return map;
  }, [flats]);

  const filteredProfiles = useMemo(() => {
    const rawQ = search.trim().toLowerCase();
    const flatQ = rawQ.replace(/^(flat|rm|room|खोली)\s*/i, '').trim();
    const isNumericFlatSearch = /^\d+[a-z]?$/i.test(flatQ);

    const list = profiles.filter((p) => {
      const mType = getMemberType(p);
      const matchesType = typeFilter === 'ALL' || mType === typeFilter;

      const isActive = p.status === 'active';
      const hasUsableEmail = isUsableMemberEmail(p.email, duplicateEmailSet);

      if (statusFilter === 'ACTIVE' && !isActive) return false;
      if (statusFilter === 'INACTIVE' && isActive) return false;
      if (statusFilter === 'DUMMY' && hasUsableEmail) return false;
      if (statusFilter === 'REAL_LOGIN' && !hasUsableEmail) return false;

      const userRole = String(p.global_role || ROLES.MEMBERS).trim();
      const matchesRole =
        roleFilter === 'ALL' || userRole.toLowerCase() === roleFilter.toLowerCase();

      const uFlats = flatsByUser[p.id] || [];
      const matchesFloor =
        floorFilter === 'ALL' ||
        uFlats.some((f) => getFloorFromFlatNo(f.flat_no) === floorFilter);

      if (!matchesType || !matchesRole || !matchesFloor) return false;
      if (!rawQ) return true;

      const hasExactFlat =
        isNumericFlatSearch &&
        uFlats.some((x) => String(x.flat_no || '').trim().toLowerCase() === flatQ);

      if (hasExactFlat) return true;

      const flatOwnerNames = uFlats
        .map((x) => String(x.owner_name || '').toLowerCase())
        .join(' ');
      const userFlatNos = uFlats
        .map((x) => String(x.flat_no || '').toLowerCase())
        .join(' ');
      const desEn = String(p.designation || '').toLowerCase();
      const desMr = formatDesignationLabel(p.designation, { marathi: true }).toLowerCase();

      return (
        (p.full_name || '').toLowerCase().includes(rawQ) ||
        flatOwnerNames.includes(rawQ) ||
        (p.email || '').toLowerCase().includes(rawQ) ||
        (p.mobile || '').toLowerCase().includes(rawQ) ||
        desEn.includes(rawQ) ||
        desMr.includes(rawQ) ||
        userFlatNos.includes(flatQ)
      );
    });

    return list.sort((a, b) => {
      const aFlats = flatsByUser[a.id] || [];
      const bFlats = flatsByUser[b.id] || [];

      if (flatQ && isNumericFlatSearch) {
        const aExact = aFlats.some((f) => String(f.flat_no || '').trim().toLowerCase() === flatQ)
          ? 0
          : 1;
        const bExact = bFlats.some((f) => String(f.flat_no || '').trim().toLowerCase() === flatQ)
          ? 0
          : 1;
        if (aExact !== bExact) return aExact - bExact;
      }

      const aPrimary = aFlats[0]?.flat_no;
      const bPrimary = bFlats[0]?.flat_no;
      const flatCmp = compareFlatNo(aPrimary, bPrimary);
      if (flatCmp !== 0) return flatCmp;
      return String(a.full_name || '').localeCompare(String(b.full_name || ''));
    });
  }, [profiles, flatsByUser, duplicateEmailSet, search, typeFilter, statusFilter, roleFilter, floorFilter]);

  const committeeCount = useMemo(
    () => profiles.filter((p) => getMemberType(p) === 'Committee').length,
    [profiles]
  );

  const activeCount = useMemo(
    () => profiles.filter((p) => p.status === 'active').length,
    [profiles]
  );

  const dummyCount = useMemo(
    () => profiles.filter((p) => !isUsableMemberEmail(p.email, duplicateEmailSet)).length,
    [profiles, duplicateEmailSet]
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
      setAuthCreatedIds((prev) => ({ ...prev, [member.id]: true }));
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

  const runAuthPasswordAction = async (member, { isCreate = false }) => {
    const targetEmail = String(member.email || '').trim().toLowerCase();
    if (!isUsableMemberEmail(targetEmail, duplicateEmailSet)) {
      showWarning(
        isMarathi ? 'वैध ईमेल नाही' : 'Invalid / Duplicate Email',
        isMarathi
          ? 'Dummy किंवा duplicate ईमेलवर Login तयार करता येत नाही.'
          : 'Login cannot be created for missing or duplicate emails.'
      );
      return;
    }

    const primaryFlatNo = (flatsByUser[member.id] || [])[0]?.flat_no || '';
    const defaultSuggested = credsByUser[member.id]?.password || generateTempPassword(primaryFlatNo);

    const promptRes = await Swal.fire({
      title: isCreate
        ? isMarathi
          ? 'Login तयार करा (One-Time)'
          : 'Create Login (One-Time)'
        : isMarathi
        ? 'तात्पुरता पासवर्ड रीसेट करा'
        : 'Reset Temporary Password',
      input: 'text',
      inputLabel: isMarathi
        ? `${member.full_name} (${targetEmail}) साठी Auth पासवर्ड:`
        : `Auth password for ${member.full_name} (${targetEmail}):`,
      inputValue: defaultSuggested,
      showCancelButton: true,
      confirmButtonText: isMarathi ? 'सेव्ह व WhatsApp उघडा' : 'Save & Open WhatsApp',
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

    setAuthActionUserId(member.id);
    const { data: fnData, error: fnErr } = await supabase.functions.invoke(
      'reset-member-password',
      {
        body: {
          user_id: member.id,
          email: targetEmail,
          new_password: tempPassword,
          create_if_missing: isCreate,
        },
      }
    );
    setAuthActionUserId(null);

    if (fnErr || fnData?.ok === false) {
      const detail = await extractEdgeFunctionError(fnErr, fnData);
      showError(
        isCreate
          ? isMarathi
            ? 'Login तयार झाला नाही'
            : 'Create Login Failed'
          : isMarathi
          ? 'पासवर्ड रीसेट झाला नाही'
          : 'Password Reset Failed',
        detail
      );
      return;
    }

    setCredsByUser((prev) => ({
      ...prev,
      [member.id]: { email: targetEmail, password: tempPassword },
    }));
    setAuthCreatedIds((prev) => ({ ...prev, [member.id]: true }));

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
      isCreate
        ? isMarathi
          ? 'Login तयार झाला'
          : 'Login Created'
        : isMarathi
        ? 'पासवर्ड अपडेट झाला'
        : 'Password Updated',
      isMarathi ? 'Auth अपडेट झाले; WhatsApp उघडला आहे.' : 'Auth updated; WhatsApp opened.'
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
      isMarathi ? `${name} यांची नोंद सुरक्षितपणे काढली आहे.` : `${name} has been soft-deleted.`
    );
  };

  const fmtNum = (val) => (isMarathi ? toMarathiDigits(val) : val);
  const editingFlats = editingMember ? flatsByUser[editingMember.id] || [] : [];

  return (
    <div className="space-y-2.5 sm:space-y-3">
      {/* Compact Single-Line Header */}
      <div className="bg-white rounded-xl sm:rounded-2xl border border-slate-200 px-3 py-2 sm:px-4 sm:py-2.5 flex items-center justify-between gap-2 flex-nowrap">
        <div className="flex items-center gap-2 min-w-0">
          <div className="w-8 h-8 sm:w-9 sm:h-9 rounded-xl bg-indigo-50 text-indigo-600 flex items-center justify-center shrink-0">
            <Users className="w-4 h-4 sm:w-5 sm:h-5" />
          </div>
          <div className="min-w-0">
            <h1 className="text-sm sm:text-base font-extrabold text-slate-900 leading-tight truncate">
              {isMarathi ? 'सभासद व कमिटी' : 'Members & Committee'}
            </h1>
            <p className="text-[10px] sm:text-xs text-slate-500 leading-tight truncate">
              {isMarathi
                ? `एकूण: ${fmtNum(profiles.length)} • सक्रिय: ${fmtNum(activeCount)} • कमिटी: ${fmtNum(committeeCount)}`
                : `Total: ${profiles.length} • Active: ${activeCount} • Committee: ${committeeCount}`}
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => {
            setEditingMember(null);
            setModalOpen(true);
          }}
          className="inline-flex items-center gap-1 px-2.5 py-1.5 sm:px-3.5 sm:py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-[11px] sm:text-xs font-extrabold shadow-xs transition cursor-pointer shrink-0 whitespace-nowrap"
        >
          <UserPlus className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
          <span>{isMarathi ? 'नवीन' : 'Add'}</span>
        </button>
      </div>

      {/* Search + Role & Floor Dropdowns */}
      <div className="grid grid-cols-2 sm:grid-cols-6 gap-1.5 sm:gap-2">
        <div className="col-span-2 sm:col-span-3 relative">
          <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-2.5" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={
              isMarathi
                ? 'नाव, ईमेल, मोबाईल, पद किंवा फ्लॅट शोधा...'
                : 'Search name, email, mobile, role or flat...'
            }
            className="w-full pl-8 pr-3 py-2 rounded-xl border border-slate-200 bg-white text-xs focus:outline-none focus:ring-2 focus:ring-indigo-500"
          />
        </div>

        <select
          value={roleFilter}
          onChange={(e) => setRoleFilter(e.target.value)}
          className="px-2 py-2 rounded-xl border border-slate-200 bg-white text-xs font-bold text-slate-700 cursor-pointer"
        >
          <option value="ALL">{isMarathi ? 'सर्व रोल' : 'All Roles'}</option>
          {roleOptions.map((r) => (
            <option key={r} value={r}>
              {r}
            </option>
          ))}
        </select>

        <select
          value={floorFilter}
          onChange={(e) => setFloorFilter(e.target.value)}
          className="col-span-1 sm:col-span-2 px-2 py-2 rounded-xl border border-slate-200 bg-white text-xs font-bold text-slate-700 cursor-pointer"
        >
          {FLOOR_FILTERS.map((fl) => (
            <option key={fl.key} value={fl.key}>
              {isMarathi ? fl.mr : fl.en}
            </option>
          ))}
        </select>
      </div>

      {/* Member Type + Status/Email Chips */}
      <div className="flex flex-wrap items-center gap-1.5 pb-0.5">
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
            className={`px-3 py-1 rounded-xl text-[11px] sm:text-xs font-bold whitespace-nowrap cursor-pointer ${
              typeFilter === tf.key
                ? 'bg-indigo-600 text-white'
                : 'bg-white text-slate-600 border border-slate-200'
            }`}
          >
            {isMarathi ? tf.mr : tf.en}
          </button>
        ))}

        <span className="h-4 w-px bg-slate-200 mx-0.5 hidden sm:inline-block" />

        {[
          { key: 'ALL', mr: 'सर्व स्थिती', en: 'All Status' },
          { key: 'ACTIVE', mr: `सक्रिय (${fmtNum(activeCount)})`, en: `Active (${activeCount})` },
          { key: 'INACTIVE', mr: 'बंद', en: 'Inactive' },
          { key: 'DUMMY', mr: `Dummy / No Email (${fmtNum(dummyCount)})`, en: `Dummy / No Email (${dummyCount})` },
          { key: 'REAL_LOGIN', mr: 'वैध ईमेल', en: 'Valid Email' },
        ].map((sf) => (
          <button
            key={sf.key}
            type="button"
            onClick={() => setStatusFilter(sf.key)}
            className={`px-2.5 py-1 rounded-xl text-[11px] sm:text-xs font-bold whitespace-nowrap cursor-pointer ${
              statusFilter === sf.key
                ? sf.key === 'DUMMY'
                  ? 'bg-amber-600 text-white'
                  : 'bg-emerald-600 text-white'
                : 'bg-white text-slate-600 border border-slate-200'
            }`}
          >
            {isMarathi ? sf.mr : sf.en}
          </button>
        ))}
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
            const hasUsableEmail = isUsableMemberEmail(member.email, duplicateEmailSet);
            const hasLogin = Boolean(
              member.auth_user_id || member.auth_created || authCreatedIds[member.id]
            );
            const hasSavedTempPass = Boolean(credsByUser[member.id]?.password);
            const isBusy = authActionUserId === member.id;
            const designationDisplay = formatDesignationLabel(member.designation, {
              marathi: isMarathi,
            });

            return (
              <div
                key={member.id}
                className="p-3 sm:px-4 flex flex-wrap items-center justify-between gap-2.5 text-xs"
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
                    <div className="text-[11px] text-slate-400 truncate">
                      {member.email}
                      {!hasUsableEmail && (
                        <span className="ml-1.5 text-amber-700 font-semibold">
                          ({isMarathi ? 'Dummy / Duplicate' : 'Dummy / Duplicate'})
                        </span>
                      )}
                    </div>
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

                  {hasUsableEmail && !hasLogin && (
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => runAuthPasswordAction(member, { isCreate: true })}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-bold cursor-pointer disabled:opacity-60"
                      title={isMarathi ? 'Auth मध्ये Login तयार करा' : 'Create Auth Login'}
                    >
                      <KeyRound className="w-3.5 h-3.5" />
                      <span>
                        {isBusy
                          ? isMarathi
                            ? 'तयार...'
                            : 'Creating...'
                          : isMarathi
                          ? 'Create Login'
                          : 'Create Login'}
                      </span>
                    </button>
                  )}

                  {hasUsableEmail && hasLogin && (
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => runAuthPasswordAction(member, { isCreate: false })}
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
                        {isBusy
                          ? isMarathi
                            ? 'रीसेट...'
                            : 'Resetting...'
                          : isMarathi
                          ? 'WhatsApp पासवर्ड'
                          : 'WhatsApp Pass'}
                      </span>
                    </button>
                  )}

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

