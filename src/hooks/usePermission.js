// src/hooks/usePermission.js
import { useMemo } from 'react';
import { MODULE_CONFIG } from '../config/modulePermissions';
import { useAuth } from '../context/AuthContext';
import { isSuperadminRole } from '../utils/accessControlHelpers';

export function usePermission(userRole, dynamicOverrides = {}) {
  const auth = useAuth();
  const effectiveRole = userRole ?? auth?.activeRole ?? auth?.profile?.global_role ?? 'Users';
  const rolePermissionsMap = auth?.rolePermissionsMap || {};

  return useMemo(() => {
    const normalizedRole = String(effectiveRole || 'Users').trim();
    const roleKey = normalizedRole.toLowerCase();
    const isSuperAdmin =
      isSuperadminRole(normalizedRole) || isSuperadminRole(auth?.profile?.global_role);

    const dbRolePerms = rolePermissionsMap?.[roleKey] || {};

    const check = (moduleKey, action = 'view') => {
      if (isSuperAdmin) return true;

      // Explicit component-level override takes top priority if provided
      const override = dynamicOverrides?.[moduleKey];
      if (override && typeof override[action] === 'boolean') {
        return override[action];
      }

      // Database-backed role_permissions takes priority over hardcoded MODULE_CONFIG
      const dbModPerm = dbRolePerms?.[moduleKey];
      if (dbModPerm && typeof dbModPerm[action] === 'boolean') {
        return dbModPerm[action];
      }

      // Fallback to static config only when DB row is absent
      const rule = MODULE_CONFIG[moduleKey];
      if (!rule || !Array.isArray(rule[action])) return false;
      return rule[action].includes(normalizedRole);
    };

    return {
      role: normalizedRole,
      isAdmin:
        isSuperAdmin ||
        roleKey === 'admin' ||
        roleKey === 'superadmin',
      isSuperAdmin,
      canView: (mod) => check(mod, 'view'),
      canEdit: (mod) => check(mod, 'edit'),
      canApprove: (mod) => check(mod, 'approve'),
    };
  }, [effectiveRole, auth?.profile?.global_role, rolePermissionsMap, dynamicOverrides]);
}
