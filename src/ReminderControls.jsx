import { useEffect, useState } from "react";
import {
  remindersAvailable, getReminderSettings, saveReminderSettings, getReminderStatus,
  enableReminderDevice, disableReminderDevice, listenForReminderMessages
} from "./reminderApi";

const navy = "#0f243e";
const coral = "#dd6d60";
const card = { background: "#fff", border: "1px solid #e9e5e2", borderRadius: 10, padding: "1rem", marginBottom: "1rem" };
const text = { fontSize: 13, color: "#666", lineHeight: 1.5 };
const btn = { cursor: "pointer", color: "#fff", background: coral, border: 0, borderRadius: 7, padding: "9px 13px", fontSize: 13, fontWeight: 500 };
const secondary = { ...btn, background: "#fff", color: navy, border: "1px solid #c8c8c8" };
const input = { width: "100%", padding: "8px", boxSizing: "border-box", fontSize: 14, borderRadius: 6, background: "#fff", color: navy, border: "1px solid #ccc" };
const days = ["Dom", "Lun", "Mar", "Mié", "Jue", "Vie", "Sáb"];
const zones = [
  ["America/Guayaquil", "Ecuador"],
  ["America/Bogota", "Colombia"],
  ["America/Mexico_City", "México (Centro)"],
  ["America/Toronto", "Canadá (Este)"],
  ["America/Vancouver", "Canadá (Pacífico)"],
  ["America/Winnipeg", "Canadá (Centro)"],
  ["America/Edmonton", "Canadá (Montaña)"],
  ["America/Halifax", "Canadá (Atlántico)"],
  ["America/St_Johns", "Canadá (Terranova)"],
  ["America/Lima", "Perú"],
  ["America/Santiago", "Chile"],
  ["America/Argentina/Buenos_Aires", "Argentina"],
  ["America/New_York", "EE. UU. / Canadá (Este)"],
  ["America/Chicago", "EE. UU. / Canadá (Centro)"],
  ["America/Denver", "EE. UU. / Canadá (Montaña)"],
  ["America/Los_Angeles", "EE. UU. / Canadá (Pacífico)"],
  ["Europe/Madrid", "España"],
  ["Europe/Amsterdam", "Países Bajos"],
  ["Europe/Oslo", "Noruega"],
  ["Europe/London", "Reino Unido"]
];
const initial = { enabled: false, days: [1, 3, 5], time: "08:00", timeZone: "America/Guayaquil", skipCompleted: true };

function friendlyError(error) {
  if (error?.code === "functions/permission-denied") return "No tienes permiso para esta acción.";
  if (error?.code === "functions/unavailable" || error?.code === "functions/not-found" || error?.code === "functions/deadline-exceeded") return "No se pudo conectar. Intenta nuevamente.";
  if (error?.code) return "No se pudo guardar. Intenta nuevamente.";
  return error?.message || "No se pudo completar la acción.";
}

