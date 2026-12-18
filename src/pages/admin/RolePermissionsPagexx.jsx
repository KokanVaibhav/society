// src/pages/admin/RolePermissionsPage.jsx
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { ShieldCheck, Save, RotateCcw, Plus, Lock, Landmark, Calendar } from 'lucide-react';

import { supabase } from '../../config/supabaseClient';
import { ROLES, MODULE_CONFIG } from '../../config/modulePermissions';
import { useAuth } from '../../context/AuthContext';
import { useLanguage } from '../../context/LanguageContext';
import {
  buildPermissionMatrix,
  isSuperadminRole,
  normalizeRoleName,
} from '../../utils/accessControlHelpers';
import CashbookAccessCard from '../../components/permissions/CashbookAccessCard';
import CustomRoleModal from '../../components/permissions/CustomRoleModal';
import PaymentProfilesCard from '../../components/settings/PaymentProfilesCard';
import { showError, showSuccess } from '../../utils/alert';

const BASE_ROLE_LIST = Object.values(ROLES);

const MODULE_LABELS = {
  dashboard: { en: 'Dashboard', mr: 'डॅशबोर्ड' },
  my_dues: { en: 'My Dues', mr: 'माझी देयके' },
  notices: { en: 'Notices', mr: 'सूचना फलक' },
  helpdesk: { en: 'Helpdesk', mr: 'तक्रार निवारण' },
  directory: { en: 'Directory', mr: 'सभासद यादी' },
  profile: { en: 'Profile', mr: 'माझी माहिती' },
  accounts: { en: 'Accounts', mr: 'लेखे व हिशोब' },
  pending_dues: { en: 'Pending Dues', mr: 'थकीत देयके' },
  cashbook: { en: 'Cashbook', mr: 'रोकड वही' },
  rent: { en: 'Rent', mr: 'भाडे व्यवस्थापन' },
  letters: { en: 'Letters', mr: 'पत्रव्यवहार' },
  jatra: { en: 'Jatra', mr: 'जत्रा / उत्सव' },
  reports: { en: 'Reports', mr: 'अहवाल' },
  investments: { en: 'Investments', mr: 'गुंतवणूक' },
  archive: { en: 'Archive', mr: 'संग्रह (Archive)' },
  members_mgmt: { en: 'Members Mgmt', mr: 'सभासद व्यवस्थापन' },
  settings: { en: 'Settings', mr: 'सेटिंग्ज' },
};

