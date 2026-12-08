# Etapa 0: base de Kation

Login, empresas, perfiles, camino único de acciones y registro. Referencias: `README.md` (invariantes, plan) y `docs/architecture.md` (decisiones técnicas). Rama `feat/stage-0-base`.
Cada decisión técnica se consulta o se explica a la usuaria antes de implementarla.

## Specs

- S1 Multiempresa: "es multiempresa desde el inicio".
- S2 Camino único: "toda acción la puede hacer una persona o un agente por el mismo camino".
- S3 Permisos y aprobación: "lo sensible lleva permisos y aprobación humana".
- S4 Registro: "queda registro de quién hizo qué".
- S5 Mínimo: "se construye solo lo que hoy hace falta, porque los procesos del negocio van a cambiar".
- S6 Idioma: "todo el codigo va en ingles".
- S7 Forma de trabajo: "vamos de a poco y cada desicion tecnica consultame o explicame".
- S8 Decisiones tomadas: TypeScript con Bun ("sera ts con bun"), login con Google, un solo proyecto, Biome, PostgreSQL 18 con Docker Compose.

## Tasks

| ID  | Specs      | Qué                                                                                           | Ruta   | Commit  |
| --- | ---------- | --------------------------------------------------------------------------------------------- | ------ | ------- |
| T1  | S5, S6, S8 | Proyecto: `package.json`, Biome, `.gitignore`, `compose.yaml` con PostgreSQL 18               | worker | 399f960 |
| T2  | S1, S8     | Conexión a la base con Drizzle; se arma junto con T3 porque sin tablas no hay nada que probar | —      | —       |
| T3  | S1, S3     | Tabla `users` (emails habilitados, compartida con el login)                                   | worker | 4fa604c |
| T4  | S8         | Login con Google con Better Auth (decisión a consultar)                                       | —      | —       |
| T5  | S2, S3, S4 | Descartada (L27): sin puerta única ni registro                                                | —      | —       |
| T6  | S2, S3, S4 | Descartada (L28): las altas son por terminal                                                  | —      | —       |
| T7  | S2         | Descartada (L28): no hace falta pantalla                                                      | —      | —       |

## Log

