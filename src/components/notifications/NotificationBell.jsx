// src/components/notifications/NotificationBell.jsx
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Bell, BellRing, CheckCheck, X } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useLanguage } from '../../context/LanguageContext';
import { useNotifications } from '../../hooks/useNotifications';
import {
  hasFirebaseMessagingConfig,
  listenForegroundMessages,
  requestFcmDeviceToken,
} from '../../config/firebaseMessaging';
import { showBrowserAlert } from '../../utils/notificationHelpers';
import { toMarathiDigits } from '../../utils/formatters';

export default function NotificationBell({ onNavigate, onLatestChange }) {
  const { user } = useAuth();
  const { isMarathi } = useLanguage();

  const [open, setOpen] = useState(false);
  const [filterMode, setFilterMode] = useState('ALL'); // 'ALL' | 'UNREAD'
  const [enablingPush, setEnablingPush] = useState(false);

  const onNavigateRef = useRef(onNavigate);
  const refreshRef = useRef(null);
  const lastRegisteredTokenRef = useRef('');

  useEffect(() => {
    onNavigateRef.current = onNavigate;
  }, [onNavigate]);

  const {
    notifications,
    readIds,
    unreadCount,
    loading,
    permissionStatus,
    refreshNotifications,
    markAsRead,
    markAllAsRead,
    requestPermission,
    registerDeviceToken,
  } = useNotifications({ onNavigate });

  useEffect(() => {
    refreshRef.current = refreshNotifications;
  }, [refreshNotifications]);

  useEffect(() => {
    if (typeof onLatestChange === 'function') {
      onLatestChange(notifications[0] || null);
    }
  }, [notifications, onLatestChange]);

  // Foreground FCM message listener (when app is open)
  useEffect(() => {
    let unsubscribe = () => {};
    let active = true;

    listenForegroundMessages((payload) => {
      if (!active) return;
      const title =
        payload?.notification?.title ||
        payload?.data?.title ||
        'Kokan Vaibhav Society';
      const body = payload?.notification?.body || payload?.data?.body || '';
      const routeTo = payload?.data?.route_to || payload?.data?.routeTo || '/';

      refreshRef.current?.();
      showBrowserAlert({
        title,
        body,
        tag: payload?.data?.notification_id || 'fcm-fg',
        onClick: () => {
          if (typeof onNavigateRef.current === 'function') {
            onNavigateRef.current(routeTo);
          }
        },
      });
    }).then((unsub) => {
      if (!active) {
        if (typeof unsub === 'function') unsub();
        return;
      }
      if (typeof unsub === 'function') unsubscribe = unsub;
    });

    return () => {
      active = false;
      unsubscribe();
    };
  }, []);

  // If permission is already granted, silently refresh/register FCM token for this device
  useEffect(() => {
    if (!user?.id || permissionStatus !== 'granted') return;
    if (!hasFirebaseMessagingConfig()) return;

    let cancelled = false;
    requestFcmDeviceToken()
      .then((token) => {
        if (cancelled || !token) return;
        const key = `${user.id}:${token}`;
        if (lastRegisteredTokenRef.current === key) return;
        lastRegisteredTokenRef.current = key;
        registerDeviceToken(token);
      })
      .catch(() => {});

    return () => {
      cancelled = true;
    };
  }, [user?.id, permissionStatus, registerDeviceToken]);

  const visibleNotifications = useMemo(() => {
    const list =
      filterMode === 'UNREAD'
        ? notifications.filter((item) => !readIds.has(item.id))
        : notifications;
    return list.slice(0, 20);
  }, [notifications, readIds, filterMode]);

  const handleEnablePushNotifications = async () => {
    setEnablingPush(true);
    try {
      const status = await requestPermission();
      if (status === 'granted' && hasFirebaseMessagingConfig()) {
        const token = await requestFcmDeviceToken();
        if (token) {
          lastRegisteredTokenRef.current = `${user?.id || ''}:${token}`;
          await registerDeviceToken(token);
        }
      }
    } finally {
      setEnablingPush(false);
    }
  };

  const handleNotificationClick = async (item) => {
    if (!item) return;
    await markAsRead(item.id);
    setOpen(false);
    if (typeof onNavigateRef.current === 'function' && item.route_to) {
      onNavigateRef.current(item.route_to);
    }
  };

  return (
    <div className="relative">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        className="relative p-2.5 rounded-xl bg-slate-100 hover:bg-indigo-50 text-slate-700 hover:text-indigo-700 transition cursor-pointer shrink-0"
        aria-label="Notifications"
      >
        <Bell className="w-5 h-5" />
        {unreadCount > 0 && (
          <span className="absolute -top-1 -right-1 min-w-5 h-5 px-1 rounded-full bg-rose-600 text-white text-[10px] font-black flex items-center justify-center ring-2 ring-white tabular-nums">
            {isMarathi ? toMarathiDigits(unreadCount) : unreadCount}
          </span>
        )}
      </button>

      {open && (
        <div className="absolute right-0 top-12 z-30 w-80 sm:w-96 max-w-[calc(100vw-1rem)] rounded-2xl bg-white border border-slate-200 shadow-xl p-3 space-y-2 text-xs">
          <div className="flex items-center justify-between border-b border-slate-100 pb-2 gap-2">
            <span className="text-xs font-extrabold text-slate-800">
              {isMarathi ? 'सूचना व अलर्ट' : 'Notifications'}
            </span>
            <div className="flex items-center gap-2">
              {unreadCount > 0 && (
                <button
                  type="button"
                  onClick={markAllAsRead}
                  className="inline-flex items-center gap-1 text-[11px] font-bold text-indigo-600 hover:underline cursor-pointer"
                >
                  <CheckCheck className="w-3.5 h-3.5" />
                  <span>{isMarathi ? 'सर्व वाचले' : 'Mark all'}</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => setOpen(false)}
                className="text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* All / Unread Toggle */}
          <div className="flex items-center gap-1 bg-slate-100 p-1 rounded-xl">
            <button
              type="button"
              onClick={() => setFilterMode('ALL')}
              className={`flex-1 py-1 rounded-lg text-[11px] font-extrabold cursor-pointer transition ${
                filterMode === 'ALL'
                  ? 'bg-white text-indigo-700 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {isMarathi ? 'सर्व' : 'All'} ({isMarathi ? toMarathiDigits(notifications.length) : notifications.length})
            </button>
            <button
              type="button"
              onClick={() => setFilterMode('UNREAD')}
              className={`flex-1 py-1 rounded-lg text-[11px] font-extrabold cursor-pointer transition ${
                filterMode === 'UNREAD'
                  ? 'bg-white text-indigo-700 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {isMarathi ? 'न वाचलेले' : 'Unread'} ({isMarathi ? toMarathiDigits(unreadCount) : unreadCount})
            </button>
          </div>

          {permissionStatus === 'default' && (
            <button
              type="button"
              disabled={enablingPush}
              onClick={handleEnablePushNotifications}
              className="w-full flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-indigo-50 hover:bg-indigo-100 text-indigo-800 font-bold cursor-pointer"
            >
              <span className="flex items-center gap-1.5">
                <BellRing className="w-4 h-4 shrink-0" />
                <span>
                  {enablingPush
                    ? isMarathi
                      ? 'सुरू करत आहे...'
                      : 'Enabling...'
                    : isMarathi
                    ? 'ॲप बंद असताना Push अलर्ट सुरू करा'
                    : 'Enable Push Alerts'}
                </span>
              </span>
              <span className="text-[10px] underline">
                {isMarathi ? 'सुरू करा' : 'Enable'}
              </span>
            </button>
          )}

          {permissionStatus === 'denied' && (
            <div className="px-3 py-2 rounded-xl bg-amber-50 border border-amber-200 text-amber-900 text-[11px] leading-snug">
              {isMarathi
                ? 'सूचना ब्लॉक आहेत. Browser/App Settings मध्ये जाऊन Notifications Allow करा.'
                : 'Notifications are blocked. Enable them in Browser/App Settings.'}
            </div>
          )}

          <div className="space-y-1.5 max-h-64 overflow-y-auto">
            {loading ? (
              <div className="py-4 text-center text-slate-500">
                {isMarathi ? 'सूचना लोड होत आहेत...' : 'Loading notifications...'}
              </div>
            ) : visibleNotifications.length === 0 ? (
              <div className="py-4 text-center text-slate-500">
                {filterMode === 'UNREAD'
                  ? isMarathi
                    ? 'सर्व सूचना वाचून झाल्या आहेत.'
                    : 'No unread notifications.'
                  : isMarathi
                  ? 'सध्या कोणतीही नवीन सूचना नाही.'
                  : 'No notifications right now.'}
              </div>
            ) : (
              visibleNotifications.map((item) => {
                const isUnread = !readIds.has(item.id);
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => handleNotificationClick(item)}
                    className={`w-full text-left p-2.5 rounded-xl border transition cursor-pointer ${
                      isUnread
                        ? 'bg-indigo-50/70 border-indigo-200/80'
                        : 'bg-slate-50 border-slate-100 hover:bg-slate-100/70'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <span className="font-extrabold text-slate-900 leading-snug">
                        {item.title}
                      </span>
                      {isUnread && (
                        <span className="w-2 h-2 rounded-full bg-rose-600 shrink-0 mt-1" />
                      )}
                    </div>
                    {item.body && (
                      <p className="text-[11px] text-slate-600 mt-0.5 leading-snug">
                        {item.body}
                      </p>
                    )}
                  </button>
                );
              })
            )}
          </div>
        </div>
      )}
    </div>
  );
}
