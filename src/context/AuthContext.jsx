// src/context/AuthContext.jsx
import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { supabase } from '../config/supabaseClient';

const FLAT_STORAGE_KEY = 'kv_active_flat';
const AuthContext = createContext(null);

function buildPermissionsMap(rows = []) {
  const map = {};
  (Array.isArray(rows) ? rows : []).forEach((row) => {
    const roleKey = String(row?.role_name || '').trim().toLowerCase();
    const modKey = String(row?.module_key || '').trim();
    if (!roleKey || !modKey) return;

    if (!map[roleKey]) map[roleKey] = {};
    map[roleKey][modKey] = {
      view: Boolean(row.can_view),
      edit: Boolean(row.can_edit),
      approve: Boolean(row.can_approve),
    };
  });
  return map;
}

export function AuthProvider({ children }) {
  const [session, setSession] = useState(null);
  const [profile, setProfile] = useState(null);
  const [flats, setFlats] = useState([]);
  const [activeFlat, setActiveFlatState] = useState('');
  const [viewAllFlats, setViewAllFlatsState] = useState(false);
  const [rolePermissionsMap, setRolePermissionsMap] = useState({});
  const [loading, setLoading] = useState(true);

  const currentUserIdRef = useRef(null);
  const hasHydratedRef = useRef(false);

  const refreshPermissions = useCallback(async () => {
    const { data, error } = await supabase.from('role_permissions').select('*');
    if (error) {
      return;
    }
    setRolePermissionsMap(buildPermissionsMap(data));
  }, []);

  const loadUserHydration = useCallback(async (authSession, { silent = false } = {}) => {
    const nextUserId = authSession?.user?.id || null;
    const isSameUserAfterHydration =
      Boolean(nextUserId) &&
      currentUserIdRef.current === nextUserId &&
      hasHydratedRef.current;

    if (!silent && !isSameUserAfterHydration) {
      setLoading(true);
    }

    if (!authSession?.user) {
      currentUserIdRef.current = null;
      hasHydratedRef.current = false;
      setSession(null);
      setProfile(null);
      setFlats([]);
      setActiveFlatState('');
      setViewAllFlatsState(false);
      setRolePermissionsMap({});
      setLoading(false);
      return;
    }

    setSession(authSession);

    const { data: prof } = await supabase
      .from('user_profiles')
      .select('id, email, full_name, mobile, global_role, status')
      .eq('id', authSession.user.id)
      .single();

    if (!prof || String(prof.status).toLowerCase() !== 'active') {
      currentUserIdRef.current = null;
      hasHydratedRef.current = false;
      await supabase.auth.signOut();
      setSession(null);
      setProfile(null);
      setFlats([]);
      setActiveFlatState('');
      setViewAllFlatsState(false);
      setRolePermissionsMap({});
      setLoading(false);
      return;
    }

    const [{ data: flatRows }, { data: permRows }] = await Promise.all([
      supabase
        .from('user_flats')
        .select('flat_no, flat_role, occupancy, is_primary')
        .eq('user_id', prof.id),
      supabase.from('role_permissions').select('*'),
    ]);

    const list = flatRows || [];
    const savedFlat = localStorage.getItem(FLAT_STORAGE_KEY);
    const primaryFlat = list.find((f) => f.is_primary)?.flat_no || list[0]?.flat_no || '';
    const chosenFlat = list.some((f) => f.flat_no === savedFlat) ? savedFlat : primaryFlat;

    currentUserIdRef.current = prof.id;
    hasHydratedRef.current = true;

    setProfile(prof);
    setFlats(list);
    setActiveFlatState((prev) => (isSameUserAfterHydration && prev ? prev : chosenFlat));
    setRolePermissionsMap(buildPermissionsMap(permRows));
    if (chosenFlat) localStorage.setItem(FLAT_STORAGE_KEY, chosenFlat);
    setLoading(false);
  }, []);

  useEffect(() => {
    supabase.auth
      .getSession()
      .then(({ data }) => loadUserHydration(data?.session || null, { silent: false }));

    const { data: listener } = supabase.auth.onAuthStateChange((event, nextSession) => {
      if (event === 'INITIAL_SESSION') return;

      if (event === 'SIGNED_OUT') {
        loadUserHydration(null, { silent: false });
        return;
      }

      const isBackgroundRefresh =
        event === 'TOKEN_REFRESHED' || event === 'USER_UPDATED';

      loadUserHydration(nextSession, { silent: isBackgroundRefresh });
    });

    return () => listener?.subscription?.unsubscribe();
  }, [loadUserHydration]);

  const setActiveFlat = useCallback((flatNo) => {
    const clean = String(flatNo || '').trim();
    if (!clean) return;
    setActiveFlatState(clean);
    setViewAllFlatsState(false);
    localStorage.setItem(FLAT_STORAGE_KEY, clean);
  }, []);

  const setViewAllFlats = useCallback(
    (enabled) => {
      if (!enabled) {
        setViewAllFlatsState(false);
        return;
      }
      if (Array.isArray(flats) && flats.length > 1) {
        setViewAllFlatsState(true);
      }
    },
    [flats]
  );

  const effectiveViewAllFlats = useMemo(
    () => Boolean(viewAllFlats && Array.isArray(flats) && flats.length > 1),
    [viewAllFlats, flats]
  );

  const logout = useCallback(async () => {
    localStorage.removeItem(FLAT_STORAGE_KEY);
    setViewAllFlatsState(false);
    setRolePermissionsMap({});
    await supabase.auth.signOut();
  }, []);

  const activeRole = useMemo(() => {
    const matched = flats.find((f) => f.flat_no === activeFlat);
    return matched?.flat_role || profile?.global_role || 'Users';
  }, [flats, activeFlat, profile]);

  const refreshUser = useCallback(
    async (explicitSession) => {
      if (explicitSession !== undefined) {
        return loadUserHydration(explicitSession, { silent: true });
      }
      const { data } = await supabase.auth.getSession();
      return loadUserHydration(data?.session || session || null, { silent: true });
    },
    [loadUserHydration, session]
  );

  const value = useMemo(
    () => ({
      session,
      user: session?.user || null,
      profile,
      flats,
      activeFlat,
      viewAllFlats: effectiveViewAllFlats,
      activeRole,
      rolePermissionsMap,
      loading,
      setActiveFlat,
      setViewAllFlats,
      logout,
      refreshUser,
      refreshPermissions,
    }),
    [
      session,
      profile,
      flats,
      activeFlat,
      effectiveViewAllFlats,
      activeRole,
      rolePermissionsMap,
      loading,
      setActiveFlat,
      setViewAllFlats,
      logout,
      refreshUser,
      refreshPermissions,
    ]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within an AuthProvider');
  return ctx;
}
