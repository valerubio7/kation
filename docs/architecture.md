# Arquitectura de Kation

Cómo está armado Kation por dentro. Concreta los invariantes del [README](../README.md) en piezas, datos y reglas. Todo lo que no está acá todavía no hace falta.

## Stack

| Pieza                 | Elección                                       | Por qué                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| --------------------- | ---------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Lenguaje y runtime    | TypeScript sobre Bun                           | Un solo lenguaje para servidor y pantallas. Bun trae ejecutor, gestor de paquetes, workspaces y `bun test` en una sola herramienta.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| Base de datos         | PostgreSQL                                     | Relacional y con transacciones, un cambio se guarda entero o no se guarda.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| Validación            | Zod                                            | El esquema de entrada de cada acción sirve dos veces: valida lo que manda una persona y describe la herramienta que usa un agente. Es el invariante 2 hecho código.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| Framework HTTP        | Hono                                           | Corre nativo en Bun, es chico y valida con Zod. Su cliente tipado deja que las pantallas llamen a la API sin escribir los tipos dos veces.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| Acceso a datos        | Drizzle ORM, conector `postgres`               | Se escribe casi como SQL, con tipos. El conector propio de Bun no sirve: la herramienta de Drizzle que aplica los cambios no lo soporta, así que se usa un solo conector, el más probado. Genera las migraciones (`drizzle-kit`). Mientras se desarrolla no hay archivos de migración: `bun run db:reset` borra la estructura de la base local y la recrea entera (después, `bun run db:seed` carga artículos de ejemplo) con lo que genera `drizzle-kit export`. Ajustes empieza vacío: sin montos, cuentas ni transportes. Antes de salir a producción se genera una sola migración inicial, y desde ahí cada cambio es un archivo de migración revisado. |
| Pantallas             | React + Vite, TanStack Router y TanStack Query | Pantallas internas detrás de login: no necesitan render en servidor. Rutas tipadas y caché de datos sin armarla a mano.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| Login                 | Better Auth, con "Entrar con Google"           | Librería TypeScript que guarda usuarios y sesiones en nuestra propia base, sin servicio externo. El equipo ya usa cuentas de Google: nadie maneja contraseñas y no hace falta mandar emails. Usa nuestra tabla `users`: solo pueden entrar los emails cargados ahí (`disableSignUp`), y cada uno se carga con el email ya verificado para que Google lo vincule. Las sesiones se guardan en la base (`sessions`), así dar de baja a alguien le corta el acceso.                                                                                                                                                                                             |
| Formato y linter      | Biome                                          | Una sola herramienta para las dos cosas, casi sin configuración. Los tipos los sigue chequeando TypeScript.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| Base para desarrollar | PostgreSQL 18 con Docker Compose               | Todos levantan la misma versión con un comando, y borrarla para empezar de cero es otro.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    |

Pendiente: hosting.

### Despliegue

Un solo servicio: el proceso de Bun corre Hono, que atiende la API y sirve las pantallas ya compiladas. Al estar en el mismo dominio, la sesión viaja en una cookie y no hace falta configurar CORS. Un segundo servicio aparece solo con el worker.

## Estructura

```
kation/
├── apps/
│   ├── api/          # entrada HTTP: traduce pedidos en acciones, sin reglas de negocio
│   └── web/          # pantallas del equipo
├── modules/
│   ├── clients/      # Clientas: datos, movimientos de plata (seña, pago, devolución; por transferencia o en efectivo) y saldo calculado
│   ├── settings/     # Ajustes: montos (compra mínima, envío gratis, seña), cuentas bancarias y transportes
│   ├── whatsapp/     # eco de audios: transcribe lo que manda el equipo por WhatsApp
│   └── <modulo>/     # un tema del negocio; plano al inicio, capas cuando crezca
├── shared/
│   ├── auth/         # identidad: quién es el actor
│   └── db/           # conexión y migraciones
└── docs/
```

Es un solo proyecto: un `package.json` en la raíz y las carpetas son solo carpetas. `apps/web` tiene su propia configuración de TypeScript para que el código del navegador y el del servidor no se mezclen. Si los límites entre módulos se rompen seguido, se pasa a workspaces de Bun (un `package.json` por carpeta), sin mover nada.

Reglas:

- `apps/` no tiene reglas de negocio. Solo arma el actor y llama a una acción o una consulta.
- Un módulo solo se usa a través de lo que exporta. Nadie lee las tablas de otro módulo.
- Todo el código va en inglés: nombres, tablas, columnas, valores, comentarios, tests y commits. La documentación va en castellano, pero sus archivos se nombran en inglés.

## Conceptos

| Concepto | Qué es                                                                                                                                                                                                                                                                                                                                                                                                                     |
| -------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Persona  | Un usuario humano, cuyo email está en `users`. Entrar con Google solo prueba quién es: si su email no está en `users`, no puede entrar. Solo la administradora da de alta, desde la terminal del servidor: `bun run user:add "<nombre>" <email> [teléfono]`. El teléfono es su WhatsApp con código de país (`"+54 9 11 1234-5678"`); se guarda solo con dígitos y por él se la reconoce cuando escribe al número de K y P. |
| Agente   | Un actor de IA con identidad propia. Todavía no existe: entra en la etapa 4, junto con la aprobación humana.                                                                                                                                                                                                                                                                                                               |
| Acción   | Algo que cambia el sistema: "confirmar pedido", "cargar stock". Lo que pasa solo no es una acción: o se calcula (un pedido Listo) o es consecuencia de otra acción (la boleta sale porque alguien cerró el vivo).                                                                                                                                                                                                          |
| Consulta | Algo que solo lee.                                                                                                                                                                                                                                                                                                                                                                                                         |

