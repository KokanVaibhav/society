// src/components/rent/RentEntryModal.jsx
import React, { useEffect, useState } from 'react';
import { FileCheck2, FileUp, X } from 'lucide-react';
import { supabase } from '../../config/supabaseClient';
import { useLanguage } from '../../context/LanguageContext';
import {
  buildNocPendingAccountPayload,
  calculateElevenMonthEndDate,
  getDefaultElevenMonthPeriod,
  normalizeVehicleNumber,
} from '../../utils/rentHelpers';
import { buildAgreementPdfFromInputs } from '../../utils/agreementPdfHelper';
import { uploadAgreementViaEdgeFunction } from '../../utils/directDriveUpload';
import { toMarathiDigits } from '../../utils/formatters';
import { showError, showSuccess, showWarning } from '../../utils/alert';

function createInitialForm(defaultYear) {
  const period = getDefaultElevenMonthPeriod(defaultYear);
  const code = `R-${Date.now().toString().slice(-8)}`;
  return {
    recordCode: code,
    flatNo: '',
    ownerName: '',
    startDate: period.startDate,
    endDate: period.endDate,
    nocAmount: 2000,
    financialYear: String(defaultYear),
    status: 'Active',
    sourceType: 'Direct',
    agentName: '',
    agentMobile: '',
    agreementSubmit: false,
    policeVerification: false,
    agreementFileLink: '',
    refId: '',
    rentPersonName: '',
    rentPersonMobile: '',
    tenantTwoWheeler: '',
    tenantFourWheeler: '',
    rentPersonDetails: '',
    adminRemarks: '',
  };
}

