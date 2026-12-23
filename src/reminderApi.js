import { getFunctions, httpsCallable } from "firebase/functions";
import { getMessaging, getToken, deleteToken, isSupported, onMessage } from "firebase/messaging";
import { auth } from "./firebase";

export const remindersAvailable =
  import.meta.env.VITE_REMINDERS_ENABLED === "true" &&
  Boolean(import.meta.env.VITE_FIREBASE_VAPID_KEY);

const key = "sol_reminder_device_v1";
const functions = getFunctions(auth.app, "us-central1");
const invoke = async (name, data) => (await httpsCallable(functions, name, { timeout: 10000 })(data)).data;

function deviceId(create = true) {
  let id = localStorage.getItem(key);
  if (!id && create) {
    id = crypto.randomUUID();
    localStorage.setItem(key, id);
  }
  return id;
}

export const getReminderSettings = menteeId =>
  invoke("getReminderSettings", { menteeId });

export const saveReminderSettings = (menteeId, settings) =>
  invoke("saveReminderSettings", { menteeId, settings });

export async function getReminderStatus(menteeId) {
  if (!remindersAvailable || !(await isSupported())) return { supported: false };
  const id = deviceId(false);
  if (!id) return { supported: true, active: false };
  const status = await invoke("getReminderDeviceStatus", { menteeId, deviceId: id });
  if (status.active && Notification.permission !== "granted") {
    await invoke("unregisterReminderDevice", { menteeId, deviceId: id });
    localStorage.removeItem(key);
    return { supported: true, active: false };
  }
  if (status.active) {
    // Refresh an existing registration without requesting permission again.
    // FCM tokens can change after a browser or operating-system update.
    try {
      const registration = await navigator.serviceWorker.register("/sw.js");
      const token = await getToken(getMessaging(auth.app), {
        vapidKey: import.meta.env.VITE_FIREBASE_VAPID_KEY,
        serviceWorkerRegistration: registration
      });
      if (token) await invoke("registerReminderDevice", { menteeId, deviceId: id, token });
    } catch { /* Keep the existing registration; try again next time the app opens. */ }
  }
  return { supported: true, active: Boolean(status.active) };
}

export async function enableReminderDevice(menteeId) {
  if (!remindersAvailable || !("Notification" in window) || !("serviceWorker" in navigator)) {
    throw new Error("Las notificaciones no están disponibles en este dispositivo.");
  }
  // Request permission directly in the user's click handler (required by iOS).
  const permission = await Notification.requestPermission();
  if (permission !== "granted") {
    throw new Error("Activa las notificaciones desde los ajustes de tu teléfono y vuelve a intentarlo.");
  }
  if (!(await isSupported())) {
    throw new Error("Este navegador no admite las notificaciones de la app.");
  }
  const registration = await navigator.serviceWorker.register("/sw.js");
  await navigator.serviceWorker.ready;
  // Trigger an update so installed clients can pick up the messaging worker.
  await registration.update().catch(() => {});
  const token = await getToken(getMessaging(auth.app), {
    vapidKey: import.meta.env.VITE_FIREBASE_VAPID_KEY,
    serviceWorkerRegistration: registration
  });
  if (!token) throw new Error("No se pudo activar este dispositivo.");
  await invoke("registerReminderDevice", { menteeId, deviceId: deviceId(), token });
}

export async function disableReminderDevice(menteeId) {
  if (!remindersAvailable) return;
  const id = deviceId(false);
  if (!id) return;
  // Remove the server registration before deleting the browser token.
  await invoke("unregisterReminderDevice", { menteeId, deviceId: id });
  if (await isSupported()) await deleteToken(getMessaging(auth.app)).catch(() => {});
  localStorage.removeItem(key);
}

export async function revokeReminderDeviceOnLogout(menteeId) {
  if (!remindersAvailable) return;
  // Best-effort: even if the backend is unreachable, invalidate the browser token.
  try {
    await Promise.race([
      disableReminderDevice(menteeId),
      new Promise((_, reject) => setTimeout(() => reject(new Error("timeout")), 2500))
    ]);
  } catch {
    if (await isSupported().catch(() => false)) {
      void deleteToken(getMessaging(auth.app)).catch(() => {});
    }
  }
}

export async function listenForReminderMessages(listener) {
  if (!remindersAvailable || !(await isSupported())) return () => {};
  return onMessage(getMessaging(auth.app), () => listener());
}
