# WhatsApp: conectar y transcribir audios (eco)

Primer paso del agente del equipo: conectar el WhatsApp de K y P con WAHA, transcribir los audios de las personas del equipo y contestarles con el texto. Se trabaja en `main`, en la misma carpeta que stock. Referencias: [README](../../README.md), [arquitectura](../../docs/architecture.md), [procesos](../../docs/kyp-process.md) (proceso 7).

## Specs

- S1 Canal: "wsp se usara como canal para casi todo".
- S2 WAHA: "no vamos a usar la api de wsp vamos a usar waha".
- S3 Primero: "lo primero seria conectar wsp y trasncirbir audios".
- S4 Agente del equipo (contexto; no entra en esta tarea): "las personas q usen el sistema tengan un agente q pueden usar para facilitarles tareas no solo va a estar en atencion al publico. por ejemplo algo q me imagino es q la gente encargada del stock pueda ejecutar cambios en el sistema mandando un audio por wsp o los datos necesarios".
- S5 Mismo número: a "¿El agente interno y la atención a clientas usan el mismo número de WhatsApp?", "El mismo número".
- S6 Transcripción: a "¿Dónde se transcriben los audios?", "API externa".
- S7 Audios: a "¿Se guardan los audios después de transcribirlos?", "Solo el texto".
- S8 Número para desarrollar: a "¿Con qué número desarrollamos el eco?", "El de K y P".
- S9 Eco, propuesto y aprobado ("Sí, arrancá"): "Alguien del equipo manda un audio al número → WAHA avisa a la API → la API lo reconoce como usuario → transcribe → le contesta con el texto transcripto." Queda afuera: "el agente, las acciones por WhatsApp y la atención a clientas."
- S10 Origen: el webhook se acepta solo con la firma HMAC sha512 de WAHA (`X-Webhook-Hmac`, clave `WAHA_HOOK_HMAC_KEY`); si no, 401 y nada cambia.
- S11 Clientas: si el remitente no es un usuario con ese teléfono, no se descarga, transcribe, guarda ni contesta nada. El remitente `@lid` se traduce a número con WAHA; el número coincide con o sin el 9 de Argentina.
- S12 Decisiones (T3): modelo "whisper-large-v3 (recomendado)"; repetidos "Anotar cada mensaje (recomendado)"; textos del equipo "Nada por ahora (recomendado)"; respuesta "Citando el audio (recomendado)".

## Tasks

| ID  | Specs          | Qué                                                                                                               | Ruta   | Commit  |
| --- | -------------- | ----------------------------------------------------------------------------------------------------------------- | ------ | ------- |
| T1  | S2, S5, S8     | WAHA en `compose.yaml`: sesión guardada, webhook hacia la API, clave de acceso; Katia vincula el número con el QR | inline | 0db9bda |
| T2  | S9             | Reconocer a la persona por su número: dónde se guarda el número y cómo se carga                                   | inline | 857f76a |
| T3  | S3, S6, S7, S9 | Webhook: comprobar que viene de WAHA, filtrar, transcribir, guardar el texto y contestar; con pruebas             | worker | 970d9fc |
| T4  | S9             | Prueba real: un audio desde el teléfono de alguien cargado recibe su transcripción                                | inline | —       |

## Log

