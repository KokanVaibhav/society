// src/components/accounts/AccountEntryAdvanceLink.jsx
import React from 'react';
import { AlertTriangle, UserCheck } from 'lucide-react';
import {
  formatAdvanceShortCode,
  isCashModeValue,
} from '../../utils/accounts/accountEntryFormHelpers';

// [SECTION: COMPONENT & DERIVED CHECKS START]
export default function AccountEntryAdvanceLink({
  canUseAdvancePreset = false,
  advanceMode = false,
  onToggleAdvanceMode,
  isTransfer = false,
  isIncome = false,
  eligibleAdvances = [],
  parentAdvanceId = '',
  onSelectLinkedAdvance,
  userNameById,
  activeAdvances = [],
  entryMode = 'UPI',
  isMarathi = false,
}) {
  const selectedAdvance = (Array.isArray(activeAdvances) ? activeAdvances : []).find(
    (adv) => String(adv.id) === String(parentAdvanceId)
  );

  const advIsCash = selectedAdvance
    ? isCashModeValue(selectedAdvance.mode) ||
      String(selectedAdvance.from_account || '').toUpperCase() === 'CASH'
    : false;
  const entryIsCash = isCashModeValue(entryMode);
  const showModeMismatchWarning =
    Boolean(selectedAdvance) && !isTransfer && advIsCash !== entryIsCash;

  // Income madhe advance link dakhvaychi garaj nahi; fakt Expense (kiva Transfer Return) madhe dakhva
  const showLinkAdvanceField =
    !advanceMode && !isIncome && Array.isArray(eligibleAdvances) && eligibleAdvances.length > 0;
  // [SECTION: COMPONENT & DERIVED CHECKS END]

  return (
    <>
      {/* [SECTION: ADVANCE IMPREST TOGGLE (TRANSFER ONLY) START] */}
      {canUseAdvancePreset && isTransfer && (
        <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 rounded-2xl border border-indigo-200 bg-indigo-50/70">
          <label className="inline-flex items-center gap-2 font-extrabold text-indigo-950 cursor-pointer">
            <input
              type="checkbox"
              checked={advanceMode}
              onChange={(e) => onToggleAdvanceMode(e.target.checked)}
              className="rounded border-indigo-400 text-indigo-600"
            />
            <UserCheck className="w-3.5 h-3.5 text-indigo-700" />
            <span>
              {isMarathi
                ? 'Member Advance / Imprest (Expense मध्ये मोजले जाणार नाही)'
                : 'Member Advance / Imprest (Excluded from Expense total)'}
            </span>
          </label>
          {advanceMode && (
            <span className="text-[11px] font-bold text-indigo-700">
              {isMarathi ? 'खाली To Account मध्ये Member निवडा' : 'Select member in To Account below'}
            </span>
          )}
        </div>
      )}
      {/* [SECTION: ADVANCE IMPREST TOGGLE (TRANSFER ONLY) END] */}

      {/* [SECTION: LINK TO EXISTING ADVANCE (EXPENSE / RETURN ONLY) START] */}
      {showLinkAdvanceField && (
        <div>
          <label className="block font-bold text-indigo-900 mb-1">
            {isMarathi ? 'Advance शी लिंक करा (Optional)' : 'Link To Advance (Optional)'}
          </label>
          <select
            value={parentAdvanceId || ''}
            onChange={(e) => onSelectLinkedAdvance(e.target.value)}
            className="w-full px-2.5 py-1.5 rounded-xl border border-indigo-200 bg-white font-bold"
          >
            <option value="">
              {isMarathi ? '— Advance नाही —' : '— No Advance Link —'}
            </option>
            {eligibleAdvances.map((adv) => {
              const holder =
                userNameById?.get(String(adv.assigned_to_user_id || '')) || 'Member';
              const shortCode = formatAdvanceShortCode(adv.id);
              return (
                <option key={adv.id} value={adv.id}>
                  {shortCode} • {holder} • ₹
                  {Number(adv.amount || 0).toLocaleString('en-IN')} ({adv.mode})
                </option>
              );
            })}
          </select>
        </div>
      )}
      {/* [SECTION: LINK TO EXISTING ADVANCE (EXPENSE / RETURN ONLY) END] */}

      {/* [SECTION: CASH VS BANK MODE MISMATCH WARNING START] */}
      {showModeMismatchWarning && (
        <div className="sm:col-span-2 flex items-center gap-2 px-3 py-2 rounded-xl border border-amber-300 bg-amber-50 text-amber-950 text-[11px] font-bold">
          <AlertTriangle className="w-4 h-4 text-amber-700 shrink-0" />
          <span>
            {isMarathi
              ? `ताळमेळ सूचना: Advance हा ${advIsCash ? 'Cash' : 'Bank/UPI'} ने दिला आहे, पण तुम्ही ${entryMode} निवडले आहे. Cash/Bank ताळमेळासाठी Note मध्ये कारण लिहा.`
              : `Mode mismatch: Advance was issued via ${advIsCash ? 'Cash' : 'Bank/UPI'}, while you selected ${entryMode}. Add a note for reconciliation.`}
          </span>
        </div>
      )}
      {/* [SECTION: CASH VS BANK MODE MISMATCH WARNING END] */}
    </>
  );
}
