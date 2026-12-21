// src/pages/public/ProfilePage.jsx
import React, { useCallback, useEffect, useState } from 'react';
import Swal from 'sweetalert2';
import { Users, Home, ShieldCheck, Plus, Pencil, Trash2 } from 'lucide-react';
import { supabase } from '../../config/supabaseClient';
import { useAuth } from '../../context/AuthContext';
import { useLanguage } from '../../context/LanguageContext';
import { useAppLock } from '../../hooks/useAppLock';
import { toMarathiDigits } from '../../utils/formatters';
import { showError, showSuccess, showWarning } from '../../utils/alert';
import ProfileOwnerCard from '../../components/profile/ProfileOwnerCard';
import FamilyMemberModal from '../../components/profile/FamilyMemberModal';
import ProfileSecurityTab from '../../components/profile/ProfileSecurityTab';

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

  const {
    hasPin,
    isEnabled: lockEnabled,
    hasBiometric,
    graceMinutes,
    setGraceMinutes,
    setPin,
    setLockEnabled,
    clearPin,
    enrollBiometric,
  } = useAppLock(user?.id);

  const [activeTab, setActiveTab] = useState('family'); // 'family' | 'rent' | 'security'
  const [editProfileOpen, setEditProfileOpen] = useState(false);

  // Own profile state
  const [ownerForm, setOwnerForm] = useState({
    fullName: '',
    birthDate: '',
    bloodGroup: '',
    mobile: '',
    twoWheeler: '',
    fourWheeler: '',
  });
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

  // Biometric state
  const [enrollingBio, setEnrollingBio] = useState(false);

  const hasRentedFlat = Array.isArray(flats)
    ? flats.some((f) => String(f.occupancy || '').toLowerCase() === 'tenant' || f.is_rented)
    : false;

  const applyProfileFields = useCallback((row) => {
    if (!row) return;
    setOwnerForm({
      fullName: row.full_name || '',
      birthDate: row.birth_date || row.dob || '',
      bloodGroup: row.blood_group || '',
      mobile: row.mobile || '',
      twoWheeler: row.two_wheeler || row.bike_no || '',
      fourWheeler: row.four_wheeler || row.car_no || '',
    });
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
    if (!ownerForm.fullName.trim()) {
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
        full_name: ownerForm.fullName.trim(),
        birth_date: ownerForm.birthDate || null,
        blood_group: ownerForm.bloodGroup || null,
        mobile: ownerForm.mobile.trim() || null,
        two_wheeler: ownerForm.twoWheeler.trim().toUpperCase() || null,
        four_wheeler: ownerForm.fourWheeler.trim().toUpperCase() || null,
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
        isMarathi
          ? 'सदस्याचे नाव आणि जन्मतारीख आवश्यक आहे.'
          : 'Member name and birth date are required.'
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
      ? supabase
          .from('family_members')
          .update(payload)
          .eq('id', memberForm.id)
          .eq('user_id', user.id)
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

  const handleSetPin = async (pinValue) => {
    const res = await setPin(pinValue);
    if (!res?.ok) {
      showWarning(
        isMarathi ? 'चुकीचा PIN' : 'Invalid PIN',
        res?.error || (isMarathi ? 'कृपया ४ अंकी PIN टाका.' : 'Enter a 4-digit PIN.')
      );
      return false;
    }
    showSuccess(
      isMarathi ? 'PIN सेव्ह झाला' : 'PIN Saved',
      isMarathi ? 'ॲप लॉक सुरू झाले आहे.' : 'App lock is now enabled.'
    );
    return true;
  };

  const handleEnrollBiometric = async () => {
    setEnrollingBio(true);
    const res = await enrollBiometric();
    setEnrollingBio(false);

    if (!res?.ok) {
      showWarning(
        isMarathi ? 'बायोमेट्रिक झाले नाही' : 'Biometric Failed',
        res?.error || (isMarathi ? 'डिव्हाइसवर बायोमेट्रिक उपलब्ध नाही.' : 'Biometric not available.')
      );
      return;
    }
    showSuccess(
      isMarathi ? 'फिंगरप्रिंट जोडले' : 'Fingerprint Enabled',
      isMarathi ? 'लॉक स्क्रीनवर फिंगरप्रिंट वापरता येईल.' : 'You can now unlock using fingerprint.'
    );
  };

  const familyCountLabel = isMarathi ? toMarathiDigits(familyMembers.length) : familyMembers.length;
  const tenantCountLabel = isMarathi ? toMarathiDigits(tenants.length) : tenants.length;

  return (
    <div className="space-y-3">
      <ProfileOwnerCard
        fullName={ownerForm.fullName}
        profileName={profile?.full_name}
        activeRole={activeRole}
        activeFlat={activeFlat}
        bloodGroup={ownerForm.bloodGroup}
        birthDate={ownerForm.birthDate}
        mobile={ownerForm.mobile}
        twoWheeler={ownerForm.twoWheeler}
        fourWheeler={ownerForm.fourWheeler}
        editOpen={editProfileOpen}
        loading={loadingOwnProfile}
        saving={savingProfile}
        isMarathi={isMarathi}
        onToggleEdit={handleToggleEditProfile}
        onChangeField={(field, val) => setOwnerForm((prev) => ({ ...prev, [field]: val }))}
        onSubmit={handleSaveOwnProfile}
      />

      {/* Segment Tabs */}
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
            <span>
              {isMarathi ? `भाडेकरू (${tenantCountLabel})` : `Tenants (${tenantCountLabel})`}
            </span>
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
          <span>{isMarathi ? 'पासवर्ड व लॉक' : 'Security & Lock'}</span>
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
              {isMarathi
                ? 'कुटुंबातील सदस्य जोडण्यासाठी "+ सदस्य जोडा" दाबा.'
                : 'Click "+ Add Member" to add family members.'}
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

      {/* Security Tab */}
      {activeTab === 'security' && (
        <ProfileSecurityTab
          isMarathi={isMarathi}
          newPassword={newPassword}
          confirmPassword={confirmPassword}
          revealPass={revealPass}
          updatingPass={updatingPass}
          onChangeNewPassword={setNewPassword}
          onChangeConfirmPassword={setConfirmPassword}
          onToggleRevealPass={() => setRevealPass((r) => !r)}
          onUpdatePassword={handleSaveNewPassword}
          hasPin={hasPin}
          lockEnabled={lockEnabled}
          hasBiometric={hasBiometric}
          graceMinutes={graceMinutes}
          enrollingBio={enrollingBio}
          onSetPin={handleSetPin}
          onToggleLockEnabled={() => {
            const ok = setLockEnabled(!lockEnabled);
            if (ok) {
              showSuccess(
                isMarathi
                  ? lockEnabled
                    ? 'ॲप लॉक बंद केले'
                    : 'ॲप लॉक सुरू केले'
                  : lockEnabled
                  ? 'App lock disabled'
                  : 'App lock enabled'
              );
            }
          }}
          onChangeGraceMinutes={(mins) => {
            setGraceMinutes(mins);
            showSuccess(
              isMarathi ? 'ऑटो-लॉक वेळ सेव्ह झाली' : 'Auto-lock timer updated'
            );
          }}
          onEnrollBiometric={handleEnrollBiometric}
          onClearPin={() => {
            clearPin();
            showSuccess(isMarathi ? 'PIN काढला' : 'PIN removed');
          }}
        />
      )}

      <FamilyMemberModal
        open={memberModalOpen}
        form={memberForm}
        saving={savingMember}
        isMarathi={isMarathi}
        onChange={(field, val) => setMemberForm((f) => ({ ...f, [field]: val }))}
        onClose={() => setMemberModalOpen(false)}
        onSubmit={handleSaveFamilyMember}
      />
    </div>
  );
}
