import {useState,useEffect} from "react";
import {defaultSettings,readSettings,writeSettings,registrationStatus,deviceSupported,activateDevice,deactivateDevice,refreshDevice,localZone,listen} from "./freeReminderApi";
const navy="#0f243e", coral="#dd6d60";
const card={border:"1px solid #e6e0da",borderRadius:10,background:"#fff",padding:"12px",marginBottom:12};
const p={fontSize:13,color:"#666",lineHeight:1.45,margin:"6px 0"};
const btn={background:coral,color:"#fff",border:0,borderRadius:7,padding:"8px 12px",cursor:"pointer",fontSize:13};
const input={fontSize:14,padding:"6px",border:"1px solid #ccc",borderRadius:6,marginLeft:6};
export function ReminderDeviceCard({menteeId}){
 const [s,setS]=useState(null),[status,setStatus]=useState(null),[time,setTime]=useState("19:00"),[busy,setBusy]=useState(false),[msg,setMsg]=useState(""),[received,setReceived]=useState(false);
 useEffect(()=>{let alive=true,stop=()=>{};(async()=>{try{const settings=await readSettings(menteeId);
 if(!alive||!settings.enabled)return;setS(settings);
 const support=await deviceSupported();const reg=await registrationStatus(menteeId);
 if(!alive)return;setStatus({...reg,support});setTime(settings.allowCustomTime&&reg.active&&reg.time?reg.time:settings.time);
 if(reg.active&&support){
 if(Notification.permission==="granted")void refreshDevice(menteeId,settings.allowCustomTime&&reg.time?reg.time:settings.time).catch(()=>{});
 else {await deactivateDevice(menteeId).catch(()=>{});if(alive)setStatus({...reg,support,active:false});}
 }
 stop=await listen(()=>{if(alive)setReceived(true)});if(!alive)stop();
 }catch{if(alive)setMsg("No se pudieron comprobar los avisos. Vuelve a abrir la app.")}})();return()=>{alive=false;stop()};},[menteeId]);
 async function toggle(){setBusy(true);setMsg("");try{
 if(status.active){await deactivateDevice(menteeId);setStatus({...status,active:false});setMsg("Avisos desactivados.");}
 else {await activateDevice(menteeId,s.allowCustomTime?time:s.time);setStatus({...status,active:true});setMsg("Avisos activados en este teléfono.");}
 }catch(e){setMsg(e.code?"No se pudo registrar el dispositivo. Intenta otra vez.":e.message||"No se pudo activar.");}finally{setBusy(false)}}
 async function saveTime(){setBusy(true);try{await refreshDevice(menteeId,time);setMsg("Hora guardada.");}catch{setMsg("No se pudo guardar la hora.");}finally{setBusy(false)}}
 if(!s?.enabled)return null;
 return <section style={card} aria-label="Recordatorios de ejercicios">
 <strong style={{fontSize:14,color:navy}}>Recordatorios de ejercicios</strong>
 {received&&<p role="status" style={p}>Recuerda realizar tus ejercicios de hoy. <button onClick={()=>setReceived(false)}>Cerrar</button></p>}
 {!status?<p style={p}>Comprobando tu dispositivo…</p>:!status.support?<p style={p}>En iPhone o iPad, añade esta app a la pantalla de inicio y ábrela desde el icono (iOS 16.4 o posterior). En Android usa Chrome compatible.</p>:<>
 <p style={p}>{status.active?"Avisos activados en este teléfono.":"Activa los avisos si quieres recibir un recordatorio diario en tu teléfono."}</p>
 {s.allowCustomTime?<label style={p}>Hora local <input style={input} type="time" value={time} onChange={e=>setTime(e.target.value)} disabled={busy}/></label>:<p style={p}>Hora local: {s.time}</p>}
 {status.active&&s.allowCustomTime&&<button style={{...btn,background:navy,marginLeft:8}} disabled={busy||!time} onClick={saveTime}>Guardar hora</button>}
 <div style={{marginTop:8}}><button style={{...btn,background:status.active?navy:coral}} disabled={busy||!time} onClick={toggle}>{busy?"Un momento…":status.active?"Desactivar avisos":"Activar avisos"}</button></div>
 <p style={{...p,fontSize:11}}>Zona horaria del teléfono: {localZone()}. Solo se enviará un aviso por día.</p>
 </>}
 {msg&&<p role="status" style={p}>{msg}</p>}
 </section>
}
export function ReminderSettingsPanel({mentee}){
 const [s,setS]=useState(null),[registered,setRegistered]=useState(false),[busy,setBusy]=useState(false),[msg,setMsg]=useState("");
 useEffect(()=>{let alive=true;Promise.all([readSettings(mentee.id),registrationStatus(mentee.id)]).then(([v,r])=>{if(alive){setS(v);setRegistered(r.registered)}}).catch(()=>{if(alive)setMsg("No se pudo cargar la configuración.")});return()=>{alive=false}},[mentee.id]);
 async function save(){setBusy(true);try{await writeSettings(mentee.id,s);setMsg("Configuración guardada.");}catch{setMsg("No se pudo guardar.");}finally{setBusy(false)}}
 if(!s)return <section style={card}><p style={p}>{msg||"Cargando recordatorios…"}</p></section>;
 return <section style={card}><h3 style={{fontSize:15,color:navy,margin:"0 0 8px"}}>Recordatorios de ejercicios</h3>
 <p style={p}>{registered?"Hay un teléfono registrado.":"Aún no ha autorizado los avisos desde su teléfono."}</p>
 {!mentee.active&&<p style={p}>Perfil inactivo: no se enviarán avisos.</p>}
 <label style={{...p,display:"block"}}><input type="checkbox" checked={s.enabled} onChange={e=>setS({...s,enabled:e.target.checked})}/> Habilitar recordatorios</label>
 <label style={{...p,display:"block"}}>Hora local predeterminada <input style={input} type="time" value={s.time} onChange={e=>setS({...s,time:e.target.value})}/></label>
 <label style={{...p,display:"block"}}><input type="checkbox" checked={s.allowCustomTime} onChange={e=>setS({...s,allowCustomTime:e.target.checked})}/> Permitir que el menteé elija la hora</label>
 <label style={{...p,display:"block"}}><input type="checkbox" checked={s.skipCompleted} onChange={e=>setS({...s,skipCompleted:e.target.checked})}/> Omitir cuando ya registró los ejercicios</label>
 <button style={btn} disabled={busy||!s.time} onClick={save}>{busy?"Guardando…":"Guardar recordatorios"}</button>
 {msg&&<p role="status" style={p}>{msg}</p>}</section>
}
