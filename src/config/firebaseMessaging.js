// src/config/firebaseMessaging.js
import { initializeApp, getApps, getApp } from 'firebase/app';
import { getMessaging, getToken, onMessage, isSupported } from 'firebase/messaging';

const firebaseConfig = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY,
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN,
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID,
  storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET,
  messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID,
  appId: import.meta.env.VITE_FIREBASE_APP_ID,
};

let inFlightTokenPromise = null;
let cachedMessagingPromise = null;

export function hasFirebaseMessagingConfig() {
  return Boolean(
    firebaseConfig.apiKey &&
      firebaseConfig.projectId &&
      firebaseConfig.messagingSenderId &&
      firebaseConfig.appId
  );
}

export function getFirebaseAppInstance() {
  if (!hasFirebaseMessagingConfig()) return null;
  return getApps().length > 0 ? getApp() : initializeApp(firebaseConfig);
}

async function getMessagingInstance() {
  if (cachedMessagingPromise) return cachedMessagingPromise;

  cachedMessagingPromise = (async () => {
    const supported = await isSupported().catch(() => false);
    if (!supported) return null;

    const app = getFirebaseAppInstance();
    if (!app) return null;

    try {
      return getMessaging(app);
    } catch {
      return null;
    }
  })();

  const instance = await cachedMessagingPromise;
  if (!instance) cachedMessagingPromise = null;
  return instance;
}

function buildMessagingServiceWorkerUrl() {
  const swUrl = new URL('./firebase-messaging-sw.js', window.location.href);
  swUrl.searchParams.set('apiKey', firebaseConfig.apiKey || '');
  swUrl.searchParams.set('authDomain', firebaseConfig.authDomain || '');
  swUrl.searchParams.set('projectId', firebaseConfig.projectId || '');
  swUrl.searchParams.set('storageBucket', firebaseConfig.storageBucket || '');
  swUrl.searchParams.set('messagingSenderId', firebaseConfig.messagingSenderId || '');
  swUrl.searchParams.set('appId', firebaseConfig.appId || '');
  return swUrl.toString();
}

export async function requestFcmDeviceToken() {
  if (typeof window === 'undefined' || !('serviceWorker' in navigator)) {
    return null;
  }

  const vapidKey = import.meta.env.VITE_FIREBASE_VAPID_KEY;
  if (!vapidKey || !hasFirebaseMessagingConfig()) return null;

  if (inFlightTokenPromise) {
    return inFlightTokenPromise;
  }

  inFlightTokenPromise = (async () => {
    const messaging = await getMessagingInstance();
    if (!messaging) return null;

    const swUrl = buildMessagingServiceWorkerUrl();
    const registration = await navigator.serviceWorker.register(swUrl, {
      updateViaCache: 'none',
    });

    const token = await getToken(messaging, {
      vapidKey,
      serviceWorkerRegistration: registration,
    });

    return token || null;
  })().finally(() => {
    inFlightTokenPromise = null;
  });

  return inFlightTokenPromise;
}

export async function listenForegroundMessages(callback) {
  if (typeof callback !== 'function') return () => {};

  const messaging = await getMessagingInstance();
  if (!messaging) return () => {};

  try {
    return onMessage(messaging, callback);
  } catch {
    return () => {};
  }
}
