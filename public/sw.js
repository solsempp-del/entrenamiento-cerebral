self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', e => {
  e.waitUntil(
    caches.keys().then(keys => Promise.all(keys.map(k => caches.delete(k))))
  );
});
self.addEventListener('fetch', e => {
  e.respondWith(fetch(e.request));
});

// Firebase Messaging delivers notifications while the installed app is closed.
// The existing service worker remains responsible for installation and fetch handling.
try {
  importScripts("https://www.gstatic.com/firebasejs/11.0.0/firebase-app-compat.js");
  importScripts("https://www.gstatic.com/firebasejs/11.0.0/firebase-messaging-compat.js");
  firebase.initializeApp({
  apiKey: "AIzaSyDyLvINfBA1oqedb_yHNxq4LR7WBmLVZNc",
  authDomain: "entrenamiento-cerebral.firebaseapp.com",
  projectId: "entrenamiento-cerebral",
  storageBucket: "entrenamiento-cerebral.firebasestorage.app",
  messagingSenderId: "121258466683",
  appId: "1:121258466683:web:880ec318374158c1a771de",
  measurementId: "G-MLP3DKV4HG"
});
  firebase.messaging();
} catch (_) {
  // Keep the app usable if the messaging SDK is temporarily unavailable.
}
