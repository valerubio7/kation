# Arquitectura de Kation

Cómo está armado Kation por dentro. Concreta los invariantes del [README](../README.md) en piezas, datos y reglas. Todo lo que no está acá todavía no hace falta.

## Stack

| Pieza                 | Elección                                       | Por qué                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            |
| --------------------- | ---------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Lenguaje y runtime    | TypeScript sobre Bun                           | Un solo lenguaje para servidor y pantallas. Bun trae ejecutor, gestor de paquetes, workspaces y `bun test` en una sola herramienta.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                |
| Base de datos         | PostgreSQL                                     | Relacional y con transacciones, así el cambio y su registro se guardan juntos o no se guarda ninguno. Tiene _row-level security_ para aislar empresas.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| Validación            | Zod                                            | El esquema de entrada de cada acción sirve dos veces: valida lo que manda una persona y describe la herramienta que usa un agente. Es el invariante 2 hecho código.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                |
| Framework HTTP        | Hono                                           | Corre nativo en Bun, es chico y valida con Zod. Su cliente tipado deja que las pantallas llamen a la API sin escribir los tipos dos veces.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| Acceso a datos        | Drizzle ORM, conector `postgres`               | Se escribe casi como SQL, con tipos. El conector propio de Bun no sirve: la herramienta de Drizzle que aplica los cambios no lo soporta, así que se usa un solo conector, el más probado. Define las políticas de _row-level security_ junto a cada tabla y genera las migraciones (`drizzle-kit`). Mientras se desarrolla no hay archivos de migración: `bun run db:reset` borra la estructura de la base local y la recrea entera con lo que genera `drizzle-kit export` (`push` no sirve: crea las reglas de separación vacías). Antes de salir a producción se genera una sola migración inicial, y desde ahí cada cambio es un archivo de migración revisado. |
| Pantallas             | React + Vite, TanStack Router y TanStack Query | Pantallas internas detrás de login: no necesitan render en servidor. Rutas tipadas y caché de datos sin armarla a mano.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            |
| Login                 | Better Auth, con "Entrar con Google"           | Librería TypeScript que guarda usuarios y sesiones en nuestra propia base, sin servicio externo. El equipo ya usa cuentas de Google: nadie maneja contraseñas y no hace falta mandar emails. Solo resuelve identidad: empresas, membresías y roles son tablas nuestras, porque los roles están atados a las acciones.                                                                                                                                                                                                                                                                                                                                              |
| Formato y linter      | Biome                                          | Una sola herramienta para las dos cosas, casi sin configuración. Los tipos los sigue chequeando TypeScript.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| Base para desarrollar | PostgreSQL 18 con Docker Compose               | Todos levantan la misma versión con un comando, y borrarla para empezar de cero es otro.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           |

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
│   └── <modulo>/     # un tema del negocio; plano al inicio, capas cuando crezca
├── shared/
│   ├── actions/      # el camino único: validación → pertenencia → ejecución → registro
│   ├── auth/         # identidad: quién es el actor y en qué empresa está
│   └── db/           # conexión, migraciones, aislamiento por empresa
└── docs/
```

Es un solo proyecto: un `package.json` en la raíz y las carpetas son solo carpetas. `apps/web` tiene su propia configuración de TypeScript para que el código del navegador y el del servidor no se mezclen. Si los límites entre módulos se rompen seguido, se pasa a workspaces de Bun (un `package.json` por carpeta), sin mover nada.

Reglas:

- `apps/` no tiene reglas de negocio. Solo arma el actor y la empresa, y llama a una acción o una consulta.
- Un módulo solo se usa a través de lo que exporta. Nadie lee las tablas de otro módulo.
- Ningún código cambia datos del negocio fuera de `shared/actions`.
- Todo el código va en inglés: nombres, tablas, columnas, valores, comentarios, tests y commits. La documentación va en castellano, pero sus archivos se nombran en inglés.

## Conceptos

| Concepto | Qué es                                                                                                                                                                                                                         |
| -------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Empresa  | K y P, y más adelante cada tienda clienta. Todo dato del negocio pertenece a una.                                                                                                                                              |
| Persona  | Un usuario humano. Puede pertenecer a varias empresas. Entrar con Google solo prueba quién es: sin una membresía dada de alta en una empresa, no ve ni hace nada.                                                              |
| Agente   | Un actor de IA con identidad propia dentro de **una** empresa. Todavía no existe: entra en la etapa 4, junto con la aprobación humana.                                                                                         |
| Acción   | Algo que cambia el sistema: "confirmar pedido", "cargar stock". Lo que pasa solo no es una acción: o se calcula (un pedido Listo) o es consecuencia de una acción ya registrada (la boleta sale porque alguien cerró el vivo). |
| Consulta | Algo que solo lee.                                                                                                                                                                                                             |
| Registro | La constancia de cada intento de acción y su resultado.                                                                                                                                                                        |

## El camino único de una acción

Cada módulo declara sus acciones así (ilustrativo):

```ts
export const confirmOrder = defineAction({
	name: "orders.confirm",
	input: z.object({ orderId: z.string() }),
	run: async (input, ctx) => {
		/* business rule only */
	},
});
```

`shared/actions` es lo único que las ejecuta:

```
execute(action, input, actor, company)
  1. valida input contra el esquema       → inválido: se registra "invalid" y se corta
  2. ¿el actor pertenece a la empresa?    → no: se registra "denied" y se corta
  3. en una transacción: run() + registro "done"
  4. si run() falla: se deshace y se registra "failed"
