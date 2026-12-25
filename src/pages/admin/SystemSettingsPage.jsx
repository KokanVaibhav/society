// src/pages/admin/SystemSettingsPage.jsx
import React, { useEffect, useState } from 'react';
import { ShieldCheck, Landmark, Calendar, Wallet } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useLanguage } from '../../context/LanguageContext';
import { isSuperadminRole } from '../../utils/accessControlHelpers';
import RolePermissionsMatrixCard from '../../components/settings/RolePermissionsMatrixCard';
import CashbookAccessCard from '../../components/permissions/CashbookAccessCard';
import PaymentProfilesCard from '../../components/settings/PaymentProfilesCard';
import OpeningBalancesCard from '../../components/settings/OpeningBalancesCard';

const SETTINGS_TAB_STORAGE_KEY = 'kv_system_settings_active_tab_v1';
const VALID_TABS = ['permissions', 'cashbook', 'payments', 'balances'];

function readInitialTab() {
  try {
    const hash = String(window.location.hash || '');
    const qMatch = hash.match(/[?&]tab=([a-z]+)/i);
    if (qMatch && VALID_TABS.includes(qMatch[1].toLowerCase())) {
      return qMatch[1].toLowerCase();
    }
    const saved =
      sessionStorage.getItem(SETTINGS_TAB_STORAGE_KEY) ||
      localStorage.getItem(SETTINGS_TAB_STORAGE_KEY);
    if (saved && VALID_TABS.includes(saved)) {
      return saved;
    }
  } catch {
    // ignore storage errors
  }
  return 'permissions';
}

export default function SystemSettingsPage() {
  const { user, profile, activeRole } = useAuth();
  const { isMarathi } = useLanguage();

  const isSuperadmin =
    isSuperadminRole(activeRole) || isSuperadminRole(profile?.global_role);
  const actorName = profile?.full_name || user?.email || activeRole || 'Superadmin';

  const [activeTab, setActiveTab] = useState(readInitialTab); // 'permissions' | 'cashbook' | 'payments' | 'balances'

  useEffect(() => {
    try {
      sessionStorage.setItem(SETTINGS_TAB_STORAGE_KEY, activeTab);
      localStorage.setItem(SETTINGS_TAB_STORAGE_KEY, activeTab);
    } catch {
      // ignore storage errors
    }
  }, [activeTab]);

  return (
    <div className="space-y-3">
      {/* Header + Section Tabs */}
      <div className="bg-white rounded-2xl border border-slate-200 p-3.5 space-y-3">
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
                ? 'Permissions, Cashbook Lock, UPI/Bank Profiles आणि Opening Balances वेगवेगळ्या टॅबमध्ये'
                : 'Switch cleanly between Permissions, Cashbook Lock, UPI & Bank profiles, and Opening Balances'}
            </p>
          </div>
        </div>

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

          {isSuperadmin && (
            <button
              type="button"
              onClick={() => setActiveTab('balances')}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl font-extrabold whitespace-nowrap transition cursor-pointer ${
                activeTab === 'balances'
                  ? 'bg-slate-900 text-white'
                  : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
              }`}
            >
              <Wallet className="w-3.5 h-3.5" />
              <span>{isMarathi ? 'Opening Balances' : 'Opening Balances'}</span>
            </button>
          )}
        </div>
      </div>

      {activeTab === 'permissions' && (
        <RolePermissionsMatrixCard isSuperadmin={isSuperadmin} />
      )}

      {activeTab === 'cashbook' && (
        <CashbookAccessCard
          isMarathi={isMarathi}
          isSuperadmin={isSuperadmin}
          actorName={actorName}
        />
      )}

      {activeTab === 'payments' && (
        <PaymentProfilesCard
          isMarathi={isMarathi}
          isSuperadmin={isSuperadmin}
        />
      )}

      {activeTab === 'balances' && isSuperadmin && (
        <OpeningBalancesCard
          isMarathi={isMarathi}
          isSuperadmin={isSuperadmin}
          actorName={actorName}
        />
      )}
    </div>
  );
}
