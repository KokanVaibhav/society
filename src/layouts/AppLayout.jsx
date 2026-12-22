// src/layouts/AppLayout.jsx
import React, { useMemo, useState } from 'react';
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import {
  ArrowLeft,
  Home,
  Menu,
  X,
  LogOut,
  Languages,
  PanelLeftClose,
  PanelLeftOpen,
  Lock,
  Globe,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useLanguage } from '../context/LanguageContext';
import { usePermission } from '../hooks/usePermission';
import { useMobileBack } from '../hooks/useMobileBack';
import { useAppLock } from '../hooks/useAppLock';
import { MOBILE_PRIMARY_TABS, NAV_SECTIONS } from '../config/navigationConfig';
import FlatSwitcher from '../components/common/FlatSwitcher';
import AppLockModal from '../components/common/AppLockModal';

export default function AppLayout() {
  const { user, profile, activeRole, logout } = useAuth();
  const { lang, isMarathi, toggleLang, t } = useLanguage();
  const { canView } = usePermission(activeRole);
  const navigate = useNavigate();
  const location = useLocation();

  const { hasPin, isLocked, hasBiometric, verifyPin, verifyBiometric, lockNow } = useAppLock(
    user?.id
  );

  const [collapsed, setCollapsed] = useState(false);
  const [moreOpen, setMoreOpen] = useState(false);
  useMobileBack(moreOpen, () => setMoreOpen(false));

  const visibleSections = useMemo(
    () =>
      NAV_SECTIONS.map((sec) => ({
        ...sec,
        items: sec.items.filter((item) => canView(item.module)),
      })).filter((sec) => sec.items.length > 0),
    [canView]
  );

  const visibleMobileTabs = useMemo(
    () => MOBILE_PRIMARY_TABS.filter((tab) => canView(tab.module)),
    [canView]
  );

  const handleBack = () => {
    if (window.history.length > 1) {
      navigate(-1);
    } else {
      navigate('/', { replace: true });
    }
  };

  const handleOpenWebsite = () => {
    setMoreOpen(false);
    navigate('/home');
  };

  const handleLogout = async () => {
    setMoreOpen(false);
    await logout();
    navigate('/', { replace: true });
  };

  const showBackButton = location.pathname !== '/';

  return (
    <div className="min-h-screen w-full bg-slate-50 text-slate-900 flex flex-col lg:flex-row overflow-x-hidden">
      <AppLockModal
        open={isLocked}
        isMarathi={isMarathi}
        userName={profile?.full_name || user?.email || ''}
        hasBiometric={hasBiometric}
        onUnlockPin={verifyPin}
        onUnlockBiometric={verifyBiometric}
        onLogout={handleLogout}
      />

      {/* Desktop Collapsible Sidebar (No Scrollbar, Full Items Visible) */}
      <aside
        className={`hidden lg:flex lg:flex-col lg:fixed lg:inset-y-0 bg-white border-r border-slate-200/90 z-20 transition-all duration-300 ${
          collapsed ? 'lg:w-20' : 'lg:w-64'
        }`}
      >
        <div className="h-14 px-4 flex items-center justify-between border-b border-slate-100 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-xl bg-gradient-to-br from-indigo-600 to-violet-600 text-white flex items-center justify-center shadow-xs shrink-0">
              <Home className="w-4 h-4" />
            </div>
            {!collapsed && (
              <div className="min-w-0">
                <div className="font-extrabold text-sm text-slate-900 truncate">{t('appName')}</div>
                <div className="text-[10px] text-slate-500 truncate">{t('appSubtitle')}</div>
              </div>
            )}
          </div>

          <button
            type="button"
            onClick={() => setCollapsed((c) => !c)}
            title={
              collapsed
                ? isMarathi
                  ? 'मेनू उघडा'
                  : 'Expand menu'
                : isMarathi
                ? 'फक्त आयकॉन दाखवा'
                : 'Show icons only'
            }
            className="p-1.5 rounded-xl text-slate-500 hover:text-indigo-600 hover:bg-indigo-50 transition cursor-pointer"
          >
            {collapsed ? <PanelLeftOpen className="w-4 h-4" /> : <PanelLeftClose className="w-4 h-4" />}
          </button>
        </div>

        <nav className="flex-1 overflow-y-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden px-2.5 py-2.5 space-y-2.5">
          {visibleSections.map((section) => (
            <div key={section.id}>
              {!collapsed && (
                <div className="px-2.5 mb-1 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                  {isMarathi ? section.titleMr : section.titleEn}
                </div>
              )}
              <div className="space-y-0.5">
                {section.items.map((item) => {
                  const Icon = item.icon;
                  const label = t(item.labelKey);
                  return (
                    <NavLink
                      key={item.path}
                      to={item.path}
                      end={item.path === '/'}
                      title={collapsed ? label : undefined}
                      className={({ isActive }) =>
                        `flex items-center ${
                          collapsed ? 'justify-center px-0 py-2' : 'gap-2.5 px-3 py-1.5'
                        } rounded-xl text-xs font-semibold transition ${
                          isActive
                            ? 'bg-indigo-600 text-white shadow-xs'
                            : 'text-slate-700 hover:bg-indigo-50/70 hover:text-indigo-700'
                        }`
                      }
                    >
                      <Icon className="w-4 h-4 shrink-0" />
                      {!collapsed && <span className="truncate">{label}</span>}
                    </NavLink>
                  );
                })}
              </div>
            </div>
          ))}
        </nav>

        <div className="p-2.5 border-t border-slate-100 shrink-0 space-y-1.5">
          <button
            type="button"
            onClick={handleOpenWebsite}
            title={collapsed ? (isMarathi ? 'वेबसाइट' : 'Website') : undefined}
            className="w-full flex items-center justify-center gap-2 px-3 py-2 rounded-xl text-xs font-bold text-indigo-700 bg-indigo-50 hover:bg-indigo-100 transition cursor-pointer"
          >
            <Globe className="w-4 h-4 shrink-0" />
            {!collapsed && <span>{isMarathi ? 'वेबसाइट पहा' : 'Public Website'}</span>}
          </button>

          <button
            type="button"
            onClick={handleLogout}
            title={collapsed ? t('logout') : undefined}
            className="w-full flex items-center justify-center gap-2 px-3 py-2 rounded-xl text-xs font-bold text-rose-600 bg-rose-50 hover:bg-rose-100 transition cursor-pointer"
          >
            <LogOut className="w-4 h-4 shrink-0" />
            {!collapsed && <span>{t('logout')}</span>}
          </button>
        </div>
      </aside>

      {/* Main Content Shell */}
      <div
        className={`flex-1 min-w-0 flex flex-col min-h-screen overflow-x-hidden transition-all duration-300 ${
          collapsed ? 'lg:pl-20' : 'lg:pl-64'
        }`}
      >
        {/* Top Header */}
        <header className="sticky top-0 z-20 h-14 sm:h-16 bg-white/90 backdrop-blur-md border-b border-slate-200/90 px-2.5 sm:px-4 flex items-center justify-between gap-1.5 sm:gap-2 min-w-0">
          <div className="flex items-center gap-1.5 sm:gap-2 min-w-0 flex-1">
            {showBackButton ? (
              <button
                type="button"
                onClick={handleBack}
                title={isMarathi ? 'मागे जा' : 'Go Back'}
                className="inline-flex items-center gap-1 px-2 sm:px-2.5 py-1.5 rounded-xl bg-indigo-50 hover:bg-indigo-100 text-indigo-700 text-xs font-extrabold transition cursor-pointer shrink-0"
              >
                <ArrowLeft className="w-4 h-4" />
                <span className="hidden sm:inline">{isMarathi ? 'मागे' : 'Back'}</span>
              </button>
            ) : (
              <div className="lg:hidden w-8 h-8 rounded-xl bg-gradient-to-br from-indigo-600 to-violet-600 text-white flex items-center justify-center shrink-0 shadow-xs">
                <Home className="w-4 h-4" />
              </div>
            )}

            <div className="min-w-0 flex-1">
              <div className="font-extrabold text-xs sm:text-sm text-slate-900 truncate">
                {profile?.full_name || t('appName')}
              </div>
              <div className="text-[10px] sm:text-[11px] font-semibold text-indigo-600 truncate">
                {activeRole}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-1 sm:gap-1.5 shrink-0">
            <FlatSwitcher />
            <button
              type="button"
              onClick={handleOpenWebsite}
              title={isMarathi ? 'वेबसाइट उघडा' : 'Open Website'}
              aria-label={isMarathi ? 'वेबसाइट उघडा' : 'Open Website'}
              className="p-1.5 sm:p-2 rounded-full text-indigo-700 bg-indigo-50 hover:bg-indigo-100 transition cursor-pointer"
            >
              <Globe className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
            </button>
            {hasPin && (
              <button
                type="button"
                onClick={lockNow}
                title={isMarathi ? 'ॲप लॉक करा' : 'Lock App'}
                className="p-1.5 sm:p-2 rounded-full text-slate-700 bg-slate-100 hover:bg-indigo-50 hover:text-indigo-700 transition cursor-pointer"
                aria-label="Lock App"
              >
                <Lock className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
              </button>
            )}
            <button
              type="button"
              onClick={toggleLang}
              className="inline-flex items-center gap-1 px-2 sm:px-2.5 py-1.5 rounded-full text-[11px] sm:text-xs font-bold bg-slate-100 hover:bg-indigo-50 text-slate-700 hover:text-indigo-700 transition cursor-pointer"
            >
              <Languages className="w-3.5 h-3.5 text-indigo-600" />
              <span>{lang === 'mr' ? 'EN' : 'मर'}</span>
            </button>
            <button
              type="button"
              onClick={handleLogout}
              className="lg:hidden p-1.5 sm:p-2 rounded-full text-rose-600 bg-rose-50 hover:bg-rose-100 transition cursor-pointer"
              aria-label={t('logout')}
            >
              <LogOut className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
            </button>
          </div>
        </header>

        {/* Page Outlet */}
        <main className="flex-1 min-w-0 w-full max-w-full overflow-x-hidden p-2.5 sm:p-4 pb-24 lg:pb-6">
          <Outlet />
        </main>
      </div>

      {/* Mobile Floating Bottom Navigation */}
      <nav className="lg:hidden fixed bottom-2.5 inset-x-3 z-20 rounded-2xl bg-white/95 backdrop-blur-md border border-slate-200 shadow-lg px-1.5 py-1.5 flex items-center justify-around">
        {visibleMobileTabs.map((tab) => {
          const Icon = tab.icon;
          return (
            <NavLink
              key={tab.path}
              to={tab.path}
              end={tab.path === '/'}
              className={({ isActive }) =>
                `flex flex-col items-center gap-0.5 px-2.5 py-1.5 rounded-xl text-[10px] font-bold transition ${
                  isActive ? 'bg-indigo-600 text-white shadow-xs' : 'text-slate-600 hover:bg-slate-100'
                }`
              }
            >
              <Icon className="w-4 h-4" />
              <span>{t(tab.labelKey)}</span>
            </NavLink>
          );
        })}

        <button
          type="button"
          onClick={() => setMoreOpen(true)}
          className="flex flex-col items-center gap-0.5 px-2.5 py-1.5 rounded-xl text-[10px] font-bold text-slate-600 hover:bg-slate-100 transition cursor-pointer"
        >
          <Menu className="w-4 h-4" />
          <span>{t('more')}</span>
        </button>
      </nav>

      {/* Mobile Icon-Grid Drawer (No Scrollbar) */}
      <AnimatePresence>
        {moreOpen && (
          <>
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setMoreOpen(false)}
              className="lg:hidden fixed inset-0 bg-slate-950/40 backdrop-blur-xs z-40"
            />
            <motion.div
              initial={{ y: '100%' }}
              animate={{ y: 0 }}
              exit={{ y: '100%' }}
              transition={{ type: 'spring', damping: 28, stiffness: 320 }}
              className="lg:hidden fixed inset-x-0 bottom-0 z-50 max-h-[82vh] rounded-t-3xl bg-slate-50 shadow-2xl border-t border-slate-200 flex flex-col"
            >
              <div className="px-5 py-3.5 border-b border-slate-200/80 bg-white rounded-t-3xl flex items-center justify-between">
                <span className="font-extrabold text-sm text-slate-900">{t('more')}</span>
                <button
                  type="button"
                  onClick={() => setMoreOpen(false)}
                  className="p-1.5 rounded-full bg-slate-100 text-slate-600 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="p-4 overflow-y-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden space-y-3.5">
                {visibleSections.map((sec) => (
                  <div key={sec.id}>
                    <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-1.5">
                      {isMarathi ? sec.titleMr : sec.titleEn}
                    </div>
                    <div className="grid grid-cols-3 gap-2">
                      {sec.items.map((item) => {
                        const Icon = item.icon;
                        return (
                          <NavLink
                            key={item.path}
                            to={item.path}
                            end={item.path === '/'}
                            onClick={() => setMoreOpen(false)}
                            className={({ isActive }) =>
                              `flex flex-col items-center justify-center text-center gap-1.5 p-2.5 rounded-2xl text-[11px] font-bold border transition ${
                                isActive
                                  ? 'bg-indigo-600 border-indigo-600 text-white shadow-xs'
                                  : 'bg-white border-slate-200/80 text-slate-800 hover:border-indigo-200'
                              }`
                            }
                          >
                            <Icon className="w-5 h-5 shrink-0" />
                            <span className="line-clamp-1">{t(item.labelKey)}</span>
                          </NavLink>
                        );
                      })}
                    </div>
                  </div>
                ))}
              </div>
            </motion.div>
          </>
        )}
      </AnimatePresence>
    </div>
  );
}