export function ReminderSettingsPanel({ mentee }) {
  const [settings, setSettings] = useState(initial);
  const [devices, setDevices] = useState(0);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [ready, setReady] = useState(false);
  useEffect(() => {
    let current = true;
    if (!remindersAvailable) { setLoading(false); return; }
    getReminderSettings(mentee.id)
      .then(data => {
        if (!current) return;
        setSettings({ ...initial, ...data.settings });
        setDevices(data.deviceCount || 0);
        setReady(true);
      })
      .catch(e => { if (current) setMessage(friendlyError(e)); })
      .finally(() => { if (current) setLoading(false); });
    return () => { current = false; };
  }, [mentee.id]);
  async function save() {
    setBusy(true);
    setMessage("");
    try {
      const result = await saveReminderSettings(mentee.id, settings);
      setSettings({ ...initial, ...result.settings });
      setDevices(result.deviceCount || 0);
      setMessage("Configuración guardada.");
    } catch (e) { setMessage(friendlyError(e)); }
    finally { setBusy(false); }
  }
  function update(field, value) { setSettings(current => ({ ...current, [field]: value })); setMessage(""); }
  if (!remindersAvailable) return <section style={card}><p style={{ ...text, margin: 0 }}>Los recordatorios aún no están habilitados.</p></section>;
  if (loading) return <section style={card}><p style={text}>Cargando recordatorios…</p></section>;
  if (!ready) return <section style={card}><p role="status" style={text}>{message || "No se pudo cargar la configuración."}</p></section>;
  return (
    <section style={card}>
      <h3 style={{ color: navy, fontSize: 15, margin: "0 0 12px" }}>Recordatorios de ejercicios</h3>
      <p style={{ ...text, margin: "0 0 12px" }}>{devices > 0 ? `${devices} dispositivo${devices === 1 ? "" : "s"} con avisos activados.` : "El mentee todavía no ha activado las notificaciones en su teléfono."}</p>
      {!mentee.active && <p style={text}>Este mentee está pausado. No recibirá avisos.</p>}
      <label style={{ ...text, display: "flex", gap: 8, alignItems: "center", marginBottom: 12 }}>
        <input type="checkbox" checked={settings.enabled} disabled={busy} onChange={e => update("enabled", e.target.checked)} /> Enviar recordatorios
      </label>
      <fieldset disabled={busy} style={{ border: 0, margin: "0 0 12px", padding: 0 }}>
        <legend style={{ ...text, marginBottom: 6 }}>Días</legend>
        <div style={{ display: "flex", flexWrap: "wrap", gap: 5 }}>
          {days.map((day, index) => (
            <button key={day} type="button" aria-pressed={settings.days.includes(index)}
              style={{ ...secondary, padding: "7px 9px", background: settings.days.includes(index) ? navy : "#fff", color: settings.days.includes(index) ? "#fff" : navy }}
              onClick={() => update("days", settings.days.includes(index) ? settings.days.filter(d => d !== index) : [...settings.days, index].sort((a,b)=>a-b))}>{day}</button>
          ))}
        </div>
      </fieldset>
      <label style={{ ...text, display: "block", marginBottom: 10 }}>Hora
        <input style={{ ...input, marginTop: 5 }} type="time" value={settings.time} disabled={busy} onChange={e => update("time", e.target.value)} />
      </label>
      <label style={{ ...text, display: "block", marginBottom: 12 }}>Zona horaria del mentee
        <select style={{ ...input, marginTop: 5 }} value={settings.timeZone} disabled={busy} onChange={e => update("timeZone", e.target.value)}>
          {zones.map(([id,label]) => <option key={id} value={id}>{label}</option>)}
          {!zones.some(([id]) => id === settings.timeZone) && <option value={settings.timeZone}>{settings.timeZone}</option>}
        </select>
      </label>
      <label style={{ ...text, display: "flex", gap: 8, alignItems: "center", marginBottom: 14 }}>
        <input type="checkbox" checked={settings.skipCompleted} disabled={busy} onChange={e => update("skipCompleted", e.target.checked)} /> Omitir el aviso cuando los ejercicios del día estén registrados
      </label>
      <button type="button" style={{ ...btn, opacity: busy ? .6 : 1 }} disabled={busy || !settings.time || !settings.timeZone || (settings.enabled && !settings.days.length)} onClick={save}>{busy ? "Guardando…" : "Guardar recordatorios"}</button>
      {message && <p role="status" style={{ ...text, margin: "10px 0 0" }}>{message}</p>}
    </section>
  );
}

export function ReminderDeviceCard({ menteeId }) {
  const [status, setStatus] = useState(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [received, setReceived] = useState(false);
  useEffect(() => {
    if (!remindersAvailable) return;
    let current = true;
    let unsubscribe = () => {};
    getReminderStatus(menteeId)
      .then(data => { if (current) setStatus(data); })
      .catch(e => { if (current) { setStatus({ supported: true, active: false }); setMessage(friendlyError(e)); } });
    listenForReminderMessages(() => { if (current) setReceived(true); })
      .then(stop => { if (current) unsubscribe = stop; else stop(); })
      .catch(() => {});
    return () => { current = false; unsubscribe(); };
  }, [menteeId]);
  async function toggle() {
    const active = Boolean(status?.active);
    setBusy(true);
    setMessage("");
    try {
      if (active) await disableReminderDevice(menteeId);
      else await enableReminderDevice(menteeId);
      setStatus({ supported: true, active: !active });
      setMessage(active ? "Avisos desactivados en este dispositivo." : "Listo. Puedes recibir los recordatorios de Sol.");
    } catch (e) { setMessage(friendlyError(e)); }
    finally { setBusy(false); }
  }
  if (!remindersAvailable || !status) return null;
  const blocked = "Notification" in window && Notification.permission === "denied";
  return (
    <section style={card}>
      {received && <div role="status" style={{ ...text, margin: "0 0 10px" }}><strong>Recordatorio de entrenamiento:</strong> abre tus ejercicios de hoy. <button style={secondary} onClick={() => setReceived(false)}>Cerrar</button></div>}
      <h3 style={{ fontSize: 14, color: navy, margin: "0 0 6px" }}>Recordatorios</h3>
      {!status.supported
        ? <p style={{ ...text, margin: 0 }}>En iPhone, agrega la app a la pantalla de inicio y ábrela desde su icono. En otros teléfonos, utiliza un navegador que admita notificaciones.</p>
        : <>
          <p style={{ ...text, margin: "0 0 9px" }}>{status.active ? "Avisos activos en este dispositivo." : blocked ? "Los avisos están bloqueados. Puedes habilitarlos desde los ajustes del teléfono." : "Activa los avisos para recordar tus ejercicios."}</p>
          <button type="button" style={status.active ? secondary : btn} disabled={busy || (!status.active && blocked)} onClick={toggle}>{busy ? "Un momento…" : status.active ? "Desactivar avisos" : "Activar avisos"}</button>
        </>}
      {message && <p role="status" style={{ ...text, margin: "8px 0 0" }}>{message}</p>}
    </section>
  );
}
