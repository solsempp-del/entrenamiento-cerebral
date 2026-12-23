const { initializeApp } = require("firebase-admin/app");
const { getFirestore, FieldValue } = require("firebase-admin/firestore");
const { getAuth } = require("firebase-admin/auth");
const { getMessaging } = require("firebase-admin/messaging");
const { onCall, HttpsError } = require("firebase-functions/v2/https");
const { onSchedule } = require("firebase-functions/v2/scheduler");
const { defineString } = require("firebase-functions/params");
const { createHash } = require("node:crypto");
const { DEFAULT_SETTINGS, validateSettings, dueDate, hasExercises, hasCompleted } = require("./reminderLogic");

initializeApp();
const db = getFirestore();
const mentorUid = defineString("REMINDER_MENTOR_UID");
const storageConfirmed = defineString("REMINDER_STORAGE_CONFIRMED", { default: "false" });
const sendEnabled = defineString("REMINDER_SEND_ENABLED", { default: "false" });
const appUrl = defineString("REMINDER_APP_URL", { default: "https://entrenamiento-cerebral.vercel.app/" });
const REGION = "us-central1";
const settingsCollection = () => db.collection("reminderSettings");
const devicesCollection = () => db.collection("reminderDevices");
const deliveryCollection = () => db.collection("reminderDeliveries");
const safeId = value => typeof value === "string" && /^[a-zA-Z0-9_-]{1,128}$/.test(value);
const safeDeviceId = value => typeof value === "string" && /^[a-f0-9-]{36}$/i.test(value);
const normalizedEmail = value => String(value || "").trim().toLowerCase();
const tokenHash = value => createHash("sha256").update(value).digest("hex");

function requireStorage() {
  if (storageConfirmed.value() !== "true") throw new HttpsError("failed-precondition", "Recordatorios aún no habilitados.");
}
function requireAuth(request) {
  requireStorage();
  if (!request.auth?.uid) throw new HttpsError("unauthenticated", "Inicia sesión.");
  return request.auth;
}
function requireMentor(request) {
  const auth = requireAuth(request);
  if (auth.uid !== mentorUid.value()) throw new HttpsError("permission-denied", "Solo la mentora puede configurar avisos.");
  return auth;
}
function requireId(value) {
  if (!safeId(value)) throw new HttpsError("invalid-argument", "Identificador no válido.");
  return value;
}
function requireDevice(value) {
  if (!safeDeviceId(value)) throw new HttpsError("invalid-argument", "Dispositivo no válido.");
  return value;
}
async function menteeDoc(id) {
  const snap = await db.collection("mentees").doc(requireId(id)).get();
  if (!snap.exists) throw new HttpsError("not-found", "No existe el mentee.");
  return snap.data();
}
async function requireMentee(request, id) {
  const auth = requireAuth(request);
  const mentee = await menteeDoc(id);
  const email = normalizedEmail(mentee.email);
  if (!mentee.active || !email || email !== normalizedEmail(auth.token.email)) {
    throw new HttpsError("permission-denied", "Esta cuenta no puede activar los avisos.");
  }
  const account = await getAuth().getUser(auth.uid);
  if (account.disabled || normalizedEmail(account.email) !== email) {
    throw new HttpsError("permission-denied", "Esta cuenta no puede activar los avisos.");
  }
  return auth;
}
function extractSettings(data) {
  if (!data) return { ...DEFAULT_SETTINGS };
  try { return validateSettings(data); } catch { return { ...DEFAULT_SETTINGS }; }
}
async function configFor(id) {
  const [settings, devices] = await Promise.all([
    settingsCollection().doc(id).get(),
    devicesCollection().where("menteeId", "==", id).get()
  ]);
  return { settings: extractSettings(settings.data()), deviceCount: new Set(devices.docs.map(d => d.data().tokenHash).filter(Boolean)).size };
}
const callableOptions = { region: REGION, maxInstances: 3 };

exports.getReminderSettings = onCall(callableOptions, async request => {
  requireMentor(request);
  const id = requireId(request.data?.menteeId);
  await menteeDoc(id);
  return configFor(id);
});

exports.saveReminderSettings = onCall(callableOptions, async request => {
  requireMentor(request);
  const id = requireId(request.data?.menteeId);
  await menteeDoc(id);
  let settings;
  try { settings = validateSettings(request.data?.settings); }
  catch { throw new HttpsError("invalid-argument", "Revisa los días, la hora y la zona horaria."); }
  await settingsCollection().doc(id).set({ ...settings, updatedAt: FieldValue.serverTimestamp() });
  return configFor(id);
});

exports.getReminderDeviceStatus = onCall(callableOptions, async request => {
  const id = requireId(request.data?.menteeId);
  const deviceId = requireDevice(request.data?.deviceId);
  const auth = await requireMentee(request, id);
  const snap = await devicesCollection().doc(deviceId).get();
  const data = snap.data();
  return { active: Boolean(data && data.menteeId === id && data.authUid === auth.uid) };
});

exports.registerReminderDevice = onCall(callableOptions, async request => {
  const id = requireId(request.data?.menteeId);
  const deviceId = requireDevice(request.data?.deviceId);
  const auth = await requireMentee(request, id);
  const token = request.data?.token;
  if (typeof token !== "string" || token.length < 20 || token.length > 4096 || /\s/.test(token)) {
    throw new HttpsError("invalid-argument", "No se pudo registrar este dispositivo.");
  }
  const hash = tokenHash(token);
  // A shared browser or a reinstalled app must never receive notices for another account.
  const deviceRef = devicesCollection().doc(deviceId);
  await db.runTransaction(async tx => {
    const duplicates = await tx.get(devicesCollection().where("tokenHash", "==", hash));
    for (const item of duplicates.docs) if (item.id !== deviceId) tx.delete(item.ref);
    tx.set(deviceRef, { menteeId: id, authUid: auth.uid, token, tokenHash: hash, updatedAt: FieldValue.serverTimestamp() });
  });
  return { active: true };
});

