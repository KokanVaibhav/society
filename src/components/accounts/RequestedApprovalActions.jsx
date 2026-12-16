// src/components/accounts/RequestedApprovalActions.jsx
import React from 'react';
import Swal from 'sweetalert2';
import { supabase } from '../../config/supabaseClient';
import { formatINR } from '../../utils/formatters';
import { showError, showSuccess } from '../../utils/alert';

export default function RequestedApprovalActions({
  row,
  isMarathi,
  isSuperadmin,
  getSystemYear,
  actorName,
  onSuccess,
}) {
  const handleApprove = async () => {
    const res = await Swal.fire({
      title: isMarathi ? 'पेमेंट Approve करायचे का?' : 'Approve Payment?',
      text: isMarathi
        ? `${row.category} (${formatINR(row.amount, { marathiDigits: true })}) चे स्टेटस "Paid" होईल.`
        : `Approve ${row.category} (${formatINR(row.amount)}) and mark as Paid?`,
      icon: 'question',
      showCancelButton: true,
      confirmButtonColor: '#059669',
      cancelButtonColor: '#64748b',
      confirmButtonText: isMarathi ? 'हो, Approve करा' : 'Yes, Approve',
      cancelButtonText: isMarathi ? 'रद्द करा' : 'Cancel',
    });

    if (!res.isConfirmed) return;

    const { error } = await supabase
      .from('society_accounts')
      .update({
        status: 'Paid',
        payment_year: isSuperadmin
          ? Number(row.payment_year) || Number(getSystemYear())
          : Number(getSystemYear()),
        updated_date: new Date().toISOString(),
        updated_by: actorName,
      })
      .eq('id', row.id);

    if (error) {
      showError(isMarathi ? 'Approve झाले नाही' : 'Approval failed', error.message);
      return;
    }

    showSuccess(isMarathi ? 'पेमेंट Approved (Paid)' : 'Payment Approved');
    if (typeof onSuccess === 'function') onSuccess();
  };

  const handleReject = async () => {
    const { value: remarks, isConfirmed } = await Swal.fire({
      title: isMarathi ? 'पेमेंट Reject करा (Remarks)' : 'Reject Payment (Remarks)',
      input: 'textarea',
      inputLabel: isMarathi
        ? 'रिजेक्ट करण्याचे कारण / Remarks लिहा *'
        : 'Enter reason / remarks for rejection *',
      inputPlaceholder: isMarathi
        ? 'उदा. पेमेंट मिळाले नाही किंवा स्क्रीनशॉट अस्पष्ट आहे...'
        : 'e.g. Payment not received or unclear screenshot...',
      showCancelButton: true,
      confirmButtonColor: '#e11d48',
      cancelButtonColor: '#64748b',
      confirmButtonText: isMarathi ? 'Reject करा' : 'Reject',
      cancelButtonText: isMarathi ? 'रद्द करा' : 'Cancel',
      inputValidator: (val) => {
        if (!val || !val.trim()) {
          return isMarathi ? 'कृपया Remarks टाका.' : 'Please enter remarks.';
        }
        return null;
      },
    });

    if (!isConfirmed) return;

    const cleanRemarks = remarks.trim();
    const nextNote = row.note
      ? `${row.note} | Rejected: ${cleanRemarks}`
      : `Rejected: ${cleanRemarks}`;

    const { error } = await supabase
      .from('society_accounts')
      .update({
        status: 'Pending',
        note: nextNote,
        updated_date: new Date().toISOString(),
        updated_by: actorName,
      })
      .eq('id', row.id);

    if (error) {
      showError(isMarathi ? 'Reject झाले नाही' : 'Rejection failed', error.message);
      return;
    }

    showSuccess(
      isMarathi ? 'पेमेंट Reject केले (Pending)' : 'Payment Rejected',
      isMarathi ? 'Remarks सह नोंद पुन्हा Pending केली आहे.' : 'Moved back to Pending with remarks.'
    );
    if (typeof onSuccess === 'function') onSuccess();
  };

  return (
    <div className="flex items-center gap-1">
      <button
        type="button"
        onClick={handleApprove}
        className="px-2 py-0.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[10px] font-extrabold cursor-pointer"
      >
        Approve
      </button>
      <button
        type="button"
        onClick={handleReject}
        className="px-2 py-0.5 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-[10px] font-extrabold cursor-pointer"
      >
        Reject
      </button>
    </div>
  );
}
