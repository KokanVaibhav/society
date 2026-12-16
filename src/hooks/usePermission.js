//src\hooks\usePermission.js
import { useMemo } from 'react';
import { MODULE_CONFIG } from '../config/modulePermissions';

export function usePermission(userRole = 'Users', dynamicOverrides = {}) {
  return useMemo(() => {
    const normalizedRole = String(userRole || 'Users').trim();

    const check = (moduleKey, action = 'view') => {
      // Dynamic DB/Settings override (e.g. App_Settings toggle) takes priority if present
      const override = dynamicOverrides?.[moduleKey];
      if (override && typeof override[action] === 'boolean') {
        return override[action];
      }
      const rule = MODULE_CONFIG[moduleKey];
      if (!rule || !rule[action]) return false;
      return rule[action].includes(normalizedRole);
    };

    return {
      role: normalizedRole,
      isAdmin: normalizedRole === 'Admin' || normalizedRole === 'Superadmin',
      isSuperAdmin: normalizedRole === 'Superadmin',
      canView: (mod) => check(mod, 'view'),
      canEdit: (mod) => check(mod, 'edit'),
      canApprove: (mod) => check(mod, 'approve'),
    };
  }, [userRole, dynamicOverrides]);
}
