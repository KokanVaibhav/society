// src/components/members/MemberFormModal.jsx
import React, { useEffect, useState } from 'react';
import { Sparkles, X } from 'lucide-react';
import {
  EMPTY_FORM,
  MEMBER_TYPE_OPTIONS,
  generateTempPassword,
  getMemberType,
} from '../../utils/memberHelpers';
import { formatDesignationLabel } from '../../utils/formatters';
import { showError, showSuccess, showWarning } from '../../utils/alert';

export default function MemberFormModal({
  open,
  onClose,
  onSaved,
  supabase,
  record = null,
  memberFlats = [],
  roleOptions = [],
  designationList = [],
  isMarathi = false,
}) {
  const isEditing = Boolean(record?.id);

  const [form, setForm] = useState(EMPTY_FORM);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;

    if (record) {
      const mType = getMemberType(record);
      const joinedFlats = (memberFlats || [])
        .map((f) => f.flat_no)
        .filter(Boolean)
        .join(', ');

      setForm({
        authUid: record.id,
        fullName: record.full_name || '',
        email: record.email || '',
        mobile: record.mobile || '',
        initialPassword: '',
        globalRole: record.global_role || roleOptions[0] || 'member',
        memberType: mType,
        designation:
          record.designation || (mType === 'Committee' ? 'Committee Member' : 'Resident'),
        flatNo: joinedFlats,
        occupancy: memberFlats?.[0]?.occupancy || 'Owner',
      });
    } else {
      setForm({
        ...EMPTY_FORM,
        initialPassword: generateTempPassword(''),
        globalRole: roleOptions.includes('member') ? 'member' : roleOptions[0] || 'member',
      });
    }
  }, [open, record, memberFlats, roleOptions]);

  if (!open) return null;

  const handleGeneratePass = () => {
    const firstFlat = form.flatNo.split(',')[0]?.trim() || '';
    setForm((f) => ({ ...f, initialPassword: generateTempPassword(firstFlat) }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();

    const cleanName = form.fullName.trim();
    const cleanEmail = form.email.trim().toLowerCase();
    const cleanPass = form.initialPassword.trim();
    const parsedFlats = Array.from(
      new Set(
        form.flatNo
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean)
      )
    );
    const cleanMobile = form.mobile.trim() || null;

    if (!cleanName || (!isEditing && !cleanEmail)) {
      showWarning(
        isMarathi ? 'माहिती अपूर्ण आहे' : 'Missing Fields',
        isMarathi
          ? 'पूर्ण नाव आणि ईमेल आवश्यक आहे.'
          : 'Full name and email are required.'
      );
      return;
    }

    setSaving(true);

    // New member OR linking additional flat(s) to an existing email via Edge Function
    if (!isEditing) {
      const { data: fnData, error: fnErr } = await supabase.functions.invoke(
        'create-member-user',
        {
          body: {
            email: cleanEmail,
            password: cleanPass,
            full_name: cleanName,
            mobile: cleanMobile,
            global_role: form.globalRole,
            member_type: form.memberType,
            designation: form.designation.trim() || 'Resident',
            flats: parsedFlats,
            occupancy: form.occupancy,
          },
        }
      );

      setSaving(false);

      if (fnErr) {
        showError(
          isMarathi ? 'युझर तयार करता आला नाही' : 'Failed to create user',
          fnErr.message
        );
        return;
      }

      if (!fnData?.ok) {
        showError(
          isMarathi ? 'युझर तयार करता आला नाही' : 'Failed to create user',
          fnData?.error || 'Unknown error'
        );
        return;
      }

      const resolvedUid = fnData.user_id;
      const isExisting = Boolean(fnData.is_existing_user);

      showSuccess(
        isMarathi ? 'सभासद सेव्ह झाला' : 'Member saved',
        isExisting
          ? isMarathi
            ? 'हा ईमेल आधीच नोंदणीकृत होता; फ्लॅट त्याच लॉगिनला जोडला आहे.'
            : 'Email already exists; flat(s) linked to the same login.'
          : isMarathi
          ? 'आता WhatsApp बटणावरून तात्पुरता पासवर्ड व Google लॉगिन माहिती पाठवता येईल.'
          : 'You can now share login details via WhatsApp.'
      );

      onSaved?.({
        member: {
          id: resolvedUid,
          email: cleanEmail,
          full_name: cleanName,
          mobile: cleanMobile,
          global_role: form.globalRole,
          member_type: form.memberType,
          designation: form.designation.trim() || 'Resident',
          status: 'active',
        },
        email: cleanEmail,
        password: cleanPass,
        isNew: !isExisting,
      });
      onClose?.();
      return;
    }

    // Existing member edit: update profile & sync user_flats
    const uid = record.id;
    const payload = {
      id: uid,
      full_name: cleanName,
      mobile: cleanMobile,
      global_role: form.globalRole,
      member_type: form.memberType,
      designation: form.designation.trim() || 'Resident',
      status: record?.status || 'active',
    };
    if (cleanEmail) {
      payload.email = cleanEmail;
    }

    const { error: pErr } = await supabase
      .from('user_profiles')
      .upsert(payload, { onConflict: 'id' });

    if (pErr) {
      setSaving(false);
      showError(isMarathi ? 'सेव्ह झाले नाही' : 'Save failed', pErr.message);
      return;
    }

    const existingFlatSet = new Set(
      (memberFlats || []).map((f) => String(f.flat_no).trim())
    );
    const nextFlatSet = new Set(parsedFlats);

    const toRemove = [...existingFlatSet].filter((fno) => !nextFlatSet.has(fno));
    if (toRemove.length > 0) {
      await supabase
        .from('user_flats')
        .delete()
        .eq('user_id', uid)
        .in('flat_no', toRemove);
    }

    for (let i = 0; i < parsedFlats.length; i += 1) {
      const fno = parsedFlats[i];
      const { error: fErr } = await supabase.from('user_flats').upsert(
        {
          user_id: uid,
          flat_no: fno,
          flat_role: form.globalRole,
          occupancy: form.occupancy,
          is_primary: i === 0,
        },
        { onConflict: 'user_id,flat_no' }
      );

      if (fErr) {
        setSaving(false);
        showError(isMarathi ? 'फ्लॅट जोडता आला नाही' : 'Failed to link flat', fErr.message);
        return;
      }
    }

    setSaving(false);
    showSuccess(isMarathi ? 'माहिती अपडेट झाली' : 'Member updated');
    onSaved?.({
      member: { ...payload, id: uid },
      email: cleanEmail,
      password: '',
      isNew: false,
    });
    onClose?.();
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/50 flex items-center justify-center p-4 overflow-y-auto">
      <form
        onSubmit={handleSubmit}
        className="w-full max-w-lg rounded-3xl bg-white border border-slate-200 p-5 shadow-2xl space-y-3.5 text-xs my-auto"
      >
        <div className="flex items-center justify-between border-b border-slate-100 pb-3">
          <div>
            <span className="text-sm font-extrabold text-slate-900 block">
              {isEditing
                ? isMarathi
                  ? 'सभासद माहिती एडिट करा'
                  : 'Edit Member'
                : isMarathi
                ? 'नवीन सभासद / फ्लॅट जोडा'
                : 'Add Member / Flat'}
            </span>
            <span className="text-[11px] text-slate-500">
              {isMarathi
                ? 'एकाच ईमेलवर २+ फ्लॅट असल्यास कॉमा देऊन लिहा (उदा. 101, 102) किंवा तोच ईमेल पुन्हा वापरा.'
                : 'For 2+ flats on one email, separate by comma (e.g. 101, 102) or reuse the same email.'}
            </span>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-full bg-slate-100 text-slate-600 hover:bg-slate-200 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="block font-bold text-slate-700 mb-1">
              {isMarathi ? 'पूर्ण नाव *' : 'Full Name *'}
            </label>
            <input
              type="text"
              value={form.fullName}
              onChange={(e) => setForm((f) => ({ ...f, fullName: e.target.value }))}
              className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-slate-50/70 focus:outline-none focus:ring-2 focus:ring-indigo-500"
              required
            />
          </div>

          <div>
            <label className="block font-bold text-slate-700 mb-1">
              {isMarathi ? 'ईमेल / Gmail (लॉगिनसाठी) *' : 'Email / Gmail (for login) *'}
            </label>
            <input
              type="email"
              value={form.email}
              onChange={(e) => setForm((f) => ({ ...f, email: e.target.value }))}
              placeholder="name@gmail.com"
              className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-slate-50/70 focus:outline-none focus:ring-2 focus:ring-indigo-500"
              required={!isEditing}
            />
            <span className="text-[10px] text-slate-400 mt-0.5 block">
              {isMarathi
                ? 'Google लॉगिनसाठी सभासदाचा खरा Gmail ID वापरा.'
                : 'Use the member’s real Gmail ID for Google Sign-In.'}
            </span>
          </div>

          <div>
            <label className="block font-bold text-slate-700 mb-1">
              {isMarathi ? 'मोबाईल / WhatsApp नंबर' : 'Mobile / WhatsApp No.'}
            </label>
            <input
              type="text"
              value={form.mobile}
              onChange={(e) => setForm((f) => ({ ...f, mobile: e.target.value }))}
              placeholder="98XXXXXXXX"
              className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-slate-50/70 focus:outline-none focus:ring-2 focus:ring-indigo-500"
            />
          </div>

          <div>
            <label className="block font-bold text-slate-700 mb-1">
              {isMarathi ? 'फ्लॅट नं. (अनेक असल्यास कॉमा द्या)' : 'Flat No(s). (comma-separated)'}
            </label>
            <input
              type="text"
              value={form.flatNo}
              onChange={(e) => setForm((f) => ({ ...f, flatNo: e.target.value }))}
              placeholder="101, 102"
              className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-slate-50/70 focus:outline-none focus:ring-2 focus:ring-indigo-500"
            />
          </div>

          {!isEditing && (
            <div className="sm:col-span-2">
              <label className="block font-bold text-slate-700 mb-1">
                {isMarathi
                  ? 'तात्पुरता पासवर्ड (नवीन युझरसाठी; जुना ईमेल असल्यास रिकामे ठेवू शकता)'
                  : 'Temporary Password (for new user; optional if email already exists)'}
              </label>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={form.initialPassword}
                  onChange={(e) => setForm((f) => ({ ...f, initialPassword: e.target.value }))}
                  placeholder="Min 6 characters"
                  className="flex-1 px-3 py-2 rounded-xl border border-slate-200 bg-slate-50/70 font-mono focus:outline-none focus:ring-2 focus:ring-indigo-500"
                />
                <button
                  type="button"
                  onClick={handleGeneratePass}
                  className="px-3 py-2 rounded-xl bg-indigo-50 hover:bg-indigo-100 text-indigo-700 font-bold inline-flex items-center gap-1 cursor-pointer shrink-0"
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>{isMarathi ? 'तयार करा' : 'Generate'}</span>
                </button>
              </div>
            </div>
          )}

          <div>
            <label className="block font-bold text-slate-700 mb-1">
              {isMarathi ? 'सदस्याचा प्रकार' : 'Member Type'}
            </label>
            <select
              value={form.memberType}
              onChange={(e) => setForm((f) => ({ ...f, memberType: e.target.value }))}
              className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-slate-50/70 font-semibold focus:outline-none focus:ring-2 focus:ring-indigo-500"
            >
              {MEMBER_TYPE_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {isMarathi ? opt.mr : opt.en}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block font-bold text-slate-700 mb-1">
              {isMarathi ? 'पद (Designation)' : 'Designation'}
            </label>
            <input
              type="text"
              list="designation-presets-list"
              value={form.designation}
              onChange={(e) => setForm((f) => ({ ...f, designation: e.target.value }))}
              placeholder="President / Secretary / Treasurer"
              className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-slate-50/70 focus:outline-none focus:ring-2 focus:ring-indigo-500"
            />
            <datalist id="designation-presets-list">
              {designationList.map((d) => (
                <option key={d} value={d}>
                  {isMarathi ? formatDesignationLabel(d, { marathi: true }) : d}
                </option>
              ))}
            </datalist>
          </div>

          <div>
            <label className="block font-bold text-slate-700 mb-1">
              {isMarathi ? 'अ‍ॅक्सेस रोल' : 'Access Role'}
            </label>
            <select
              value={form.globalRole}
              onChange={(e) => setForm((f) => ({ ...f, globalRole: e.target.value }))}
              className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-slate-50/70 font-semibold focus:outline-none focus:ring-2 focus:ring-indigo-500"
            >
              {roleOptions.map((r) => (
                <option key={r} value={r}>
                  {r}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block font-bold text-slate-700 mb-1">
              {isMarathi ? 'निवास प्रकार' : 'Occupancy'}
            </label>
            <select
              value={form.occupancy}
              onChange={(e) => setForm((f) => ({ ...f, occupancy: e.target.value }))}
              className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-slate-50/70 font-semibold focus:outline-none focus:ring-2 focus:ring-indigo-500"
            >
              <option value="Owner">{isMarathi ? 'मालक (Owner)' : 'Owner'}</option>
              <option value="Tenant">{isMarathi ? 'भाडेकरू (Tenant)' : 'Tenant'}</option>
            </select>
          </div>
        </div>

        <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold cursor-pointer"
          >
            {isMarathi ? 'रद्द करा' : 'Cancel'}
          </button>
          <button
            type="submit"
            disabled={saving}
            className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 disabled:opacity-60 text-white font-extrabold cursor-pointer"
          >
            {saving
              ? isMarathi
                ? 'सेव्ह होत आहे...'
                : 'Saving...'
              : isMarathi
              ? 'सेव्ह करा'
              : 'Save'}
          </button>
        </div>
      </form>
    </div>
  );
}
