import {
  collection,
  doc,
  getDocs,
  query,
  where,
  getDoc,
  setDoc,
  updateDoc,
  deleteDoc,
  serverTimestamp
} from "firebase/firestore";

import { db } from "./firebase";

export async function getMenteesFromDB() {
  const snapshot = await getDocs(collection(db, "mentees"));
  return snapshot.docs.map(docItem => ({
    ...docItem.data(),
    id: docItem.id
  }));
}

export async function getMenteeByIdentityFromDB(authUid, email) {
  const profiles = collection(db, "mentees");
  let snapshot;
  try {
    snapshot = await getDocs(query(profiles, where("email", "==", email)));
  } catch (error) {
    if (error.code !== "permission-denied") throw error;
    snapshot = await getDocs(query(profiles, where("authUid", "==", authUid), where("email", "==", email)));
  }
  const active = snapshot.docs.filter(item => item.data().active === true);
  if (active.length !== 1) return null;
  return { ...active[0].data(), id: active[0].id };
}

export async function saveMenteeToDB(mentee) {
  await setDoc(doc(db, "mentees", mentee.id), {
    ...mentee,
    updatedAt: serverTimestamp()
  });
}

export async function updateMenteeInDB(id, data) {
  await updateDoc(doc(db, "mentees", id), {
    ...data,
    updatedAt: serverTimestamp()
  });
}

export async function deleteMenteeFromDB(id) {
  await deleteDoc(doc(db, "mentees", id));
}

export async function getWeeksFromDB(uid) {
  const ref = doc(db, "mentees", uid, "data", "weeks");
  const snapshot = await getDoc(ref);

  if (!snapshot.exists()) {
    return [];
  }

  return snapshot.data().weeks || [];
}

export async function saveWeeksToDB(uid, weeks) {
  await setDoc(doc(db, "mentees", uid, "data", "weeks"), {
    weeks,
    updatedAt: serverTimestamp()
  });
}

export async function getActiveWeekFromDB(uid) {
  const ref = doc(db, "mentees", uid, "data", "activeWeek");
  const snapshot = await getDoc(ref);

  if (!snapshot.exists()) {
    return 0;
  }

  return snapshot.data().activeWeek || 0;
}

export async function saveActiveWeekToDB(uid, activeWeek) {
  await setDoc(doc(db, "mentees", uid, "data", "activeWeek"), {
    activeWeek,
    updatedAt: serverTimestamp()
  });
}

export async function getResponsesFromDB(uid, weekIndex) {
  const ref = doc(db, "mentees", uid, "responses", String(weekIndex));
  const snapshot = await getDoc(ref);

  if (!snapshot.exists()) {
    return {};
  }

  return snapshot.data().responses || {};
}

export async function saveResponseToDB(uid, weekIndex, dayIndex, exerciseIndex, value) {
  const currentResponses = await getResponsesFromDB(uid, weekIndex);

  const updatedResponses = {
    ...currentResponses,
    [dayIndex]: {
      ...(currentResponses[dayIndex] || {}),
      [exerciseIndex]: {
        ...value,
        at: new Date().toLocaleString("es-EC"),
        savedAt: new Date().toISOString()
      }
    }
  };

  await setDoc(doc(db, "mentees", uid, "responses", String(weekIndex)), {
    responses: updatedResponses,
    updatedAt: serverTimestamp()
  }, { merge: true });

  return updatedResponses;
}


const SHEETS_SYNC_URL = import.meta.env.VITE_SHEETS_SYNC_URL || "";

export async function syncResponseToSheets(payload) {
  if (!SHEETS_SYNC_URL) return { skipped: true };
  try {
    await fetch(SHEETS_SYNC_URL, {
      method: "POST",
      mode: "no-cors",
      headers: { "Content-Type": "text/plain;charset=utf-8" },
      body: JSON.stringify(payload)
    });
    return { sent: true };
  } catch (error) {
    console.warn("No se pudo sincronizar la respuesta con Google Sheets:", error);
    return { sent: false, error };
  }
}