export default function RentEntryModal({
  open,
  onClose,
  editingRecord = null,
  flatOptions = [],
  actorName = 'Admin',
  driveFolderId = import.meta.env.VITE_RENT_DRIVE_FOLDER_ID || '1_BhsTxRtEEFN4jZfdjAxMhrhsnjH-d1x',
  onSaved,
}) {
  const { isMarathi } = useLanguage();
  const currentYr = new Date().getFullYear();

  const [form, setForm] = useState(() => createInitialForm(currentYr));
  const [selectedFiles, setSelectedFiles] = useState([]);
  const [pdfMeta, setPdfMeta] = useState(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;

    setSelectedFiles([]);
    setPdfMeta(null);

    if (editingRecord) {
      const hasAgreement =
        editingRecord.agreement_submit === true ||
        editingRecord.agreement_submit === 'Yes';
      const hasPolice =
        editingRecord.police_verification === true ||
        editingRecord.police_verification === 'Yes';

      setForm({
        recordCode:
          editingRecord.record_code ||
          `R-${editingRecord.flat_no || '0'}-${Date.now().toString().slice(-6)}`,
        flatNo: editingRecord.flat_no || '',
        ownerName: editingRecord.owner_name || '',
        startDate: editingRecord.start_date
          ? String(editingRecord.start_date).slice(0, 10)
          : getDefaultElevenMonthPeriod(currentYr).startDate,
        endDate: editingRecord.end_date
          ? String(editingRecord.end_date).slice(0, 10)
          : getDefaultElevenMonthPeriod(currentYr).endDate,
        nocAmount: Number(editingRecord.noc_amount) || 2000,
        financialYear: editingRecord.financial_year || String(currentYr),
        status: editingRecord.status || 'Active',
        sourceType: editingRecord.agent_name ? 'Agent' : 'Direct',
        agentName: editingRecord.agent_name || '',
        agentMobile: editingRecord.agent_mobile || '',
        agreementSubmit: hasAgreement,
        policeVerification: hasPolice,
        agreementFileLink: editingRecord.agreement_file_link || '',
        refId: editingRecord.ref_id || '',
        rentPersonName: editingRecord.rent_person_name || '',
        rentPersonMobile: editingRecord.rent_person_mobile || '',
        tenantTwoWheeler: editingRecord.tenant_two_wheeler || '',
        tenantFourWheeler: editingRecord.tenant_four_wheeler || '',
        rentPersonDetails: editingRecord.rent_person_details || '',
        adminRemarks: editingRecord.admin_remarks || '',
      });
    } else {
      setForm(createInitialForm(currentYr));
    }
  }, [open, editingRecord, currentYr]);

  if (!open) return null;

  const fmtNum = (v) => (isMarathi ? toMarathiDigits(v) : v);

  const handleFlatSelect = (flatVal) => {
    const matched = flatOptions.find((f) => String(f.flatNo) === String(flatVal));
    setForm((prev) => ({
      ...prev,
      flatNo: flatVal,
      ownerName: matched?.ownerName || prev.ownerName,
    }));
  };

  const handleStartDateChange = (nextStart) => {
    const autoEnd = calculateElevenMonthEndDate(nextStart);
    const yrFromStart = nextStart ? String(nextStart).slice(0, 4) : String(currentYr);
    setForm((prev) => ({
      ...prev,
      startDate: nextStart,
      endDate: autoEnd || prev.endDate,
      financialYear: editingRecord ? prev.financialYear : yrFromStart,
    }));
  };

  const handleFilesSelect = async (e) => {
    const files = Array.from(e.target.files || []);
    if (files.length === 0) {
      setSelectedFiles([]);
      setPdfMeta(null);
      return;
    }

    try {
      const prepared = await buildAgreementPdfFromInputs({
        files,
        year: form.financialYear,
        flatNo: form.flatNo,
        recordCode: form.recordCode,
      });
      setSelectedFiles(files);
      setPdfMeta({
        fileName: prepared.fileName,
        pageCount: prepared.pageCount,
        sizeKb: Math.max(1, Math.round(prepared.sizeBytes / 1024)),
      });
    } catch (err) {
      e.target.value = '';
      setSelectedFiles([]);
      setPdfMeta(null);
      showWarning(
        isMarathi ? 'फाइल तपासणी अडचण (कमाल २ MB)' : 'File Check Warning (Max 2 MB)',
        err.message
      );
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();

    if (
      !form.flatNo.trim() ||
      !form.startDate ||
      !form.endDate ||
      !form.financialYear.trim()
    ) {
      showWarning(
        isMarathi ? 'माहिती अपूर्ण आहे' : 'Missing Required Fields',
        isMarathi
          ? 'फ्लॅट नंबर, सुरुवात तारीख, शेवटची तारीख आणि आर्थिक वर्ष आवश्यक आहे.'
          : 'Flat No, Start Date, End Date, and Financial Year are required.'
      );
      return;
    }

    setSaving(true);
    const isEditing = Boolean(editingRecord?.id);
    const recordCode =
      form.recordCode.trim() || `R-${form.flatNo.trim()}-${Date.now().toString().slice(-6)}`;

    let finalLink = form.agreementFileLink.trim() || null;
    let finalRefId = form.refId.trim() || null;
    let finalAgreementSubmit = form.agreementSubmit ? 'Yes' : 'No';

    try {
      if (selectedFiles.length > 0) {
        const prepared = await buildAgreementPdfFromInputs({
          files: selectedFiles,
          year: form.financialYear,
          flatNo: form.flatNo.trim(),
          recordCode,
        });
        finalAgreementSubmit = 'Yes';

        console.log('[RentEntryModal] Uploading PDF via Edge Function:', {
          fileName: prepared.fileName,
          sizeBytes: prepared.sizeBytes,
          driveFolderId,
        });

        const uploaded = await uploadAgreementViaEdgeFunction({
          blob: prepared.blob,
          base64: prepared.base64,
          fileName: prepared.fileName,
          mimeType: prepared.mimeType,
          folderId: driveFolderId,
        });

        if (uploaded?.webViewLink) finalLink = uploaded.webViewLink;
        if (uploaded?.id) finalRefId = uploaded.id;
      }
    } catch (err) {
      setSaving(false);
      showError(
        isMarathi ? 'PDF / Drive अपलोड अयशस्वी' : 'PDF / Drive Upload Failed',
        err.message
      );
      return;
    }

    const payload = {
      record_code: recordCode,
      flat_no: form.flatNo.trim(),
      owner_name: form.ownerName.trim() || null,
      start_date: form.startDate,
      end_date: form.endDate,
      noc_amount: Number(form.nocAmount) || 2000,
      financial_year: form.financialYear.trim(),
      status: form.status,
      agreement_submit: finalAgreementSubmit,
      police_verification: form.policeVerification ? 'Yes' : 'No',
      agreement_file_link: finalLink,
      ref_id: finalRefId,
      rent_person_name: form.rentPersonName.trim() || null,
      rent_person_mobile: form.rentPersonMobile.trim() || null,
      tenant_two_wheeler: normalizeVehicleNumber(form.tenantTwoWheeler) || null,
      tenant_four_wheeler: normalizeVehicleNumber(form.tenantFourWheeler) || null,
      rent_person_details: form.rentPersonDetails.trim() || null,
      admin_remarks: form.adminRemarks.trim() || null,
      agent_name: form.sourceType === 'Agent' ? form.agentName.trim() || null : null,
      agent_mobile: form.sourceType === 'Agent' ? form.agentMobile.trim() || null : null,
      updated_by: actorName,
      updated_on: new Date().toISOString(),
    };

    if (!isEditing) {
      payload.payment_status = 'Pending';
      payload.owner_confirmation = 'Pending';
    }

    const query = isEditing
      ? supabase.from('room_leases').update(payload).eq('id', editingRecord.id).select().single()
      : supabase.from('room_leases').insert(payload).select().single();

    const { data: savedRow, error } = await query;

    if (error) {
      setSaving(false);
      showError(isMarathi ? 'नोंद सेव्ह झाली नाही' : 'Save Failed', error.message);
      return;
    }

    if (!isEditing && savedRow) {
      const nocPayload = buildNocPendingAccountPayload(savedRow, actorName);
      const { error: accErr } = await supabase.from('society_accounts').insert(nocPayload);
      if (accErr) {
        setSaving(false);
        showWarning(
          isMarathi ? 'Rent नोंद झाली, पण NOC हिशोब बाकी' : 'Rent Saved, NOC Entry Pending',
          accErr.message
        );
        onClose();
        if (typeof onSaved === 'function') onSaved(savedRow);
        return;
      }
    }

    setSaving(false);
    showSuccess(
      isMarathi
        ? isEditing
          ? 'भाडेकरू नोंद अपडेट झाली'
          : 'भाडेकरू नोंद व Pending NOC तयार झाली'
        : isEditing
        ? 'Rent record updated'
        : 'Rent record & Pending NOC created'
    );
    onClose();
    if (typeof onSaved === 'function') onSaved(savedRow);
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-2xs flex items-center justify-center p-3">
      <form
        onSubmit={handleSubmit}
        className="w-full max-w-xl rounded-3xl bg-white border border-slate-200 shadow-2xl overflow-hidden text-xs max-h-[90vh] flex flex-col"
      >
        {/* Modal Header */}
        <div className="px-4 py-3 bg-indigo-600 text-white flex items-center justify-between">
          <div className="flex items-center gap-2">
            <FileCheck2 className="w-4 h-4" />
            <span className="text-sm font-extrabold">
              {editingRecord
                ? isMarathi
                  ? 'भाडेकरू व NOC नोंद एडिट करा'
                  : 'Edit Rent & NOC Record'
                : isMarathi
                ? 'नवीन भाडेकरू व NOC नोंद'
                : 'New Rent & NOC Entry'}
            </span>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1 rounded-full bg-white/20 hover:bg-white/30 text-white cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Form Body */}
        <div className="p-4 overflow-y-auto space-y-3 flex-1">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <div>
              <label className="block font-bold text-slate-700 mb-1">
                {isMarathi ? 'फ्लॅट / खोली क्रमांक *' : 'Flat / Room No. *'}
              </label>
              {flatOptions.length > 0 ? (
                <select
                  value={form.flatNo}
                  onChange={(e) => handleFlatSelect(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 font-bold"
                >
                  <option value="">{isMarathi ? 'निवडा...' : 'Select...'}</option>
                  {flatOptions.map((f) => (
                    <option key={f.flatNo} value={f.flatNo}>
                      {f.flatNo} {f.ownerName ? `(${f.ownerName})` : ''}
                    </option>
                  ))}
                </select>
              ) : (
                <input
                  type="text"
                  value={form.flatNo}
                  onChange={(e) => handleFlatSelect(e.target.value)}
                  placeholder="101 / 204"
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 font-bold"
                />
              )}
            </div>

            <div>
              <label className="block font-bold text-slate-700 mb-1">
                {isMarathi ? 'घरमालकाचे नाव' : 'Owner Name'}
              </label>
              <input
                type="text"
                value={form.ownerName}
                onChange={(e) => setForm((f) => ({ ...f, ownerName: e.target.value }))}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-slate-50"
              />
            </div>

            <div>
              <label className="block font-bold text-slate-700 mb-1">
                {isMarathi ? 'सुरुवात तारीख (Start Date) *' : 'Start Date *'}
              </label>
              <input
                type="date"
                value={form.startDate}
                onChange={(e) => handleStartDateChange(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-slate-50"
              />
            </div>

            <div>
              <label className="block font-bold text-slate-700 mb-1">
                {isMarathi
                  ? 'शेवटची तारीख (११ महिने / करारानुसार) *'
                  : 'End Date (11M / Agreement) *'}
              </label>
              <input
                type="date"
                value={form.endDate}
                onChange={(e) => setForm((f) => ({ ...f, endDate: e.target.value }))}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-slate-50"
              />
            </div>

            <div>
              <label className="block font-bold text-slate-700 mb-1">
                {isMarathi ? 'NOC रक्कम (₹)' : 'NOC Amount (₹)'}
              </label>
              <input
                type="number"
                value={form.nocAmount}
                onChange={(e) => setForm((f) => ({ ...f, nocAmount: e.target.value }))}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 font-bold"
              />
            </div>

            <div>
              <label className="block font-bold text-slate-700 mb-1">
                {isMarathi ? 'आर्थिक वर्ष *' : 'Financial Year *'}
              </label>
              <input
                type="text"
                value={form.financialYear}
                onChange={(e) => setForm((f) => ({ ...f, financialYear: e.target.value }))}
                placeholder="2026"
                className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 font-bold"
              />
            </div>

            <div>
              <label className="block font-bold text-slate-700 mb-1">
                {isMarathi ? 'स्थिती (Status)' : 'Status'}
              </label>
              <select
                value={form.status}
                onChange={(e) => setForm((f) => ({ ...f, status: e.target.value }))}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 font-bold"
              >
                <option value="Active">Active</option>
                <option value="In-Active">In-Active</option>
                <option value="Left">Left / Vacated</option>
              </select>
            </div>

            <div>
              <label className="block font-bold text-slate-700 mb-1">
                {isMarathi ? 'नोंद माध्यम' : 'Handled Via'}
              </label>
              <select
                value={form.sourceType}
                onChange={(e) => setForm((f) => ({ ...f, sourceType: e.target.value }))}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 font-bold"
              >
                <option value="Direct">Direct</option>
                <option value="Agent">Agent</option>
              </select>
            </div>

            {form.sourceType === 'Agent' && (
              <>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">
                    {isMarathi ? 'एजंटचे नाव' : 'Agent Name'}
                  </label>
                  <input
                    type="text"
                    value={form.agentName}
                    onChange={(e) => setForm((f) => ({ ...f, agentName: e.target.value }))}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-slate-50"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">
                    {isMarathi ? 'एजंट मोबाईल' : 'Agent Mobile'}
                  </label>
                  <input
                    type="text"
                    value={form.agentMobile}
                    onChange={(e) => setForm((f) => ({ ...f, agentMobile: e.target.value }))}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-slate-50"
                  />
                </div>
              </>
            )}

            <div>
              <label className="block font-bold text-slate-700 mb-1">
                {isMarathi ? 'भाडेकरूचे नाव' : 'Tenant Name'}
              </label>
              <input
                type="text"
                value={form.rentPersonName}
                onChange={(e) => setForm((f) => ({ ...f, rentPersonName: e.target.value }))}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-slate-50"
              />
            </div>

            <div>
              <label className="block font-bold text-slate-700 mb-1">
                {isMarathi ? 'भाडेकरू मोबाईल' : 'Tenant Mobile'}
              </label>
              <input
                type="text"
                value={form.rentPersonMobile}
                onChange={(e) => setForm((f) => ({ ...f, rentPersonMobile: e.target.value }))}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-slate-50"
              />
            </div>

            <div>
              <label className="block font-bold text-slate-700 mb-1">
                {isMarathi ? 'भाडेकरू दुचाकी (Two-Wheeler)' : 'Tenant Two-Wheeler'}
              </label>
              <input
                type="text"
                value={form.tenantTwoWheeler}
                onChange={(e) =>
                  setForm((f) => ({ ...f, tenantTwoWheeler: e.target.value.toUpperCase() }))
                }
                placeholder="MH01AB1234"
                className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 uppercase font-semibold"
              />
            </div>

            <div>
              <label className="block font-bold text-slate-700 mb-1">
                {isMarathi ? 'भाडेकरू चारचाकी (Four-Wheeler)' : 'Tenant Four-Wheeler'}
              </label>
              <input
                type="text"
                value={form.tenantFourWheeler}
                onChange={(e) =>
                  setForm((f) => ({ ...f, tenantFourWheeler: e.target.value.toUpperCase() }))
                }
                placeholder="MH01CD5678"
                className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 uppercase font-semibold"
              />
            </div>
          </div>

          {/* Switches: Agreement & Police Verification */}
          <div className="flex flex-wrap items-center gap-4 pt-1">
            <label className="inline-flex items-center gap-2 font-bold text-slate-800 cursor-pointer">
              <input
                type="checkbox"
                checked={form.agreementSubmit}
                onChange={(e) =>
                  setForm((f) => ({ ...f, agreementSubmit: e.target.checked }))
                }
                className="rounded border-slate-300 text-indigo-600"
              />
              <span>{isMarathi ? 'करार जमा (Agreement)' : 'Agreement Submitted'}</span>
            </label>

            <label className="inline-flex items-center gap-2 font-bold text-slate-800 cursor-pointer">
              <input
                type="checkbox"
                checked={form.policeVerification}
                onChange={(e) =>
                  setForm((f) => ({ ...f, policeVerification: e.target.checked }))
                }
                className="rounded border-slate-300 text-indigo-600"
              />
              <span>{isMarathi ? 'पोलीस व्हेरिफिकेशन' : 'Police Verification'}</span>
            </label>
          </div>

          {/* Photo-to-PDF or PDF File Picker */}
          <div>
            <label className="block font-bold text-slate-700 mb-1">
              {isMarathi
                ? 'करार PDF किंवा पानांचे फोटो निवडा (कमाल २ MB • ऑटो-PDF & Drive)'
                : 'Agreement PDF or Page Photos (Max 2 MB • Auto-PDF & Drive)'}
            </label>
            <label className="flex items-center gap-2 px-3 py-2 rounded-xl border border-dashed border-slate-300 bg-slate-50 text-slate-700 font-semibold cursor-pointer hover:border-indigo-400">
              <FileUp className="w-4 h-4 text-indigo-600 shrink-0" />
              <span className="truncate">
                {selectedFiles.length > 0
                  ? isMarathi
                    ? `${fmtNum(selectedFiles.length)} फाइल निवडली`
                    : `${selectedFiles.length} file(s) selected`
                  : isMarathi
                  ? 'PDF किंवा १+ पानांचे फोटो निवडा (<= २ MB)'
                  : 'Select PDF or 1+ Page Photos (<= 2 MB)'}
              </span>
              <input
                type="file"
                multiple
                accept="application/pdf,image/*"
                onChange={handleFilesSelect}
                className="hidden"
              />
            </label>
            {pdfMeta && (
              <div className="text-[10px] font-bold text-emerald-700 mt-1 break-all">
                {pdfMeta.fileName} ({fmtNum(pdfMeta.pageCount)}{' '}
                {isMarathi ? 'पाने' : 'pg'}, ~{fmtNum(pdfMeta.sizeKb)} KB)
              </div>
            )}
          </div>

          <div>
            <label className="block font-bold text-slate-700 mb-1">
              {isMarathi ? 'करार दस्तऐवज लिंक / फाइल संदर्भ' : 'Agreement Document Link / Ref'}
            </label>
            <input
              type="text"
              value={form.agreementFileLink}
              onChange={(e) => setForm((f) => ({ ...f, agreementFileLink: e.target.value }))}
              placeholder="https://drive.google.com/..."
              className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-slate-50"
            />
          </div>

          <div>
            <label className="block font-bold text-slate-700 mb-1">
              {isMarathi ? 'भाडेकरू अतिरिक्त तपशील' : 'Tenant Details / Notes'}
            </label>
            <input
              type="text"
              value={form.rentPersonDetails}
              onChange={(e) => setForm((f) => ({ ...f, rentPersonDetails: e.target.value }))}
              className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-slate-50"
            />
          </div>

          <div>
            <label className="block font-bold text-slate-700 mb-1">
              {isMarathi ? 'शेरा (Admin Remarks)' : 'Admin Remarks'}
            </label>
            <textarea
              rows={2}
              value={form.adminRemarks}
              onChange={(e) => setForm((f) => ({ ...f, adminRemarks: e.target.value }))}
              className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-slate-50"
            />
          </div>
        </div>

        {/* Footer Actions */}
        <div className="px-4 py-3 bg-slate-50 border-t border-slate-200 flex justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="px-3.5 py-2 rounded-xl bg-white border border-slate-200 text-slate-700 font-bold cursor-pointer"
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
              ? 'नोंद जतन करा'
              : 'Save Record'}
          </button>
        </div>
      </form>
    </div>
  );
}