- L1 "empecemos" (2026-12-08), tras acordar el plan por etapas del README.
- L2 Decisiones: un solo proyecto (A), Biome (A), Docker Compose (A).
- L3 El puerto 5432 ya lo usa otro contenedor (`kyp-platform-postgres-1`). Kation usa el 5433 en la máquina para no chocar.
- L4 Biome 2.6 también formatea Markdown. Decisión: "A. Sí, reformatealos". Los documentos quedaron reformateados con el texto intacto.
- L5 T1 verificado: `bun run check` pasa; `docker compose up -d --wait` deja `kation-db-1` sano; `psql` en el 5433 responde PostgreSQL 18.7.
- L6 Migraciones: "para mi lo mejor es la opción a ... pero yo no quiero hacerlo mientras estoy desarrollando ahora me gusta la opción B porque yo no quiero tener más de veinte archivos de migraciones cuando salga producción". Decisión: `drizzle-kit push` en desarrollo; una sola migración inicial antes de producción y archivos desde ahí.
- L7 Roles: "por ahora no sé si me parece buena idea armar un sistema de roles, porque casi todos hacen lo mismo ... me parece innecesario ahora y despues". Acciones sensibles: "lo de acciones sensibles tambien me parece innecesario por ahora". Decisión: sin roles ni aprobación; quien pertenece a la empresa puede hacer cualquier acción. La aprobación entra con los agentes (etapa 4).
- L8 Separación multi-tenant: "vamos con A" (en la base, con _row-level security_ y un usuario de base sin privilegios para la app). Nombres: `companies` (la pregunta "¿por qué companies y no tenants?" quedó sin respuesta explícita; se usa `companies` y se puede renombrar).
- L9 Diseño T3: la membresía se guarda por email (`memberships.company_id`, `memberships.email`). Así se puede dar de alta a alguien antes de que entre por primera vez, y el login con Google (T4) la encuentra por su email verificado. La tabla de usuarios llega con el login.
- L10 `drizzle-kit` no soporta el conector de Bun (`To connect to Postgres database - please install either of 'pg', 'postgres', '@neondatabase/serverless' or '@vercel/postgres' drivers`). Decisión: "A", el conector `postgres` para la app y para drizzle-kit. Las herramientas no pueden crear `.env`; se le pidió a la usuaria crearlo.
- L11 `drizzle-kit push` 0.31.11 crea las políticas sin `USING` ni `WITH CHECK` (verificado con `pg_get_expr`); `drizzle-kit export` las genera bien. Decisión: "A. Reconstruir la base de desarrollo" con `bun run db:reset`. `.env` y `.env.example` creados por la usuaria.
- L12 T2/T3 implementados: `bun run check` pasa; `bun test` 6 pass. `reset.ts` rechaza bases que no sean locales (prueba agregada después del código, sin RED observado). Las pruebas vacían las tablas de la base local; decisión: "B. Dejarlo así" (después de las pruebas se vuelve a correr `bun run setup`).
- L13 Verificación independiente (Risk: item 2): S1, S5, S6, S8 cumplidos; aislamiento probado con SELECT, INSERT, UPDATE, DELETE, mover filas, pool y concurrencia. Corregido: `reset.ts` ignoraba `?host=` en la URL; `setup.ts` aceptaba nombre o email en blanco. Agregadas sus pruebas y las de UPDATE/DELETE/mover/transacción/rol. `bun test`: 13 pass.
- L14 Revisión nativa (lentes risk y reliability) aprobada sobre 4fa604c, lineage `review-f65a22124dbad685`. Hallazgos no bloqueantes para trabajo posterior: R1-001 el email de la membresía no se normaliza en la base (relevante para T4); R3-init-sql-existing-volume el rol `kation_app` solo se crea con un volumen nuevo; R3-setup-race dos `setup` simultáneos podrían crear dos empresas; R3-setup-test-destructive-unguarded la prueba de setup vacía la base que indique `DATABASE_ADMIN_URL` sin chequear que sea local.
- L15 Corte de revisión: T1-T3 suman ~1.280 líneas en 7 commits (la mayoría documentación). Si se publica, conviene separar los commits de documentación de los de código.
- L16 Cambio de arquitectura: "podemos disenar el sistema individualmente, siento q hacelro multitenant ahora no es conveniente, cuando tengas el sistema hecho ahi podemos tomar la desicion". Decisión: "Sí, sacalo". Kation es para una sola empresa: se borran `companies`, las reglas de separación, `withCompany` y el usuario `kation_app`; queda `members` (emails habilitados) y un solo `DATABASE_URL`. Cómo se ofrece a las tiendas (una instalación por tienda o base compartida) queda como decisión abierta.
- L17 T3b hecho: tabla `members`, un solo `DATABASE_URL` (usuario `kation`), sin `init.sql` ni reglas de separación. Volumen de desarrollo recreado. `bun run check` pasa; `bun test` 5 pass. Falta que la usuaria actualice `.env` y `.env.example`.
- L18 "mebers no, poner users o no?". Decisión: "Sí, una sola tabla users": `members` pasa a `users`, la misma tabla que va a usar el login. En T4 se confirma que Better Auth use usuarios cargados de antemano y no cree usuarios nuevos; si no se puede, se vuelve a consultar.
- L19 Better Auth 1.7.30 (investigado): una sola tabla `users` funciona con `user.modelName`/`usePlural`, `socialProviders.google.disableSignUp: true` rechaza emails desconocidos (`?error=signup_disabled`), y un usuario cargado de antemano se vincula al entrar con Google si tiene `email_verified = true`. Tablas extra: `sessions`, `accounts`, `verifications`. Decisiones: sesiones "En la base (recomendado)"; nombre "Pedir nombre y email (recomendado)": `bun run setup "<name>" <email>`.
- L20 T4 hecho: Better Auth 1.7.30 + Hono en `apps/api/server.ts` (puerto 3000, `bun run dev`); tablas `users`, `sessions`, `accounts`, `verifications`; `users.email` en minúsculas por constraint. Verificación independiente (Risk: item 2): ningún camino de `/api/auth/*` crea usuarios o sesiones para emails que no están en `users`. Pruebas de regresión del flujo real de Google con solo el token de Google simulado. `bun test`: 14 pass. Falta: que la usuaria cree la credencial de Google y pruebe el login real. Antes de producción: `BETTER_AUTH_URL` con https y límite de pedidos activo.
- L21 Revisión nativa de T4 (f164d9c) aprobada, lineage `review-b61063d2fd5a3369`. Corregido después: las pruebas que vacían `users` se niegan a correr contra una base no local (`shared/db/local.ts`, compartido con `db:reset`), y la prueba de registro con contraseña ya no depende del orden. Pendiente para producción: tokens de Google guardados sin cifrar (R1-oauth-tokens-plaintext) y puerto fijo 3000 (R3-server-hardcoded-port).
- L22 Revisión nativa de toda la rama (desde 0b54b8a) aprobada, lineage `review-fdd2e5144fd18dd3`. Corregido: el chequeo de base local trataba `?host=` vacío como local. Pendientes no bloqueantes: `db:reset` no verifica que `drizzle-kit export` devuelva SQL; las dos pruebas que vacían `users` dependen de que `bun test` corra los archivos de a uno; carrera de `setup`; tokens sin cifrar; puerto fijo.
- L23 La usuaria corrió `bun run setup "Valentin" rubiovalentin01` y se creó un usuario con un email inválido. Corregido: `setup` rechaza emails sin la forma `algo@algo` con `Invalid email: <email>`. `bun run dev` falló con `EADDRINUSE`: el puerto 3000 lo usa el contenedor `kyp-platform-api-server-1`.
- L24 Puerto: "Tomarlo de BETTER_AUTH_URL, usar 3100". El servidor escucha en el puerto de `BETTER_AUTH_URL` (resuelve R3-server-hardcoded-port). Local: `http://localhost:3100`.
- L25 Login real verificado por la usuaria: con `rubiovalentin01@gmail.com` cargado por `setup`, Google devolvió a `/api/auth/get-session` con sesión válida y `emailVerified: true`, sin crear un usuario nuevo. Antes falló con `redirect_uri_mismatch` hasta que la URI de Google quedó en el puerto 3100. Falta la prueba de rechazo con otra cuenta de Google.
- L26 Prueba de rechazo real: "lo acabo de probar y dio error como corresponde". `.env.example` solo tiene nombres ("solo los nombres asi q subilo"). Revisión nativa de toda la rama aprobada (lineage `review-0c5680c74470918f`); rama subida a `origin/feat/stage-0-base`. Pendiente: `.env.example` dice puerto 3000 y tiene que decir 3100 (R3-env-example-port-mismatch; lo edita la usuaria).
- L27 Registro: "es necesario tener logs ahora? prefiero q no, cuando quiera mas adelante podria ser". Advertida de que lo hecho antes no queda anotado, eligió "Sacarlo por ahora". Sin registro ni puerta única: T5 se descarta; cada acción valida con Zod y guarda en una transacción.
- L28 Altas: "tampoco vamos a implementar eso, por ahora solo desde la terminal en el servidor yo como admin soy quien va a dar de alta a alguien". Decisión: "Sí, user:add". `bun run setup` se reemplaza por `bun run user:add "<name>" <email>`, que se usa todas las veces que haga falta; email repetido: `User already exists: <email>`. T6 y T7 descartadas. La etapa 0 queda completa: login con Google y altas por terminal.
