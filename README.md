# Kation

Kation es la plataforma comercial propia de Importadora K y P. Une la operación del negocio con inteligencia artificial que observa lo que pasa, detecta oportunidades, actúa dentro de lo permitido y deriva a una persona lo que requiere criterio humano, de modo que el sistema trabaje para la gente y no al revés.

**Estado:** previo a la implementación. Sin código todavía. Este documento fija los principios que toda decisión posterior tiene que respetar; [docs/architecture.md](docs/architecture.md) los concreta en stack, estructura y piezas.

## Quién la usa

| Cuándo | Quién | Para qué |
|--------|-------|----------|
| Hoy | El equipo de K y P | Reemplazar el sistema del proveedor actual. |
| Más adelante | Las tiendas clientas de K y P | Una versión simple de la misma plataforma. |

Por la segunda fila, Kation es **multiempresa desde el inicio**.

## Invariantes

Se mantienen sin importar cómo evolucionen los módulos. Un diseño que rompe alguno está mal, aunque funcione.

| # | Invariante | Qué significa en la práctica |
|---|------------|------------------------------|
| 1 | Multiempresa | Todo dato del negocio pertenece a exactamente una empresa. El aislamiento vive en el modelo de datos, no en filtros que alguien se puede olvidar. |
| 2 | Un solo camino para toda acción | Una persona y un agente de IA hacen la misma acción (por ejemplo, "confirmar pedido") por el mismo punto de entrada, con la misma validación. No existe una "API aparte para la IA". |
| 3 | Lo sensible lleva permiso y aprobación humana | Cada acción declara quién puede ejecutarla. Las acciones sensibles pueden quedar *pendientes de aprobación* hasta que una persona decida. |
| 4 | Registro de quién hizo qué | Toda acción deja registro: empresa, actor (persona o agente), acción, datos de entrada, resultado y, si lo hay, quién aprobó. Sale del camino único del invariante 2, no de código agregado en cada función. |
| 5 | Construir solo lo que hoy hace falta | Los procesos del negocio van a cambiar. Ningún módulo, opción o abstracción existe hasta que una necesidad real lo pida. |

### El camino único de una acción

```
actor (persona | agente)
  → pide una acción, dentro de una empresa
  → chequeo de permiso          → denegado: se registra y se corta
  → ¿requiere aprobación?       → sí: queda pendiente, decide una persona
  → se ejecuta
  → se registra el resultado
```

Los invariantes 2, 3 y 4 son tres vistas de este mismo camino.

## Forma posible (hipótesis, no compromisos)

Estas áreas describen hacia dónde *podría* ir Kation. Sus nombres, límites y existencia pueden cambiar, unirse, dividirse o desaparecer.

| Área | Contenido posible |
|------|-------------------|
| Operación | Catálogo, stock, pedidos, cobros, envíos, conversaciones. |
| Ciclo comercial con IA | Memoria de cada clienta, oportunidades, agentes, tareas para personas. |
| Módulos opcionales por empresa | Ventas en vivo, compras e importación, facturación, finanzas, indicadores, contenido y publicidad. |

Nada de esta tabla se construye hasta que un proceso concreto lo necesite (invariante 5).

## Decisiones abiertas

| Decisión | Estado |
|----------|--------|
| Primer proceso a reemplazar del sistema del proveedor | Sin definir. Requiere relevar cómo usa el equipo el sistema actual. |
| Stack tecnológico | Decidido: TypeScript con Bun, PostgreSQL, Hono, Drizzle, React, Better Auth. Hosting pendiente. Ver [arquitectura](docs/architecture.md). |

## Próximo paso

Relevar con el equipo de K y P el sistema actual del proveedor: qué procesos usan a diario, cuáles duelen más y qué datos hay que migrar. Ese resultado define el primer corte, que se construye sobre el camino único de acciones descrito arriba.