export default function RolePermissionsPage() {
  const { user, profile, activeRole, refreshPermissions } = useAuth();
  const { isMarathi } = useLanguage();

  const isSuperadmin = isSuperadminRole(activeRole) || isSuperadminRole(profile?.global_role);
  const actorName = profile?.full_name || user?.email || activeRole || 'Superadmin';

  const [activeTab, setActiveTab] = useState('permissions'); // 'permissions' | 'cashbook' | 'payments'
  const [customRoles, setCustomRoles] = useState([]);
  const [selectedRole, setSelectedRole] = useState(ROLES.ADMIN || BASE_ROLE_LIST[0]);
  const [matrix, setMatrix] = useState(() => buildPermissionMatrix(BASE_ROLE_LIST));
  const [saving, setSaving] = useState(false);
  const [roleModalOpen, setRoleModalOpen] = useState(false);

  const allRoles = useMemo(() => {
    const merged = [...BASE_ROLE_LIST];
    customRoles.forEach((cr) => {
      const name = normalizeRoleName(cr.role_name);
      if (name && !merged.some((r) => r.toLowerCase() === name.toLowerCase())) {
        merged.push(name);
      }
    });
    return merged;
  }, [customRoles]);

  const roleLabelsMap = useMemo(() => {
    const map = {};
    customRoles.forEach((cr) => {
      const name = normalizeRoleName(cr.role_name);
      if (!name) return;
      map[name.toLowerCase()] = {
        mr: cr.label_mr || name,
        en: cr.label_en || name,
      };
    });
    return map;
  }, [customRoles]);

  const getRoleDisplayLabel = (role) => {
    const custom = roleLabelsMap[String(role || '').toLowerCase()];
    if (!custom) return role;
    return isMarathi ? custom.mr : custom.en;
  };

  const loadPermissionsAndRoles = useCallback(async () => {
    const [{ data: roleRows }, { data: permRows, error: permErr }] = await Promise.all([
      supabase.from('custom_roles').select('*').order('created_at', { ascending: true }),
      supabase.from('role_permissions').select('*'),
    ]);

    const loadedCustom = Array.isArray(roleRows) ? roleRows : [];
    setCustomRoles(loadedCustom);

    const roleNames = [...BASE_ROLE_LIST];
    loadedCustom.forEach((cr) => {
      const name = normalizeRoleName(cr.role_name);
      if (name && !roleNames.some((r) => r.toLowerCase() === name.toLowerCase())) {
        roleNames.push(name);
      }
    });

    if (permErr || !Array.isArray(permRows) || permRows.length === 0) {
      setMatrix((prev) => buildPermissionMatrix(roleNames, prev));
      return;
    }

    const fromDb = {};
    permRows.forEach((row) => {
      const rName = normalizeRoleName(row.role_name);
      if (!rName || !row.module_key) return;
      if (!fromDb[rName]) fromDb[rName] = {};
      fromDb[rName][row.module_key] = {
        can_view: Boolean(row.can_view),
        can_edit: Boolean(row.can_edit),
        can_approve: Boolean(row.can_approve),
      };
    });

    setMatrix(buildPermissionMatrix(roleNames, fromDb));
  }, []);

  useEffect(() => {
    loadPermissionsAndRoles();
  }, [loadPermissionsAndRoles]);

  const isSelectedSuperadmin = isSuperadminRole(selectedRole);

  const toggleFlag = (modKey, field) => {
    if (isSelectedSuperadmin) return;

    setMatrix((prev) => {
      const roleMods = prev[selectedRole] || {};
      const curr = roleMods[modKey] || { can_view: false, can_edit: false, can_approve: false };
      const nextVal = !curr[field];

      let nextView = curr.can_view;
      let nextEdit = curr.can_edit;
      let nextApprove = curr.can_approve;

      if (field === 'can_view') {
        nextView = nextVal;
        if (!nextVal) {
          nextEdit = false;
          nextApprove = false;
        }
      } else if (field === 'can_edit') {
        nextEdit = nextVal;
        if (nextVal) nextView = true;
      } else if (field === 'can_approve') {
        nextApprove = nextVal;
        if (nextVal) nextView = true;
      }

      return {
        ...prev,
        [selectedRole]: {
          ...roleMods,
          [modKey]: {
            can_view: nextView,
            can_edit: nextEdit,
            can_approve: nextApprove,
          },
        },
      };
    });
  };

  const handleResetRole = () => {
    if (isSelectedSuperadmin) return;
    setMatrix((prev) => {
      const fresh = buildPermissionMatrix([selectedRole]);
      return {
        ...prev,
        [selectedRole]: fresh[selectedRole],
      };
    });
  };

  const handleSave = async () => {
    if (!isSuperadmin) {
      showError(
        isMarathi ? 'परवानगी नाही' : 'Permission Denied',
        isMarathi ? 'फक्त Superadmin परवानग्या सेव्ह करू शकतात.' : 'Only Superadmin can save permissions.'
      );
      return;
    }

    if (isSelectedSuperadmin) {
      showSuccess(
        isMarathi ? 'Superadmin राखीव आहे' : 'Superadmin Protected',
        isMarathi ? 'Superadmin चे सर्व अधिकार नेहमी पूर्ण राहतात.' : 'Superadmin always retains full access.'
      );
      return;
    }

    setSaving(true);
    const roleData = matrix[selectedRole] || {};
    const rows = Object.entries(MODULE_CONFIG).map(([modKey]) => {
      const p = roleData[modKey] || { can_view: false, can_edit: false, can_approve: false };
      return {
        role_name: selectedRole,
        module_key: modKey,
        can_view: Boolean(p.can_view),
        can_edit: Boolean(p.can_edit),
        can_approve: Boolean(p.can_approve),
        updated_at: new Date().toISOString(),
      };
    });

    const { error } = await supabase.from('role_permissions').upsert(rows, {
      onConflict: 'role_name,module_key',
    });
    setSaving(false);

    if (error) {
      showError(isMarathi ? 'सेव्ह झाले नाही' : 'Save Failed', error.message);
      return;
    }

    if (typeof refreshPermissions === 'function') {
      await refreshPermissions();
    }

    showSuccess(
      isMarathi ? 'परवानग्या सेव्ह झाल्या' : 'Permissions Saved',
      isMarathi
        ? `${getRoleDisplayLabel(selectedRole)} साठी परवानग्या अपडेट झाल्या.`
        : `Updated permissions for ${getRoleDisplayLabel(selectedRole)}.`
    );
  };

  const currentRoleMods = matrix[selectedRole] || {};

  return (
    <div className="space-y-3">
      {/* Header + Primary Tabs */}
      <div className="bg-white rounded-2xl border border-slate-200 p-3.5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2.5">
          <div className="flex items-center gap-2.5">
            <div className="w-10 h-10 rounded-xl bg-indigo-50 text-indigo-600 flex items-center justify-center">
              <ShieldCheck className="w-5 h-5" />
            </div>
            <div>
              <h1 className="text-base sm:text-lg font-extrabold text-slate-900">
                {isMarathi ? 'सिस्टम सेटिंग्ज व परवानग्या' : 'System Settings & Permissions'}
              </h1>
              <p className="text-xs text-slate-500">
                {isMarathi
                  ? 'Permissions, Cashbook Lock आणि UPI/Bank Profiles वेगवेगळ्या टॅबमध्ये'
                  : 'Switch cleanly between Permissions, Cashbook Lock, and UPI & Bank profiles'}
              </p>
            </div>
          </div>

          {activeTab === 'permissions' && (
            <div className="flex flex-wrap items-center gap-1.5">
              {isSuperadmin && (
                <button
                  type="button"
                  onClick={() => setRoleModalOpen(true)}
                  className="inline-flex items-center gap-1 px-3 py-2 rounded-xl text-xs font-extrabold bg-violet-50 hover:bg-violet-100 text-violet-700 border border-violet-200 cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>{isMarathi ? '+ नवीन रोल' : '+ New Role'}</span>
                </button>
              )}

              <button
                type="button"
                disabled={isSelectedSuperadmin}
                onClick={handleResetRole}
                className="inline-flex items-center gap-1 px-3 py-2 rounded-xl text-xs font-bold bg-slate-100 hover:bg-slate-200 text-slate-700 disabled:opacity-40 cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>{isMarathi ? 'डिफॉल्ट' : 'Reset'}</span>
              </button>

              <button
                type="button"
                disabled={saving || isSelectedSuperadmin || !isSuperadmin}
                onClick={handleSave}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-extrabold bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white cursor-pointer"
              >
                <Save className="w-3.5 h-3.5" />
                <span>
                  {saving
                    ? isMarathi ? 'सेव्ह होत आहे...' : 'Saving...'
                    : isMarathi ? 'सेव्ह करा' : 'Save'}
                </span>
              </button>
            </div>
          )}
        </div>

        {/* Section Tabs */}
        <div className="flex gap-1.5 overflow-x-auto border-t border-slate-100 pt-2.5 text-xs">
          <button
            type="button"
            onClick={() => setActiveTab('permissions')}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl font-extrabold whitespace-nowrap transition cursor-pointer ${
              activeTab === 'permissions'
                ? 'bg-slate-900 text-white'
                : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
            }`}
          >
            <ShieldCheck className="w-3.5 h-3.5" />
            <span>{isMarathi ? 'परवानग्या' : 'Permissions'}</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('cashbook')}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl font-extrabold whitespace-nowrap transition cursor-pointer ${
              activeTab === 'cashbook'
                ? 'bg-slate-900 text-white'
                : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
            }`}
          >
            <Calendar className="w-3.5 h-3.5" />

            <span>{isMarathi ? 'Cashbook लॉक' : 'Cashbook Lock'}</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('payments')}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl font-extrabold whitespace-nowrap transition cursor-pointer ${
              activeTab === 'payments'
                ? 'bg-slate-900 text-white'
                : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
            }`}
          >
            <Landmark className="w-3.5 h-3.5" />
            <span>{isMarathi ? 'UPI व बँक' : 'UPI & Bank'}</span>
          </button>
        </div>
      </div>

      {/* Tab 1: Role & Module Permissions */}
      {activeTab === 'permissions' && (
        <>
          <div className="flex gap-1.5 overflow-x-auto pb-1">
            {allRoles.map((role) => {
              const active = selectedRole === role;
              const sup = isSuperadminRole(role);
              return (
                <button
                  key={role}
                  type="button"
                  onClick={() => setSelectedRole(role)}
                  className={`inline-flex items-center gap-1 px-3.5 py-2 rounded-xl text-xs font-extrabold whitespace-nowrap transition cursor-pointer ${
                    active
                      ? 'bg-indigo-600 text-white shadow-xs'
                      : 'bg-white text-slate-700 border border-slate-200 hover:bg-indigo-50/50'
                  }`}
                  title={role}
                >
                  {sup && <Lock className="w-3 h-3" />}
                  <span>{getRoleDisplayLabel(role)}</span>
                </button>
              );
            })}
          </div>

          {isSelectedSuperadmin && (
            <div className="px-3.5 py-2.5 rounded-2xl bg-indigo-50 border border-indigo-200 text-indigo-900 text-xs font-bold flex items-center gap-2">
              <Lock className="w-4 h-4 text-indigo-600 shrink-0" />
              <span>
                {isMarathi
                  ? 'Superadmin हा राखीव मुख्य रोल आहे—त्याचे सर्व अधिकार व प्रवेश कायम पूर्ण आणि अबाधित राहतात.'
                  : 'Superadmin is a protected master role—full View, Edit & Approve access always remains active.'}
              </span>
            </div>
          )}

          <div className="bg-white rounded-2xl border border-slate-200 divide-y divide-slate-100 overflow-hidden">
            {Object.entries(MODULE_CONFIG).map(([modKey, cfg]) => {
              const p = isSelectedSuperadmin
                ? { can_view: true, can_edit: true, can_approve: true }
                : currentRoleMods[modKey] || { can_view: false, can_edit: false, can_approve: false };
              const label = MODULE_LABELS[modKey] || { en: modKey, mr: modKey };

              return (
                <div
                  key={modKey}
                  className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 text-xs"
                >
                  <div>
                    <div className="font-extrabold text-slate-900">
                      {isMarathi ? label.mr : label.en}
                    </div>
                    <div className="text-[10px] text-slate-400">{modKey}</div>
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5">
                    <button
                      type="button"
                      disabled={isSelectedSuperadmin}
                      onClick={() => toggleFlag(modKey, 'can_view')}
                      className={`px-2.5 py-1 rounded-lg font-extrabold transition ${
                        isSelectedSuperadmin ? 'cursor-not-allowed' : 'cursor-pointer'
                      } ${
                        p.can_view
                          ? 'bg-indigo-100 text-indigo-700'
                          : 'bg-slate-100 text-slate-400'
                      }`}
                    >
                      View
                    </button>

                    <button
                      type="button"
                      disabled={isSelectedSuperadmin}
                      onClick={() => toggleFlag(modKey, 'can_edit')}
                      className={`px-2.5 py-1 rounded-lg font-extrabold transition ${
                        isSelectedSuperadmin ? 'cursor-not-allowed' : 'cursor-pointer'
                      } ${
                        p.can_edit
                          ? 'bg-violet-600 text-white'
                          : 'bg-slate-100 text-slate-400'
                      }`}
                    >
                      Edit
                    </button>

                    {cfg.approve && (
                      <button
                        type="button"
                        disabled={isSelectedSuperadmin}
                        onClick={() => toggleFlag(modKey, 'can_approve')}
                        className={`px-2.5 py-1 rounded-lg font-extrabold transition ${
                          isSelectedSuperadmin ? 'cursor-not-allowed' : 'cursor-pointer'
                        } ${
                          p.can_approve
                            ? 'bg-emerald-600 text-white'
                            : 'bg-slate-100 text-slate-400'
                        }`}
                      >
                        Approve
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </>
      )}

      {/* Tab 2: Cashbook Year & From-To Date Lock */}
      {activeTab === 'cashbook' && (
        <CashbookAccessCard
          isMarathi={isMarathi}
          isSuperadmin={isSuperadmin}
          actorName={actorName}
        />
      )}

      {/* Tab 3: UPI & Bank Profiles */}
      {activeTab === 'payments' && (
        <PaymentProfilesCard
          isMarathi={isMarathi}
          isSuperadmin={isSuperadmin}
        />
      )}

      <CustomRoleModal
        open={roleModalOpen}
        onClose={() => setRoleModalOpen(false)}
        existingRoleNames={allRoles}
        isMarathi={isMarathi}
        isSuperadmin={isSuperadmin}
        onRoleCreated={(created) => {
          loadPermissionsAndRoles();
          if (created?.role_name) {
            setSelectedRole(created.role_name);
          }
        }}
      />
    </div>
  );
}
