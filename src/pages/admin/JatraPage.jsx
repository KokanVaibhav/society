// src/pages/admin/JatraPage.jsx
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import Swal from 'sweetalert2';
import {
  Sparkles,
  RefreshCw,
  Globe,
  Lock,
  Copy,
  Check,
  Save,
  Calendar,
  Plus,
  ArrowUpRight,
  SlidersHorizontal,
  ChevronDown,
  ChevronUp,
} from 'lucide-react';
import { supabase } from '../../config/supabaseClient';
import { useAuth } from '../../context/AuthContext';
import { ROLES } from '../../config/modulePermissions';
import {
  DEFAULT_JATRA_SLUG,
  buildSearchTag,
  sanitizeMobileInput,
  validateJatraForm,
} from '../../utils/jatraHelpers';
import { showError, showSuccess } from '../../utils/alert';
import JatraAdminTable from '../../components/jatra/JatraAdminTable';
import JatraPublicForm from '../../components/jatra/JatraPublicForm';

export default function JatraPage() {
  const { user, profile, activeRole, permissions } = useAuth();
  const actorName = profile?.full_name || user?.email || 'Admin';

  const isSuperadmin =
    activeRole === ROLES.SUPERADMIN ||
    String(activeRole || '').toLowerCase() === 'superadmin';

  const canEdit = useMemo(() => {
    if (isSuperadmin) return true;
    const perm = permissions?.jatra;
    return Boolean(perm && typeof perm === 'object' && perm.can_edit);
  }, [isSuperadmin, permissions]);

  const canDelete = isSuperadmin;

  const [allEvents, setAllEvents] = useState([]);
  const [selectedSlug, setSelectedSlug] = useState(DEFAULT_JATRA_SLUG);
  const [eventConfig, setEventConfig] = useState(null);
  const [rateInput, setRateInput] = useState('500');
  const [eventDateInput, setEventDateInput] = useState('');
  const [registrations, setRegistrations] = useState([]);
  const [loading, setLoading] = useState(true);
  const [savingConfig, setSavingConfig] = useState(false);
  const [pushingAccounts, setPushingAccounts] = useState(false);
  const [activeTab, setActiveTab] = useState('list');
  const [copiedLink, setCopiedLink] = useState(false);
  const [toolbarOpen, setToolbarOpen] = useState(false);

  const loadEventsList = useCallback(async () => {
    try {
      const { data, error } = await supabase
        .from('event_forms')
        .select('*')
        .order('updated_at', { ascending: false });
      if (error) throw error;
      const list = Array.isArray(data) ? data : [];
      setAllEvents(list);
      if (list.length > 0 && !list.some((e) => e.event_slug === selectedSlug)) {
        const openOne = list.find((e) => e.is_public_open) || list[0];
        setSelectedSlug(openOne.event_slug);
      }
    } catch (err) {
      showError('Failed to load events list', err?.message);
    }
  }, [selectedSlug]);

  const loadData = useCallback(
    async (slugToLoad) => {
      const slug = slugToLoad || selectedSlug;
      if (!slug) return;
      setLoading(true);
      try {
        const [{ data: cfg, error: cfgErr }, { data: rows, error: rowsErr }] =
          await Promise.all([
            supabase
              .from('event_forms')
              .select('*')
              .eq('event_slug', slug)
              .maybeSingle(),
            supabase
              .from('event_registrations')
              .select('*')
              .eq('event_slug', slug)
              .order('created_at', { ascending: false }),
          ]);

        if (cfgErr) throw cfgErr;
        if (rowsErr) throw rowsErr;

        setEventConfig(cfg || null);
        setRateInput(String(cfg?.rate_per_qty ?? 0));
        setEventDateInput(cfg?.event_date || '');
        setRegistrations(Array.isArray(rows) ? rows : []);
      } catch (err) {
        showError('Failed to load Jatra data', err?.message);
      } finally {
        setLoading(false);
      }
    },
    [selectedSlug]
  );

  useEffect(() => {
    loadEventsList();
  }, [loadEventsList]);

  useEffect(() => {
    if (selectedSlug) {
      loadData(selectedSlug);
    }
  }, [selectedSlug, loadData]);

  const handleCreateNewEvent = async () => {
    if (!canEdit) return;
    const { value: formValues } = await Swal.fire({
      title: 'Create New Event (e.g. Jatra 2027)',
      html:
        '<input id="swal-slug" class="swal2-input" placeholder="Event Slug (e.g. jatra_2027)">' +
        '<input id="swal-title" class="swal2-input" placeholder="Title (e.g. Jatra 2027 Registration)">' +
        '<input id="swal-rate" type="number" class="swal2-input" placeholder="Rate per Qty (e.g. 250)">' +
        '<input id="swal-date" type="date" class="swal2-input">',
      focusConfirm: false,
      showCancelButton: true,
      confirmButtonColor: '#4f46e5',
      confirmButtonText: 'Create Event',
      preConfirm: () => {
        const slug = document
          .getElementById('swal-slug')
          .value.trim()
          .toLowerCase()
          .replace(/\s+/g, '_');
        const title = document.getElementById('swal-title').value.trim();
        const rate = Number(document.getElementById('swal-rate').value) || 0;
        const eventDate = document.getElementById('swal-date').value || null;
        if (!slug || !title) {
          Swal.showValidationMessage('Slug and Title are required');
          return false;
        }
        return { slug, title, rate, eventDate };
      },
    });

    if (!formValues) return;

    setSavingConfig(true);
    try {
      const { error } = await supabase.from('event_forms').insert([
        {
          event_slug: formValues.slug,
          title: formValues.title,
          rate_per_qty: formValues.rate,
          event_date: formValues.eventDate,
          is_public_open: false,
          updated_at: new Date().toISOString(),
        },
      ]);
      if (error) throw error;
      showSuccess(`${formValues.title} created!`);
      await loadEventsList();
      setSelectedSlug(formValues.slug);
    } catch (err) {
      showError('Failed to create event', err?.message);
    } finally {
      setSavingConfig(false);
    }
  };

  const handleTogglePublic = async () => {
    if (!eventConfig || !canEdit) return;
    const nextValue = !eventConfig.is_public_open;
    setSavingConfig(true);
    try {
      const { error } = await supabase
        .from('event_forms')
        .update({
          is_public_open: nextValue,
          updated_at: new Date().toISOString(),
        })
        .eq('event_slug', eventConfig.event_slug);

      if (error) throw error;
      setEventConfig((prev) => ({ ...prev, is_public_open: nextValue }));
      setAllEvents((prev) =>
        prev.map((e) =>
          e.event_slug === eventConfig.event_slug
            ? { ...e, is_public_open: nextValue }
            : e
        )
      );
      showSuccess(nextValue ? 'Public form is now OPEN' : 'Public form is now CLOSED');
    } catch (err) {
      showError('Failed to update form status', err?.message);
    } finally {
      setSavingConfig(false);
    }
  };

  const handleSaveConfig = async () => {
    if (!eventConfig || !canEdit) return;
    const rate = Math.max(0, Number(rateInput) || 0);
    const eventDate = eventDateInput || null;
    setSavingConfig(true);
    try {
      const { error } = await supabase
        .from('event_forms')
        .update({
          rate_per_qty: rate,
          event_date: eventDate,
          updated_at: new Date().toISOString(),
        })
        .eq('event_slug', eventConfig.event_slug);

      if (error) throw error;
      setEventConfig((prev) => ({
        ...prev,
        rate_per_qty: rate,
        event_date: eventDate,
      }));
      setAllEvents((prev) =>
        prev.map((e) =>
          e.event_slug === eventConfig.event_slug
            ? { ...e, rate_per_qty: rate, event_date: eventDate }
            : e
        )
      );
      showSuccess('Rate & Event Date saved!');
    } catch (err) {
      showError('Failed to save settings', err?.message);
    } finally {
      setSavingConfig(false);
    }
  };

  const handleCopyPublicLink = async () => {
    const url = `${window.location.origin}${window.location.pathname}#/jatra-form`;
    try {
      await navigator.clipboard.writeText(url);
      setCopiedLink(true);
      setTimeout(() => setCopiedLink(false), 1800);
      showSuccess('Public form link copied!');
    } catch {
      showError('Could not copy link', url);
    }
  };

  const handleStatusChange = async (row, nextStatus) => {
    if (!canEdit) return;
    try {
      const nowIso = new Date().toISOString();
      const { error } = await supabase
        .from('event_registrations')
        .update({
          payment_status: nextStatus,
          updated_by: actorName,
          updated_on: nowIso,
        })
        .eq('id', row.id);

      if (error) throw error;
      setRegistrations((prev) =>
        prev.map((r) =>
          r.id === row.id
            ? {
                ...r,
                payment_status: nextStatus,
                updated_by: actorName,
                updated_on: nowIso,
              }
            : r
        )
      );
      showSuccess(`Status updated to ${nextStatus}`);
    } catch (err) {
      showError('Status update failed', err?.message);
    }
  };

  const handleEditRegistration = async (row, editForm) => {
    if (!canEdit) return;
    const validationError = validateJatraForm(editForm);
    if (validationError) {
      showError('Invalid input', validationError);
      return;
    }

    const qty = Math.max(1, parseInt(editForm.quantity, 10) || 1);
    const amt = Math.max(0, Number(editForm.amount) || 0);
    const mobile = sanitizeMobileInput(editForm.mobileNumber);
    const nowIso = new Date().toISOString();
    const nextExtra = {
      ...(row.extra_data || {}),
      buildingName: editForm.buildingName,
      userType: editForm.userType,
      currentStatus: editForm.currentStatus,
      foodChoice: editForm.foodChoice,
    };

    const payload = {
      full_name: editForm.fullName.trim(),
      mobile_number: mobile,
      reference_name: editForm.referenceName.trim() || null,
      quantity: qty,
      amount: amt,
      payment_status: editForm.paymentStatus,
      remarks: editForm.remarks.trim() || null,
      extra_data: nextExtra,
      search_tag: buildSearchTag({
        fullName: editForm.fullName,
        mobileNumber: mobile,
        buildingName: editForm.buildingName,
        referenceName: editForm.referenceName,
        foodChoice: editForm.foodChoice,
        userType: editForm.userType,
        currentStatus: editForm.currentStatus,
      }),
      updated_by: actorName,
      updated_on: nowIso,
    };

    try {
      const { error } = await supabase
        .from('event_registrations')
        .update(payload)
        .eq('id', row.id);

      if (error) throw error;
      setRegistrations((prev) =>
        prev.map((r) => (r.id === row.id ? { ...r, ...payload } : r))
      );
      showSuccess('Registration updated');
    } catch (err) {
      showError('Failed to update registration', err?.message);
    }
  };

  const handlePushTotalToAccounts = async () => {
    if (!canEdit || !eventConfig) return;
    const paidRows = registrations.filter((r) => r.payment_status === 'Paid');
    const paidTotal = paidRows.reduce((s, r) => s + (Number(r.amount) || 0), 0);
    const paidQty = paidRows.reduce((s, r) => s + (Number(r.quantity) || 1), 0);

    if (paidTotal <= 0) {
      showError('No Paid amount to push', 'Mark entries as Paid first.');
      return;
    }

    const res = await Swal.fire({
      title: 'Push Total Paid to Accounts?',
      text: `${eventConfig.title || eventConfig.event_slug} — ₹${paidTotal.toLocaleString('en-IN')} (${paidQty} qty, single total entry)`,
      icon: 'question',
      showCancelButton: true,
      confirmButtonColor: '#4f46e5',
      confirmButtonText: 'Yes, Push Total',
    });
    if (!res.isConfirmed) return;

    setPushingAccounts(true);
    try {
      const today = new Date().toISOString().slice(0, 10);
      const { error } = await supabase.from('society_accounts').insert([
        {
          type: 'Income',
          category: eventConfig.title || 'Jatra',
          flat_no: eventConfig.event_slug,
          amount: paidTotal,
          status: 'Paid',
          date: today,
          year: new Date().getFullYear(),
          mode: 'Cash',
          description: `Consolidated Paid Total (${paidRows.length} entries, ${paidQty} qty)`,
          created_by: actorName,
        },
      ]);
      if (error) throw error;
      showSuccess(`Total ₹${paidTotal.toLocaleString('en-IN')} pushed to Accounts!`);
    } catch (err) {
      showError('Failed to push total', err?.message);
    } finally {
      setPushingAccounts(false);
    }
  };

  const handleDeleteRegistration = async (row) => {
    if (!canDelete) return;
    const res = await Swal.fire({
      title: 'Delete Registration?',
      text: `${row.full_name} (${row.mobile_number})`,
      icon: 'warning',
      showCancelButton: true,
      confirmButtonColor: '#e11d48',
      confirmButtonText: 'Yes, Delete',
    });
    if (!res.isConfirmed) return;

    try {
      const { error } = await supabase
        .from('event_registrations')
        .delete()
        .eq('id', row.id);
      if (error) throw error;
      setRegistrations((prev) => prev.filter((r) => r.id !== row.id));
      showSuccess('Registration deleted');
    } catch (err) {
      showError('Delete failed', err?.message);
    }
  };

  const handlePrintTable = (rows = []) => {
    const win = window.open('', '_blank', 'width=980,height=720');
    if (!win) return;

    const totalQty = rows.reduce((s, r) => s + (Number(r.quantity) || 0), 0);
    const totalAmt = rows.reduce((s, r) => s + (Number(r.amount) || 0), 0);
    const muttonCount = rows.filter(
      (r) => r?.extra_data?.foodChoice === 'Mutton'
    ).length;
    const chickenCount = rows.filter(
      (r) => r?.extra_data?.foodChoice === 'Chicken'
    ).length;
    const dateLabel = eventConfig?.event_date
      ? ` | Date: ${eventConfig.event_date}`
      : '';

    const trs = rows
      .map((r, i) => {
        const extra = r.extra_data || {};
        return `
          <tr>
            <td>${i + 1}</td>
            <td>${r.full_name}</td>
            <td>${r.mobile_number}</td>
            <td>${extra.buildingName || '-'}</td>
            <td>${r.reference_name || '-'}</td>
            <td>${extra.userType || '-'}</td>
            <td>${extra.foodChoice || 'Mutton'}</td>
            <td style="text-align:center;">${r.quantity}</td>
            <td style="text-align:right;">₹${Number(r.amount || 0).toLocaleString('en-IN')}</td>
            <td>${r.payment_status}</td>
          </tr>`;
      })
      .join('');

    win.document.write(`
      <!doctype html>
      <html>
        <head>
          <meta charset="utf-8" />
          <title>${eventConfig?.title || 'Jatra Registrations'}</title>
          <style>
            @page { size: A4 portrait; margin: 12mm; }
            body { font-family: Arial, sans-serif; color: #0f172a; margin: 0; }
            h2 { margin: 0 0 4px; }
            .sub { font-size: 11px; color: #475569; margin-bottom: 12px; }
            table { width: 100%; border-collapse: collapse; font-size: 10.5px; }
            th, td { border: 1px solid #cbd5e1; padding: 5px 6px; text-align: left; }
            th { background: #f1f5f9; }
          </style>
        </head>
        <body>
          <h2>${eventConfig?.title || 'Jatra Registrations'}</h2>
          <div class="sub">Entries: ${rows.length} | Qty: ${totalQty} | Mutton: ${muttonCount} | Chicken: ${chickenCount} | Total: ₹${totalAmt.toLocaleString('en-IN')}${dateLabel}</div>
          <table>
            <thead>
              <tr>
                <th>#</th><th>Name</th><th>Mobile</th><th>Building</th><th>Room/Ref</th><th>Type</th><th>Food</th><th>Qty</th><th>Amount</th><th>Status</th>
              </tr>
            </thead>
            <tbody>${trs}</tbody>
          </table>
        </body>
      </html>
    `);
    win.document.close();
    win.focus();
    setTimeout(() => {
      win.print();
      win.close();
    }, 300);
  };

  const isOpen = Boolean(eventConfig?.is_public_open);

  return (
    <div className="space-y-1.5">
      {/* Ultra-compact Single-Line Header */}
      <div className="bg-white border border-slate-200 rounded-xl px-2.5 py-1.5 shadow-2xs flex items-center justify-between gap-1.5">
        <div className="flex items-center gap-1.5 min-w-0">
          <Sparkles className="w-3.5 h-3.5 text-amber-500 shrink-0" />
          <h1 className="text-xs sm:text-sm font-extrabold text-slate-900 truncate">
            {eventConfig?.title || 'Jatra Event'}
          </h1>

          {allEvents.length > 0 && (
            <select
              value={selectedSlug}
              onChange={(e) => setSelectedSlug(e.target.value)}
              className="px-1.5 py-0.5 rounded-md border border-slate-200 bg-slate-50 text-[10px] font-bold text-slate-700 max-w-[105px]"
              title="Switch event year"
            >
              {allEvents.map((ev) => (
                <option key={ev.event_slug} value={ev.event_slug}>
                  {ev.event_slug} {ev.is_public_open ? '(ON)' : ''}
                </option>
              ))}
            </select>
          )}
        </div>

        <div className="flex items-center gap-1 shrink-0">
          {canEdit && (
            <button
              type="button"
              disabled={savingConfig || !eventConfig}
              onClick={handleTogglePublic}
              className={`px-2 py-1 rounded-lg text-[10px] font-extrabold inline-flex items-center gap-1 cursor-pointer border ${
                isOpen
                  ? 'bg-emerald-50 text-emerald-800 border-emerald-300'
                  : 'bg-rose-50 text-rose-700 border-rose-300'
              }`}
              title={isOpen ? 'Form ON (click to turn OFF)' : 'Form OFF (click to turn ON)'}
            >
              {isOpen ? <Globe className="w-3 h-3" /> : <Lock className="w-3 h-3" />}
              <span>{isOpen ? 'ON' : 'OFF'}</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => setToolbarOpen((o) => !o)}
            className="px-2 py-1 rounded-lg border border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-700 text-[10px] font-extrabold inline-flex items-center gap-0.5 cursor-pointer"
            title="Toggle event settings & actions"
          >
            <SlidersHorizontal className="w-3 h-3" />
            <span className="hidden sm:inline">Controls</span>
            {toolbarOpen ? (
              <ChevronUp className="w-3 h-3" />
            ) : (
              <ChevronDown className="w-3 h-3" />
            )}
          </button>

          <button
            type="button"
            onClick={() => loadData(selectedSlug)}
            className="p-1 rounded-lg border border-slate-200 text-slate-700 hover:bg-slate-50 cursor-pointer"
            title="Refresh"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </div>

      {/* Collapsible Controls Drawer */}
      {toolbarOpen && (
        <div className="bg-white border border-slate-200 rounded-xl p-2 shadow-2xs flex flex-wrap items-center gap-1.5">
          {canEdit && (
            <>
              <button
                type="button"
                onClick={handleCreateNewEvent}
                className="px-2 py-1 rounded-lg bg-indigo-50 hover:bg-indigo-100 text-indigo-700 text-[10px] font-extrabold inline-flex items-center gap-1 cursor-pointer border border-indigo-200"
                title="Create new year event"
              >
                <Plus className="w-3 h-3" />
                <span>New Year</span>
              </button>

              <div className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-lg border border-slate-300 bg-white">
                <Calendar className="w-3 h-3 text-slate-400" />
                <input
                  type="date"
                  value={eventDateInput}
                  onChange={(e) => setEventDateInput(e.target.value)}
                  className="text-[10px] font-bold text-slate-700 focus:outline-none w-[100px]"
                  title="Event date"
                />
              </div>

              <input
                type="number"
                min={0}
                value={rateInput}
                onChange={(e) => setRateInput(e.target.value)}
                className="w-16 px-1.5 py-1 rounded-lg border border-slate-300 text-[10px] font-bold"
                title="Rate per quantity (₹)"
              />

              <button
                type="button"
                disabled={savingConfig || !eventConfig}
                onClick={handleSaveConfig}
                className="px-2 py-1 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-[10px] font-extrabold inline-flex items-center gap-1 cursor-pointer"
                title="Save rate & event date"
              >
                <Save className="w-3 h-3" />
                <span>Save</span>
              </button>

              <button
                type="button"
                disabled={pushingAccounts || loading}
                onClick={handlePushTotalToAccounts}
                className="px-2 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white text-[10px] font-extrabold inline-flex items-center gap-0.5 cursor-pointer"
                title="Push consolidated Paid Total as single Income entry to Accounts"
              >
                <ArrowUpRight className="w-3 h-3" />
                <span>Push Total</span>
              </button>
            </>
          )}

          <button
            type="button"
            onClick={handleCopyPublicLink}
            className="px-2 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-800 text-[10px] font-extrabold inline-flex items-center gap-1 cursor-pointer"
            title="Copy public form link"
          >
            {copiedLink ? (
              <Check className="w-3 h-3 text-emerald-600" />
            ) : (
              <Copy className="w-3 h-3" />
            )}
            <span>{copiedLink ? 'Copied' : 'Copy Link'}</span>
          </button>
        </div>
      )}

      {/* Compact Tabs */}
      <div className="flex items-center gap-1.5">
        <button
          type="button"
          onClick={() => setActiveTab('list')}
          className={`px-2.5 py-1 rounded-lg text-[11px] font-extrabold cursor-pointer ${
            activeTab === 'list'
              ? 'bg-indigo-600 text-white'
              : 'bg-white text-slate-700 border border-slate-200'
          }`}
        >
          List ({registrations.length})
        </button>
        {canEdit && (
          <button
            type="button"
            onClick={() => setActiveTab('form')}
            className={`px-2.5 py-1 rounded-lg text-[11px] font-extrabold cursor-pointer ${
              activeTab === 'form'
                ? 'bg-indigo-600 text-white'
                : 'bg-white text-slate-700 border border-slate-200'
            }`}
          >
            Preview / Add
          </button>
        )}
      </div>

      {activeTab === 'list' ? (
        <JatraAdminTable
          registrations={registrations}
          loading={loading}
          canEdit={canEdit}
          canDelete={canDelete}
          onStatusChange={handleStatusChange}
          onEditRegistration={handleEditRegistration}
          onDeleteRegistration={handleDeleteRegistration}
          onPrintTable={handlePrintTable}
        />
      ) : (
        <JatraPublicForm
          eventConfig={eventConfig}
          onSubmitted={() => {
            loadData(selectedSlug);
          }}
        />
      )}
    </div>
  );
}
