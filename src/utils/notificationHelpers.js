// src/utils/notificationHelpers.js

function buildFlatCandidates(rawFlat) {
  const clean = String(rawFlat || '').trim();
  if (!clean) return [];
  const num = Number(clean);
  if (Number.isNaN(num) || num <= 0) return [clean.toLowerCase()];
  const asNum = String(num);
  return Array.from(
    new Set([clean, asNum, asNum.padStart(3, '0')]).values()
  ).map((v) => v.toLowerCase());
}

function isIosOrIpadOs() {
  if (typeof navigator === 'undefined') return false;
  const ua = navigator.userAgent || '';
  const classicIos = /iPad|iPhone|iPod/.test(ua);
  const ipadOsDesktopMode =
    navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1;
  return classicIos || ipadOsDesktopMode;
}

/**
 * Detects whether the current device is mobile or desktop.
 */
export function detectDeviceType() {
  if (typeof navigator === 'undefined') return 'desktop';

  if (typeof navigator.userAgentData?.mobile === 'boolean') {
    return navigator.userAgentData.mobile ? 'mobile' : 'desktop';
  }

  if (isIosOrIpadOs()) return 'mobile';

  const ua = navigator.userAgent || '';
  const isMobileUa =
    /Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini|Mobile/i.test(
      ua
    );

  return isMobileUa ? 'mobile' : 'desktop';
}

/**
 * Builds a human-readable label for multi-device tracking (e.g. "mobile • Android Chrome").
 */
export function buildDeviceLabel() {
  const deviceType = detectDeviceType();
  if (typeof navigator === 'undefined') return deviceType;

  const ua = navigator.userAgent || '';
  let osName = 'Device';
  if (/Android/i.test(ua)) osName = 'Android';
  else if (isIosOrIpadOs()) osName = 'iOS';
  else if (/Windows/i.test(ua)) osName = 'Windows';
  else if (/Mac OS X|Macintosh/i.test(ua)) osName = 'Mac';
  else if (/Linux/i.test(ua)) osName = 'Linux';

  let browserName = 'Browser';
  if (/Edg\//i.test(ua)) browserName = 'Edge';
  else if (/OPR|Opera/i.test(ua)) browserName = 'Opera';
  else if (/Chrome|CriOS/i.test(ua)) browserName = 'Chrome';
  else if (/Safari/i.test(ua) && !/Chrome|CriOS/i.test(ua)) browserName = 'Safari';
  else if (/Firefox|FxiOS/i.test(ua)) browserName = 'Firefox';

  return `${deviceType} • ${osName} ${browserName}`;
}

/**
 * Checks if a notification row applies to the current logged-in user.
 */
export function isNotificationRelevantToUser(
  notification,
  { userId = '', activeRole = '', activeFlat = '', profileFlat = '', flats = [] } = {}
) {
  if (!notification) return false;

  const targetType = String(notification.target_type || 'ALL').toUpperCase();
  const targetVal = String(notification.target_value || '').trim();

  if (targetType === 'ALL') {
    return true;
  }

  if (targetType === 'USER') {
    return Boolean(userId) && targetVal === String(userId);
  }

  if (targetType === 'ROLE') {
    return (
      Boolean(activeRole) &&
      targetVal.toLowerCase() === String(activeRole).trim().toLowerCase()
    );
  }

  if (targetType === 'FLAT') {
    if (!targetVal) return false;
    const userFlatSet = new Set(
      [
        ...buildFlatCandidates(activeFlat),
        ...buildFlatCandidates(profileFlat),
        ...(Array.isArray(flats)
          ? flats.flatMap((f) => buildFlatCandidates(f?.flat_no))
          : []),
      ].filter(Boolean)
    );
    const targetCandidates = buildFlatCandidates(targetVal);
    return targetCandidates.some((cand) => userFlatSet.has(cand));
  }

  return false;
}

/**
 * Returns current browser Notification permission status:
 * 'granted' | 'denied' | 'default' | 'unsupported'
 */
export function getNotificationPermissionStatus() {
  if (typeof window === 'undefined' || !('Notification' in window)) {
    return 'unsupported';
  }
  return Notification.permission;
}

/**
 * Displays a local/foreground browser notification if permission is granted.
 */
export function showBrowserAlert({
  title,
  body,
  icon = './pwa-192.png',
  tag,
  onClick,
} = {}) {
  if (getNotificationPermissionStatus() !== 'granted') return null;
  if (!title) return null;

  try {
    const n = new Notification(title, {
      body: body || '',
      icon,
      badge: icon,
      tag: tag || undefined,
    });
    if (typeof onClick === 'function') {
      n.onclick = () => {
        window.focus();
        onClick();
        n.close();
      };
    }
    return n;
  } catch {
    return null;
  }
}
