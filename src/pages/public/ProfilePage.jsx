// src/pages/public/ProfilePage.jsx
import React, { useCallback, useEffect, useState } from 'react';
import Swal from 'sweetalert2';
import {
  UserCircle,
  Users,
  Home,
  KeyRound,
  Plus,
  Pencil,
  Trash2,
  Eye,
  EyeOff,
  Save,
  Car,
  Bike,
  Droplets,
  Calendar,
  Phone,
  X,
  ShieldCheck,
} from 'lucide-react';
import { supabase } from '../../config/supabaseClient';
import { useAuth } from '../../context/AuthContext';
import { useLanguage } from '../../context/LanguageContext';
import { toMarathiDigits } from '../../utils/formatters';
import { showError, showSuccess, showWarning } from '../../utils/alert';

const BLOOD_GROUPS = ['A+', 'B+', 'O+', 'AB+', 'A-', 'B-', 'O-', 'AB-'];

const EMPTY_MEMBER_FORM = {
  id: null,
  name: '',
  dob: '',
  blood_group: '',
  mobile: '',
  two_wheeler: '',
  four_wheeler: '',
};

export default function ProfilePage() {
  const { user, profile, flats, activeFlat, activeRole, refreshUser } = useAuth();
  const { isMarathi } = useLanguage();

  const [activeTab, setActiveTab] = useState('family'); // 'family' | 'rent' | 'security'
  const [editProfileOpen, setEditProfileOpen] = useState(false);

  // Own profile state
  const [fullName, setFullName] = useState('');
  const [birthDate, setBirthDate] = useState('');
  const [bloodGroup, setBloodGroup] = useState('');
  const [mobile, setMobile] = useState('');
  const [twoWheeler, setTwoWheeler] = useState('');
  const [fourWheeler, setFourWheeler] = useState('');
  const [loadingOwnProfile, setLoadingOwnProfile] = useState(false);
  const [savingProfile, setSavingProfile] = useState(false);

  // Family members state
  const [familyMembers, setFamilyMembers] = useState([]);
  const [loadingFamily, setLoadingFamily] = useState(false);
  const [memberModalOpen, setMemberModalOpen] = useState(false);
  const [memberForm, setMemberForm] = useState(EMPTY_MEMBER_FORM);
  const [savingMember, setSavingMember] = useState(false);

  // Tenants / Rent state
  const [tenants, setTenants] = useState([]);
  const [loadingTenants, setLoadingTenants] = useState(false);

  // Password change state
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [revealPass, setRevealPass] = useState(false);
  const [updatingPass, setUpdatingPass] = useState(false);

  const hasRentedFlat = Array.isArray(flats)
    ? flats.some((f) => String(f.occupancy || '').toLowerCase() === 'tenant' || f.is_rented)
    : false;

  const applyProfileFields = useCallback((row) => {
    if (!row) return;
    setFullName(row.full_name || '');
    setBirthDate(row.birth_date || row.dob || '');
    setBloodGroup(row.blood_group || '');
    setMobile(row.mobile || '');
    setTwoWheeler(row.two_wheeler || row.bike_no || '');
    setFourWheeler(row.four_wheeler || row.car_no || '');
  }, []);

  const fetchFullProfileFromDb = useCallback(async () => {
    if (!user?.id) return;
    setLoadingOwnProfile(true);
    const { data, error } = await supabase
      .from('user_profiles')
      .select('*')
      .eq('id', user.id)
      .single();
    setLoadingOwnProfile(false);

    if (!error && data) {
      applyProfileFields(data);
    } else if (profile) {
      applyProfileFields(profile);
    }
  }, [user?.id, profile, applyProfileFields]);

  useEffect(() => {
    if (profile) applyProfileFields(profile);
    fetchFullProfileFromDb();
  }, [profile, fetchFullProfileFromDb, applyProfileFields]);

  const handleToggleEditProfile = async () => {
    const nextOpen = !editProfileOpen;
    setEditProfileOpen(nextOpen);
    if (nextOpen) {
      await fetchFullProfileFromDb();
    }
  };

  const loadFamilyAndTenants = useCallback(async () => {
    if (!user?.id) return;
    setLoadingFamily(true);
    setLoadingTenants(true);

    const [{ data: famData, error: famErr }, { data: tenData, error: tenErr }] = await Promise.all([
      supabase
        .from('family_members')
        .select('*')
        .eq('user_id', user.id)
        .neq('status', 'deleted')
        .order('id', { ascending: true }),
      supabase
        .from('room_tenants')
        .select('*')
        .neq('status', 'deleted')
        .order('id', { ascending: true }),
    ]);

    setLoadingFamily(false);
    setLoadingTenants(false);

    if (!famErr && Array.isArray(famData)) setFamilyMembers(famData);
    if (!tenErr && Array.isArray(tenData)) {
      const flatSet = new Set((flats || []).map((f) => String(f.flat_no)));
      const filtered =
        flatSet.size > 0 ? tenData.filter((t) => flatSet.has(String(t.flat_no))) : tenData;
      setTenants(filtered);
    }
  }, [user?.id, flats]);

  useEffect(() => {
    loadFamilyAndTenants();
  }, [loadFamilyAndTenants]);

  const handleSaveOwnProfile = async (e) => {
    e.preventDefault();
    if (!user?.id) return;
    if (!fullName.trim()) {
      showWarning(
        isMarathi ? 'नाव आवश्यक आहे' : 'Name Required',
        isMarathi ? 'कृपया मालकाचे/सदस्याचे पूर्ण नाव टाका.' : 'Please enter full name.'
      );
      return;
    }

    setSavingProfile(true);
    const { data: updatedRow, error } = await supabase
      .from('user_profiles')
      .update({
        full_name: fullName.trim(),
        birth_date: birthDate || null,
        blood_group: bloodGroup || null,
        mobile: mobile.trim() || null,
        two_wheeler: twoWheeler.trim().toUpperCase() || null,
        four_wheeler: fourWheeler.trim().toUpperCase() || null,
      })
      .eq('id', user.id)
      .select('*')
      .single();

    setSavingProfile(false);
    if (error) {
      showError(isMarathi ? 'प्रोफाइल सेव्ह झाले नाही' : 'Save Failed', error.message);
      return;
    }

    if (updatedRow) applyProfileFields(updatedRow);
    setEditProfileOpen(false);
    showSuccess(
      isMarathi ? 'प्रोफाइल सेव्ह झाले' : 'Profile Saved',
      isMarathi ? 'माहिती अपडेट केली आहे.' : 'Profile details updated.'
    );
    if (typeof refreshUser === 'function') await refreshUser();
  };

  const openAddMemberModal = () => {
    setMemberForm(EMPTY_MEMBER_FORM);
    setMemberModalOpen(true);
  };

  const openEditMemberModal = (item) => {
    setMemberForm({
      id: item.id,
      name: item.name || '',
      dob: item.dob || item.birth_date || '',
      blood_group: item.blood_group || '',
      mobile: item.mobile || '',
      two_wheeler: item.two_wheeler || item.bike_no || '',
      four_wheeler: item.four_wheeler || item.car_no || '',
    });
    setMemberModalOpen(true);
  };

  const handleSaveFamilyMember = async (e) => {
    e.preventDefault();
    if (!user?.id) return;

    if (!memberForm.name.trim() || !memberForm.dob) {
      showWarning(
        isMarathi ? 'माहिती अपूर्ण आहे' : 'Missing Fields',
        isMarathi ? 'सदस्याचे नाव आणि जन्मतारीख आवश्यक आहे.' : 'Member name and birth date are required.'
      );
      return;
    }

    setSavingMember(true);
    const payload = {
      user_id: user.id,
      flat_no: activeFlat || null,
      name: memberForm.name.trim(),
      dob: memberForm.dob,
      blood_group: memberForm.blood_group || null,
      mobile: memberForm.mobile.trim() || null,
      two_wheeler: memberForm.two_wheeler.trim().toUpperCase() || null,
      four_wheeler: memberForm.four_wheeler.trim().toUpperCase() || null,
      status: 'active',
    };

    const query = memberForm.id
      ? supabase.from('family_members').update(payload).eq('id', memberForm.id).eq('user_id', user.id)
      : supabase.from('family_members').insert(payload);

    const { error } = await query;
    setSavingMember(false);

    if (error) {
      showError(isMarathi ? 'सदस्य सेव्ह झाला नाही' : 'Failed to save member', error.message);
      return;
    }

    setMemberModalOpen(false);
    setMemberForm(EMPTY_MEMBER_FORM);
    showSuccess(isMarathi ? 'सदस्याची माहिती जतन झाली' : 'Family member saved');
    loadFamilyAndTenants();
  };

  const handleDeleteFamilyMember = async (member) => {
    const res = await Swal.fire({
      title: isMarathi ? 'सदस्य काढायचा का?' : 'Remove Family Member?',
      text: isMarathi
        ? `${member.name} यांची नोंद सॉफ्ट डिलीट केली जाईल.`
        : `${member.name} will be soft-deleted.`,
      icon: 'warning',
      showCancelButton: true,
      confirmButtonColor: '#4f46e5',
      cancelButtonColor: '#64748b',
      confirmButtonText: isMarathi ? 'हो, काढा' : 'Yes, Remove',
      cancelButtonText: isMarathi ? 'रद्द करा' : 'Cancel',
    });

    if (!res.isConfirmed) return;

    const { error } = await supabase
      .from('family_members')
      .update({ status: 'deleted' })
      .eq('id', member.id)
      .eq('user_id', user.id);

    if (error) {
      showError(isMarathi ? 'डिलीट झाले नाही' : 'Delete failed', error.message);
      return;
    }

    setFamilyMembers((prev) => prev.filter((m) => m.id !== member.id));
    showSuccess(isMarathi ? 'नोंद काढली' : 'Member removed');
  };

  const handleSaveNewPassword = async (e) => {
    e.preventDefault();
    if (!newPassword || newPassword.length < 6) {
      showWarning(
        isMarathi ? 'पासवर्ड लहान आहे' : 'Weak Password',
        isMarathi ? 'पासवर्ड किमान ६ अक्षरांचा असावा.' : 'Password must be at least 6 characters.'
      );
      return;
    }
    if (newPassword !== confirmPassword) {
      showWarning(
        isMarathi ? 'पासवर्ड जुळत नाही' : 'Password Mismatch',
        isMarathi ? 'नवीन पासवर्ड व पुष्टी समान असावी.' : 'New password and confirmation must match.'
      );
      return;
    }

    setUpdatingPass(true);
    const { error } = await supabase.auth.updateUser({ password: newPassword });
    setUpdatingPass(false);

    if (error) {
      showError(isMarathi ? 'पासवर्ड बदलला नाही' : 'Password update failed', error.message);
      return;
    }

    setNewPassword('');
    setConfirmPassword('');
    showSuccess(
      isMarathi ? 'पासवर्ड बदलला' : 'Password Updated',
      isMarathi ? 'तुमचा नवीन पासवर्ड यशस्वीरीत्या सेट झाला आहे.' : 'Your password has been updated.'
    );
  };

  const flatLabel = activeFlat ? (isMarathi ? toMarathiDigits(activeFlat) : activeFlat) : '-';
  const familyCountLabel = isMarathi ? toMarathiDigits(familyMembers.length) : familyMembers.length;
  const tenantCountLabel = isMarathi ? toMarathiDigits(tenants.length) : tenants.length;

  return (
    <div className="space-y-3">
      {/* Compact Active Owner Snapshot Card */}
      <div className="bg-white rounded-2xl border border-slate-200 p-3.5 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-11 h-11 rounded-2xl bg-gradient-to-br from-indigo-600 to-violet-600 text-white flex items-center justify-center shrink-0 shadow-xs">
            <UserCircle className="w-6 h-6" />
          </div>
          <div className="min-w-0 space-y-1">
            <div className="flex items-center gap-2 flex-wrap">
              <h1 className="text-base font-extrabold text-slate-900 truncate">
                {fullName || profile?.full_name || (isMarathi ? 'सभासद' : 'Member')}
              </h1>
              <span className="px-2 py-0.5 rounded-lg bg-indigo-50 text-indigo-700 text-[10px] font-extrabold">
                {activeRole}
              </span>
              <span className="px-2 py-0.5 rounded-lg bg-slate-100 text-slate-700 text-[10px] font-extrabold">
                {isMarathi ? `रूम ${flatLabel}` : `Flat ${flatLabel}`}
              </span>
              {bloodGroup && (
                <span className="px-2 py-0.5 rounded-lg bg-rose-50 text-rose-700 text-[10px] font-extrabold">
                  {bloodGroup}
                </span>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2.5 text-[11px] text-slate-600 font-medium">
              {birthDate && <span>🎂 {birthDate}</span>}
              {mobile && <span>📞 {mobile}</span>}
              {twoWheeler && <span>🚲 {twoWheeler}</span>}
              {fourWheeler && <span>🚗 {fourWheeler}</span>}
            </div>
          </div>
        </div>

        <button
          type="button"
          onClick={handleToggleEditProfile}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-extrabold transition cursor-pointer shrink-0"
        >
          <Pencil className="w-3.5 h-3.5" />
          <span>{editProfileOpen ? (isMarathi ? 'बंद करा' : 'Close') : isMarathi ? 'एडिट प्रोफाइल' : 'Edit Profile'}</span>
        </button>
      </div>

      {/* Collapsible Owner Details Editor (Always populated from DB) */}
      {editProfileOpen && (
        <form
          onSubmit={handleSaveOwnProfile}
          className="bg-white rounded-2xl border border-indigo-200 p-4 space-y-3 text-xs shadow-2xs"
        >
          <div className="flex items-center justify-between">
            <span className="font-extrabold text-xs text-indigo-900">
              {isMarathi ? 'मालक / सभासद माहिती अपडेट करा' : 'Update Owner / Member Details'}
            </span>
            {loadingOwnProfile && (
              <span className="text-[11px] text-indigo-600 font-semibold">
                {isMarathi ? 'डेटा लोड होत आहे...' : 'Loading data...'}
              </span>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
            <div>
              <label className="block font-bold text-slate-700 mb-1">
                {isMarathi ? 'पूर्ण नाव *' : 'Full Name *'}
              </label>
              <input
                type="text"
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                className="w-full px-3 py-1.5 rounded-xl border border-slate-200 bg-slate-50/70 focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />
            </div>

            <div>
              <label className="flex items-center gap-1 font-bold text-slate-700 mb-1">
                <Calendar className="w-3.5 h-3.5 text-indigo-600" />
                <span>{isMarathi ? 'जन्मतारीख' : 'Birth Date'}</span>
              </label>
              <input
                type="date"
                value={birthDate}
                onChange={(e) => setBirthDate(e.target.value)}
                className="w-full px-3 py-1.5 rounded-xl border border-slate-200 bg-slate-50/70 focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />
            </div>

            <div>
              <label className="flex items-center gap-1 font-bold text-slate-700 mb-1">
                <Droplets className="w-3.5 h-3.5 text-rose-600" />
                <span>{isMarathi ? 'रक्तगट' : 'Blood Group'}</span>
              </label>
              <select
                value={bloodGroup}
                onChange={(e) => setBloodGroup(e.target.value)}
                className="w-full px-3 py-1.5 rounded-xl border border-slate-200 bg-slate-50/70 font-semibold focus:outline-none focus:ring-2 focus:ring-indigo-500"
              >
                <option value="">{isMarathi ? '- निवडा -' : '- Select -'}</option>
                {BLOOD_GROUPS.map((bg) => (
                  <option key={bg} value={bg}>
                    {bg}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="flex items-center gap-1 font-bold text-slate-700 mb-1">
                <Phone className="w-3.5 h-3.5 text-indigo-600" />
                <span>{isMarathi ? 'मोबाईल नं.' : 'Mobile No.'}</span>
              </label>
              <input
                type="tel"
                maxLength={10}
                value={mobile}
                onChange={(e) => setMobile(e.target.value)}
                placeholder="98XXXXXXXX"
                className="w-full px-3 py-1.5 rounded-xl border border-slate-200 bg-slate-50/70 focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />
            </div>

            <div>
              <label className="flex items-center gap-1 font-bold text-slate-700 mb-1">
                <Bike className="w-3.5 h-3.5 text-indigo-600" />
                <span>{isMarathi ? 'दुचाकी नं.' : 'Two-Wheeler No.'}</span>
              </label>
              <input
                type="text"
                value={twoWheeler}
                onChange={(e) => setTwoWheeler(e.target.value.toUpperCase())}
                placeholder="MH-XX-XXXX"
                className="w-full px-3 py-1.5 rounded-xl border border-slate-200 bg-slate-50/70 uppercase focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />
            </div>

            <div>
              <label className="flex items-center gap-1 font-bold text-slate-700 mb-1">
                <Car className="w-3.5 h-3.5 text-violet-600" />
                <span>{isMarathi ? 'चारचाकी नं.' : 'Four-Wheeler No.'}</span>
              </label>
              <input
                type="text"
                value={fourWheeler}
                onChange={(e) => setFourWheeler(e.target.value.toUpperCase())}
                placeholder="MH-XX-XXXX"
                className="w-full px-3 py-1.5 rounded-xl border border-slate-200 bg-slate-50/70 uppercase focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />
            </div>
          </div>

          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setEditProfileOpen(false)}
              className="px-3.5 py-1.5 rounded-xl bg-slate-100 text-slate-700 font-bold cursor-pointer"
            >
              {isMarathi ? 'रद्द' : 'Cancel'}
            </button>
            <button
              type="submit"
              disabled={savingProfile || loadingOwnProfile}
              className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 disabled:opacity-60 text-white font-extrabold cursor-pointer"
            >
              <Save className="w-3.5 h-3.5" />
              <span>{savingProfile ? (isMarathi ? 'सेव्ह होत आहे...' : 'Saving...') : isMarathi ? 'जतन करा' : 'Save'}</span>
            </button>
          </div>
        </form>
      )}

      {/* Active Segment Tabs: कुटुंब / भाडेकरू / पासवर्ड */}
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          onClick={() => setActiveTab('family')}
          className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-extrabold transition cursor-pointer ${
            activeTab === 'family'
              ? 'bg-indigo-600 text-white shadow-xs'
              : 'bg-white text-slate-700 border border-slate-200 hover:bg-indigo-50/50'
          }`}
        >
          <Users className="w-4 h-4" />
          <span>{isMarathi ? `कुटुंब (${familyCountLabel})` : `Family (${familyCountLabel})`}</span>
        </button>

        {(hasRentedFlat || tenants.length > 0) && (
          <button
            type="button"
            onClick={() => setActiveTab('rent')}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-extrabold transition cursor-pointer ${
              activeTab === 'rent'
                ? 'bg-indigo-600 text-white shadow-xs'
                : 'bg-white text-slate-700 border border-slate-200 hover:bg-indigo-50/50'
            }`}
          >
            <Home className="w-4 h-4" />
            <span>{isMarathi ? `भाडेकरू (${tenantCountLabel})` : `Tenants (${tenantCountLabel})`}</span>
          </button>
        )}

        <button
          type="button"
          onClick={() => setActiveTab('security')}
          className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-extrabold transition cursor-pointer ${
            activeTab === 'security'
              ? 'bg-indigo-600 text-white shadow-xs'
              : 'bg-white text-slate-700 border border-slate-200 hover:bg-indigo-50/50'
          }`}
        >
          <ShieldCheck className="w-4 h-4" />
          <span>{isMarathi ? 'पासवर्ड बदला' : 'Password'}</span>
        </button>
      </div>

      {/* Family Tab */}
      {activeTab === 'family' && (
        <div className="bg-white rounded-2xl border border-slate-200 p-4 space-y-3 text-xs">
          <div className="flex items-center justify-between gap-2">
            <div className="font-extrabold text-sm text-slate-900">
              {isMarathi ? 'कुटुंबातील सदस्य' : 'Family Members'}
            </div>
            <button
              type="button"
              onClick={openAddMemberModal}
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-bold cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>{isMarathi ? 'सदस्य जोडा' : 'Add Member'}</span>
            </button>
          </div>

          {loadingFamily ? (
            <div className="py-5 text-center text-slate-500">
              {isMarathi ? 'लोड होत आहे...' : 'Loading...'}
            </div>
          ) : familyMembers.length === 0 ? (
            <div className="py-5 text-center text-slate-500">
              {isMarathi ? 'कुटुंबातील सदस्य जोडण्यासाठी "+ सदस्य जोडा" दाबा.' : 'Click "+ Add Member" to add family members.'}
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
              {familyMembers.map((m) => (
                <div
                  key={m.id}
                  className="p-3 rounded-2xl border border-slate-200/80 bg-slate-50/70 flex items-start justify-between gap-2"
                >
                  <div className="space-y-1 min-w-0">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <span className="font-extrabold text-sm text-slate-900">{m.name}</span>
                      {m.blood_group && (
                        <span className="px-2 py-0.5 rounded-md bg-rose-100 text-rose-700 text-[10px] font-extrabold">
                          {m.blood_group}
                        </span>
                      )}
                    </div>
                    <div className="text-[11px] text-slate-600 flex flex-wrap gap-2">
                      {(m.dob || m.birth_date) && <span>🎂 {m.dob || m.birth_date}</span>}
                      {m.mobile && <span>📞 {m.mobile}</span>}
                    </div>
                    {(m.two_wheeler || m.four_wheeler) && (
                      <div className="text-[11px] font-semibold text-indigo-700 flex flex-wrap gap-2">
                        {m.two_wheeler && <span>🚲 {m.two_wheeler}</span>}
                        {m.four_wheeler && <span>🚗 {m.four_wheeler}</span>}
                      </div>
                    )}
                  </div>

                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => openEditMemberModal(m)}
                      className="p-1.5 rounded-xl bg-white border border-slate-200 text-slate-700 hover:text-indigo-600 cursor-pointer"
                      title={isMarathi ? 'एडिट' : 'Edit'}
                    >
                      <Pencil className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDeleteFamilyMember(m)}
                      className="p-1.5 rounded-xl bg-white border border-slate-200 text-rose-600 hover:bg-rose-50 cursor-pointer"
                      title={isMarathi ? 'काढा' : 'Delete'}
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Rent / Tenants Tab */}
      {activeTab === 'rent' && (
        <div className="bg-white rounded-2xl border border-slate-200 p-4 space-y-3 text-xs">
          <div className="font-extrabold text-sm text-slate-900">
            {isMarathi ? 'रूम भाड्यावर दिलेले भाडेकरू' : 'Room Tenants'}
          </div>
          {loadingTenants ? (
            <div className="py-5 text-center text-slate-500">
              {isMarathi ? 'लोड होत आहे...' : 'Loading...'}
            </div>
          ) : tenants.length === 0 ? (
            <div className="py-5 text-center text-slate-500">
              {isMarathi ? 'भाडेकरूंची नोंद आढळली नाही.' : 'No tenant records found.'}
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
              {tenants.map((tItem) => (
                <div
                  key={tItem.id}
                  className="p-3 rounded-2xl border border-slate-200 bg-slate-50/70 space-y-1"
                >
                  <div className="font-extrabold text-sm text-slate-900">
                    {tItem.tenant_name || tItem.full_name || tItem.name}
                  </div>
                  <div className="text-[11px] text-slate-600 flex flex-wrap gap-2">
                    {tItem.flat_no && (
                      <span>
                        {isMarathi ? 'रूम:' : 'Unit:'}{' '}
                        {isMarathi ? toMarathiDigits(tItem.flat_no) : tItem.flat_no}
                      </span>
                    )}
                    {tItem.mobile && <span>📞 {tItem.mobile}</span>}
                    {tItem.blood_group && <span>🩸 {tItem.blood_group}</span>}
                  </div>
                  {(tItem.two_wheeler || tItem.four_wheeler) && (
                    <div className="text-[11px] font-semibold text-indigo-700 flex flex-wrap gap-2">
                      {tItem.two_wheeler && <span>🚲 {tItem.two_wheeler}</span>}
                      {tItem.four_wheeler && <span>🚗 {tItem.four_wheeler}</span>}
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Security / Password Tab */}
      {activeTab === 'security' && (
        <form
          onSubmit={handleSaveNewPassword}
          className="bg-white rounded-2xl border border-slate-200 p-4 space-y-2.5 text-xs max-w-md"
        >
          <div className="flex items-center gap-1.5 font-extrabold text-sm text-slate-900">
            <KeyRound className="w-4 h-4 text-rose-600" />
            <span>{isMarathi ? 'नवीन पासवर्ड सेट करा' : 'Set New Password'}</span>
          </div>

          <div className="relative">
            <input
              type={revealPass ? 'text' : 'password'}
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              placeholder={isMarathi ? 'नवीन पासवर्ड' : 'New password'}
              className="w-full px-3 py-2 pr-9 rounded-xl border border-slate-200 bg-slate-50/70 focus:outline-none focus:ring-2 focus:ring-indigo-500"
            />
            <button
              type="button"
              onClick={() => setRevealPass((r) => !r)}
              className="absolute right-2.5 top-2.5 text-slate-500 cursor-pointer"
            >
              {revealPass ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
            </button>
          </div>

          <input
            type={revealPass ? 'text' : 'password'}
            value={confirmPassword}
            onChange={(e) => setConfirmPassword(e.target.value)}
            placeholder={isMarathi ? 'पासवर्डची पुष्टी करा' : 'Confirm password'}
            className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-slate-50/70 focus:outline-none focus:ring-2 focus:ring-indigo-500"
          />

          <button
            type="submit"
            disabled={updatingPass}
            className="w-full py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 disabled:opacity-60 text-white font-extrabold cursor-pointer"
          >
            {updatingPass
              ? isMarathi ? 'अपडेट होत आहे...' : 'Updating...'
              : isMarathi ? 'अपडेट करा' : 'Update Password'}
          </button>
        </form>
      )}

      {/* Add / Edit Family Member Modal */}
      {memberModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/50 flex items-center justify-center p-4">
          <form
            onSubmit={handleSaveFamilyMember}
            className="w-full max-w-md rounded-3xl bg-white border border-slate-200 p-5 shadow-2xl space-y-3 text-xs"
          >
            <div className="flex items-center justify-between border-b border-slate-100 pb-2.5">
              <span className="text-sm font-extrabold text-slate-900">
                {memberForm.id
                  ? isMarathi ? 'सदस्य माहिती एडिट करा' : 'Edit Family Member'
                  : isMarathi ? 'नवीन सदस्य जोडा' : 'Add Family Member'}
              </span>
              <button
                type="button"
                onClick={() => setMemberModalOpen(false)}
                className="p-1 rounded-full bg-slate-100 text-slate-600 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div>
              <label className="block font-bold text-slate-700 mb-1">
                {isMarathi ? 'सदस्याचे नाव *' : 'Member Name *'}
              </label>
              <input
                type="text"
                value={memberForm.name}
                onChange={(e) => setMemberForm((f) => ({ ...f, name: e.target.value }))}
                placeholder={isMarathi ? 'पूर्ण नाव भरा' : 'Enter full name'}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-slate-50/70 focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className="block font-bold text-slate-700 mb-1">
                  {isMarathi ? 'जन्मतारीख *' : 'Birth Date *'}
                </label>
                <input
                  type="date"
                  value={memberForm.dob}
                  onChange={(e) => setMemberForm((f) => ({ ...f, dob: e.target.value }))}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-slate-50/70 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                />
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">
                  {isMarathi ? 'रक्तगट' : 'Blood Group'}
                </label>
                <select
                  value={memberForm.blood_group}
                  onChange={(e) => setMemberForm((f) => ({ ...f, blood_group: e.target.value }))}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-slate-50/70 font-semibold focus:outline-none focus:ring-2 focus:ring-indigo-500"
                >
                  <option value="">{isMarathi ? '- निवडा -' : '- Select -'}</option>
                  {BLOOD_GROUPS.map((bg) => (
                    <option key={bg} value={bg}>
                      {bg}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div>
              <label className="block font-bold text-slate-700 mb-1">
                {isMarathi ? 'मोबाईल नं.' : 'Mobile No.'}
              </label>
              <input
                type="tel"
                maxLength={10}
                value={memberForm.mobile}
                onChange={(e) => setMemberForm((f) => ({ ...f, mobile: e.target.value }))}
                placeholder="98XXXXXXXX"
                className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-slate-50/70 focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className="block font-bold text-slate-700 mb-1">
                  {isMarathi ? 'दुचाकी नं.' : 'Two-Wheeler No.'}
                </label>
                <input
                  type="text"
                  value={memberForm.two_wheeler}
                  onChange={(e) =>
                    setMemberForm((f) => ({ ...f, two_wheeler: e.target.value.toUpperCase() }))
                  }
                  placeholder="MH-XX-XXXX"
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-slate-50/70 uppercase focus:outline-none focus:ring-2 focus:ring-indigo-500"
                />
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">
                  {isMarathi ? 'चारचाकी नं.' : 'Four-Wheeler No.'}
                </label>
                <input
                  type="text"
                  value={memberForm.four_wheeler}
                  onChange={(e) =>
                    setMemberForm((f) => ({ ...f, four_wheeler: e.target.value.toUpperCase() }))
                  }
                  placeholder="MH-XX-XXXX"
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-slate-50/70 uppercase focus:outline-none focus:ring-2 focus:ring-indigo-500"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={savingMember}
              className="w-full py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 disabled:opacity-60 text-white font-extrabold mt-2 cursor-pointer"
            >
              {savingMember
                ? isMarathi ? 'जतन होत आहे...' : 'Saving...'
                : isMarathi ? 'माहिती जतन करा' : 'Save Member'}
            </button>
          </form>
        </div>
      )}
    </div>
  );
}
