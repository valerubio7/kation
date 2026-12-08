# Kation

Kation es la plataforma comercial propia de Importadora K y P. Une la operación del negocio con inteligencia artificial que observa lo que pasa, detecta oportunidades, actúa dentro de lo permitido y deriva a una persona lo que requiere criterio humano, de modo que el sistema trabaje para la gente y no al revés.

**Estado:** previo a la implementación. Sin código todavía. Este documento describe los principios de partida; [docs/architecture.md](docs/architecture.md) los concreta en stack, estructura y piezas.

## Quién la usa

| Cuándo       | Quién                         | Para qué                                    |
| ------------ | ----------------------------- | ------------------------------------------- |
| Hoy          | El equipo de K y P            | Reemplazar el sistema del proveedor actual. |
| Más adelante | Las tiendas clientas de K y P | Una versión simple de la misma plataforma.  |

Kation se diseña hoy para **una sola empresa** (K y P). Cómo se ofrece a las tiendas clientas se decide cuando el sistema esté hecho.

## Invariantes

Son la referencia de partida: guían el diseño y se revisan si la operación muestra que alguno no sirve.

| #   | Invariante                           | Qué significa en la práctica                                                                                                                                                                                             |
| --- | ------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| 1   | Una sola empresa                     | Kation está hecho para una empresa, K y P. Cómo se ofrece a las tiendas clientas (una instalación por tienda o una base compartida) se decide cuando el sistema exista. Ver [decisiones abiertas](#decisiones-abiertas). |
| 2   | Un solo camino para toda acción      | Una persona y un agente de IA hacen la misma acción (por ejemplo, "confirmar pedido") por el mismo punto de entrada, con la misma validación. No existe una "API aparte para la IA".                                     |
| 3   | Lo sensible lleva aprobación humana  | Por ahora no hay roles ni acciones sensibles: quien es miembro puede hacer todo. La aprobación humana entra cuando un agente empiece a actuar o aparezca una acción que no deba pasar sin que otra persona la vea.       |
| 4   | Registro de quién hizo qué           | Toda acción deja registro: actor (persona o agente), acción, datos de entrada, resultado y, si lo hay, quién aprobó. Sale del camino único del invariante 2, no de código agregado en cada función.                      |
| 5   | Construir solo lo que hoy hace falta | Los procesos del negocio van a cambiar. Ningún módulo, opción o abstracción existe hasta que una necesidad real lo pida.                                                                                                 |

### El camino único de una acción

```
actor (persona | agente)
  → pide una acción
  → ¿es miembro?    → no: se registra y se corta
  → se ejecuta
  → se registra el resultado
```

Los invariantes 2 y 4 son dos vistas de este mismo camino; la aprobación del invariante 3 se suma a él cuando haga falta.

## Forma posible (hipótesis, no compromisos)

Estas áreas describen hacia dónde _podría_ ir Kation. Sus nombres, límites y existencia pueden cambiar, unirse, dividirse o desaparecer.

| Área                   | Contenido posible                                                                                  |
| ---------------------- | -------------------------------------------------------------------------------------------------- |
| Operación              | Catálogo, stock, pedidos, cobros, envíos, conversaciones.                                          |
| Ciclo comercial con IA | Memoria de cada clienta, oportunidades, agentes, tareas para personas.                             |
| Módulos opcionales     | Ventas en vivo, compras e importación, facturación, finanzas, indicadores, contenido y publicidad. |

Nada de esta tabla se construye hasta que un proceso concreto lo necesite (invariante 5).

## Decisiones abiertas

| Decisión                                              | Estado                                                                                                                                                                                    |
| ----------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Primer proceso a reemplazar del sistema del proveedor | Decidido: corte único, ver [Plan](#plan). Procesos relevados en [docs/kyp-process.md](docs/kyp-process.md): es referencia; cada proceso se valida con quien lo hace antes de construirlo. |
| Cómo se ofrece a las tiendas clientas                 | Abierta: una instalación por tienda o una base compartida (multiempresa). Se decide cuando el sistema esté hecho.                                                                         |
| Stack tecnológico                                     | Decidido: TypeScript con Bun, PostgreSQL, Hono, Drizzle, React, Better Auth. Hosting pendiente. Ver [arquitectura](docs/architecture.md).                                                 |

## Plan

Los procesos 1 a 5 de [docs/kyp-process.md](docs/kyp-process.md) forman un solo circuito (clienta → pedido → pago → despacho). Reemplazar una parte sola obligaría a cargar todo dos veces, así que PampaServers se deja **de una vez**, cuando las etapas 0 a 3 estén listas.

| Etapa | Qué                                                               | Procesos   |
| ----- | ----------------------------------------------------------------- | ---------- |
| 0     | Base: login, miembros, camino único de acciones, registro         | —          |
| 1     | Stock: artículos, variantes, carga al abrir un bulto, ubicaciones | 6          |
| 2     | Circuito de venta: clientas, vivo, pedido, cuenta, cambios        | 1, 2, 3, 4 |
| 3     | Despacho y retiro                                                 | 5          |
| —     | **Corte: se deja PampaServers**                                   |            |
| 4     | Atención por WhatsApp con agente, y reclamos                      | 7, 8       |

Decisiones pendientes que frenan una etapa:

| Decisión                                             | Frena   |
| ---------------------------------------------------- | ------- |
| Lista de colores y convención de códigos de artículo | Etapa 1 |
| Qué trae la boleta                                   | Etapa 2 |
| Tope para que atención resuelva reclamos sola        | Etapa 4 |
