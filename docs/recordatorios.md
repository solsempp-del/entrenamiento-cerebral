# Recordatorios de ejercicios

## Uso

En el panel de mentora: **Ver → Recordatorios**. Elige días, hora local, zona horaria y si se deben omitir los avisos cuando ya hay ejercicios registrados. Guarda la configuración. Cada mentee empieza con los recordatorios desactivados.

En el teléfono: abre la app, inicia sesión y pulsa **Activar avisos**. Autoriza las notificaciones del sistema. Para desactivarlas, pulsa **Desactivar avisos**; el cierre de sesión también intenta retirar la suscripción de ese dispositivo. En iPhone/iPad se necesita una versión compatible (16.4 o posterior) y abrir la app desde el icono añadido a la pantalla de inicio.

El aviso es genérico, sin información personal o respuestas de ejercicios en la pantalla bloqueada.

## Requisitos antes de desplegar

1. Verificar que el proyecto de Firebase existente puede usar Cloud Functions de segunda generación y Cloud Scheduler (requiere el plan Blaze con facturación; configurar alertas de presupuesto antes de activarlo). Firebase no garantiza la entrega exacta al minuto. El programador revisa cada cinco minutos.
2. En Authentication, identificar el UID de la cuenta de la mentora. No utilizar la contraseña ni una cuenta de cliente.
3. En Firestore, **revisar las reglas existentes sin sustituirlas**. Las colecciones nuevas reservadas para el backend son `reminderSettings`, `reminderDevices` y `reminderDeliveries`. No deben ser legibles ni escribibles por clientes (incluidos usuarios autenticados); el SDK Admin de las funciones no depende de las reglas de clientes. Un permiso general de tipo `match /{document=**}` puede seguir concediendo acceso aunque se añada una regla más específica de denegación. Restringir cualquier permiso general y comprobar con el simulador que una cuenta mentee no puede leer/editar estos documentos. Preservar las reglas legítimas del resto de la aplicación. No desplegar reglas nuevas sin esta comprobación.
4. En Firebase Console → Configuración del proyecto → Cloud Messaging → Web Push, generar o utilizar el par de claves web push. Copiar únicamente la clave pública VAPID a Vercel; no exponer claves privadas.
5. Configurar los parámetros al desplegar las funciones del proyecto correcto:
   - `REMINDER_MENTOR_UID`: UID exacto de la mentora.
   - `REMINDER_STORAGE_CONFIRMED=true` **solo después** de verificar las reglas en el paso 3. Por defecto false; las operaciones de almacenamiento están bloqueadas.
   - `REMINDER_SEND_ENABLED=false`: mantener el envío real deshabilitado hasta hacer una prueba controlada. Por defecto false.
   - `REMINDER_APP_URL`: URL HTTPS del entorno correspondiente, incluida la ruta /.
6. Instalar las dependencias de backend (`cd functions && npm install`), desplegar con Firebase CLI tras seleccionar el proyecto correcto (`firebase deploy --only functions`). No se incluye ni se reemplaza ninguna regla de Firestore con firebase.json.
7. En Vercel, configurar `VITE_REMINDERS_ENABLED=true` y `VITE_FIREBASE_VAPID_KEY` con la clave pública. Desplegar el frontend solo cuando el backend y las reglas estén listos. Por defecto la interfaz no llama al backend.
8. Antes de habilitar el envío real, usar una cuenta y teléfono de prueba que no pertenezcan a un mentee. Verificar el registro, permisos, horarios, zona horaria, y recepción con app cerrada/abierta; hacer una prueba negativa con mentee pausado o aviso desactivado. Mantener desactivados todos los recordatorios de clientes. Después habilitar `REMINDER_SEND_ENABLED=true` en el backend y configurar los avisos individuales previa autorización de cada mentee.

## Lógica y límites

- Una única tarea programada cada cinco minutos evalúa la hora según la zona horaria de cada mentee y envía como máximo un aviso por día local (deduplicación en Firestore).
- Nunca envía si el mentee está pausado, la cuenta de autenticación está deshabilitada, no hay suscripciones activas o la semana activa no contiene ejercicios.
- Con la opción de omitir activada, los avisos se saltan si todos los ejercicios registrables de la semana están guardados sin ejercicios externos pendientes de verificar, o si un día de ejercicios verificables quedó completamente guardado y hay un registro de ese día que se hizo en la fecha local del aviso. Los ejercicios externos o sin respuesta no pueden verificarse automáticamente; en esos casos, se mantiene el aviso. Los registros previos sin hora de guardado ISO pueden comprobarse como semana completa, pero no como actividad de la fecha local.
- Si el usuario abre la app, se muestra el aviso en la interfaz; con la app cerrada, lo maneja el service worker y el sistema operativo. La entrega puede depender de la conexión, permisos, versión del sistema y configuración de ahorro de energía.
- Los tokens solo se guardan en las colecciones reservadas; se revocan al desactivar avisos, y se eliminan cuando Firebase informa que ya no son válidos. No se leen desde el cliente.
- Para detener todos los envíos, desactivar `REMINDER_SEND_ENABLED` y desplegar el backend, o pausar la tarea de Cloud Scheduler. Los avisos individuales se pueden desactivar desde el panel.
