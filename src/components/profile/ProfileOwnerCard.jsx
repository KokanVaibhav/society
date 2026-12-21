// src/components/profile/ProfileOwnerCard.jsx
import React from 'react';
import {
  UserCircle,
  Pencil,
  Save,
  Calendar,
  Droplets,
  Phone,
  Bike,
  Car,
} from 'lucide-react';
import { toMarathiDigits } from '../../utils/formatters';

const BLOOD_GROUPS = ['A+', 'B+', 'O+', 'AB+', 'A-', 'B-', 'O-', 'AB-'];

export default function ProfileOwnerCard({
  fullName,
  profileName,
  activeRole,
  activeFlat,
  bloodGroup,
  birthDate,
  mobile,
  twoWheeler,
  fourWheeler,
  editOpen,
  loading,
  saving,
  isMarathi = false,
  onToggleEdit,
  onChangeField,
  onSubmit,
}) {
  const flatLabel = activeFlat ? (isMarathi ? toMarathiDigits(activeFlat) : activeFlat) : '-';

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
                {fullName || profileName || (isMarathi ? 'सभासद' : 'Member')}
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
          onClick={onToggleEdit}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-extrabold transition cursor-pointer shrink-0"
        >
          <Pencil className="w-3.5 h-3.5" />
          <span>
            {editOpen
              ? isMarathi ? 'बंद करा' : 'Close'
              : isMarathi ? 'एडिट प्रोफाइल' : 'Edit Profile'}
          </span>
        </button>
      </div>

      {/* Collapsible Owner Details Editor */}
      {editOpen && (
        <form
          onSubmit={onSubmit}
          className="bg-white rounded-2xl border border-indigo-200 p-4 space-y-3 text-xs shadow-2xs"
        >
          <div className="flex items-center justify-between">
            <span className="font-extrabold text-xs text-indigo-900">
              {isMarathi ? 'मालक / सभासद माहिती अपडेट करा' : 'Update Owner / Member Details'}
            </span>
            {loading && (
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
                onChange={(e) => onChangeField('fullName', e.target.value)}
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
                onChange={(e) => onChangeField('birthDate', e.target.value)}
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
                onChange={(e) => onChangeField('bloodGroup', e.target.value)}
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
                onChange={(e) => onChangeField('mobile', e.target.value)}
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
                onChange={(e) => onChangeField('twoWheeler', e.target.value.toUpperCase())}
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
                onChange={(e) => onChangeField('fourWheeler', e.target.value.toUpperCase())}
                placeholder="MH-XX-XXXX"
                className="w-full px-3 py-1.5 rounded-xl border border-slate-200 bg-slate-50/70 uppercase focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />
            </div>
          </div>

          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={onToggleEdit}
              className="px-3.5 py-1.5 rounded-xl bg-slate-100 text-slate-700 font-bold cursor-pointer"
            >
              {isMarathi ? 'रद्द' : 'Cancel'}
            </button>
            <button
              type="submit"
              disabled={saving || loading}
              className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 disabled:opacity-60 text-white font-extrabold cursor-pointer"
            >
              <Save className="w-3.5 h-3.5" />
              <span>
                {saving
                  ? isMarathi ? 'सेव्ह होत आहे...' : 'Saving...'
                  : isMarathi ? 'जतन करा' : 'Save'}
              </span>
            </button>
          </div>
        </form>
      )}
    </div>
  );
}
