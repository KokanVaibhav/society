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

export async function requestFcmDeviceToken() {
  const supported = await isSupported().catch(() => false);
  if (!supported) return null;

  const app = getFirebaseAppInstance();
  if (!app) return null;

  const vapidKey = import.meta.env.VITE_FIREBASE_VAPID_KEY;
  if (!vapidKey) return null;

  const swUrl = new URL('./firebase-messaging-sw.js', window.location.href);
  swUrl.searchParams.set('apiKey', firebaseConfig.apiKey);
  swUrl.searchParams.set('authDomain', firebaseConfig.authDomain || '');
  swUrl.searchParams.set('projectId', firebaseConfig.projectId);
  swUrl.searchParams.set('storageBucket', firebaseConfig.storageBucket || '');
  swUrl.searchParams.set('messagingSenderId', firebaseConfig.messagingSenderId);
  swUrl.searchParams.set('appId', firebaseConfig.appId);

  const registration = await navigator.serviceWorker.register(swUrl.toString());
  const messaging = getMessaging(app);

  return getToken(messaging, {
    vapidKey,
    serviceWorkerRegistration: registration,
  });
}

export async function listenForegroundMessages(callback) {
  const supported = await isSupported().catch(() => false);
  if (!supported) return () => {};

  const app = getFirebaseAppInstance();
  if (!app) return () => {};

  const messaging = getMessaging(app);
  return onMessage(messaging, callback);
}