```

No hay roles ni acciones sensibles: quien pertenece a la empresa puede hacer cualquier acción. Casi todas las personas del equipo hacen de todo, y un sistema de roles sería burocracia.

## Registro

Una tabla, escrita solo por `shared/actions`. Nunca se modifica ni se borra.

| Campo                    | Contenido                                      |
| ------------------------ | ---------------------------------------------- |
| `company_id`             | En qué empresa pasó.                           |
| `actor_type`, `actor_id` | Persona (`person`) o agente (`agent`), y cuál. |
| `action`                 | Nombre, por ejemplo `orders.confirm`.          |
| `input`                  | Los datos con que se pidió.                    |
| `status`                 | `invalid`, `denied`, `done`, `failed`.         |
| `result`                 | Resultado o error.                             |
| `created_at`             | Cuándo.                                        |

## Multiempresa

- Toda tabla del negocio tiene `company_id`.
- PostgreSQL aplica _row-level security_ en esas tablas: cada transacción fija la empresa actual y la base solo deja ver y tocar sus filas.
- La aplicación se conecta con un usuario de base sin permiso para saltear esa regla.

Así, un olvido en una consulta devuelve vacío en vez de datos de otra empresa.

La empresa actual la fija solo `withCompany` (`shared/db/client.ts`). La protección depende de eso: ningún otro código llama a `set_config('app.company_id', …)` ni arma SQL con texto que venga de una persona o de un agente.

## Reservas de stock

Sumar una prenda a un pedido la reserva al instante, y en el vivo dos personas pueden cargar la última unidad al mismo tiempo. La reserva se hace en la misma transacción que suma la prenda, con un chequeo en la base que no deja reservar más de lo disponible: de dos cargas simultáneas gana una y la otra ve la prenda agotada. Nunca se chequea primero y se reserva después.

## Agentes

Entran en la etapa 4.

- Un agente es un actor más: tiene empresa y registro propio.
- Sus herramientas son las acciones y consultas, generadas a partir de los mismos esquemas.
- Lo que propone lo aprueba una persona antes de que pase.

## Consultas

Las consultas también exigen pertenecer a la empresa y quedan aisladas por empresa, pero no se registran. Si una consulta resulta sensible, se registra cuando aparezca esa necesidad.

## Lo que todavía no existe

Cada pieza entra cuando aparece la necesidad que dice la columna de la derecha.

| Pieza                                   | Entra cuando                                                                                                                                                                                                                                    |
| --------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Worker y cola de tareas                 | Se construyen las boletas programadas y el recordatorio del lunes (etapa 2).                                                                                                                                                                    |
| Eventos entre módulos (outbox)          | Un módulo tiene que reaccionar a lo que pasa en otro sin llamarlo directamente.                                                                                                                                                                 |
| Capas dentro de un módulo               | El módulo crece y mezclar reglas con acceso a datos empieza a molestar.                                                                                                                                                                         |
| Módulos opcionales por empresa          | Una empresa necesita algo que otra no.                                                                                                                                                                                                          |
| Otra forma de entrar (código por email) | Alguien que tiene que usar Kation no tiene cuenta de Google, por ejemplo una tienda clienta.                                                                                                                                                    |
| Aprobación humana                       | Un agente empieza a actuar (etapa 4) o aparece una acción que no debe pasar sin que otra persona la vea. Ya pensado: solo aprueba una persona, nunca un agente; al aprobar se ejecuta contra el estado actual; el registro guarda quién aprobó. |
| Roles                                   | Algo solo lo pueden hacer ciertas personas.                                                                                                                                                                                                     |
