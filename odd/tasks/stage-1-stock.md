# Etapa 1: stock

Proceso 6 de `docs/kyp-process.md` (referencia, no verdad absoluta). Rama `feat/stage-1-stock`, sobre `feat/stage-0-actions`.
Definición cerrada con la usuaria (L1-L15); las decisiones técnicas de cada tarea se consultan antes de implementarla.

## Specs

Cada spec cita la decisión del Log que la origina.

- S1 Artículo: código de 4 cifras que asigna el sistema, de 1000 a 9999, que vuelve a empezar cada año; se muestra con el año de la fecha de ingreso al final (`1247-26`). Número + año es único y nunca cambia. "quiero q los numeros tengan 4 cifras solamente para comodidad"; "siempre al final esta el ano q identifica" (L8, L10).
- S2 Buscar por las 4 cifras devuelve todos los artículos con ese número, el más nuevo primero, y después los que tienen esas cifras en el nombre; el código completo (`1247-26`) devuelve ese artículo (L21). "bastaria con buscar los primeros 4 digitos" (L9, L10).
- S3 Nombre del artículo: "el nombre no puede repetirse" (L5).
- S4 Datos del artículo: "outlet si/no, el codigo del proveedor, fecha de ingreso"; la fecha de ingreso "la pone el sistema" (L6, L7). Sin categorías: "ya no ira con categoria ni nada de eso" (L2).
- S5 Stock = artículo + talle + color + descripción opcional, con su cantidad, sin código propio: "la variante no tiene codigo propio, solo el articulo" (L6); "me gustaria mas stock q variante" (L17). No se repite talle + color + descripción en un artículo, sin distinguir mayúsculas ni espacios de más (L4, L17).
- S6 Catálogo de talles: "se crea un catalogo de talles y se usan solo esos a modo de convencion" (L12). Cada talle es de letras, números o único, y un artículo no mezcla tipos: "Sí, como proponés" (L4).
- S7 Catálogo de colores: "se crea un catalogo y solo se usan los disponibles" (L12).
- S8 Catálogo de ubicaciones: "se crea un catalogo e las ubicaciones disponibles" (L12). La ubicación es del artículo: "un mismo articulo se juntan todas las variantes en la misma ubicacion"; se elige al crearlo y se puede cambiar (L17). El muestrario no tiene trato especial: es una ubicación más si alguien la crea (L15).
- S9 Los catálogos los carga cualquier usuario desde Kation: "los catalogos se pueden crear desde cualquier usuario no por terminal" (L13).
- S10 Sin clasificar: cada artículo tiene una cantidad "sin clasificar" que no se vende; el ingreso de mercadería la aumenta (L14, L15).
- S11 Artículo nuevo: si llega algo que nunca se cargó, se crea en ese momento y recibe su código (L15: "dale").
- S12 Clasificar: pasa la cantidad indicada (1 o más, L19) de sin clasificar a su fila de stock (talle + color + descripción); las cargas suman, nunca reemplazan (L14, L15: "dale").
- S13 No se puede clasificar más de lo que hay sin clasificar (L15: "dale").
- S14 Faltantes: lo que queda sin clasificar se ve en el artículo (L15: "dale").
- S15 Corregir la cantidad de una fila de stock con lo contado (L15: "dale"). Cambiar la ubicación de un artículo (L15, L17).
- S16 Solo se vende lo que está en stock con talle y color; lo sin clasificar nunca se ofrece (L14).
- S17 Las pantallas funcionan en celular y en computadora (L15).

Fuera de esta etapa: fotos (dependen del hosting), reservas (etapa 2), etiquetas.

## Tasks

| ID  | Specs           | Qué                                                                                                                          | Ruta   | Commit           |
| --- | --------------- | ---------------------------------------------------------------------------------------------------------------------------- | ------ | ---------------- |
| T1  | S1, S3-S8, S10  | Tablas: catálogos de talles, colores y ubicaciones; artículos; stock; con sus reglas en la base                              | worker | 44157c9, c8d474b |
| T2  | S1-S16          | Operaciones de stock en el servidor (crear catálogos y artículos, buscar, ingreso, clasificar, corregir, mover), con pruebas | —      | —                |
| T3  | S17             | Base de las pantallas: app web, login con Google, navegación (decisiones a consultar)                                        | —      | —                |
| T4  | S2, S9-S15, S17 | Pantallas de stock: catálogos, artículos, ingreso, clasificar, corregir y mover                                              | —      | —                |

