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
  const [authError, setAuthError] = useState('');
  const [loading, setLoading] = useState(true);

  const currentUserIdRef = useRef(null);
  const hasHydratedRef = useRef(false);
  const hydrationSeqRef = useRef(0);

  const refreshPermissions = useCallback(async () => {
    const { data, error } = await supabase.from('role_permissions').select('*');
    if (error) {
      return;
    }
    setRolePermissionsMap(buildPermissionsMap(data));
  }, []);

  const clearAuthState = useCallback(() => {
    currentUserIdRef.current = null;
    hasHydratedRef.current = false;
    setSession(null);
    setProfile(null);
    setFlats([]);
    setActiveFlatState('');
    setViewAllFlatsState(false);
    setRolePermissionsMap({});
  }, []);

  const loadUserHydration = useCallback(
    async (authSession, { silent = false } = {}) => {
      const seq = ++hydrationSeqRef.current;
      const nextUserId = authSession?.user?.id || null;
      const isSameUserAfterHydration =
        Boolean(nextUserId) &&
        currentUserIdRef.current === nextUserId &&
        hasHydratedRef.current;

      if (!silent && !isSameUserAfterHydration) {
        setLoading(true);
      }

      if (!authSession?.user) {
        if (seq !== hydrationSeqRef.current) return;
        clearAuthState();
        setLoading(false);
        return;
      }

      setAuthError('');
      setSession(authSession);

      // 1) Match profile by auth UID first
      let { data: prof } = await supabase
        .from('user_profiles')
        .select('id, email, full_name, mobile, global_role, status')
        .eq('id', authSession.user.id)
        .maybeSingle();

      // 2) Fallback: match by verified email (e.g., pre-created member signing in with Google)
      const userEmail = String(authSession.user.email || '').trim().toLowerCase();
      if (!prof && userEmail) {
        const { data: emailProf } = await supabase
          .from('user_profiles')
          .select('id, email, full_name, mobile, global_role, status')
          .ilike('email', userEmail)
          .maybeSingle();
        prof = emailProf || null;
      }

      if (seq !== hydrationSeqRef.current) return;

      if (!prof || String(prof.status || '').toLowerCase() !== 'active') {
        clearAuthState();
        setAuthError(
          'तुमचा ईमेल सोसायटी नोंदणीत आढळला नाही किंवा खाते सक्रिय नाही. कृपया प्रशासनाशी संपर्क साधा.'
        );
        await supabase.auth.signOut();
        setLoading(false);
        return;
      }

      // 3) Verify flat assignment (only registered members with a flat can enter)
      const [{ data: flatRows }, { data: permRows }] = await Promise.all([
        supabase
          .from('user_flats')
          .select('flat_no, flat_role, occupancy, is_primary')
          .eq('user_id', prof.id),
        supabase.from('role_permissions').select('*'),
      ]);

      if (seq !== hydrationSeqRef.current) return;

      const list = Array.isArray(flatRows) ? flatRows : [];
      if (list.length === 0) {
        clearAuthState();
        setAuthError(
          'तुमच्या खात्याला कोणताही फ्लॅट/रूम जोडलेला नाही. लॉगिनसाठी कमिटी/ॲडमिनशी संपर्क साधा.'
        );
        await supabase.auth.signOut();
        setLoading(false);
        return;
      }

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
    },
    [clearAuthState]
  );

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
    setAuthError('');
    clearAuthState();
    await supabase.auth.signOut();
  }, [clearAuthState]);

  const clearAuthError = useCallback(() => {
    setAuthError('');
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
      authError,
      loading,
      setActiveFlat,
      setViewAllFlats,
      logout,
      clearAuthError,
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
      authError,
      loading,
      setActiveFlat,
      setViewAllFlats,
      logout,
      clearAuthError,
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
