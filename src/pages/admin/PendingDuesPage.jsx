// src/pages/admin/PendingDuesPage.jsx
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { IndianRupee, Layers, LayoutGrid, Printer, RefreshCw, Search } from 'lucide-react';
import { supabase } from '../../config/supabaseClient';
import { useAuth } from '../../context/AuthContext';
import { useLanguage } from '../../context/LanguageContext';
import { isSuperadminRole } from '../../utils/accessControlHelpers';
import { toMarathiDigits } from '../../utils/formatters';
import {
  buildFlatWhatsAppMessage,
  computeCategorySummary,
  groupDuesByFlat,
  groupDuesByFloor,
  printPendingDuesPdf,
} from '../../utils/pendingDuesHelpers';
import PendingDuesSummaryStrip from '../../components/dues/PendingDuesSummaryStrip';
import PendingDuesFlatSection from '../../components/dues/PendingDuesFlatSection';
import PendingDuesFloorSection from '../../components/dues/PendingDuesFloorSection';

import { showError, showSuccess, showWarning } from '../../utils/alert';

import { sendTemplatedEmailViaScript } from '../../utils/directDriveUpload';


export default function PendingDuesPage() {
  const { user, profile, activeRole } = useAuth();
  const { isMarathi } = useLanguage();
  const fmtNum = (v) => (isMarathi ? toMarathiDigits(v) : String(v));

  const isSuperadmin =
    isSuperadminRole(activeRole) || isSuperadminRole(profile?.global_role);

  const [rawRows, setRawRows] = useState([]);
  const [loading, setLoading] = useState(false);
  const [viewMode, setViewMode] = useState('FLAT'); // 'FLAT' | 'FLOOR'
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('ALL'); // 'ALL' | 'NOC' | 'ANNUAL' | 'PUJECHI'

  const loadPendingDues = useCallback(async () => {
    setLoading(true);

    const { data, error } = await supabase
      .from('society_accounts')
      .select(
        'id, invoice_no, year, payment_year, type, category, flat_no, amount, date, status, mode, description, note, created_at'
      )
      .eq('type', 'Income')
      .neq('status', 'Paid')
      .order('date', { ascending: true });

    setLoading(false);
    if (error) {
      showError(isMarathi ? 'थकबाकी लोड झाली नाही' : 'Failed to load dues', error.message);
      return;
    }

    const normalized = (Array.isArray(data) ? data : []).map((row) => ({
      ...row,
      title: row.description
        ? `${row.category || 'Due'} — ${row.description}`
        : `${row.category || 'Due'}${row.year ? ` (${row.year})` : ''}`,
      amount: Number(row.amount || 0),
      status: row.status || 'Pending',
      due_date: row.date || row.created_at || null,
    }));

    setRawRows(normalized);
  }, [isMarathi]);

  useEffect(() => {
    loadPendingDues();
  }, [loadPendingDues]);

  // Overall category summary across all pending dues
  const summary = useMemo(() => computeCategorySummary(rawRows), [rawRows]);

  // Filtered rows by selected summary card category
  const categoryFilteredRows = useMemo(() => {
    if (categoryFilter === 'ALL') return rawRows;
    return rawRows.filter((row) => {
      const c = String(row.category || '').toLowerCase();
      if (categoryFilter === 'NOC') return c.includes('noc');
      if (categoryFilter === 'ANNUAL') return c.includes('annual');
      if (categoryFilter === 'PUJECHI') return c.includes('puje') || c.includes('puja');
      return true;
    });
  }, [rawRows, categoryFilter]);

  const flatGroups = useMemo(() => {
    const grouped = groupDuesByFlat(categoryFilteredRows);
    const q = search.trim().toLowerCase();
    if (!q) return grouped;

    return grouped.filter(
      (fg) =>
        fg.flatNo.toLowerCase().includes(q) ||
        String(fg.ownerName || '').toLowerCase().includes(q) ||
        fg.floorLabel.toLowerCase().includes(q) ||
        fg.items.some((it) => it.title.toLowerCase().includes(q))
    );
  }, [categoryFilteredRows, search]);

  const floorGroups = useMemo(() => groupDuesByFloor(flatGroups), [flatGroups]);

  const handlePrintPdf = () => {
    const allFloors = groupDuesByFloor(groupDuesByFlat(rawRows));
    printPendingDuesPdf({
      floorGroups: allFloors,
      summary,
      societyName: 'Kokan Vaibhav Society',
    });
  };

   const handleSendAppNotification = async (flatGroup) => {
    try {
      const cleanFlat = String(flatGroup.flatNo || '').trim();
      const categoryNames = Array.from(
        new Set((flatGroup.items || []).map((it) => it.category).filter(Boolean))
      ).join(', ');

      const amtText = `₹${Number(flatGroup.totalPending || 0).toLocaleString('en-IN')}`;
      const title = isMarathi
        ? `थकबाकी / ${categoryNames || 'Dues'} अलर्ट (खोली ${fmtNum(cleanFlat)})`
        : `Dues / ${categoryNames || 'Dues'} Alert (Flat ${cleanFlat})`;

      const body = isMarathi
        ? `${amtText} रक्कम प्रलंबित आहे. तपशील पाहण्यासाठी My Dues उघडा.`
        : `${amtText} amount is pending. Open My Dues to view details.`;

      const refKey = `dues_flat_${cleanFlat}_${Date.now()}`;

      const { error } = await supabase.from('notifications').insert({
        title,
        body,
        category: 'dues',
        target_type: 'FLAT',
        target_value: cleanFlat,
        route_to: '/my-dues',
        reference_key: refKey,
      });

      if (error) {
        showError(isMarathi ? 'सूचना पाठवता आली नाही' : 'Notification failed', error.message);
        return;
      }

      showSuccess(
        isMarathi
          ? `खोली ${fmtNum(cleanFlat)} ला अ‍ॅप सूचना पाठवली`
          : `App notification sent to Flat ${cleanFlat}`
      );
    } catch (err) {
      showError(isMarathi ? 'त्रुटी आली' : 'Error', err.message);
    }
  };


    const handleSendSuperadminEmail = async (flatGroup) => {
    if (!isSuperadmin) return;

    try {
      const cleanFlat = String(flatGroup.flatNo || '').trim();
      let recipientEmail = String(flatGroup.email || '').trim();
      let ownerName = flatGroup.ownerName || 'Member';

      // 1) Find user_id from user_flats (prefer primary / Owner)
      if (!recipientEmail) {
        const { data: flatLinks, error: linkErr } = await supabase
          .from('user_flats')
          .select('user_id, occupancy, is_primary')
          .eq('flat_no', cleanFlat);

        if (linkErr) throw new Error(linkErr.message);

        const sortedLinks = (Array.isArray(flatLinks) ? flatLinks : []).sort((a, b) => {
          const scoreA = (a.is_primary ? 2 : 0) + (String(a.occupancy).toLowerCase() === 'owner' ? 1 : 0);
          const scoreB = (b.is_primary ? 2 : 0) + (String(b.occupancy).toLowerCase() === 'owner' ? 1 : 0);
          return scoreB - scoreA;
        });

        const userIds = sortedLinks.map((l) => l.user_id).filter(Boolean);

        // 2) Fetch email & full_name from user_profiles
        if (userIds.length > 0) {
          const { data: profiles, error: profErr } = await supabase
            .from('user_profiles')
            .select('id, email, full_name, status')
            .in('id', userIds)
            .not('email', 'is', null);

          if (profErr) throw new Error(profErr.message);

          const matchedProfile =
            userIds
              .map((uid) => (profiles || []).find((p) => p.id === uid && String(p.email || '').includes('@')))
              .find(Boolean) || null;

          if (matchedProfile) {
            recipientEmail = String(matchedProfile.email).trim();
            if (matchedProfile.full_name) ownerName = matchedProfile.full_name;
          }
        }
      }

      // 3) No window.prompt — show SweetAlert warning if missing
      if (!recipientEmail || !recipientEmail.includes('@')) {
        showWarning(
          isMarathi ? 'ईमेल सापडला नाही' : 'Email Not Found',
          isMarathi
            ? `खोली ${cleanFlat} साठी user_profiles मध्ये वैध ईमेल नोंदवलेला नाही.`
            : `No valid email is registered in user_profiles for Flat ${cleanFlat}.`
        );
        return;
      }

      const rowsHtml = (flatGroup.items || [])
        .map(
          (it) => `<tr>
            <td style="padding:8px;border:1px solid #cbd5e1;">${it.title}</td>
            <td style="padding:8px;border:1px solid #cbd5e1;">${it.status}</td>
            <td style="padding:8px;border:1px solid #cbd5e1;text-align:right;font-weight:700;">₹${Number(it.amount || 0).toLocaleString('en-IN')}</td>
          </tr>`
        )
        .join('');

      const detailsList = (flatGroup.items || [])
        .map((it, idx) => `${idx + 1}. ${it.title} — ₹${Number(it.amount || 0).toLocaleString('en-IN')} (${it.status})`)
        .join('\n');

      await sendTemplatedEmailViaScript({
        templateKey: 'dues_reminder',
        to: recipientEmail,
        moduleKey: 'dues',
        variables: {
          society_name: 'कोकण वैभव डिजिटल सोसायटी',
          flat_no: cleanFlat,
          owner_name: ownerName,
          total_pending: `₹${Number(flatGroup.totalPending || 0).toLocaleString('en-IN')}`,
          details_list: detailsList,
          rows_html: rowsHtml,
        },
      });

      showSuccess(
        isMarathi ? 'ईमेल पाठवला गेला' : 'Email Sent',
        `${recipientEmail} (Flat ${cleanFlat})`
      );
    } catch (err) {
      showError(
        isMarathi ? 'ईमेल पाठवताना त्रुटी' : 'Email Send Failed',
        err.message
      );
    }
  };



  return (
    <div className="space-y-2.5 text-xs">
      {/* Header */}
      <div className="bg-white rounded-xl sm:rounded-2xl border border-slate-200 px-3 py-2 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <IndianRupee className="w-4 h-4 text-rose-600 shrink-0" />
          <h1 className="text-sm sm:text-base font-extrabold text-slate-900 truncate">
            {isMarathi ? 'थकबाकी (Pending Dues)' : 'Pending Dues'}
          </h1>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={handlePrintPdf}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white font-extrabold cursor-pointer"
            title={isMarathi ? 'मजल्यानुसार PDF प्रिंट करा' : 'Print Floor-wise PDF'}
          >
            <Printer className="w-3.5 h-3.5" />
            <span>{isMarathi ? 'PDF प्रिंट' : 'Print PDF'}</span>
          </button>

          <button
            type="button"
            onClick={() => setViewMode('FLAT')}
            className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg font-extrabold cursor-pointer ${
              viewMode === 'FLAT'
                ? 'bg-indigo-600 text-white'
                : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
            }`}
          >
            <LayoutGrid className="w-3.5 h-3.5" />
            <span>{isMarathi ? 'रूमनुसार' : 'Flat Wise'}</span>
          </button>

          <button
            type="button"
            onClick={() => setViewMode('FLOOR')}
            className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg font-extrabold cursor-pointer ${
              viewMode === 'FLOOR'
                ? 'bg-indigo-600 text-white'
                : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
            }`}
          >
            <Layers className="w-3.5 h-3.5" />
            <span>{isMarathi ? 'मजल्यानुसार' : 'Floor Wise'}</span>
          </button>

          <button
            type="button"
            onClick={loadPendingDues}
            className="p-1.5 rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50 cursor-pointer"
            title={isMarathi ? 'रिफ्रेश' : 'Refresh'}
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </div>

      {/* Category-wise Summary Cards (Horizontal Scroll on Mobile) */}
      <PendingDuesSummaryStrip
        summary={summary}
        activeFilter={categoryFilter}
        onSelectFilter={(key) => setCategoryFilter(key)}
      />

      {/* Search */}
      <div className="bg-white rounded-xl border border-slate-200 p-2">
        <div className="relative">
          <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={
              isMarathi
                ? 'रूम नंबर, नाव, मजला किंवा तपशील शोधा...'
                : 'Search flat no, owner, floor or due item...'
            }
            className="w-full pl-8 pr-2.5 py-1 rounded-lg border border-slate-200 bg-slate-50"
          />
        </div>
      </div>

      {/* Active View */}
      {loading ? (
        <div className="bg-white rounded-xl border border-slate-200 p-6 text-center text-slate-500">
          {isMarathi ? 'लोड होत आहे...' : 'Loading...'}
        </div>
      ) : viewMode === 'FLOOR' ? (
        <PendingDuesFloorSection floorGroups={floorGroups} />
      ) : (
        <PendingDuesFlatSection
          flatGroups={flatGroups}
          onSendAppNotification={handleSendAppNotification}
          isSuperadmin={isSuperadmin}
          onSendSuperadminEmail={handleSendSuperadminEmail}
        />
      )}
    </div>
  );
}
