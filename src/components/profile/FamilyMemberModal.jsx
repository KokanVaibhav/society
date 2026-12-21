// src/components/profile/FamilyMemberModal.jsx
import React from 'react';
import { X } from 'lucide-react';

const BLOOD_GROUPS = ['A+', 'B+', 'O+', 'AB+', 'A-', 'B-', 'O-', 'AB-'];

export default function FamilyMemberModal({
  open,
  form,
  saving = false,
  isMarathi = false,
  onChange,
  onClose,
  onSubmit,
}) {
  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/50 flex items-center justify-center p-4">
      <form
        onSubmit={onSubmit}
        className="w-full max-w-md rounded-3xl bg-white border border-slate-200 p-5 shadow-2xl space-y-3 text-xs"
      >
        <div className="flex items-center justify-between border-b border-slate-100 pb-2.5">
          <span className="text-sm font-extrabold text-slate-900">
            {form.id
              ? isMarathi
                ? 'सदस्य माहिती एडिट करा'
                : 'Edit Family Member'
              : isMarathi
              ? 'नवीन सदस्य जोडा'
              : 'Add Family Member'}
          </span>
          <button
            type="button"
            onClick={onClose}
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
            value={form.name}
            onChange={(e) => onChange('name', e.target.value)}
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
              value={form.dob}
              onChange={(e) => onChange('dob', e.target.value)}
              className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-slate-50/70 focus:outline-none focus:ring-2 focus:ring-indigo-500"
            />
          </div>

          <div>
            <label className="block font-bold text-slate-700 mb-1">
              {isMarathi ? 'रक्तगट' : 'Blood Group'}
            </label>
            <select
              value={form.blood_group}
              onChange={(e) => onChange('blood_group', e.target.value)}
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
            value={form.mobile}
            onChange={(e) => onChange('mobile', e.target.value)}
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
              value={form.two_wheeler}
              onChange={(e) => onChange('two_wheeler', e.target.value.toUpperCase())}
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
              value={form.four_wheeler}
              onChange={(e) => onChange('four_wheeler', e.target.value.toUpperCase())}
              placeholder="MH-XX-XXXX"
              className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-slate-50/70 uppercase focus:outline-none focus:ring-2 focus:ring-indigo-500"
            />
          </div>
        </div>

        <button
          type="submit"
          disabled={saving}
          className="w-full py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 disabled:opacity-60 text-white font-extrabold mt-2 cursor-pointer"
        >
          {saving
            ? isMarathi
              ? 'जतन होत आहे...'
              : 'Saving...'
            : isMarathi
            ? 'माहिती जतन करा'
            : 'Save Member'}
        </button>
      </form>
    </div>
  );
}