exports.unregisterReminderDevice = onCall(callableOptions, async request => {
  const auth = requireAuth(request);
  const id = requireId(request.data?.menteeId);
  const deviceId = requireDevice(request.data?.deviceId);
  const ref = devicesCollection().doc(deviceId);
  await db.runTransaction(async tx => {
    const snap = await tx.get(ref);
    const data = snap.data();
    if (data?.menteeId === id && data?.authUid === auth.uid) tx.delete(ref);
  });
  return { active: false };
});

async function claimDelivery(id, date) {
  const ref = deliveryCollection().doc(`${id}_${date}`);
  const claimed = await db.runTransaction(async tx => {
    if ((await tx.get(ref)).exists) return false;
    tx.create(ref, { date, state: "claimed", createdAt: FieldValue.serverTimestamp() });
    return true;
  });
  return claimed ? ref : null;
}

async function sendReminder(snap, scheduledAt) {
  const id = snap.id;
  const settings = extractSettings(snap.data());
  const date = dueDate(settings, scheduledAt);
  if (!date) return;
  const menteeRef = db.collection("mentees").doc(id);
  const mentee = (await menteeRef.get()).data();
  if (!mentee?.active || !mentee.email) return;
  let account;
  try { account = await getAuth().getUserByEmail(mentee.email); }
  catch (error) { if (error?.code === "auth/user-not-found") return; throw error; }
  if (account.disabled) return;

  const [active, allWeeks, devices] = await Promise.all([
    menteeRef.collection("data").doc("activeWeek").get(),
    menteeRef.collection("data").doc("weeks").get(),
    devicesCollection().where("menteeId", "==", id).get()
  ]);
  const weekIndex = active.data()?.activeWeek ?? 0;
  const week = allWeeks.data()?.weeks?.[weekIndex];
  if (!hasExercises(week)) return;
  if (settings.skipCompleted) {
    const responses = (await menteeRef.collection("responses").doc(String(weekIndex)).get()).data()?.responses || {};
    if (hasCompleted(week, responses, date, settings.timeZone)) return;
  }
  const unique = new Map();
  for (const doc of devices.docs) {
    const registration = doc.data();
    if (registration.authUid === account.uid && typeof registration.token === "string") {
      const records = unique.get(registration.token) || [];
      records.push(doc);
      unique.set(registration.token, records);
    }
  }
  if (!unique.size) return;
  // Check for a pause between the initial read and claiming the reminder.
  const current = extractSettings((await snap.ref.get()).data());
  if (!current.enabled || dueDate(current, scheduledAt) !== date) return;
  if (!(await menteeRef.get()).data()?.active) return;
  const delivery = await claimDelivery(id, date);
  if (!delivery) return;

  const tokens = [...unique.keys()];
  let sent = 0, failed = 0;
  try {
    for (let offset = 0; offset < tokens.length; offset += 500) {
      const batch = tokens.slice(offset, offset + 500);
      const result = await getMessaging().sendEachForMulticast({
        tokens: batch,
        notification: { title: "Entrenamiento cerebral", body: "Recuerda dedicar unos minutos a tus ejercicios." },
        webpush: {
          headers: { TTL: "300" },
          notification: { icon: "/icon-192.png", tag: "training-reminder" },
          fcmOptions: { link: appUrl.value() }
        }
      });
      sent += result.successCount;
      failed += result.failureCount;
      for (let i = 0; i < result.responses.length; i++) {
        const code = result.responses[i].error?.code;
        if (code === "messaging/registration-token-not-registered" || code === "messaging/invalid-registration-token") {
          for (const record of unique.get(batch[i]) || []) {
            await db.runTransaction(async tx => {
              const current = await tx.get(record.ref);
              if (current.data()?.token === batch[i]) tx.delete(record.ref);
            });
          }
        }
      }
    }
    await delivery.update({ state: sent ? "sent" : "failed", sent, failed, finishedAt: FieldValue.serverTimestamp() });
  } catch (error) {
    await delivery.update({ state: "failed", sent, failed, finishedAt: FieldValue.serverTimestamp() });
    // No personal data or push tokens in logs.
    console.error("Reminder send failed", error?.code || "unknown");
  }
}

exports.dispatchExerciseReminders = onSchedule({
  schedule: "every 5 minutes", timeZone: "Etc/UTC", region: REGION,
  maxInstances: 1, retryCount: 0, timeoutSeconds: 120
}, async event => {
  if (storageConfirmed.value() !== "true" || sendEnabled.value() !== "true") return;
  const now = new Date();
  const scheduledAt = new Date(event.scheduleTime || now.toISOString());
  if (Number.isNaN(scheduledAt.getTime()) || Math.abs(now - scheduledAt) > 15 * 60000) return;
  const snapshot = await settingsCollection().where("enabled", "==", true).get();
  for (const doc of snapshot.docs) {
    try { await sendReminder(doc, scheduledAt); }
    catch (error) { console.error("Reminder job failed", error?.code || "unknown"); }
  }
});
