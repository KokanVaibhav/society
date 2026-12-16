// src/utils/accessControlHelpers.js
import { ROLES, MODULE_CONFIG } from '../config/modulePermissions';

export function normalizeRoleName(role) {
  return String(role || '').trim();
}

export function isSuperadminRole(role) {
  return normalizeRoleName(role).toLowerCase() === String(ROLES.SUPERADMIN).toLowerCase();
}

/**
 * Builds the default permission matrix from MODULE_CONFIG for any given role list.
 * Superadmin always gets full view/edit/approve access.
 */
export function buildPermissionMatrix(roles = [], existingMatrix = {}) {
  const matrix = {};

  roles.forEach((role) => {
    const isSup = isSuperadminRole(role);
    matrix[role] = {};

    Object.entries(MODULE_CONFIG).forEach(([modKey, cfg]) => {
      const prev = existingMatrix?.[role]?.[modKey];
      if (prev) {
        matrix[role][modKey] = {
          can_view: isSup ? true : Boolean(prev.can_view),
          can_edit: isSup ? true : Boolean(prev.can_edit),
          can_approve: isSup ? true : Boolean(prev.can_approve),
        };
      } else {
        matrix[role][modKey] = {
          can_view: isSup ? true : Array.isArray(cfg.view) ? cfg.view.includes(role) : false,
          can_edit: isSup ? true : Array.isArray(cfg.edit) ? cfg.edit.includes(role) : false,
          can_approve: isSup ? true : Array.isArray(cfg.approve) ? cfg.approve.includes(role) : false,
        };
      }
    });
  });

  return matrix;
}

/**
 * Safely compares YYYY-MM-DD date strings against today's local date.
 */
function getTodayDateOnly() {
  const now = new Date();
  const yyyy = now.getFullYear();
  const mm = String(now.getMonth() + 1).padStart(2, '0');
  const dd = String(now.getDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
}

/**
 * Evaluates whether a module (such as 'cashbook') is currently time/year locked
 * for the active user.
 *
 * Superadmin and users with `can_edit` bypass date/year locks.
 */
export function evaluateModuleTimeLock(lockRule, { isSuperadmin = false, canEdit = false } = {}) {
  if (!lockRule || !lockRule.is_enabled) {
    return {
      isLocked: false,
      allowedYear: lockRule?.allowed_year || null,
      reasonMr: '',
      reasonEn: '',
    };
  }

  if (isSuperadmin || canEdit) {
    return {
      isLocked: false,
      allowedYear: lockRule.allowed_year || null,
      reasonMr: '',
      reasonEn: '',
    };
  }

  const today = getTodayDateOnly();
  const fromDate = lockRule.from_date ? String(lockRule.from_date).slice(0, 10) : '';
  const toDate = lockRule.to_date ? String(lockRule.to_date).slice(0, 10) : '';

  if (fromDate && today < fromDate) {
    return {
      isLocked: true,
      allowedYear: lockRule.allowed_year || null,
      reasonMr:
        lockRule.locked_message_mr ||
        `हे पान ${fromDate} पासून सुरू होईल.`,
      reasonEn:
        lockRule.locked_message_en ||
        `This module opens on ${fromDate}.`,
    };
  }

  if (toDate && today > toDate) {
    return {
      isLocked: true,
      allowedYear: lockRule.allowed_year || null,
      reasonMr:
        lockRule.locked_message_mr ||
        `पाहण्याचा कालावधी (${toDate} पर्यंत) संपला आहे.`,
      reasonEn:
        lockRule.locked_message_en ||
        `Access window ended on ${toDate}.`,
    };
  }

  return {
    isLocked: false,
    allowedYear: lockRule.allowed_year || null,
    reasonMr: '',
    reasonEn: '',
  };
}
