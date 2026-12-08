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
| T3  | S1, S3     | Empresas, personas, membresías y aislamiento por empresa (decisión a consultar)               | —      | —       |
| T4  | S8         | Login con Google con Better Auth (decisión a consultar)                                       | —      | —       |
| T5  | S2, S3, S4 | `shared/actions` y tabla de registro (decisión a consultar)                                   | —      | —       |
| T6  | S2, S3, S4 | Acción real: dar de alta a una persona en la empresa                                          | —      | —       |
| T7  | S2         | Pantalla mínima para esa acción (decisión a consultar)                                        | —      | —       |

## Log

- L1 "empecemos" (2026-12-08), tras acordar el plan por etapas del README.
- L2 Decisiones: un solo proyecto (A), Biome (A), Docker Compose (A).
- L3 El puerto 5432 ya lo usa otro contenedor (`kyp-platform-postgres-1`). Kation usa el 5433 en la máquina para no chocar.
- L4 Biome 2.6 también formatea Markdown. Decisión: "A. Sí, reformatealos". Los documentos quedaron reformateados con el texto intacto.
- L5 T1 verificado: `bun run check` pasa; `docker compose up -d --wait` deja `kation-db-1` sano; `psql` en el 5433 responde PostgreSQL 18.7.
- L6 Migraciones: "para mi lo mejor es la opción a ... pero yo no quiero hacerlo mientras estoy desarrollando ahora me gusta la opción B porque yo no quiero tener más de veinte archivos de migraciones cuando salga producción". Decisión: `drizzle-kit push` en desarrollo; una sola migración inicial antes de producción y archivos desde ahí.
- L7 Roles: "por ahora no sé si me parece buena idea armar un sistema de roles, porque casi todos hacen lo mismo ... me parece innecesario ahora y despues". Acciones sensibles: "lo de acciones sensibles tambien me parece innecesario por ahora". Decisión: sin roles ni aprobación; quien pertenece a la empresa puede hacer cualquier acción. La aprobación entra con los agentes (etapa 4).
