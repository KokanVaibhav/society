// src/hooks/useNotifications.js
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { supabase } from '../config/supabaseClient';
import { useAuth } from '../context/AuthContext';
import {
  buildDeviceLabel,
  detectDeviceType,
  getNotificationPermissionStatus,
  isNotificationRelevantToUser,
  showBrowserAlert,
} from '../utils/notificationHelpers';

export function useNotifications({ onNavigate } = {}) {
  const { user, profile, flats, activeFlat, activeRole } = useAuth();

  const [notifications, setNotifications] = useState([]);
  const [readIds, setReadIds] = useState(() => new Set());
  const [loading, setLoading] = useState(false);
  const [permissionStatus, setPermissionStatus] = useState(() =>
    getNotificationPermissionStatus()
  );

  const seenIdsRef = useRef(new Set());
  const isInitialLoadRef = useRef(true);
  const onNavigateRef = useRef(onNavigate);

  useEffect(() => {
    onNavigateRef.current = onNavigate;
  }, [onNavigate]);

  // Keep permissionStatus synced if user changes it from browser/app settings
  useEffect(() => {
    const syncPermission = () => {
      setPermissionStatus(getNotificationPermissionStatus());
    };
    window.addEventListener('focus', syncPermission);
    document.addEventListener('visibilitychange', syncPermission);
    return () => {
      window.removeEventListener('focus', syncPermission);
      document.removeEventListener('visibilitychange', syncPermission);
    };
  }, []);

  const userScope = useMemo(
    () => ({
      userId: user?.id || '',
      activeRole: activeRole || '',
      activeFlat: activeFlat || '',
      profileFlat: profile?.flat_no || '',
      flats: flats || [],
    }),
    [user?.id, activeRole, activeFlat, profile?.flat_no, flats]
  );

  const userScopeRef = useRef(userScope);
  useEffect(() => {
    userScopeRef.current = userScope;
  }, [userScope]);

  const fetchAll = useCallback(async () => {
    if (!user?.id) {
      setNotifications([]);
      setReadIds(new Set());
      return;
    }

    setLoading(true);
    const [{ data: notifRows, error: notifErr }, { data: readRows, error: readErr }] =
      await Promise.all([
        supabase
          .from('notifications')
          .select('*')
          .order('created_at', { ascending: false })
          .limit(50),
        supabase
          .from('notification_reads')
          .select('notification_id')
          .eq('user_id', user.id),
      ]);

    setLoading(false);

    if (!notifErr && Array.isArray(notifRows)) {
      const relevant = notifRows.filter((row) =>
        isNotificationRelevantToUser(row, userScopeRef.current)
      );
      relevant.forEach((r) => seenIdsRef.current.add(r.id));
      setNotifications(relevant);
      isInitialLoadRef.current = false;
    }

    if (!readErr && Array.isArray(readRows)) {
      setReadIds(new Set(readRows.map((r) => r.notification_id)));
    }
  }, [user?.id]);

  useEffect(() => {
    fetchAll();
  }, [fetchAll, userScope.activeFlat, userScope.activeRole]);

  // Realtime updates for new notifications (stable per user.id)
  useEffect(() => {
    if (!user?.id) return;

    const channel = supabase
      .channel(`kv-notifications-${user.id}`)
      .on(
        'postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'notifications' },
        (payload) => {
          const incoming = payload?.new;
          if (!incoming || seenIdsRef.current.has(incoming.id)) return;
          if (!isNotificationRelevantToUser(incoming, userScopeRef.current)) return;

          seenIdsRef.current.add(incoming.id);
          setNotifications((prev) => [incoming, ...prev].slice(0, 50));

          if (!isInitialLoadRef.current && document.visibilityState !== 'visible') {
            showBrowserAlert({
              title: incoming.title,
              body: incoming.body,
              tag: incoming.id,
              onClick: () => {
                if (typeof onNavigateRef.current === 'function' && incoming.route_to) {
                  onNavigateRef.current(incoming.route_to);
                }
              },
            });
          }
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [user?.id]);

  const markAsRead = useCallback(
    async (notificationId) => {
      if (!user?.id || !notificationId) return;
      setReadIds((prev) => {
        const next = new Set(prev);
        next.add(notificationId);
        return next;
      });

      await supabase.from('notification_reads').upsert(
        {
          notification_id: notificationId,
          user_id: user.id,
          read_at: new Date().toISOString(),
        },
        { onConflict: 'notification_id,user_id' }
      );
    },
    [user?.id]
  );

  const markAllAsRead = useCallback(async () => {
    if (!user?.id || notifications.length === 0) return;
    const unread = notifications.filter((n) => !readIds.has(n.id));
    if (unread.length === 0) return;

    setReadIds((prev) => {
      const next = new Set(prev);
      unread.forEach((n) => next.add(n.id));
      return next;
    });

    const rows = unread.map((n) => ({
      notification_id: n.id,
      user_id: user.id,
      read_at: new Date().toISOString(),
    }));

    await supabase
      .from('notification_reads')
      .upsert(rows, { onConflict: 'notification_id,user_id' });
  }, [user?.id, notifications, readIds]);

  const requestPermission = useCallback(async () => {
    const status = getNotificationPermissionStatus();
    if (status === 'unsupported') {
      setPermissionStatus('unsupported');
      return 'unsupported';
    }
    if (status === 'granted' || status === 'denied') {
      setPermissionStatus(status);
      return status;
    }
    const result = await Notification.requestPermission();
    setPermissionStatus(result);
    return result;
  }, []);

  /**
   * Registers or refreshes the FCM token for the current device (mobile or desktop)
   * without overwriting other active devices of the same user.
   */
  const registerDeviceToken = useCallback(
    async (fcmToken) => {
      if (!user?.id || !fcmToken) return;
      const cleanToken = String(fcmToken).trim();
      if (!cleanToken) return;

      const { error } = await supabase.from('user_device_tokens').upsert(
        {
          user_id: user.id,
          flat_no: activeFlat || profile?.flat_no || null,
          fcm_token: cleanToken,
          device_type: detectDeviceType(),
          device_label: buildDeviceLabel(),
          is_active: true,
          last_seen_at: new Date().toISOString(),
        },
        { onConflict: 'fcm_token' }
      );

      if (error) {
        console.warn('registerDeviceToken failed:', error.message);
      }
    },
    [user?.id, activeFlat, profile?.flat_no]
  );

  const deactivateDeviceToken = useCallback(
    async (fcmToken) => {
      if (!user?.id || !fcmToken) return;
      const { error } = await supabase
        .from('user_device_tokens')
        .update({ is_active: false, last_seen_at: new Date().toISOString() })
        .eq('user_id', user.id)
        .eq('fcm_token', String(fcmToken).trim());

      if (error) {
        console.warn('deactivateDeviceToken failed:', error.message);
      }
    },
    [user?.id]
  );

  const unreadCount = useMemo(
    () => notifications.filter((n) => !readIds.has(n.id)).length,
    [notifications, readIds]
  );

  return {
    notifications,
    readIds,
    unreadCount,
    loading,
    permissionStatus,
    refreshNotifications: fetchAll,
    markAsRead,
    markAllAsRead,
    requestPermission,
    registerDeviceToken,
    deactivateDeviceToken,
  };
}
