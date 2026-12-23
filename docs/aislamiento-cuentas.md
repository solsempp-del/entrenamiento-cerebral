# Aislamiento de cuentas

La aplicación consulta perfiles por correo autenticado y, para cuentas nuevas, por UID. El panel de mentora requiere el UID administrativo en las reglas de Firestore. Las reglas privadas se mantienen en Firebase Console; no publiques los identificadores de los clientes en el repositorio.

Para una nueva cuenta: crea primero el usuario en Firebase Authentication; copia el UID al formulario de alta de la app. Usa el mismo correo y la contraseña temporal sugerida. Las cuentas anteriores se conservan mediante una tabla privada de UID y correo en las reglas. No modifiques esa tabla sin verificar las identidades.

El formulario no confirma ni guarda en almacenamiento local una respuesta que Firestore rechaza. Las respuestas antiguas guardadas solo de forma local no se borran. La lista histórica de perfiles en localStorage se elimina al abrir la nueva aplicación.

El administrador sigue creando y editando los planes. Los mentees leen únicamente su propio perfil y plan, y pueden escribir únicamente sus propias respuestas. El modelo de permisos debe probarse con una cuenta ficticia y una cuenta propia antes de publicarse.
