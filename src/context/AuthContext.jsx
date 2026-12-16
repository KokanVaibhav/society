// src/context/AuthContext.jsx
import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { supabase } from '../config/supabaseClient';

const FLAT_STORAGE_KEY = 'kv_active_flat';
const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [session, setSession] = useState(null);
  const [profile, setProfile] = useState(null);
  const [flats, setFlats] = useState([]);
  const [activeFlat, setActiveFlatState] = useState('');
  const [loading, setLoading] = useState(true);

  const loadUserHydration = useCallback(async (authSession) => {
    setLoading(true);

    if (!authSession?.user) {
      setSession(null);
      setProfile(null);
      setFlats([]);
      setActiveFlatState('');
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
      await supabase.auth.signOut();
      setSession(null);
      setProfile(null);
      setFlats([]);
      setActiveFlatState('');
      setLoading(false);
      return;
    }

    const { data: flatRows } = await supabase
      .from('user_flats')
      .select('flat_no, flat_role, occupancy, is_primary')
      .eq('user_id', prof.id);

    const list = flatRows || [];
    const savedFlat = localStorage.getItem(FLAT_STORAGE_KEY);
    const primaryFlat = list.find((f) => f.is_primary)?.flat_no || list[0]?.flat_no || '';
    const chosenFlat = list.some((f) => f.flat_no === savedFlat) ? savedFlat : primaryFlat;

    setProfile(prof);
    setFlats(list);
    setActiveFlatState(chosenFlat);
    if (chosenFlat) localStorage.setItem(FLAT_STORAGE_KEY, chosenFlat);
    setLoading(false);
  }, []);

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => loadUserHydration(data?.session || null));

    const { data: listener } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      loadUserHydration(nextSession);
    });

    return () => listener?.subscription?.unsubscribe();
  }, [loadUserHydration]);

  const setActiveFlat = useCallback((flatNo) => {
    setActiveFlatState(flatNo);
    if (flatNo) localStorage.setItem(FLAT_STORAGE_KEY, flatNo);
  }, []);

  const logout = useCallback(async () => {
    localStorage.removeItem(FLAT_STORAGE_KEY);
    await supabase.auth.signOut();
  }, []);

  const activeRole = useMemo(() => {
    const matched = flats.find((f) => f.flat_no === activeFlat);
    return matched?.flat_role || profile?.global_role || 'Users';
  }, [flats, activeFlat, profile]);

  const refreshUser = useCallback(
    async (explicitSession) => {
      if (explicitSession !== undefined) {
        return loadUserHydration(explicitSession);
      }
      const { data } = await supabase.auth.getSession();
      return loadUserHydration(data?.session || session || null);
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
      activeRole,
      loading,
      setActiveFlat,
      logout,
      refreshUser,
    }),
    [session, profile, flats, activeFlat, activeRole, loading, setActiveFlat, logout, refreshUser]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within an AuthProvider');
  return ctx;
}
