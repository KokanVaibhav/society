// src/components/dues/MyDuesUpiPaymentModal.jsx
import React, { useEffect, useMemo, useState } from 'react';
import Swal from 'sweetalert2';
import { Copy, ExternalLink, MessageCircle, Send, X, Landmark } from 'lucide-react';
import { supabase } from '../../config/supabaseClient';
import { formatINR } from '../../utils/formatters';
import { showError, showSuccess } from '../../utils/alert';

const UPI_STORAGE_KEY = 'kv_society_upi_settings_v1';

const DEFAULT_FALLBACK = {
  profile_key: 'default',
  label: 'Default',
  payee_name: 'KV Society',
  upi_id: 'society@okaxis',
  whatsapp_no: '',
  bank_name: '',
  account_no: '',
  ifsc_code: '',
};

function readLocalFallback() {
  try {
    const raw = localStorage.getItem(UPI_STORAGE_KEY);
    if (!raw) return DEFAULT_FALLBACK;
    const parsed = JSON.parse(raw);
    return {
      ...DEFAULT_FALLBACK,
      upi_id: parsed.upiId || DEFAULT_FALLBACK.upi_id,
      payee_name: parsed.payeeName || DEFAULT_FALLBACK.payee_name,
      whatsapp_no: parsed.whatsappNo || '',
    };
  } catch {
    return DEFAULT_FALLBACK;
  }
}

function resolveProfileKey(category = '') {
  const c = String(category || '').toLowerCase();
  if (c.includes('noc') || c.includes('rent')) return 'noc_charges';
  if (c.includes('annual') || c.includes('maintenance')) return 'annual_fee';
  if (c.includes('puja') || c.includes('puje') || c.includes('jatra') || c.includes('festival')) {
    return 'pujechi_fee';
  }
  return 'default';
}

function sanitizeWhatsAppPhone(raw) {
  const digits = String(raw || '').replace(/\D/g, '');
  if (!digits) return '';
  if (digits.length === 10) return `91${digits}`;
  return digits;
}