## Log

- L1 "todo el proceso 6 pero definamos correctamente todo antes". Sobre la validación con quien controla el stock: "la idea es ir definiendo ahora".
- L2 Artículo: código "se carga manualmente el que se quiera"; categorías: "ya no ira con categoria ni nada de eso"; nombre: "Puede repetirse"; clasificación (temporada, outlet, fecha de ingreso, código del proveedor): "nose" → por ahora ninguna; cada dato entra cuando un proceso lo necesite (por ejemplo outlet con despacho).
- L3 Código del artículo: "No, es único (recomendado)". Colores: "Se escriben a mano"; listas: "ya no va a haber lista". Talles: a mano, "pero no me gustaria mezzclar numero sy letras, q decis vos?".
- L4 Talles: tipo de talle por artículo (letras, números o único) y el sistema no deja mezclarlos: "Sí, como proponés"; talles en mayúsculas. XXL → 2XL y XXXL → 3XL al cargar: "Sí, convertir". Misma variante (talle + color) dos veces en un artículo, sin importar mayúsculas ni espacios: "Sí, impedirlo".
- L5 Revisión de L2: nombre del artículo "el nombre no puede repetirse" (reemplaza "Puede repetirse"). Código: "hay algun estandar o convencion que podamos definir para que sea de utilidad y no solo un numero random?" (pendiente). Clasificación: "que seria el dato de clasificacion?" (pendiente).
- L6 Código: "estaria bueno q sea de utilidad para la gente que trabaja en la empresa pero la variante no tiene codigo propio, solo el articulo". Clasificación: "entonces si van a haber de esos datos, outlet si/no, el codigo del proveedor, fecha de ingreso".
- L7 Fecha de ingreso: "la pone el sistema". Código año + número: "siento q es poco util q todo empiece con 26" (descartado; pide otras convenciones).
- L8 Código del artículo: "quiero q los numeros tengan 4 cifras solamente para comodidad". Número de 4 cifras que asigna el sistema, de 1000 a 9999 (hasta 9.000 artículos), único y que nunca cambia.
- L9 Sufijo de año: "podria tener 26 al final pero no se usaria, bastaria con buscar los primeros 4 digitos". El código se muestra como `1247-26`: las 4 cifras identifican y son lo que se busca; el `-26` son los dos últimos dígitos del año de la fecha de ingreso, calculados (no se cargan ni se guardan aparte).
- L10 Aclaración de L9: "no para ver la antiguedad pero por ano no hay mas de 10k articulos pero por las dudas siempre al final esta el ano q identifica". El año forma parte de la identidad: la numeración vuelve a empezar cada año (1000-9999 por año, hasta 9.000 artículos por año); `1247-26` y `1247-27` son artículos distintos; número + año es único. El año sale de la fecha de ingreso. Buscar por las 4 cifras puede devolver uno por año, el más nuevo primero.
- L11 Ubicación: "a manos" (texto libre, en mayúsculas). Varias ubicaciones por variante: "no" (una sola ubicación por variante). Bultos: "A" (se cargan a mano mirando el packing list).
- L12 Cambio a catálogos (reemplaza "Se escriben a mano" y "ya no va a haber lista" de L3 y L11): "lo de los talles se crea un catalogo de talles y se usan solo esos a modo de convencion"; "los colores tambien se crea un catalogo y solo se usan los disponibles"; "la ubicacion tambien se crea un catalogo e las ubicaciones disponibles". Bultos: "lo de los bultos no lo entendi" (L11 "A" queda en revisión).
- L13 Catálogos: "los catalogos se pueden crear desde cualquier usuario no por terminal". Cualquier usuario agrega talles, colores y ubicaciones desde Kation (pantalla).
- L14 Bultos según la operación actual (texto de la usuaria: hoy se carga el total del packing list en una "variante sin atributos" oculta; al abrir se carga cada variante y se descuenta de esa; solo se vende lo que tiene talle y color; los conteos en partes se suman; propuesta de contar, etiquetar y cargar en un solo paso). Diseño acordado: cada artículo tiene una cantidad "sin clasificar" ("pondria sin sin registrar o sin clasificar o la q suene mejor"), sin registrar bultos por separado. Etiquetas: "las variantes no tienen codigo distinto dijimos" → sin etiquetas con código de variante.
- L15 Respuestas a la propuesta final: muestrario "nose eso se define quien crea el catalogo de ubicaciones, es subjetivo"; ingreso de mercadería "no entendi que tengo q responderte" (era una propuesta; se toma como aceptada: desde una pantalla se suma a lo sin clasificar); artículo nuevo "dale"; clasificar "dale pero nose porque decis desde el celular igual" (las pantallas sirven en celular y computadora); más de lo que había "dale"; faltantes "dale"; corregir una cantidad "dale"; cambiar de ubicación "dale"; fotos "dale" (para después).
- L16 T1 hecho (44157c9): tablas `sizes`, `colors`, `locations`, `articles`, `variants` con sus reglas en la base (rango 1000-9999, número + año único, año calculado de la fecha de ingreso en hora argentina, nombre único sin importar mayúsculas, cantidades nunca negativas, talle del tipo del artículo, no se borra nada en uso). `bun test`: 38 pass.
- L17 Color: "a lo mejor color no deberia existir y deberia reemplazarse por variante o alguna similar porque hay algunas prendas q tienen estampado o dibujos"; elegida "B": color del catálogo + descripción libre opcional. Ubicación: "no se si asociarle el lugar ya que un mismo articulo se juntan todas las variantes en la misma ubicacion" → la ubicación es del artículo. Nombre: "me gustaria mas stock q variante" → cada fila talle + color + descripción se llama stock (tabla `stock`). Detalles propuestos y aceptados ("dale"): ubicación elegida del catálogo al crear el artículo y cambiable; descripción opcional, sin distinguir mayúsculas ni espacios de más; fila de stock única por talle + color + descripción dentro del artículo. No commitear hasta que la usuaria diga "seguí" o "dale" con la próxima tarea.
- L18 Ajuste de T1 por L17 (commit c8d474b tras "segui"): tabla `variants` → `stock` sin ubicación y con `description` (vacía = sin descripción); `articles.location_id` obligatorio; fila única por artículo + talle + color + descripción sin distinguir mayúsculas ni espacios. `bun test`: 43 pass.
- L19 Clasificar con cantidad: "B" (se puede clasificar "5 de M Rosa" de una vez, o de a una poniendo 1). Número del artículo: si dos personas crean a la vez, el servidor evita repetir el número sin que nadie lo note.
- L20 T2 hecho, sin commit (pendiente de "seguí"): `modules/stock/` con las operaciones y rutas `/api/stock/*` (todas piden sesión), validación con Zod. Verificación independiente (Risk: item 4 concurrencia, item 2 sesión): 100 altas simultáneas dan números consecutivos sin repetir; 300 clasificaciones simultáneas nunca dejan negativos ni pierden unidades; 1064 pedidos sin sesión válida dan 401. Corregido después: cantidades que superan el límite y caracteres NUL daban error 500; ahora 400 (`Quantity too large`, `Invalid characters`). `bun test`: 66 pass. Pendiente de decisión: la búsqueda con 4 cifras busca solo por número (un nombre con 4 cifras no se encuentra) y no acepta el código completo `1247-26`.
- L21 "eso que agregaste sin preguntarme sacalo ya que eso lo define el catalogo no el codigo": se quita la conversión XXL → 2XL (reemplaza la parte de L4); el talle se guarda como se carga, en mayúsculas. Búsqueda: "si que tambien acepte el codigo completo y B tambien": `1247-26` trae ese artículo; 4 cifras traen primero los de ese número (año más nuevo primero) y después los que tienen esas cifras en el nombre. `bun test`: 67 pass. Sin commit.
