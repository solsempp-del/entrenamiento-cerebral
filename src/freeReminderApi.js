import { doc, getDoc, setDoc, deleteDoc, serverTimestamp, runTransaction } from "firebase/firestore";
import { getMessaging, getToken, deleteToken, isSupported, onMessage } from "firebase/messaging";
import { auth, db } from "./firebase";

// This public application-server key identifies the web client; the private key stays with FCM.
const VAPID = "BANOeDnZEGPFXzo7gl0HPtHJ58CQIWgsIPKsmZbbym-OzFXCFWEgBvP0XZWRbVyWFeTgupIZ-V9zh9uuNGjDCjs";
const deviceKey = "sol_push_device_v2";
const refSettings = id => doc(db, "reminderSettings", id);
const refDevice = id => doc(db, "reminderDevices", id);
export const defaultSettings = {enabled:false,time:"19:00",skipCompleted:true,allowCustomTime:true};
function localId(create=false) {
  try {
    let id=localStorage.getItem(deviceKey);
    if(!id&&create){id=crypto.randomUUID();localStorage.setItem(deviceKey,id);}
    return id;
  } catch { return null; }
}
export function localZone(){try { return Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC"; } catch { return "UTC"; }}
export async function readSettings(id) {
  const snap=await getDoc(refSettings(id));
  return {...defaultSettings,...(snap.exists()?snap.data():{})};
}
export async function writeSettings(id, settings) {
  await setDoc(refSettings(id),{enabled:settings.enabled===true,time:settings.time,skipCompleted:settings.skipCompleted===true,allowCustomTime:settings.allowCustomTime===true,updatedAt:serverTimestamp()});
}
export async function registrationStatus(id) {
  const snap=await getDoc(refDevice(id));
  const row=snap.exists()?snap.data():null;
  return {registered:!!row, active:!!row&&row.deviceId===localId()&&row.authUid===auth.currentUser?.uid, time:row?.time||null};
}
const supported = () => isSupported().catch(()=>false);
export async function deviceSupported(){return "Notification" in window && "serviceWorker" in navigator && await supported();}
async function tokenForDevice() {
  const sw=await navigator.serviceWorker.register("/sw.js");
  await navigator.serviceWorker.ready;
  await sw.update().catch(()=>{});
  return getToken(getMessaging(auth.app), {vapidKey:VAPID,serviceWorkerRegistration:sw});
}
export async function activateDevice(id,time) {
  if (!("Notification" in window) || !("serviceWorker" in navigator)) throw new Error("Este dispositivo no admite notificaciones web.");
  // Permission request must occur directly during a user gesture on Apple devices.
  if(await Notification.requestPermission()!=="granted") throw new Error("Permite las notificaciones en los ajustes del dispositivo.");
  if(!await supported()) throw new Error("En iPhone, abre la app desde la pantalla de inicio (iOS 16.4 o posterior).");
  const uid=auth.currentUser?.uid,deviceId=localId(true);
  if(!uid||!deviceId)throw new Error("Vuelve a iniciar sesión.");
  const token=await tokenForDevice();if(!token)throw new Error("No se pudo registrar el teléfono.");
  await setDoc(refDevice(id), {authUid:uid,deviceId,token,time,timeZone:localZone(),updatedAt:serverTimestamp()});
}
export async function refreshDevice(id,time) {
  if(Notification.permission!=="granted"||!await supported())return;
  const status=await registrationStatus(id);
  if(!status.active)return;
  const token=await tokenForDevice();
  if(token)await setDoc(refDevice(id), {authUid:auth.currentUser.uid,deviceId:localId(),token,time:time||status.time||"19:00",timeZone:localZone(),updatedAt:serverTimestamp()});
}
export async function deactivateDevice(id) {
  const deviceId=localId(),uid=auth.currentUser?.uid;
  if(!deviceId||!uid)return;
  await runTransaction(db,async tx=>{
    const ref=refDevice(id),snap=await tx.get(ref);
    if(snap.exists()&&snap.data().deviceId===deviceId&&snap.data().authUid===uid)tx.delete(ref);
  });
  if(await supported()) await deleteToken(getMessaging(auth.app)).catch(()=>{});
  try{localStorage.removeItem(deviceKey)}catch{}
}
export async function revokeDeviceOnLogout(id) {
  if(!localId())return;
  try {await Promise.race([deactivateDevice(id),new Promise((_,reject)=>setTimeout(()=>reject(Error("timeout")),2500))]);}
  catch {if(await supported())await deleteToken(getMessaging(auth.app)).catch(()=>{});}
}
export async function listen(listener){return await supported()?onMessage(getMessaging(auth.app),listener):()=>{};}