export default function MyDuesUpiPaymentModal({
  payModal,
  onClose,
  selectedFlat,
  isMarathi,
  actorName,
  onRequestedSent,
}) {
  const [submitting, setSubmitting] = useState(false);
  const [profiles, setProfiles] = useState([]);

  useEffect(() => {
    if (!payModal) return;

    let active = true;
    (async () => {
      const { data, error } = await supabase
        .from('payment_profiles')
        .select('*')
        .eq('is_active', true);

      if (!active) return;
      if (!error && Array.isArray(data) && data.length > 0) {
        setProfiles(data);
      } else {
        setProfiles([]);
      }
    })();

    return () => {
      active = false;
    };
  }, [payModal]);

  const activeProfile = useMemo(() => {
    const localFallback = readLocalFallback();
    if (!payModal) return localFallback;

    const candidateKey =
      payModal.category && payModal.category !== 'default'
        ? resolveProfileKey(payModal.category)
        : 'default';

    const matched =
      profiles.find((p) => p.profile_key === candidateKey) ||
      profiles.find((p) => p.profile_key === 'default') ||
      profiles[0];

    if (!matched) return localFallback;

    return {
      ...localFallback,
      ...matched,
      payee_name: matched.payee_name || localFallback.payee_name,
      upi_id: matched.upi_id || localFallback.upi_id,
      whatsapp_no: matched.whatsapp_no || localFallback.whatsapp_no,
    };
  }, [profiles, payModal]);

  if (!payModal) return null;

  const fmtAmt = (val) => formatINR(val, { marathiDigits: isMarathi });

  const buildUpiIntentUrl = (amount) => {
    const params = new URLSearchParams({
      pa: activeProfile.upi_id,
      pn: activeProfile.payee_name || 'KV Society',
      am: String(Number(amount || 0).toFixed(2)),
      cu: 'INR',
      tn: `Room ${selectedFlat || ''} ${payModal.label || 'Dues'}`.trim(),
    });
    return `upi://pay?${params.toString()}`;
  };

  const buildQrImageUrl = (amount) => {
    const intent = buildUpiIntentUrl(amount);
    return `https://api.qrserver.com/v1/create-qr-code/?size=220x220&data=${encodeURIComponent(intent)}`;
  };

  const handleCopyUpi = () => {
    navigator.clipboard?.writeText(activeProfile.upi_id);
    showSuccess(isMarathi ? 'UPI ID कॉपी झाला' : 'UPI ID Copied', activeProfile.upi_id);
  };

  const handleWhatsAppScreenshot = () => {
    const itemsText = (payModal.items || [])
      .map((it) => `${it.category}: ₹${Number(it.amount) || 0}`)
      .join(', ');
    const msg = isMarathi
      ? `नमस्कार, रूम नं. ${selectedFlat || '-'} साठी UPI पेमेंट पूर्ण केले आहे.\nतपशील: ${itemsText}\nएकूण रक्कम: ₹${payModal.totalAmount}\nUPI ID: ${activeProfile.upi_id}\n(पेमेंटचा स्क्रीनशॉट सोबत जोडत आहे)`
      : `Hello, UPI payment completed for Room ${selectedFlat || '-'}.\nItems: ${itemsText}\nTotal: ₹${payModal.totalAmount}\nUPI ID: ${activeProfile.upi_id}\n(Attaching payment screenshot)`;

    const phone = sanitizeWhatsAppPhone(activeProfile.whatsapp_no);
    const url = phone
      ? `https://wa.me/${phone}?text=${encodeURIComponent(msg)}`
      : `https://wa.me/?text=${encodeURIComponent(msg)}`;
    window.open(url, '_blank', 'noopener,noreferrer');
  };

  const handleConfirmRequested = async () => {
    const confirmRes = await Swal.fire({
      title: isMarathi ? 'पेमेंट पूर्ण केले का?' : 'Confirm Payment Sent?',
      text: isMarathi
        ? `${formatINR(payModal.totalAmount, { marathiDigits: true })} चे स्टेटस "Requested" होईल.`
        : `Mark ${formatINR(payModal.totalAmount)} as "Requested"?`,
      icon: 'question',
      showCancelButton: true,
      confirmButtonColor: '#4f46e5',
      cancelButtonColor: '#64748b',
      confirmButtonText: isMarathi ? 'हो, पेमेंट केले' : 'Yes, I Have Paid',
      cancelButtonText: isMarathi ? 'रद्द करा' : 'Cancel',
    });

    if (!confirmRes.isConfirmed) return;

    setSubmitting(true);
    const ids = (payModal.items || []).map((i) => i.id);
    const sysYear = new Date().getFullYear();

    const { error } = await supabase
      .from('society_accounts')
      .update({
        status: 'Requested',
        mode: 'UPI',
        payment_year: sysYear,
        updated_date: new Date().toISOString(),
        updated_by: actorName,
      })
      .in('id', ids);

    setSubmitting(false);

    if (error) {
      showError(isMarathi ? 'अपडेट झाले नाही' : 'Failed to update status', error.message);
      return;
    }

    onClose();
    showSuccess(
      isMarathi ? 'विनंती पाठवली (Requested)' : 'Sent for Approval (Requested)',
      isMarathi ? 'तुमची नोंद Requested स्टेटसमध्ये गेली आहे.' : 'Your payment is now marked as Requested.'
    );
    if (typeof onRequestedSent === 'function') onRequestedSent();
  };

  const hasBankDetails =
    activeProfile.bank_name || activeProfile.account_no || activeProfile.ifsc_code;

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-2xs flex items-center justify-center p-3">
      <div className="w-full max-w-md rounded-3xl bg-white border-2 border-indigo-400 shadow-2xl overflow-hidden text-xs">
        <div className="px-4 py-3 bg-gradient-to-r from-indigo-600 to-violet-600 text-white flex items-center justify-between">
          <div>
            <div className="text-sm font-extrabold">{payModal.label}</div>
            <div className="text-[11px] text-indigo-100 tabular-nums">
              {isMarathi ? 'रक्कम:' : 'Amount:'} {fmtAmt(payModal.totalAmount)}
              {activeProfile.payee_name ? ` • ${activeProfile.payee_name}` : ''}
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1 rounded-full bg-white/20 hover:bg-white/30 text-white cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-4 space-y-3 text-center">
          <div className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-slate-100 border border-slate-200">
            <div className="text-left min-w-0">
              <div className="text-[10px] font-bold text-slate-500">
                UPI ID ({activeProfile.profile_key || 'default'})
              </div>
              <div className="text-xs sm:text-sm font-black text-slate-900 truncate">
                {activeProfile.upi_id}
              </div>
            </div>
            <button
              type="button"
              onClick={handleCopyUpi}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-white border border-slate-200 text-indigo-700 font-extrabold cursor-pointer shrink-0"
            >
              <Copy className="w-3.5 h-3.5" />
              <span>{isMarathi ? 'कॉपी' : 'Copy'}</span>
            </button>
          </div>

          {hasBankDetails && (
            <div className="text-left px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 space-y-0.5 text-[11px] text-slate-700">
              <div className="inline-flex items-center gap-1 font-extrabold text-slate-900">
                <Landmark className="w-3.5 h-3.5 text-emerald-700" />
                <span>{isMarathi ? 'बँक तपशील' : 'Bank Details'}</span>
              </div>
              {activeProfile.bank_name && <div>Bank: {activeProfile.bank_name}</div>}
              {activeProfile.account_no && <div>A/C: {activeProfile.account_no}</div>}
              {activeProfile.ifsc_code && <div>IFSC: {activeProfile.ifsc_code}</div>}
            </div>
          )}

          {/* QR Code shown on Desktop / Tablet */}
          <div className="hidden sm:flex flex-col items-center justify-center p-2.5 rounded-2xl bg-slate-50 border border-slate-200">
            <img
              src={buildQrImageUrl(payModal.totalAmount)}
              alt="UPI QR Code"
              className="w-44 h-44 rounded-xl bg-white p-1.5 border border-slate-200"
            />
            <span className="text-[11px] text-slate-500 font-semibold mt-1.5">
              {isMarathi ? 'कोणत्याही UPI ॲपने QR स्कॅन करा' : 'Scan QR using any UPI app'}
            </span>
          </div>

          {/* Mobile UPI App Selector */}
          <a
            href={buildUpiIntentUrl(payModal.totalAmount)}
            className="w-full inline-flex items-center justify-center gap-1.5 py-2.5 px-4 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-extrabold transition"
          >
            <ExternalLink className="w-4 h-4" />
            <span>
              {isMarathi
                ? `UPI ॲप निवडा व भरा (${fmtAmt(payModal.totalAmount)})`
                : `Select UPI App & Pay (${fmtAmt(payModal.totalAmount)})`}
            </span>
          </a>

          {/* WhatsApp Screenshot Button */}
          <button
            type="button"
            onClick={handleWhatsAppScreenshot}
            className="w-full inline-flex items-center justify-center gap-1.5 py-2 px-4 rounded-xl bg-emerald-50 hover:bg-emerald-100 border border-emerald-300 text-emerald-800 font-extrabold transition cursor-pointer"
          >
            <MessageCircle className="w-4 h-4" />
            <span>
              {isMarathi ? 'WhatsApp वर स्क्रीनशॉट पाठवा' : 'Send Screenshot on WhatsApp'}
            </span>
          </button>

          {/* Mark Status as Requested */}
          <button
            type="button"
            disabled={submitting}
            onClick={handleConfirmRequested}
            className="w-full inline-flex items-center justify-center gap-1.5 py-2.5 px-4 rounded-xl bg-amber-500 hover:bg-amber-600 disabled:opacity-60 text-white font-extrabold transition cursor-pointer"
          >
            <Send className="w-4 h-4" />
            <span>
              {submitting
                ? isMarathi ? 'पाठवत आहे...' : 'Sending...'
                : isMarathi
                ? 'पेमेंट केले (Requested पाठवा)'
                : 'I Have Paid (Mark Requested)'}
            </span>
          </button>
        </div>
      </div>
    </div>
  );
}