## Acciones

Cada acción valida sus datos de entrada con un esquema de Zod y cambia los datos dentro de una transacción. Cualquier usuario puede hacer cualquier acción: no hay roles ni acciones sensibles, porque casi todas las personas del equipo hacen de todo.

Todavía no hay una puerta única para las acciones ni registro de quién hizo qué. Ver "Lo que todavía no existe".

## WhatsApp

WAHA (el WhatsApp de K y P) avisa a `POST /webhooks/whatsapp`, que no usa sesión: solo acepta pedidos con la firma HMAC sha512 de WAHA (`X-Webhook-Hmac`), si no responde 401 y no pasa nada. El mismo número atiende a las clientas, así que solo sigue adelante quien es un usuario con ese teléfono (el remitente `@lid` se traduce a número con WAHA; el 9 de Argentina es opcional). De una clienta no se descarga, transcribe, guarda ni contesta nada.

Un audio del equipo se transcribe con Groq (`whisper-large-v3`) y no se contesta: el texto queda para el agente. Se guarda solo el texto (`whatsapp_messages`); cada mensaje se anota antes de procesarlo, así uno repetido no se vuelve a transcribir. Cada llamada a WAHA y a Groq tiene 30 segundos de tiempo límite, el cuerpo del webhook tiene tope de 1 MB (413) y el audio de 16 MB, y solo se descargan rutas `/api/files/` de WAHA (`session` solo letras, números, `-` y `_`). Si falla algo transitorio (cualquier error de WAHA al bajar el audio salvo 404, Groq con 5xx o 429, red, tiempo límite, o WAHA caído al traducir un `@lid`) se borra la anotación y se responde 500 para que WAHA reintente. Si falla algo permanente (404 del audio, 4xx de Groq, audio de más de 16 MB, transcripción vacía, respuesta ilegible, ruta inválida) la anotación queda como fallida con el motivo en `error`, se responde 200 y no se reintenta. Los textos del equipo no hacen nada por ahora.

Variables de entorno: `WAHA_URL`, `WAHA_API_KEY`, `WAHA_HOOK_HMAC_KEY` y `GROQ_API_KEY`.

En desarrollo, `compose.yaml` levanta la base, WAHA y la API (`bun run dev:api`, con `--hot` sobre el código montado). La API corre en un contenedor porque el firewall de la máquina (`ufw`) no deja que un contenedor le hable al host: en la red de Compose, WAHA avisa a `http://api:3100` y la API le habla a `http://waha:3000`. Desde la máquina, la API está en `127.0.0.1:3100` y WAHA en `127.0.0.1:3010`.

## Reservas de stock

Sumar una prenda a un pedido la reserva al instante, y en el vivo dos personas pueden cargar la última unidad al mismo tiempo. La reserva se hace en la misma transacción que suma la prenda, con un chequeo en la base que no deja reservar más de lo disponible: de dos cargas simultáneas gana una y la otra ve la prenda agotada. Nunca se chequea primero y se reserva después.

## Agentes

Entran en la etapa 4.

- Un agente es un actor más, con identidad propia.
- Sus herramientas son las acciones y consultas, generadas a partir de los mismos esquemas.
- Lo que propone lo aprueba una persona antes de que pase.

## Consultas

Las consultas también exigen ser usuario.

## Lo que todavía no existe

Cada pieza entra cuando aparece la necesidad que dice la columna de la derecha.

| Pieza                                     | Entra cuando                                                                                                                                                                                                                                          |
| ----------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Worker y cola de tareas                   | Se construyen las boletas programadas y el recordatorio del lunes (etapa 2).                                                                                                                                                                          |
| Eventos entre módulos (outbox)            | Un módulo tiene que reaccionar a lo que pasa en otro sin llamarlo directamente.                                                                                                                                                                       |
| Capas dentro de un módulo                 | El módulo crece y mezclar reglas con acceso a datos empieza a molestar.                                                                                                                                                                               |
| Multiempresa                              | Se decide ofrecer Kation a las tiendas clientas con una base compartida.                                                                                                                                                                              |
| Módulos opcionales                        | Una tienda necesita algo que otra no.                                                                                                                                                                                                                 |
| Otra forma de entrar (código por email)   | Alguien que tiene que usar Kation no tiene cuenta de Google, por ejemplo una tienda clienta.                                                                                                                                                          |
| Aprobación humana                         | Un agente empieza a actuar (etapa 4) o aparece una acción que no debe pasar sin que otra persona la vea. Ya pensado: solo aprueba una persona, nunca un agente; al aprobar se ejecuta contra el estado actual; queda anotado quién aprobó.            |
| Roles                                     | Algo solo lo pueden hacer ciertas personas.                                                                                                                                                                                                           |
| Puerta única y registro de quién hizo qué | Llegan los agentes (etapa 4) o se pide saber quién hizo qué. Lo que se haga antes no queda anotado. Ya pensado: todas las acciones entran por un mismo lugar que valida, ejecuta y anota quién, qué, con qué datos y cuándo, en la misma transacción. |