- L1 (2026-12-09) "estoy pensando en la parte agentica si podemos avanzar algo respecto a eso o aun nada?"
- L2 "no vamos a usar la api de wsp vamos a usar waha. ademas las personas q usen el sistema tengan un agente q pueden usar para facilitarles tareas no solo va a estar en atencion al publico. por ejemplo algo q me imagino es q la gente encargada del stock pueda ejecutar cambios en el sistema mandando un audio por wsp o los datos necesarios"
- L3 Respuestas: mismo número para el equipo y atención; cambios por audio "Depende de la acción" (consultas directo, acciones con confirmación; es para el agente, no para el eco); arrancar "Al cerrar la etapa 1"; primera tarea del agente "lo mismo q se puede hacer desde el panel web".
- L4 "lo primero seria conectar wsp y trasncirbir audios. wsp se usara como canal para casi todo"
- L5 Respuestas: "se puede hacer en un worktree?"; transcripción "API externa"; audios "Solo el texto"; documentar el plan "Todavía no".
- L6 Worktree "Sí, arrancá"; número para desarrollar "El de K y P".
- L7 Investigado: desde WAHA 2026.6.1 todo lo de Plus está gratis en Core. El remitente puede llegar como `@lid` (identificador anónimo) en vez de `@c.us` con el número; WAHA traduce con `GET /api/{session}/lids/{lid}`. El webhook se puede firmar con HMAC sha512 (`X-Webhook-Hmac`). Groq transcribe con API compatible con OpenAI: `whisper-large-v3` (USD 0,111/hora, 10,3% de error) o `-turbo` (USD 0,04/hora, 12%); acepta `ogg`.
- L8 Riesgo por S5 y S8: WAHA recibe todos los mensajes de clientas. Nada de una clienta se descarga, transcribe ni contesta. WAHA guarda los archivos recibidos en su almacenamiento: revisar en T1 cuánto tiempo los guarda.
- L9 T1: motor "WEBJS (recomendado)". WAHA borra los archivos recibidos a los 180 segundos si no se monta `/app/.media`: no se monta. Imagen fija `devlikeapro/waha:latest-2026.11.1`, puerto `127.0.0.1:3010` (el 3000 está ocupado). En la máquina corría `kyp-platform-waha-1` (GOWS); a "¿está vinculado al número de K y P?", "Sí, y kyp-platform se deja": se detuvo el contenedor y Katia desvincula ese dispositivo desde el teléfono. El worktree usa la base `kation_whatsapp` (creada en el mismo Postgres) y la API en el puerto 3200.
- L10 "podemos seguir esto en main?", "pense q main estaba actualizada", "sin worktree": main ya tenía todo (`4bf8559`). Se pasa a `main` en la carpeta `kation`, se borran el worktree, la rama `feat/whatsapp-echo` (sin commits) y la base `kation_whatsapp`. Se usan la base y el puerto de siempre (3100); el webhook apunta a `http://host.docker.internal:3100/webhooks/whatsapp`.
- L11 Conectar ahora ("Conectar ahora"). El contenedor se apagó una vez (exit 143, lo detuvieron desde afuera): se agrega `restart: unless-stopped`. El dashboard daba 401 hasta cargarle la clave de la API. "listo ya quedo": sesión `default` en `WORKING`, webhooks configurados hacia la API (que todavía no tiene la ruta). T1 verificada, sin commit.
- L12 T2: dónde va el número, "Columna phone en users (recomendado)". Opcional en `user:add "<nombre>" <email> [phone]`; se guarda solo con dígitos (10 a 15), único, con regla en la base (`users_phone_digits`). Se aplicó con "db:reset (lo de siempre)" + `db:seed` (no había usuarios cargados). RED observado (10 fallas), después 144 pruebas pasan y `bun run check` pasa. Pendiente: cambiar el número de alguien ya cargado (hoy: borrar y volver a cargar).
- L13 Valentin cargado con `5492604339734`. Clave de Groq verificada (200, ambos modelos). Decisiones de T3 en S12. T3 se delega a un worker por el tope de contexto.
- L14 T3 hecha por el worker: `modules/whatsapp/`, ruta `POST /webhooks/whatsapp`, tabla `whatsapp_messages`; RED 9 fallas, después 153 pruebas pasan. Verificador independiente (riesgo 2): S3, S6, S7, S9-S12 cumplidas, sin bloqueantes. Se arregló su advertencia 1 (firma con caracteres de más se aceptaba: ahora exige 128 hex; RED 1 falla, GREEN). Quedan como advertencias bajas: si el proceso se cae entre anotar y contestar, ese audio queda sin respuesta; sin tope de tamaño del audio; transcripción vacía sin control. Falta `WAHA_URL` en `.env` para T4.
- L15 "lo de trasncripcion es para todo los audios que lleguen no solo los del equipo". Preguntas abiertas: si se le contesta a la clienta, si su audio puede ir a Groq y su texto guardarse con su número, y qué pasa con sus textos. Después: "bueno mejor lo hacemos luego". Queda pendiente; S11 sigue vigente hasta decidirlo.
- L16 "dale": T3 commiteada (`970d9fc`). Revisión nativa (riesgo, resiliencia, confiabilidad) aprobada y cerrada, linaje `review-509c08d27ff20087`. Hallazgos no bloqueantes para después: sin tope de tamaño del cuerpo ni del audio; sin timeouts en llamadas a WAHA y Groq; un anotado queda trabado si el proceso se cae; un 5xx momentáneo al traducir un `@lid` ignora el audio para siempre; errores permanentes (404, 4xx de Groq, texto vacío) se reintentan; respuesta perdida puede duplicarse; el log no dice qué mensaje falló.
