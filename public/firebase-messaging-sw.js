/* eslint-disable no-undef */
// public/firebase-messaging-sw.js
importScripts('https://www.gstatic.com/firebasejs/10.13.2/firebase-app-compat.js');
importScripts('https://www.gstatic.com/firebasejs/10.13.2/firebase-messaging-compat.js');

const params = new URL(self.location.href).searchParams;

firebase.initializeApp({
  apiKey: params.get('apiKey') || 'YOUR_FIREBASE_API_KEY',
  authDomain: params.get('authDomain') || 'YOUR_PROJECT_ID.firebaseapp.com',
  projectId: params.get('projectId') || 'YOUR_PROJECT_ID',
  storageBucket: params.get('storageBucket') || 'YOUR_PROJECT_ID.appspot.com',
  messagingSenderId: params.get('messagingSenderId') || 'YOUR_MESSAGING_SENDER_ID',
  appId: params.get('appId') || 'YOUR_FIREBASE_APP_ID',
});

const messaging = firebase.messaging();

function buildTargetUrl(routeTo = '/') {
  const cleanRoute = String(routeTo || '/').trim();
  const normalizedRoute = cleanRoute.startsWith('/') ? cleanRoute : `/${cleanRoute}`;
  return new URL(`./#${normalizedRoute}`, self.location.origin).href;
}

messaging.onBackgroundMessage((payload) => {
  const notif = payload?.notification || {};
  const data = payload?.data || {};

  const title = notif.title || data.title || 'Kokan Vaibhav Society';
  const body = notif.body || data.body || 'तुमच्यासाठी नवीन सूचना आहे.';
  const routeTo = data.route_to || data.routeTo || '/';

  const options = {
    body,
    icon: './pwa-192.png',
    badge: './pwa-192.png',
    tag: data.notification_id || `kv-alert-${Date.now()}`,
    renotify: true,
    data: { routeTo },
  };

  return self.registration.showNotification(title, options);
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const routeTo = event.notification?.data?.routeTo || '/';
  const targetUrl = buildTargetUrl(routeTo);

  event.waitUntil(
    clients.matchAll({ type: 'window', includeUncontrolled: true }).then((windowClients) => {
      for (const client of windowClients) {
        if (client.url.startsWith(self.location.origin) && 'focus' in client) {
          if ('navigate' in client) {
            client.navigate(targetUrl);
          }
          return client.focus();
        }
      }
      if (clients.openWindow) {
        return clients.openWindow(targetUrl);
      }
      return undefined;
    })
  );
});
