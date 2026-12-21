// src/components/jatra/JatraPublicForm.jsx
import React, { useMemo, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  CheckCircle2,
  AlertCircle,
  Loader2,
  Sparkles,
  ChevronRight,
  ChevronLeft,
  Utensils,
  Building2,
  User,
} from 'lucide-react';
import { supabase } from '../../config/supabaseClient';
import {
  DEFAULT_JATRA_SLUG,
  BUILDING_NAME_OPTIONS,
  USER_TYPE_OPTIONS,
  CURRENT_STATUS_OPTIONS,
  FOOD_CHOICE_OPTIONS,
  stripDevanagari,
  sanitizeMobileInput,
  calculateAmount,
  buildSearchTag,
  validateJatraForm,
  mapRegistrationError,
} from '../../utils/jatraHelpers';

const INITIAL_FORM = {
  fullName: '',
  mobileNumber: '',
  buildingName: 'Kokan Vaibhav',
  userType: 'Owner',
  currentStatus: 'Living Here',
  referenceName: '',
  foodChoice: 'Mutton',
  remarks: '',
};

export default function JatraPublicForm({ eventConfig, onSubmitted }) {
  const ratePerQty = Number(eventConfig?.rate_per_qty) || 0;
  const eventSlug = eventConfig?.event_slug || DEFAULT_JATRA_SLUG;
  const title = eventConfig?.title || 'Jatra Registration';

  const [step, setStep] = useState(1);
  const [form, setForm] = useState(INITIAL_FORM);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [submittedRecord, setSubmittedRecord] = useState(null);

  const totalAmount = useMemo(
    () => calculateAmount(1, ratePerQty),
    [ratePerQty]
  );

  const handleEnglishChange = (field, value) => {
    const cleaned = stripDevanagari(value);
    setForm((prev) => ({ ...prev, [field]: cleaned }));
    if (errorMsg) setErrorMsg('');
  };

  const handleMobileChange = (value) => {
    const cleaned = sanitizeMobileInput(value);
    setForm((prev) => ({ ...prev, mobileNumber: cleaned }));
    if (errorMsg) setErrorMsg('');
  };

  const handleNextStep = () => {
    setErrorMsg('');
    if (!form.fullName.trim()) {
      setErrorMsg('Please enter Full Name (English only).');
      return;
    }
    if (!/^[6-9]\d{9}$/.test(sanitizeMobileInput(form.mobileNumber))) {
      setErrorMsg('Please enter a valid 10-digit Indian mobile number.');
      return;
    }
    if (!form.referenceName.trim()) {
      setErrorMsg('Please enter Room Number / Reference Name.');
      return;
    }
    setStep(2);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setErrorMsg('');

    const validationError = validateJatraForm(form);
    if (validationError) {
      setErrorMsg(validationError);
      return;
    }

    setSubmitting(true);
    try {
      const payload = {
        event_slug: eventSlug,
        full_name: form.fullName.trim(),
        mobile_number: sanitizeMobileInput(form.mobileNumber),
        quantity: 1,
        amount: totalAmount,
        payment_status: 'Pending',
        reference_name: form.referenceName.trim() || null,
        remarks: form.remarks.trim() || null,
        extra_data: {
          buildingName: form.buildingName,
          userType: form.userType,
          currentStatus: form.currentStatus,
          foodChoice: form.foodChoice,
        },
        search_tag: buildSearchTag(form),
        updated_by: 'public_form',
      };

      const { error } = await supabase
        .from('event_registrations')
        .insert([payload]);

      if (error) throw error;

      setSubmittedRecord({
        fullName: payload.full_name,
        mobileNumber: payload.mobile_number,
        buildingName: form.buildingName,
        referenceName: form.referenceName.trim(),
        userType: form.userType,
        foodChoice: form.foodChoice,
        amount: payload.amount,
      });
      setForm(INITIAL_FORM);
      setStep(1);
      onSubmitted?.(payload);
    } catch (err) {
      setErrorMsg(mapRegistrationError(err));
    } finally {
      setSubmitting(false);
    }
  };

  if (submittedRecord) {
    return (
      <motion.div
        initial={{ opacity: 0, scale: 0.96 }}
        animate={{ opacity: 1, scale: 1 }}
        className="max-w-lg mx-auto bg-white border border-emerald-200 rounded-3xl p-5 shadow-md text-center space-y-3"
      >
        <div className="w-14 h-14 mx-auto rounded-full bg-emerald-50 flex items-center justify-center">
          <CheckCircle2 className="w-8 h-8 text-emerald-600" />
        </div>
        <h2 className="text-lg font-black text-slate-900">
          Registration Confirmed!
        </h2>
        <div className="text-xs text-slate-600 space-y-1.5 bg-slate-50 border border-slate-200 rounded-2xl p-3.5 text-left">
          <div className="flex justify-between">
            <span className="font-bold text-slate-500">Name</span>
            <span className="font-extrabold text-slate-900">{submittedRecord.fullName}</span>
          </div>
          <div className="flex justify-between">
            <span className="font-bold text-slate-500">Mobile</span>
            <span className="font-extrabold text-slate-900">{submittedRecord.mobileNumber}</span>
          </div>
          <div className="flex justify-between">
            <span className="font-bold text-slate-500">Building / Room</span>
            <span className="font-extrabold text-slate-900">
              {submittedRecord.buildingName} • {submittedRecord.referenceName}
            </span>
          </div>
          <div className="flex justify-between">
            <span className="font-bold text-slate-500">Type &amp; Food</span>
            <span className="font-extrabold text-slate-900">
              {submittedRecord.userType} • {submittedRecord.foodChoice}
            </span>
          </div>
          <div className="flex justify-between border-t border-slate-200 pt-1.5 mt-1.5">
            <span className="font-bold text-slate-700">Contribution</span>
            <span className="font-black text-indigo-700">
              ₹{submittedRecord.amount.toLocaleString('en-IN')} (Pending)
            </span>
          </div>
        </div>
        <button
          type="button"
          onClick={() => setSubmittedRecord(null)}
          className="w-full py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-extrabold cursor-pointer transition"
        >
          Register Another Member
        </button>
      </motion.div>
    );
  }

  return (
    <motion.div
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      className="max-w-lg mx-auto rounded-3xl overflow-hidden shadow-lg border border-amber-200/80 bg-white"
    >
      <div className="relative bg-gradient-to-br from-amber-900 via-orange-800 to-rose-900 text-white px-4 py-3.5 overflow-hidden">
        <motion.div
          animate={{ opacity: [0.18, 0.3, 0.18] }}
          transition={{ duration: 4, repeat: Infinity }}
          className="absolute -right-8 -top-8 w-32 h-32 rounded-full bg-amber-400/30 blur-2xl pointer-events-none"
        />
        <div className="relative flex items-center gap-3">
          <div className="w-12 h-12 sm:w-14 sm:h-14 rounded-2xl overflow-hidden border-2 border-amber-300/60 shadow-md bg-amber-950/40 shrink-0">
            <img
              src="/jagewala-baba.png"
              alt="Jagewala Baba"
              className="w-full h-full object-cover"
              onError={(e) => {
                e.currentTarget.style.display = 'none';
              }}
            />
          </div>
          <div className="min-w-0 flex-1">
            <div className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-300/20 border border-amber-200/30 text-amber-200 text-[10px] font-extrabold">
              <Sparkles className="w-3 h-3" />
              <span>OFFICIAL ENTRY FORM</span>
            </div>
            <h1 className="text-base sm:text-lg font-black leading-tight truncate mt-0.5">
              {title}
            </h1>
            <p className="text-[10px] text-amber-100/85 truncate">
              English typing only • Contribution ₹{ratePerQty}
            </p>
          </div>
        </div>

        <div className="relative mt-3 flex items-center gap-2">
          <button
            type="button"
            onClick={() => setStep(1)}
            className={`flex-1 py-1 rounded-lg text-[10px] font-extrabold transition cursor-pointer ${
              step === 1
                ? 'bg-white text-orange-900 shadow-sm'
                : 'bg-white/15 text-amber-100 hover:bg-white/25'
            }`}
          >
            1. Personal &amp; Room
          </button>
          <button
            type="button"
            onClick={() => {
              if (step === 1) handleNextStep();
            }}
            className={`flex-1 py-1 rounded-lg text-[10px] font-extrabold transition cursor-pointer ${
              step === 2
                ? 'bg-white text-orange-900 shadow-sm'
                : 'bg-white/15 text-amber-100 hover:bg-white/25'
            }`}
          >
            2. Type &amp; Food
          </button>
        </div>
      </div>

      <form onSubmit={handleSubmit} className="p-4 space-y-3">
        {errorMsg && (
          <div className="flex items-start gap-2 rounded-xl bg-rose-50 border border-rose-200 p-2.5 text-[11px] font-bold text-rose-700">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{errorMsg}</span>
          </div>
        )}

        <AnimatePresence mode="wait">
          {step === 1 ? (
            <motion.div
              key="step1"
              initial={{ opacity: 0, x: -12 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: 12 }}
              transition={{ duration: 0.2 }}
              className="space-y-3"
            >
              <div>
                <label className="flex items-center gap-1 text-[11px] font-extrabold text-slate-700 mb-1">
                  <User className="w-3 h-3 text-orange-600" />
                  <span>Full Name (English) *</span>
                </label>
                <input
                  type="text"
                  required
                  value={form.fullName}
                  onChange={(e) => handleEnglishChange('fullName', e.target.value)}
                  placeholder="e.g. Sandesh Mahadik"
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs font-semibold focus:outline-none focus:border-orange-500"
                />
              </div>

              <div>
                <label className="block text-[11px] font-extrabold text-slate-700 mb-1">
                  Mobile Number (10 digits) *
                </label>
                <input
                  type="tel"
                  inputMode="numeric"
                  required
                  maxLength={10}
                  value={form.mobileNumber}
                  onChange={(e) => handleMobileChange(e.target.value)}
                  placeholder="98XXXXXXXX"
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs font-semibold focus:outline-none focus:border-orange-500"
                />
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="flex items-center gap-1 text-[11px] font-extrabold text-slate-700 mb-1">
                    <Building2 className="w-3 h-3 text-orange-600" />
                    <span>Building *</span>
                  </label>
                  <select
                    value={form.buildingName}
                    onChange={(e) =>
                      setForm((prev) => ({ ...prev, buildingName: e.target.value }))
                    }
                    className="w-full px-2.5 py-2 rounded-xl border border-slate-300 bg-white text-xs font-bold focus:outline-none focus:border-orange-500"
                  >
                    {BUILDING_NAME_OPTIONS.map((opt) => (
                      <option key={opt} value={opt}>
                        {opt}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-[11px] font-extrabold text-slate-700 mb-1">
                    Room No. / Ref *
                  </label>
                  <input
                    type="text"
                    required
                    value={form.referenceName}
                    onChange={(e) =>
                      handleEnglishChange('referenceName', e.target.value)
                    }
                    placeholder="e.g. 103 or Ref Name"
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs font-semibold focus:outline-none focus:border-orange-500"
                  />
                </div>
              </div>

              <button
                type="button"
                onClick={handleNextStep}
                className="w-full py-2.5 rounded-xl bg-gradient-to-r from-orange-600 to-rose-600 hover:brightness-105 text-white text-xs font-extrabold inline-flex items-center justify-center gap-1 cursor-pointer shadow-sm"
              >
                <span>Next: Type &amp; Food</span>
                <ChevronRight className="w-4 h-4" />
              </button>
            </motion.div>
          ) : (
            <motion.div
              key="step2"
              initial={{ opacity: 0, x: 12 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: -12 }}
              transition={{ duration: 0.2 }}
              className="space-y-3"
            >
              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="block text-[11px] font-extrabold text-slate-700 mb-1">
                    User Type *
                  </label>
                  <select
                    value={form.userType}
                    onChange={(e) =>
                      setForm((prev) => ({ ...prev, userType: e.target.value }))
                    }
                    className="w-full px-2.5 py-2 rounded-xl border border-slate-300 bg-white text-xs font-bold focus:outline-none focus:border-orange-500"
                  >
                    {USER_TYPE_OPTIONS.map((opt) => (
                      <option key={opt} value={opt}>
                        {opt}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-[11px] font-extrabold text-slate-700 mb-1">
                    Current Status *
                  </label>
                  <select
                    value={form.currentStatus}
                    onChange={(e) =>
                      setForm((prev) => ({ ...prev, currentStatus: e.target.value }))
                    }
                    className="w-full px-2.5 py-2 rounded-xl border border-slate-300 bg-white text-xs font-bold focus:outline-none focus:border-orange-500"
                  >
                    {CURRENT_STATUS_OPTIONS.map((opt) => (
                      <option key={opt} value={opt}>
                        {opt}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="flex items-center gap-1 text-[11px] font-extrabold text-slate-700 mb-1.5">
                  <Utensils className="w-3 h-3 text-orange-600" />
                  <span>Food Choice *</span>
                </label>
                <div className="grid grid-cols-2 gap-2">
                  {FOOD_CHOICE_OPTIONS.map((choice) => {
                    const active = form.foodChoice === choice;
                    return (
                      <button
                        key={choice}
                        type="button"
                        onClick={() =>
                          setForm((prev) => ({ ...prev, foodChoice: choice }))
                        }
                        className={`py-2.5 rounded-xl border text-xs font-extrabold transition cursor-pointer ${
                          active
                            ? 'bg-orange-50 border-orange-500 text-orange-900 shadow-2xs'
                            : 'bg-slate-50 border-slate-200 text-slate-600 hover:bg-slate-100'
                        }`}
                      >
                        {choice}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-extrabold text-slate-700 mb-1">
                  Remarks (Optional, English only)
                </label>
                <input
                  type="text"
                  value={form.remarks}
                  onChange={(e) => handleEnglishChange('remarks', e.target.value)}
                  placeholder="Any note"
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs font-semibold focus:outline-none focus:border-orange-500"
                />
              </div>

              <div className="flex items-center justify-between rounded-xl bg-amber-50 border border-amber-200 px-3 py-2">
                <span className="text-[11px] font-bold text-amber-900">
                  Contribution Amount
                </span>
                <span className="text-sm font-black text-amber-950 tabular-nums">
                  ₹{totalAmount.toLocaleString('en-IN')}
                </span>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setStep(1)}
                  className="px-3.5 py-2.5 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-xs font-extrabold text-slate-700 inline-flex items-center gap-1 cursor-pointer"
                >
                  <ChevronLeft className="w-4 h-4" />
                  <span>Back</span>
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="flex-1 py-2.5 rounded-xl bg-gradient-to-r from-emerald-600 to-teal-600 hover:brightness-105 disabled:opacity-60 text-white text-xs font-extrabold flex items-center justify-center gap-1.5 cursor-pointer shadow-sm"
                >
                  {submitting && <Loader2 className="w-4 h-4 animate-spin" />}
                  <span>{submitting ? 'Submitting...' : 'Submit Entry'}</span>
                </button>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </form>
    </motion.div>
  );
}
