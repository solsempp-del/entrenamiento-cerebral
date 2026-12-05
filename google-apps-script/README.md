# Sincronización con Google Sheets

La app guarda primero cada respuesta en Firebase. Si existe la variable
`VITE_SHEETS_SYNC_URL`, también envía una copia al endpoint de Google Apps Script.

## Activación única

1. Abre [script.google.com](https://script.google.com/) con la cuenta que tiene acceso al Sheet.
2. Crea un proyecto y copia el contenido de `google-apps-script/Code.gs`.
3. En **Implementar → Nueva implementación**, elige **Aplicación web**.
4. Ejecutar como: **yo**. Quién tiene acceso: **Cualquier persona**.
5. Autoriza los permisos solicitados y copia la URL terminada en `/exec`.
6. En Vercel, agrega la variable de entorno:
   `VITE_SHEETS_SYNC_URL=https://script.google.com/macros/s/.../exec`
   para Production, Preview y Development.
7. Haz un nuevo deploy de la app.

El endpoint crea automáticamente una pestaña con el nombre del menteé si no existe.
Cada respuesta usa como clave `índice de semana-día-ejercicio`, por lo que volver a
responder actualiza la fila en vez de duplicarla.

Si la variable no está configurada, la app sigue funcionando normalmente con Firebase;
simplemente no intenta sincronizar con Sheets.
