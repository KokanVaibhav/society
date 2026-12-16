// src/hooks/useSocietyDirectory.js
import { useEffect, useState } from 'react';
import { supabase } from '../config/supabaseClient';
import { getActiveTenantVehicles } from '../utils/rentHelpers';

export function useSocietyDirectory({ isMarathi = true } = {}) {
  const [directoryRecords, setDirectoryRecords] = useState([]);
  const [loadingDirectory, setLoadingDirectory] = useState(false);

  useEffect(() => {
    let active = true;

    (async () => {
      setLoadingDirectory(true);
      const [
        { data: profData },
        { data: flatData },
        { data: famData },
        { data: tenData },
        { data: leaseData },
      ] = await Promise.all([
        supabase.from('user_profiles').select('*').neq('status', 'deleted'),
        supabase.from('user_flats').select('*'),
        supabase.from('family_members').select('*').neq('status', 'deleted'),
        supabase.from('room_tenants').select('*').neq('status', 'deleted'),
        supabase.from('room_leases').select('*').eq('status', 'Active'),
      ]);

      if (!active) return;
      setLoadingDirectory(false);

      const primaryFlatByUser = {};
      (flatData || []).forEach((f) => {
        if (!primaryFlatByUser[f.user_id] || f.is_primary) {
          primaryFlatByUser[f.user_id] = f.flat_no;
        }
      });

      const merged = [];

      // 1. Owners / Profiles
      (profData || []).forEach((p) => {
        const flatNo = primaryFlatByUser[p.id] || '';
        merged.push({
          key: `prof-${p.id}`,
          name: p.full_name || '',
          flatNo,
          relation: isMarathi ? 'सभासद' : 'Member',
          bloodGroup: (p.blood_group || '').toUpperCase(),
          mobile: p.mobile || '',
          twoWheeler: (p.two_wheeler || '').toUpperCase(),
          fourWheeler: (p.four_wheeler || '').toUpperCase(),
        });
      });

      // 2. Family Members
      (famData || []).forEach((m) => {
        const flatNo = m.flat_no || primaryFlatByUser[m.user_id] || '';
        merged.push({
          key: `fam-${m.id}`,
          name: m.name || '',
          flatNo,
          relation: isMarathi ? 'कुटुंब सदस्य' : 'Family',
          bloodGroup: (m.blood_group || '').toUpperCase(),
          mobile: m.mobile || '',
          twoWheeler: (m.two_wheeler || '').toUpperCase(),
          fourWheeler: (m.four_wheeler || '').toUpperCase(),
        });
      });

      // 3. Tenants from room_tenants
      (tenData || []).forEach((tn) => {
        merged.push({
          key: `ten-${tn.id}`,
          name: tn.tenant_name || tn.full_name || tn.name || '',
          flatNo: tn.flat_no || '',
          relation: isMarathi ? 'भाडेकरू' : 'Tenant',
          bloodGroup: (tn.blood_group || '').toUpperCase(),
          mobile: tn.mobile || '',
          twoWheeler: (tn.two_wheeler || '').toUpperCase(),
          fourWheeler: (tn.four_wheeler || '').toUpperCase(),
        });
      });

      // 4. Active Lease Tenants & Vehicles from room_leases (only while Active & not expired)
      (leaseData || []).forEach((ls) => {
        const activeVeh = getActiveTenantVehicles(ls);
        if (!activeVeh.isActiveTenant) return;
        if (!activeVeh.twoWheeler && !activeVeh.fourWheeler) return;

        merged.push({
          key: `lease-${ls.id}`,
          name: ls.rent_person_name || (isMarathi ? 'भाडेकरू' : 'Tenant'),
          flatNo: ls.flat_no || '',
          relation: isMarathi ? 'भाडेकरू (Active)' : 'Active Tenant',
          bloodGroup: '',
          mobile: ls.rent_person_mobile || '',
          twoWheeler: activeVeh.twoWheeler,
          fourWheeler: activeVeh.fourWheeler,
        });
      });

      setDirectoryRecords(merged);
    })();

    return () => {
      active = false;
    };
  }, [isMarathi]);

  return { directoryRecords, loadingDirectory };
}
