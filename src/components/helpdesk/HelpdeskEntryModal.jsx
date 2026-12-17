// src/components/helpdesk/HelpdeskEntryModal.jsx
import React, { useEffect, useMemo, useState } from 'react';
import {
  FileUp,
  HelpCircle,
  MessageSquareWarning,
  X,
  CalendarRange,
  ClipboardList,
} from 'lucide-react';
import { supabase } from '../../config/supabaseClient';
import { useLanguage } from '../../context/LanguageContext';
import {
  HELPDESK_TYPES,
  STORE_ROOM_OPTIONS,
  generateTicketCode,
  getCategoriesByType,
  getCategoryMeta,
} from '../../utils/helpdeskHelpers';
import { buildAgreementPdfFromInputs } from '../../utils/agreementPdfHelper';
import {
  DRIVE_FOLDERS,
  SOCIETY_DRIVE_ROOT_ID,
  buildDriveSubPath,
  uploadToGoogleDriveViaScript,
} from '../../utils/directDriveUpload';
import { toMarathiDigits } from '../../utils/formatters';
import { showError, showSuccess, showWarning } from '../../utils/alert';

export default function HelpdeskEntryModal({
  open,
  onClose,
  flatNo = '',
  actorName = 'Member',
  userId = null,
  initialType = HELPDESK_TYPES.REQUEST,
  onSaved,
}) {
  const { isMarathi } = useLanguage();

  const [type, setType] = useState(HELPDESK_TYPES.REQUEST);
  const [categoryKey, setCategoryKey] = useState('store_room_permission');
  const [customCategory, setCustomCategory] = useState('');
  const [subject, setSubject] = useState('');
  const [storeRoomId, setStoreRoomId] = useState('1F-SR1');
  const [chairCount, setChairCount] = useState('5');
  const [oldName, setOldName] = useState('');
  const [newName, setNewName] = useState('');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [memberNote, setMemberNote] = useState('');

  const [selectedFiles, setSelectedFiles] = useState([]);
  const [pdfMeta, setPdfMeta] = useState(null);
  const [saving, setSaving] = useState(false);

  const isComplaint = type === HELPDESK_TYPES.COMPLAINT;
  const categories = useMemo(() => getCategoriesByType(type), [type]);
  const selectedMeta = useMemo(
    () => getCategoryMeta(type, categoryKey),
    [type, categoryKey]
  );

  useEffect(() => {
    if (!open) return;

    const nextType =
      initialType === HELPDESK_TYPES.COMPLAINT
        ? HELPDESK_TYPES.COMPLAINT
        : HELPDESK_TYPES.REQUEST;
    const nextCats = getCategoriesByType(nextType);

    setType(nextType);
    setCategoryKey(nextCats[0]?.value || '');
    setCustomCategory('');
    setSubject('');
    setStoreRoomId('1F-SR1');
    setChairCount('5');
    setOldName('');
    setNewName('');
    setFromDate('');
    setToDate('');
    setMemberNote('');
    setSelectedFiles([]);
    setPdfMeta(null);
  }, [open, initialType]);

  const handleTypeSwitch = (nextType) => {
    setType(nextType);
    const nextList = getCategoriesByType(nextType);
    setCategoryKey(nextList[0]?.value || '');
    setCustomCategory('');
    setSelectedFiles([]);
    setPdfMeta(null);
  };

  if (!open) return null;

  const fmtNum = (v) => (isMarathi ? toMarathiDigits(v) : String(v));
  const currentYear = String(new Date().getFullYear());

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
        year: currentYear,
        flatNo: flatNo || '000',
        recordCode: generateTicketCode(type),
        prefix: 'NameChange',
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

    if (selectedMeta?.needsCustomCategory && !customCategory.trim()) {
      showWarning(
        isMarathi ? 'श्रेणी आवश्यक आहे' : 'Category Required',
        isMarathi ? 'कृपया इतर श्रेणीचे नाव लिहा.' : 'Please enter custom category name.'
      );
      return;
    }
    if (selectedMeta?.needsNewName && !newName.trim()) {
      showWarning(
        isMarathi ? 'नवीन नाव आवश्यक आहे' : 'New Name Required',
        isMarathi ? 'बोर्डवर बदलायचे नवीन नाव टाका.' : 'Please enter the new name.'
      );
      return;
    }
    if (selectedMeta?.needsDoc && selectedFiles.length === 0) {
      showWarning(
        isMarathi ? 'कागदपत्र आवश्यक आहे' : 'Document Required',
        isMarathi
          ? 'नाव बदलासाठी ट्रान्सफर दस्तऐवज (PDF / फोटो <= २ MB) अपलोड करा.'
          : 'Please upload the transfer document (PDF / photo <= 2 MB).'
      );
      return;
    }
    if (!memberNote.trim()) {
      showWarning(
        isMarathi ? 'तपशील आवश्यक आहे' : 'Details Required',
        isMarathi ? 'कृपया थोडक्यात तपशील लिहा.' : 'Please enter member note / details.'
      );
      return;
    }

    setSaving(true);
    const ticketCode = generateTicketCode(type);
    let docUrl = null;
    let docRefId = null;

    if (selectedMeta?.needsDoc && selectedFiles.length > 0) {
      try {
        const prepared = await buildAgreementPdfFromInputs({
          files: selectedFiles,
          year: currentYear,
          flatNo: flatNo || '000',
          recordCode: ticketCode,
          prefix: 'NameChange',
        });

        const uploaded = await uploadToGoogleDriveViaScript({
          moduleKey: 'helpdesk',
          parentFolderId: SOCIETY_DRIVE_ROOT_ID,
          subFolderName: buildDriveSubPath(DRIVE_FOLDERS.OWNER_NAME_CHANGE, currentYear),
          blob: prepared.blob,
          base64: prepared.base64,
          fileName: prepared.fileName,
          mimeType: prepared.mimeType,
          makeAnyoneView: false,
        });

        if (uploaded?.previewUrl || uploaded?.webViewLink) {
          docUrl = uploaded.previewUrl || uploaded.webViewLink;
        }
        if (uploaded?.id) docRefId = uploaded.id;
      } catch (err) {
        setSaving(false);
        showError(
          isMarathi ? 'दस्तऐवज अपलोड अयशस्वी' : 'Document Upload Failed',
          err.message
        );
        return;
      }
    }

    const categoryLabel = selectedMeta?.needsCustomCategory
      ? customCategory.trim()
      : selectedMeta?.en || categoryKey;

    const meta = {};
    if (selectedMeta?.needsRoom) {
      const roomObj = STORE_ROOM_OPTIONS.find((r) => r.id === storeRoomId);
      meta.store_room_id = storeRoomId;
      meta.store_room_label = roomObj?.labelEn || storeRoomId;
    }
    if (selectedMeta?.needsChairCount) {
      meta.chair_count = Number(chairCount) || 1;
    }

    const nowIso = new Date().toISOString();
    const payload = {
      ticket_code: ticketCode,
      user_id: userId,
      flat_no: String(flatNo || '').trim(),
      created_by: actorName,
      type,
      category_key: categoryKey,
      category_label: categoryLabel,
      subject: subject.trim() || categoryLabel,
      from_date: fromDate || null,
      to_date: toDate || null,
      member_note: memberNote.trim(),
      admin_note: null,
      status: 'Open',
      old_name: oldName.trim() || null,
      new_name: newName.trim() || null,
      doc_url: docUrl,
      doc_ref_id: docRefId,
      meta,
      delete_status: 'Active',
      created_date: nowIso,
      updated_date: nowIso,
      updated_by: actorName,
    };

    const { error } = await supabase.from('helpdesk_tickets').insert(payload);
    setSaving(false);

    if (error) {
      showError(isMarathi ? 'नोंद सेव्ह झाली नाही' : 'Failed to submit', error.message);
      return;
    }

    showSuccess(
      isComplaint
        ? isMarathi ? 'तक्रार नोंदवली गेली' : 'Complaint Registered'
        : isMarathi ? 'विनंती पाठवली गेली' : 'Request Submitted'
    );
    onSaved?.();
    onClose?.();
  };

  const labelCls = 'block text-[10px] sm:text-[11px] font-bold text-slate-600 mb-0.5 truncate';
  const inputCls =
    'w-full px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white text-[11px] sm:text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-500/40';

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-2xs flex items-center justify-center p-2 sm:p-3">
      <form
        onSubmit={handleSubmit}
        className="w-full max-w-xl rounded-2xl sm:rounded-3xl bg-white border border-slate-200 shadow-2xl overflow-hidden text-xs"
      >
        <div
          className={`px-3.5 py-2.5 text-white flex items-center justify-between transition-colors ${
            isComplaint ? 'bg-rose-600' : 'bg-indigo-600'
          }`}
        >
          <div className="flex items-center gap-2 min-w-0">
            {isComplaint ? (
              <MessageSquareWarning className="w-4 h-4 shrink-0" />
            ) : (
              <HelpCircle className="w-4 h-4 shrink-0" />
            )}
            <span className="text-xs sm:text-sm font-extrabold truncate">
              {isComplaint
                ? isMarathi ? 'नवीन तक्रार (Complaint)' : 'New Complaint'
                : isMarathi ? 'नवीन विनंती / परवानगी (Request)' : 'New Request / Permission'}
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

        <div className="p-2.5 sm:p-3.5 space-y-2">
          {/* Section 1: Type, Category & Subject */}
          <div className="rounded-xl border border-slate-200/80 bg-slate-50/60 p-2 sm:p-2.5 space-y-2">
            <div className="grid grid-cols-2 gap-1.5">
              <button
                type="button"
                onClick={() => handleTypeSwitch(HELPDESK_TYPES.REQUEST)}
                className={`py-1.5 px-2 rounded-lg text-[11px] font-extrabold border transition cursor-pointer ${
                  !isComplaint
                    ? 'bg-indigo-600 text-white border-indigo-600 shadow-2xs'
                    : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
                }`}
              >
                {isMarathi ? 'विनंती (Request)' : 'Request'}
              </button>

              <button
                type="button"
                onClick={() => handleTypeSwitch(HELPDESK_TYPES.COMPLAINT)}
                className={`py-1.5 px-2 rounded-lg text-[11px] font-extrabold border transition cursor-pointer ${
                  isComplaint
                    ? 'bg-rose-600 text-white border-rose-600 shadow-2xs'
                    : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
                }`}
              >
                {isMarathi ? 'तक्रार (Complaint)' : 'Complaint'}
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <div>
                <label className={labelCls}>
                  {isMarathi ? 'प्रकार / श्रेणी *' : 'Category *'}
                </label>
                <select
                  value={categoryKey}
                  onChange={(e) => setCategoryKey(e.target.value)}
                  className={`${inputCls} font-bold`}
                >
                  {categories.map((cat) => (
                    <option key={cat.value} value={cat.value}>
                      {isMarathi ? cat.mr : cat.en}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className={labelCls}>
                  {isMarathi ? 'विषय (Subject)' : 'Subject'}
                </label>
                <input
                  type="text"
                  value={subject}
                  onChange={(e) => setSubject(e.target.value)}
                  placeholder={isMarathi ? 'थोडक्यात विषय...' : 'Short subject...'}
                  className={inputCls}
                />
              </div>
            </div>

            {selectedMeta?.needsCustomCategory && (
              <div>
                <label className={labelCls}>
                  {isMarathi ? 'इतर श्रेणीचे नाव *' : 'Custom Category Name *'}
                </label>
                <input
                  type="text"
                  value={customCategory}
                  onChange={(e) => setCustomCategory(e.target.value)}
                  placeholder={isMarathi ? 'उदा. लिफ्ट / रंगकाम इ.' : 'e.g. Lift / Painting'}
                  className={inputCls}
                  required
                />
              </div>
            )}
          </div>

          {/* Section 2: Conditional Category Fields */}
          {(selectedMeta?.needsRoom ||
            selectedMeta?.needsChairCount ||
            selectedMeta?.needsNewName ||
            selectedMeta?.needsDates) && (
            <div className="rounded-xl border border-slate-200/80 bg-slate-50/60 p-2 sm:p-2.5 space-y-2">
              <div className="flex items-center gap-1.5 text-[10px] sm:text-[11px] font-extrabold text-slate-700">
                <CalendarRange className="w-3.5 h-3.5 text-indigo-600" />
                <span>{isMarathi ? 'संबंधित तपशील' : 'Category Details'}</span>
              </div>

              {selectedMeta?.needsRoom && (
                <div>
                  <label className={labelCls}>
                    {isMarathi ? 'कोणती स्टोअर रूम? *' : 'Select Store Room *'}
                  </label>
                  <select
                    value={storeRoomId}
                    onChange={(e) => setStoreRoomId(e.target.value)}
                    className={`${inputCls} font-bold`}
                  >
                    {STORE_ROOM_OPTIONS.map((sr) => (
                      <option key={sr.id} value={sr.id}>
                        {isMarathi ? sr.labelMr : sr.labelEn}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              {selectedMeta?.needsChairCount && (
                <div>
                  <label className={labelCls}>
                    {isMarathi ? 'खुर्च्यांची संख्या' : 'Number of Chairs'}
                  </label>
                  <input
                    type="number"
                    min="1"
                    max="100"
                    value={chairCount}
                    onChange={(e) => setChairCount(e.target.value)}
                    className={inputCls}
                  />
                </div>
              )}

              {selectedMeta?.needsNewName && (
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className={labelCls}>
                      {isMarathi ? 'जुने नाव (Old Name)' : 'Old Name'}
                    </label>
                    <input
                      type="text"
                      value={oldName}
                      onChange={(e) => setOldName(e.target.value)}
                      placeholder={isMarathi ? 'सध्याचे नाव' : 'Current name'}
                      className={inputCls}
                    />
                  </div>
                  <div>
                    <label className={labelCls}>
                      {isMarathi ? 'नवीन नाव (New Name) *' : 'New Name *'}
                    </label>
                    <input
                      type="text"
                      value={newName}
                      onChange={(e) => setNewName(e.target.value)}
                      placeholder={isMarathi ? 'नवीन मालकाचे नाव' : 'New owner name'}
                      className={inputCls}
                      required
                    />
                  </div>
                </div>
              )}

              {selectedMeta?.needsDates && (
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className={labelCls}>
                      {isMarathi ? 'पासून (From Date)' : 'From Date'}
                    </label>
                    <input
                      type="date"
                      value={fromDate}
                      onChange={(e) => setFromDate(e.target.value)}
                      className={inputCls}
                    />
                  </div>
                  <div>
                    <label className={labelCls}>
                      {isMarathi ? 'पर्यंत (To Date)' : 'To Date'}
                    </label>
                    <input
                      type="date"
                      value={toDate}
                      onChange={(e) => setToDate(e.target.value)}
                      className={inputCls}
                    />
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Section 3: Member Note & Document Upload (Only when required, e.g. Name Change) */}
          <div className="rounded-xl border border-slate-200/80 bg-slate-50/60 p-2 sm:p-2.5 space-y-2">
            <div className="flex items-center gap-1.5 text-[10px] sm:text-[11px] font-extrabold text-slate-700">
              <ClipboardList className="w-3.5 h-3.5 text-slate-600" />
              <span>{isMarathi ? 'तपशील (Enter ने नवीन ओळ)' : 'Member Note (Enter for new line)'}</span>
            </div>

            <div>
              <label className={labelCls}>
                {isMarathi ? 'सभासद नोंद / तपशील *' : 'Member Note / Details *'}
              </label>
              <textarea
                rows={3}
                value={memberNote}
                onChange={(e) => setMemberNote(e.target.value)}
                placeholder={
                  isComplaint
                    ? isMarathi
                      ? 'समस्येची जागा, वेळ व तपशील (नवीन ओळीसाठी Enter वापरा)...'
                      : 'Describe issue, spot & details (use Enter for new line)...'
                    : isMarathi
                    ? 'परवानगीचे कारण / तपशील (नवीन ओळीसाठी Enter वापरा)...'
                    : 'Describe purpose / details (use Enter for new line)...'
                }
                className={inputCls}
                required
              />
            </div>

            {selectedMeta?.needsDoc && (
              <div>
                <label className={labelCls}>
                  {isMarathi
                    ? 'ट्रान्सफर दस्तऐवज अपलोड (PDF / फोटो <= २ MB) *'
                    : 'Transfer Document Upload (PDF / Photo <= 2 MB) *'}
                </label>
                <label className="flex items-center gap-2 px-2.5 py-1.5 rounded-lg border border-dashed border-slate-300 bg-white text-slate-700 font-semibold text-[11px] cursor-pointer hover:border-indigo-400">
                  <FileUp className="w-3.5 h-3.5 text-indigo-600 shrink-0" />
                  <span className="truncate">
                    {selectedFiles.length > 0
                      ? isMarathi
                        ? `${fmtNum(selectedFiles.length)} फाइल निवडली`
                        : `${selectedFiles.length} file(s) selected`
                      : isMarathi
                      ? 'PDF किंवा पानांचे फोटो निवडा (ऑटो-कॉम्प्रेस <= २ MB)'
                      : 'Choose PDF or Photos (Auto-compress <= 2 MB)'}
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
                  <div className="text-[10px] font-bold text-emerald-700 mt-0.5 truncate">
                    {pdfMeta.fileName} ({fmtNum(pdfMeta.pageCount)}{' '}
                    {isMarathi ? 'पाने' : 'pg'}, ~{fmtNum(pdfMeta.sizeKb)} KB)
                  </div>
                )}
              </div>
            )}
          </div>
        </div>

        <div className="px-3.5 py-2 bg-slate-50 border-t border-slate-200 flex justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="px-3 py-1.5 rounded-lg bg-white border border-slate-200 text-slate-700 font-bold cursor-pointer"
          >
            {isMarathi ? 'रद्द करा' : 'Cancel'}
          </button>
          <button
            type="submit"
            disabled={saving}
            className={`px-4 py-1.5 rounded-lg text-white font-extrabold disabled:opacity-60 cursor-pointer ${
              isComplaint ? 'bg-rose-600 hover:bg-rose-700' : 'bg-indigo-600 hover:bg-indigo-700'
            }`}
          >
            {saving
              ? isMarathi ? 'पाठवत आहे...' : 'Submitting...'
              : isComplaint
              ? isMarathi ? 'तक्रार नोंदवा' : 'Submit Complaint'
              : isMarathi ? 'विनंती पाठवा' : 'Submit Request'}
          </button>
        </div>
      </form>
    </div>
  );
}
