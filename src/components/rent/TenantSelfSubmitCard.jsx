// src/components/rent/TenantSelfSubmitCard.jsx
import React, { useEffect, useState } from 'react';
import { AlertTriangle, Calendar, CheckCircle2, FileUp, Home, Send } from 'lucide-react';
import { supabase } from '../../config/supabaseClient';
import { useLanguage } from '../../context/LanguageContext';
import { hasMissingRentInfo, normalizeVehicleNumber } from '../../utils/rentHelpers';
import { buildAgreementPdfFromInputs } from '../../utils/agreementPdfHelper';
import { uploadAgreementPdfDirect } from '../../utils/directDriveUpload';
import { formatShortDate, toMarathiDigits } from '../../utils/formatters';
import { showError, showSuccess, showWarning } from '../../utils/alert';

export default function TenantSelfSubmitCard({
  leases = [],
  actorName = 'Owner',
  driveAccessToken = '',
  driveFolderId = import.meta.env.VITE_RENT_DRIVE_FOLDER_ID || 'root',
  onUpdated,
}) {
  const { isMarathi } = useLanguage();

  const pendingLeases = Array.isArray(leases)
    ? leases.filter((rec) => (rec.status || 'Active') === 'Active' && hasMissingRentInfo(rec))
    : [];

  const [selectedLeaseId, setSelectedLeaseId] = useState('');
  const [form, setForm] = useState({
    rentPersonName: '',
    rentPersonMobile: '',
    tenantTwoWheeler: '',
    tenantFourWheeler: '',
    rentPersonDetails: '',
    agreementFileLink: '',
    ownerRemarks: '',
  });
  const [selectedFiles, setSelectedFiles] = useState([]);
  const [pdfPreviewMeta, setPdfPreviewMeta] = useState(null);
  const [submitting, setSubmitting] = useState(false);

  const activeLease =
    pendingLeases.find((l) => String(l.id) === String(selectedLeaseId)) ||
    pendingLeases[0] ||
    null;

  useEffect(() => {
    if (!activeLease) return;
    setSelectedLeaseId(String(activeLease.id));
    setForm({
      rentPersonName: activeLease.rent_person_name || '',
      rentPersonMobile: activeLease.rent_person_mobile || '',
      tenantTwoWheeler: activeLease.tenant_two_wheeler || '',
      tenantFourWheeler: activeLease.tenant_four_wheeler || '',
      rentPersonDetails: activeLease.rent_person_details || '',
      agreementFileLink: activeLease.agreement_file_link || '',
      ownerRemarks: activeLease.owner_remarks || '',
    });
    setSelectedFiles([]);
    setPdfPreviewMeta(null);
  }, [activeLease?.id]);

  if (!activeLease) return null;

  const fmtNum = (val) => (isMarathi ? toMarathiDigits(val) : val);
  const leaseYear =
    String(activeLease.financial_year || '').split(',')[0].trim() ||
    (activeLease.start_date
      ? String(activeLease.start_date).slice(0, 4)
      : String(new Date().getFullYear()));
  const leaseRecordCode =
    activeLease.record_code || `R-${activeLease.flat_no || 'General'}-${activeLease.id}`;

  const handleFilesChange = async (e) => {
    const files = Array.from(e.target.files || []);
    if (files.length === 0) {
      setSelectedFiles([]);
      setPdfPreviewMeta(null);
      return;
    }

    try {
      const prepared = await buildAgreementPdfFromInputs({
        files,
        year: leaseYear,
        flatNo: activeLease.flat_no,
        recordCode: leaseRecordCode,
      });
      setSelectedFiles(files);
      setPdfPreviewMeta({
        fileName: prepared.fileName,
        pageCount: prepared.pageCount,
        sizeKb: Math.max(1, Math.round(prepared.sizeBytes / 1024)),
      });
    } catch (err) {
      e.target.value = '';
      setSelectedFiles([]);
      setPdfPreviewMeta(null);
      showWarning(
        isMarathi ? 'फाइल तपासणी अडचण (कमाल २ MB)' : 'File Check Warning (Max 2 MB)',
        err.message
      );
    }
  };

  const resolveAgreementPayload = async () => {
    let finalLink = form.agreementFileLink.trim() || null;
    let driveFileId = activeLease.ref_id || null;
    let hasAgreementDoc = Boolean(finalLink);

    if (selectedFiles.length > 0) {
      const prepared = await buildAgreementPdfFromInputs({
        files: selectedFiles,
        year: leaseYear,
        flatNo: activeLease.flat_no,
        recordCode: leaseRecordCode,
      });

      hasAgreementDoc = true;

      console.log('[TenantSelfSubmitCard] Prepared PDF before Drive upload:', {
        fileName: prepared.fileName,
        sizeBytes: prepared.sizeBytes,
        hasDriveAccessToken: Boolean(driveAccessToken),
        driveFolderId,
      });

      if (driveAccessToken) {
        const uploaded = await uploadAgreementPdfDirect({
          accessToken: driveAccessToken,
          blob: prepared.blob,
          fileName: prepared.fileName,
          mimeType: prepared.mimeType,
          folderId: driveFolderId,
          folderName: 'Rent_Documents',
          makePublicLink: false,
        });
        if (uploaded?.webViewLink) finalLink = uploaded.webViewLink;
        if (uploaded?.id) driveFileId = uploaded.id;
      } else {
        console.warn(
          '[TenantSelfSubmitCard] driveAccessToken is empty! File was NOT uploaded to Google Drive; saving filename reference only:',
          prepared.fileName
        );
        if (!finalLink) finalLink = prepared.fileName;
      }
    }

    return { finalLink, driveFileId, hasAgreementDoc };
  };

  const handleSubmit = async (e) => {
    e.preventDefault();

    if (!form.rentPersonName.trim() || !form.rentPersonMobile.trim()) {
      showWarning(
        isMarathi ? 'माहिती अपूर्ण आहे' : 'Missing Tenant Details',
        isMarathi
          ? 'कृपया भाडेकरूचे नाव आणि मोबाईल नंबर भरा.'
          : 'Please enter tenant name and mobile number.'
      );
      return;
    }

    setSubmitting(true);
    try {
      const { finalLink, driveFileId, hasAgreementDoc } = await resolveAgreementPayload();

      // Note: start_date and end_date are intentionally NOT overwritten by owner
      const updatePayload = {
        rent_person_name: form.rentPersonName.trim(),
        rent_person_mobile: form.rentPersonMobile.trim(),
        tenant_two_wheeler: normalizeVehicleNumber(form.tenantTwoWheeler) || null,
        tenant_four_wheeler: normalizeVehicleNumber(form.tenantFourWheeler) || null,
        rent_person_details: form.rentPersonDetails.trim() || null,
        agreement_file_link: finalLink,
        ref_id: driveFileId,
        agreement_submit: hasAgreementDoc ? 'Yes' : activeLease.agreement_submit || 'No',
        owner_remarks: form.ownerRemarks.trim() || null,
        owner_confirmation: 'Submitted',
        updated_by: actorName,
        updated_on: new Date().toISOString(),
      };

      const { data: updatedRow, error } = await supabase
        .from('room_leases')
        .update(updatePayload)
        .eq('id', activeLease.id)
        .select()
        .single();

      setSubmitting(false);

      if (error) {
        showError(isMarathi ? 'माहिती पाठवता आली नाही' : 'Submission Failed', error.message);
        return;
      }

      showSuccess(
        isMarathi ? 'भाडेकरू माहिती व करार नोंदवला' : 'Tenant Details & Agreement Saved',
        isMarathi
          ? 'ही माहिती Admin व भाडेकरू इतिहासात अद्ययावत झाली आहे.'
          : 'Visible on Admin Rent list and Tenant History.'
      );

      if (typeof onUpdated === 'function') onUpdated(updatedRow);
    } catch (err) {
      setSubmitting(false);
      showError(
        isMarathi ? 'दस्तऐवज अपलोड / PDF तयार करण्यात अडचण' : 'Document Processing Failed',
        err.message
      );
    }
  };

  return (
    <form
      onSubmit={handleSubmit}
      className="rounded-2xl border-2 border-amber-300 bg-amber-50/70 p-4 space-y-3 text-xs shadow-2xs"
    >
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="flex items-start gap-2.5">
          <div className="w-9 h-9 rounded-xl bg-amber-100 text-amber-800 flex items-center justify-center shrink-0 mt-0.5">
            <AlertTriangle className="w-4 h-4" />
          </div>
          <div>
            <div className="flex items-center gap-1.5 flex-wrap">
              <span className="text-sm font-extrabold text-slate-900">
                {isMarathi
                  ? 'भाडेकरू माहिती व करार दस्तऐवज भरणे आवश्यक'
                  : 'Action Needed: Tenant Info & Agreement'}
              </span>
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-white border border-amber-200 text-amber-900 font-extrabold text-[11px]">
                <Home className="w-3 h-3" />
                {isMarathi ? 'खोली' : 'Flat'} {fmtNum(activeLease.flat_no)}
              </span>
            </div>
            <p className="text-[11px] text-slate-600 mt-0.5">
              {isMarathi
                ? 'तारीख फक्त Admin/Superadmin बदलू शकतात; तारखेत बदल हवा असल्यास खाली कमेंट/शेरा लिहा व करार अपलोड करा.'
                : 'Dates are managed by Admin/Superadmin; add a comment below if dates need correction and upload agreement.'}
            </p>
          </div>
        </div>

        {pendingLeases.length > 1 && (
          <select
            value={activeLease.id}
            onChange={(e) => setSelectedLeaseId(e.target.value)}
            className="px-2.5 py-1.5 rounded-xl border border-amber-300 bg-white font-bold text-slate-800 cursor-pointer"
          >
            {pendingLeases.map((l) => (
              <option key={l.id} value={l.id}>
                {isMarathi ? 'खोली' : 'Flat'} {fmtNum(l.flat_no)}
              </option>
            ))}
          </select>
        )}
      </div>

      {/* Read-Only Agreement Dates Set by Admin */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 rounded-xl bg-white/90 border border-amber-200/90 p-3">
        <div>
          <div className="text-[11px] font-bold text-slate-500 flex items-center gap-1">
            <Calendar className="w-3.5 h-3.5 text-indigo-600" />
            <span>
              {isMarathi ? 'करार सुरुवात तारीख (फक्त पाहण्यासाठी)' : 'Agreement Start Date (Read-Only)'}
            </span>
          </div>
          <div className="text-xs font-extrabold text-slate-900 mt-0.5">
            {formatShortDate(activeLease.start_date, {
              marathi: isMarathi,
              marathiDigits: isMarathi,
            })}
          </div>
        </div>

        <div>
          <div className="text-[11px] font-bold text-slate-500 flex items-center gap-1">
            <Calendar className="w-3.5 h-3.5 text-indigo-600" />
            <span>
              {isMarathi ? 'करार शेवट तारीख (फक्त पाहण्यासाठी)' : 'Agreement End Date (Read-Only)'}
            </span>
          </div>
          <div className="text-xs font-extrabold text-slate-900 mt-0.5">
            {formatShortDate(activeLease.end_date, {
              marathi: isMarathi,
              marathiDigits: isMarathi,
            })}
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
        <div>
          <label className="block font-bold text-slate-700 mb-1">
            {isMarathi ? 'भाडेकरूचे पूर्ण नाव *' : 'Tenant Full Name *'}
          </label>
          <input
            type="text"
            value={form.rentPersonName}
            onChange={(e) => setForm((f) => ({ ...f, rentPersonName: e.target.value }))}
            placeholder={isMarathi ? 'भाडेकरूचे नाव' : 'Tenant name'}
            className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white font-semibold"
          />
        </div>

        <div>
          <label className="block font-bold text-slate-700 mb-1">
            {isMarathi ? 'भाडेकरू मोबाईल नंबर *' : 'Tenant Mobile Number *'}
          </label>
          <input
            type="text"
            value={form.rentPersonMobile}
            onChange={(e) => setForm((f) => ({ ...f, rentPersonMobile: e.target.value }))}
            placeholder="98XXXXXXXX"
            className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white font-semibold"
          />
        </div>

        <div>
          <label className="block font-bold text-slate-700 mb-1">
            {isMarathi ? 'भाडेकरू दुचाकी नंबर' : 'Tenant Two-Wheeler'}
          </label>
          <input
            type="text"
            value={form.tenantTwoWheeler}
            onChange={(e) =>
              setForm((f) => ({ ...f, tenantTwoWheeler: e.target.value.toUpperCase() }))
            }
            placeholder="MH01AB1234"
            className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white uppercase font-semibold"
          />
        </div>

        <div>
          <label className="block font-bold text-slate-700 mb-1">
            {isMarathi ? 'भाडेकरू चारचाकी नंबर' : 'Tenant Four-Wheeler'}
          </label>
          <input
            type="text"
            value={form.tenantFourWheeler}
            onChange={(e) =>
              setForm((f) => ({ ...f, tenantFourWheeler: e.target.value.toUpperCase() }))
            }
            placeholder="MH01CD5678"
            className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white uppercase font-semibold"
          />
        </div>

        <div>
          <label className="block font-bold text-slate-700 mb-1">
            {isMarathi
              ? 'करार PDF किंवा पानांचे फोटो निवडा (कमाल २ MB)'
              : 'Select Agreement PDF or Page Photos (Max 2 MB)'}
          </label>
          <label className="flex items-center gap-2 px-3 py-2 rounded-xl border border-dashed border-slate-300 bg-white text-slate-700 font-semibold cursor-pointer hover:border-indigo-400">
            <FileUp className="w-4 h-4 text-indigo-600 shrink-0" />
            <span className="truncate">
              {selectedFiles.length > 0
                ? isMarathi
                  ? `${fmtNum(selectedFiles.length)} फाइल निवडली`
                  : `${selectedFiles.length} file(s) selected`
                : isMarathi
                ? 'PDF किंवा १+ फोटो निवडा (<= २ MB)'
                : 'Choose PDF or 1+ Photos (<= 2 MB)'}
            </span>
            <input
              type="file"
              multiple
              accept="application/pdf,image/*"
              onChange={handleFilesChange}
              className="hidden"
            />
          </label>
          {pdfPreviewMeta && (
            <div className="text-[10px] font-bold text-emerald-700 mt-1 break-all">
              {pdfPreviewMeta.fileName} ({fmtNum(pdfPreviewMeta.pageCount)}{' '}
              {isMarathi ? 'पाने' : 'pg'}, ~{fmtNum(pdfPreviewMeta.sizeKb)} KB)
            </div>
          )}
        </div>

        <div>
          <label className="block font-bold text-slate-700 mb-1">
            {isMarathi ? 'किंवा Drive / दस्तऐवज लिंक' : 'Or Drive / Document Link'}
          </label>
          <input
            type="text"
            value={form.agreementFileLink}
            onChange={(e) => setForm((f) => ({ ...f, agreementFileLink: e.target.value }))}
            placeholder="https://drive.google.com/..."
            className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white"
          />
        </div>

        <div>
          <label className="block font-bold text-slate-700 mb-1">
            {isMarathi ? 'भाडेकरू तपशील' : 'Tenant Details'}
          </label>
          <input
            type="text"
            value={form.rentPersonDetails}
            onChange={(e) => setForm((f) => ({ ...f, rentPersonDetails: e.target.value }))}
            placeholder={
              isMarathi
                ? 'कायमचा पत्ता, नोकरी/व्यवसाय किंवा इतर माहिती'
                : 'Permanent address, occupation or notes'
            }
            className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white"
          />
        </div>

        <div>
          <label className="block font-bold text-slate-700 mb-1">
            {isMarathi
              ? 'कमेंट / शेरा (तारीख दुरुस्ती किंवा सूचना)'
              : 'Comment / Remarks (Date correction or note)'}
          </label>
          <input
            type="text"
            value={form.ownerRemarks}
            onChange={(e) => setForm((f) => ({ ...f, ownerRemarks: e.target.value }))}
            placeholder={
              isMarathi
                ? 'उदा. करार तारीख चुकीची आहे, कृपया तपासा'
                : 'e.g. Date looks incorrect, please verify agreement'
            }
            className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white"
          />
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
        <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-800">
          <CheckCircle2 className="w-3.5 h-3.5" />
          {isMarathi
            ? 'सबमिट केल्यावर Admin व भाडेकरू इतिहासात लगेच दिसेल.'
            : 'Updates Admin Rent view & Tenant History immediately.'}
        </span>

        <button
          type="submit"
          disabled={submitting}
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-amber-600 hover:bg-amber-700 disabled:opacity-60 text-white font-extrabold cursor-pointer"
        >
          <Send className="w-3.5 h-3.5" />
          <span>
            {submitting
              ? isMarathi
                ? 'PDF व अपलोड सुरू...'
                : 'Processing...'
              : isMarathi
              ? 'माहिती व करार सबमिट करा'
              : 'Submit Details'}
          </span>
        </button>
      </div>
    </form>
  );
}
