// src/components/rent/RentEntryModal.jsx
import React, { useEffect, useState } from 'react';
import {
  FileCheck2,
  FileUp,
  Home,
  MessageSquareText,
  User,
  X,
} from 'lucide-react';
import { supabase } from '../../config/supabaseClient';
import { useLanguage } from '../../context/LanguageContext';
import {
  buildNocPendingAccountPayload,
  calculateElevenMonthEndDate,
  getDefaultElevenMonthPeriod,
  normalizeVehicleNumber,
} from '../../utils/rentHelpers';
import {
  buildAgreementPdfFromInputs,
  buildAgreementPdfName,
} from '../../utils/agreementPdfHelper';
import {
  DRIVE_FOLDERS,
  SOCIETY_DRIVE_ROOT_ID,
  buildDriveSubPath,
  uploadToGoogleDriveViaScript,
} from '../../utils/directDriveUpload';
import { toMarathiDigits } from '../../utils/formatters';
import { showError, showSuccess, showWarning } from '../../utils/alert';

function createInitialForm(defaultYear) {
  const period = getDefaultElevenMonthPeriod(defaultYear);
  const stamp = new Date().toISOString().replace(/[-:T.Z]/g, '').slice(0, 14);
  return {
    recordCode: `R-${stamp}`,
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
  driveFolderId = SOCIETY_DRIVE_ROOT_ID,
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

      const fallbackCode =
        editingRecord.record_code ||
        `R-${editingRecord.flat_no || '0'}-${new Date()
          .toISOString()
          .replace(/[-:T.Z]/g, '')
          .slice(0, 14)}`;

      setForm({
        recordCode: fallbackCode,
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

    const expectedName = buildAgreementPdfName({
      year: form.financialYear,
      flatNo: form.flatNo,
      recordCode: form.recordCode,
      prefix: 'Agreement',
    });

    try {
      const prepared = await buildAgreementPdfFromInputs({
        files,
        year: form.financialYear,
        flatNo: form.flatNo,
        recordCode: form.recordCode,
        prefix: 'Agreement',
      });
      setSelectedFiles(files);
      setPdfMeta({
        fileName: prepared.fileName || expectedName,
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
    const stamp = new Date().toISOString().replace(/[-:T.Z]/g, '').slice(0, 14);
    const recordCode =
      form.recordCode.trim() || `R-${form.flatNo.trim()}-${stamp}`;
    const targetYear = form.financialYear.trim();
    const targetFlat = form.flatNo.trim();

    let finalLink = form.agreementFileLink.trim() || null;
    let finalRefId = form.refId.trim() || null;
    let finalAgreementSubmit = form.agreementSubmit ? 'Yes' : 'No';

    try {
      if (selectedFiles.length > 0) {
        const prepared = await buildAgreementPdfFromInputs({
          files: selectedFiles,
          year: targetYear,
          flatNo: targetFlat,
          recordCode,
          prefix: 'Agreement',
        });
        finalAgreementSubmit = 'Yes';

        const uploaded = await uploadToGoogleDriveViaScript({
          moduleKey: 'rent',
          parentFolderId: driveFolderId || SOCIETY_DRIVE_ROOT_ID,
          subFolderName: buildDriveSubPath(DRIVE_FOLDERS.RENT_AGREEMENT, targetYear),
          blob: prepared.blob,
          base64: prepared.base64,
          fileName: prepared.fileName,
          mimeType: prepared.mimeType,
          makeAnyoneView: false,
        });

        if (uploaded?.previewUrl || uploaded?.webViewLink) {
          finalLink = uploaded.previewUrl || uploaded.webViewLink;
        }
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
      flat_no: targetFlat,
      owner_name: form.ownerName.trim() || null,
      start_date: form.startDate,
      end_date: form.endDate,
      noc_amount: Number(form.nocAmount) || 2000,
      financial_year: targetYear,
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

  const labelCls = 'block text-[10px] font-bold text-slate-600 mb-0.5 truncate';
  const inputCls =
    'w-full px-2 py-1 rounded-lg border border-slate-200 bg-white text-[11px] text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-500/40 focus:border-indigo-500';

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-2xs flex items-center justify-center p-2">
      <form
        onSubmit={handleSubmit}
        className="w-full max-w-2xl max-h-[92vh] flex flex-col rounded-2xl bg-white border border-slate-200 shadow-2xl overflow-hidden text-xs"
      >
        <div className="px-3.5 py-2 bg-indigo-600 text-white flex items-center justify-between shrink-0">
          <div className="flex items-center gap-2 min-w-0">
            <FileCheck2 className="w-4 h-4 shrink-0" />
            <span className="text-xs sm:text-sm font-extrabold truncate">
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
            className="p-1 rounded-full bg-white/20 hover:bg-white/30 text-white cursor-pointer shrink-0"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>

        <div className="p-2 sm:p-3 space-y-1.5 overflow-y-auto flex-1">
          {/* Section 1: Flat, Owner & Agreement Terms */}
          <div className="rounded-xl border border-slate-200/80 bg-slate-50/60 p-2 space-y-1">
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1 text-[10px] font-extrabold text-indigo-700">
                <Home className="w-3 h-3" />
                {isMarathi ? '१. फ्लॅट, मालक व करार मुदत' : '1. Flat, Owner & Agreement'}
              </span>
              <span className="text-[10px] font-semibold text-slate-400">
                {form.recordCode}
              </span>
            </div>

            <div className="grid grid-cols-2 gap-1.5">
              <div>
                <label className={labelCls}>
                  {isMarathi ? 'फ्लॅट / खोली क्र. *' : 'Flat / Room No. *'}
                </label>
                {flatOptions.length > 0 ? (
                  <select
                    value={form.flatNo}
                    onChange={(e) => handleFlatSelect(e.target.value)}
                    className={`${inputCls} font-bold`}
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
                    className={`${inputCls} font-bold`}
                  />
                )}
              </div>

              <div>
                <label className={labelCls}>
                  {isMarathi ? 'घरमालकाचे नाव' : 'Owner Name'}
                </label>
                <input
                  type="text"
                  value={form.ownerName}
                  onChange={(e) => setForm((f) => ({ ...f, ownerName: e.target.value }))}
                  className={inputCls}
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-1.5">
              <div>
                <label className={labelCls}>
                  {isMarathi ? 'सुरुवात तारीख *' : 'Start Date *'}
                </label>
                <input
                  type="date"
                  value={form.startDate}
                  onChange={(e) => handleStartDateChange(e.target.value)}
                  className={inputCls}
                />
              </div>

              <div>
                <label className={labelCls}>
                  {isMarathi ? 'शेवटची तारीख (११ म.) *' : 'End Date (11M) *'}
                </label>
                <input
                  type="date"
                  value={form.endDate}
                  onChange={(e) => setForm((f) => ({ ...f, endDate: e.target.value }))}
                  className={inputCls}
                />
              </div>
            </div>

            <div className="grid grid-cols-4 gap-1.5">
              <div>
                <label className={labelCls}>{isMarathi ? 'NOC (₹)' : 'NOC (₹)'}</label>
                <input
                  type="number"
                  value={form.nocAmount}
                  onChange={(e) => setForm((f) => ({ ...f, nocAmount: e.target.value }))}
                  className={`${inputCls} font-bold`}
                />
              </div>

              <div>
                <label className={labelCls}>{isMarathi ? 'आर्थिक वर्ष *' : 'FY Year *'}</label>
                <input
                  type="text"
                  value={form.financialYear}
                  onChange={(e) => setForm((f) => ({ ...f, financialYear: e.target.value }))}
                  placeholder="2026"
                  className={`${inputCls} font-bold`}
                />
              </div>

              <div>
                <label className={labelCls}>{isMarathi ? 'स्थिती' : 'Status'}</label>
                <select
                  value={form.status}
                  onChange={(e) => setForm((f) => ({ ...f, status: e.target.value }))}
                  className={`${inputCls} font-bold`}
                >
                  <option value="Active">Active</option>
                  <option value="In-Active">In-Active</option>
                  <option value="Left">Left</option>
                </select>
              </div>

              <div>
                <label className={labelCls}>{isMarathi ? 'माध्यम' : 'Via'}</label>
                <select
                  value={form.sourceType}
                  onChange={(e) => setForm((f) => ({ ...f, sourceType: e.target.value }))}
                  className={`${inputCls} font-bold`}
                >
                  <option value="Direct">Direct</option>
                  <option value="Agent">Agent</option>
                </select>
              </div>
            </div>

            {form.sourceType === 'Agent' && (
              <div className="grid grid-cols-2 gap-1.5 pt-0.5">
                <div>
                  <label className={labelCls}>{isMarathi ? 'एजंटचे नाव' : 'Agent Name'}</label>
                  <input
                    type="text"
                    value={form.agentName}
                    onChange={(e) => setForm((f) => ({ ...f, agentName: e.target.value }))}
                    className={inputCls}
                  />
                </div>
                <div>
                  <label className={labelCls}>{isMarathi ? 'एजंट मोबाईल' : 'Agent Mobile'}</label>
                  <input
                    type="text"
                    value={form.agentMobile}
                    onChange={(e) => setForm((f) => ({ ...f, agentMobile: e.target.value }))}
                    className={inputCls}
                  />
                </div>
              </div>
            )}
          </div>

          {/* Section 2: Tenant & Vehicle Details */}
          <div className="rounded-xl border border-slate-200/80 bg-slate-50/60 p-2 space-y-1">
            <span className="inline-flex items-center gap-1 text-[10px] font-extrabold text-emerald-700">
              <User className="w-3 h-3" />
              {isMarathi ? '२. भाडेकरू व वाहन तपशील' : '2. Tenant & Vehicles'}
            </span>

            <div className="grid grid-cols-2 gap-1.5">
              <div>
                <label className={labelCls}>
                  {isMarathi ? 'भाडेकरूचे नाव' : 'Tenant Name'}
                </label>
                <input
                  type="text"
                  value={form.rentPersonName}
                  onChange={(e) => setForm((f) => ({ ...f, rentPersonName: e.target.value }))}
                  className={inputCls}
                />
              </div>

              <div>
                <label className={labelCls}>
                  {isMarathi ? 'भाडेकरू मोबाईल' : 'Tenant Mobile'}
                </label>
                <input
                  type="text"
                  value={form.rentPersonMobile}
                  onChange={(e) => setForm((f) => ({ ...f, rentPersonMobile: e.target.value }))}
                  className={inputCls}
                />
              </div>

              <div>
                <label className={labelCls}>
                  {isMarathi ? 'दुचाकी (Two-Wheeler)' : 'Two-Wheeler'}
                </label>
                <input
                  type="text"
                  value={form.tenantTwoWheeler}
                  onChange={(e) =>
                    setForm((f) => ({ ...f, tenantTwoWheeler: e.target.value.toUpperCase() }))
                  }
                  placeholder="MH01AB1234"
                  className={`${inputCls} uppercase font-semibold`}
                />
              </div>

              <div>
                <label className={labelCls}>
                  {isMarathi ? 'चारचाकी (Four-Wheeler)' : 'Four-Wheeler'}
                </label>
                <input
                  type="text"
                  value={form.tenantFourWheeler}
                  onChange={(e) =>
                    setForm((f) => ({ ...f, tenantFourWheeler: e.target.value.toUpperCase() }))
                  }
                  placeholder="MH01CD5678"
                  className={`${inputCls} uppercase font-semibold`}
                />
              </div>
            </div>
          </div>

          {/* Section 3: Documents & Verification */}
          <div className="rounded-xl border border-slate-200/80 bg-slate-50/60 p-2 space-y-1">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1 text-[10px] font-extrabold text-amber-800">
                <FileUp className="w-3 h-3" />
                {isMarathi ? '३. दस्तऐवज व पडताळणी' : '3. Documents & Verification'}
              </span>

              <div className="flex items-center gap-3 text-[10px]">
                <label className="inline-flex items-center gap-1 font-bold text-slate-800 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={form.agreementSubmit}
                    onChange={(e) =>
                      setForm((f) => ({ ...f, agreementSubmit: e.target.checked }))
                    }
                    className="rounded border-slate-300 text-indigo-600"
                  />
                  <span>{isMarathi ? 'करार जमा' : 'Agreement'}</span>
                </label>

                <label className="inline-flex items-center gap-1 font-bold text-slate-800 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={form.policeVerification}
                    onChange={(e) =>
                      setForm((f) => ({ ...f, policeVerification: e.target.checked }))
                    }
                    className="rounded border-slate-300 text-indigo-600"
                  />
                  <span>{isMarathi ? 'पोलीस पडताळणी' : 'Police Verif.'}</span>
                </label>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
              <div>
                <label className={labelCls}>
                  {isMarathi ? 'PDF / फोटो (कमाल २ MB)' : 'PDF / Photos (Max 2 MB)'}
                </label>
                <label className="flex items-center gap-1.5 px-2 py-1 rounded-lg border border-dashed border-slate-300 bg-white text-slate-700 font-semibold text-[11px] cursor-pointer hover:border-indigo-400">
                  <FileUp className="w-3.5 h-3.5 text-indigo-600 shrink-0" />
                  <span className="truncate">
                    {selectedFiles.length > 0
                      ? isMarathi
                        ? `${fmtNum(selectedFiles.length)} फाइल निवडली`
                        : `${selectedFiles.length} file(s) selected`
                      : isMarathi
                      ? 'PDF किंवा फोटो निवडा'
                      : 'Choose PDF or Photos'}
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
                  <div className="text-[9px] font-bold text-emerald-700 mt-0.5 truncate">
                    {pdfMeta.fileName} ({fmtNum(pdfMeta.pageCount)}{' '}
                    {isMarathi ? 'पाने' : 'pg'}, ~{fmtNum(pdfMeta.sizeKb)} KB)
                  </div>
                )}
              </div>

              <div>
                <label className={labelCls}>
                  {isMarathi ? 'करार लिंक / संदर्भ' : 'Agreement Link / Ref'}
                </label>
                <input
                  type="text"
                  value={form.agreementFileLink}
                  onChange={(e) => setForm((f) => ({ ...f, agreementFileLink: e.target.value }))}
                  placeholder="https://drive.google.com/..."
                  className={inputCls}
                />
              </div>
            </div>
          </div>

          {/* Section 4: Notes & Remarks */}
          <div className="rounded-xl border border-slate-200/80 bg-slate-50/60 p-2 space-y-1">
            <span className="inline-flex items-center gap-1 text-[10px] font-extrabold text-slate-700">
              <MessageSquareText className="w-3 h-3" />
              {isMarathi ? '४. अतिरिक्त माहिती व शेरा' : '4. Notes & Remarks'}
            </span>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
              <div>
                <label className={labelCls}>
                  {isMarathi ? 'भाडेकरू तपशील' : 'Tenant Details'}
                </label>
                <input
                  type="text"
                  value={form.rentPersonDetails}
                  onChange={(e) => setForm((f) => ({ ...f, rentPersonDetails: e.target.value }))}
                  placeholder={isMarathi ? 'कुटुंब / नोकरी तपशील' : 'Family / occupation notes'}
                  className={inputCls}
                />
              </div>

              <div>
                <label className={labelCls}>
                  {isMarathi ? 'शेरा (Admin Remarks)' : 'Admin Remarks'}
                </label>
                <input
                  type="text"
                  value={form.adminRemarks}
                  onChange={(e) => setForm((f) => ({ ...f, adminRemarks: e.target.value }))}
                  placeholder={isMarathi ? 'प्रशासकीय टीप' : 'Internal remarks'}
                  className={inputCls}
                />
              </div>
            </div>
          </div>
        </div>

        <div className="px-3.5 py-2 bg-slate-50 border-t border-slate-200 flex justify-end gap-2 shrink-0">
          <button
            type="button"
            onClick={onClose}
            className="px-3 py-1.5 rounded-lg bg-white border border-slate-200 text-slate-700 text-xs font-bold cursor-pointer"
          >
            {isMarathi ? 'रद्द करा' : 'Cancel'}
          </button>
          <button
            type="submit"
            disabled={saving}
            className="px-4 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 disabled:opacity-60 text-white text-xs font-extrabold cursor-pointer"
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
