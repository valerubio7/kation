# Etapa 2: circuito de venta

Procesos 1 a 4 de `docs/kyp-process.md` (referencia, no verdad absoluta): clientas, vivo, pedido, cuenta y cambios. Sobre `main`.
Primero se define todo con la usuaria, de a tandas; después se diseña pantalla por pantalla (como en la etapa 1, L27 de `stage-1-stock.md`) y recién ahí se programa.

## Specs

- S1 Precio de lista en el artículo: todas sus variantes valen lo mismo ("si en el articulo", L2).
- S2 El artículo tiene además un precio de outlet ("si", L2).
- S3 Una clienta tiene a lo sumo un pedido Abierto; se crea solo al cargarle la primera prenda. Despachar una parte lo divide en dos: lo que sale pasa a Listo y lo que queda sigue Abierto (L2, L3 "joya").
- S4 Reserva: cargar una prenda en un pedido no baja el stock de la variante (es lo que hay en la estantería). Lo que se puede vender es stock − reservado, y la base lo controla en el mismo paso en que reserva: si dos personas cargan la última prenda a la vez, solo una se la queda. El stock baja cuando despacho saca las prendas (L3, L4 "la primera opcion").
- S5 Cada prenda del pedido guarda el precio al que se vendió (el de lista y, si hubo, el del vivo); si después cambia el precio de lista, el pedido no cambia ("si", L2).
- S6 Si se carga la misma variante otra vez en el mismo vivo, se suma la cantidad en la misma línea; en otro vivo va en una línea aparte (L3 "si").
- S7 Alta rápida: nombre, teléfono y usuario de TikTok, obligatorios. La verificación de emprendedora (foto o captura) no se guarda (L6 "si").
- S8 Teléfono en un solo formato (`549` + característica + número) sin importar cómo se escriba; no se repite entre clientas (L6 "si").
- S9 Usuario de TikTok sin @ y en minúsculas; no se repite (L6 "si").
- S10 La seña de $50.000 se registra como un pago más (monto, cuenta bancaria, fecha, número de operación y foto); Cuenta y cobro se arma junto con Clientas, antes del Vivo (L6 "si").
- S11 Nombre: "nombre y apellido no son dos campos disintos, es un solo campo nombre q incluye ambos" (L6). Datos para completar el alta: "dni y cuit. condicion iva, prov, cod ppostal, localidad, retira en local o envio" (L6). DNI y CUIL/CUIT: "es dni y cuil o cuit. el dni se podria calcular del segundo o no?" (L7): un solo campo CUIL/CUIT de 11 números y la app revisa el número de control; el DNI no se carga, se calcula (los 8 del medio) y se muestra en la ficha; sin caso aparte para CUIT de empresa (L7, L9). Condición de IVA de una lista cerrada (Consumidora final, Monotributista, Responsable inscripta, Exenta); provincia de la lista de las 24 (L5, L6).
- S13 Vivo: se abre con un botón, toma fecha y hora solas; hay un solo vivo abierto a la vez (L10 "si").
- S14 Precio del vivo: una vez por artículo en ese vivo, vale para todas sus variantes; el outlet tiene su propio precio del vivo; sin precio del vivo se vende al de lista (o al de outlet); se ve el de lista tachado, el del vivo y el porcentaje (L10 "si").
- S15 Sin disponibles la variante figura "Agotado" y no se puede cargar (L10 "si").
- S16 Desde la pantalla del vivo no se hace el alta rápida ("por ahora no", L10). Sin aviso de deuda vencida al cargar ("no eso no", L10).
- S17 Carga de una venta en el vivo ("vamos a hacerlo con a y b como dijiste", L12): A, se fija una vez la prenda que muestra la conductora y cada venta es clienta + variante; B, una sola caja de texto: `mar m ne` + Enter carga a la clienta cuyo usuario empieza con "mar" la variante M Negro (flechas si hay más de una coincidencia), `x2` para la cantidad, `out` para outlet; Agotado se ve antes de Enter y no carga; las últimas cargas quedan al costado y se pueden deshacer.
- S18 Catálogo de cuentas bancarias (alias o CBU y titular), una marcada como activa, se cambia con un toque (L14 "dale").
- S19 Registrar un pago: monto, cuenta bancaria (de entrada la activa), fecha (de entrada hoy) y número de operación, obligatorios; sin foto ("la foto no es necesaria guardarla", L14). Cambio en el proceso: "el pago se deja registrado en el sistema y luego se marca como acreditado" (L14).
- S20 Si el número de operación ya está cargado no deja registrarlo y muestra a qué clienta se le cargó (L14 "si").
- S21 Un pago no se edita: se anula con un motivo y se carga de nuevo; el anulado queda visible y tachado (L14 "si").
- S22 Registrar devolución del saldo a favor con los mismos datos que un cobro, sin foto ("claro pero sin foto, simplemente se cargan los mismos datos como cuando se registra un cobro", L14).
- S23 Compra mínima ($70.000) y envío gratis ($250.000) se cambian desde la app: "son valores que pueden cambiar mas que algo fijo en el codigo por eso lo pasaria a ajuste o algo asi" (L14).
- S24 Un pago sin acreditar no baja lo que debe la clienta: la cuenta cuenta solo lo acreditado y lo pendiente se ve aparte ("$50.000 por acreditar"); un pedido no pasa a Listo con plata sin acreditar (L15).
- S25 Los pagos se acreditan desde la lista "Pagos por acreditar" de Pendientes, tildándolos uno por uno (L15).
- S26 Ajustes: compra mínima, envío gratis, monto de la seña ($50.000), catálogo de cuentas bancarias con la activa (S18) y catálogo de transportes (S12) (L15).
- S27 Cambios en un pedido Abierto o Listo, desde la ficha de la clienta: sacar una prenda, cambiar talle o color (mantiene el precio al que se vendió) y sumar una prenda (al precio de lista, o al del vivo si hay uno abierto) (L17 "si").
- S28 Botón "Pidió cerrar" en el pedido; al lado se ve qué le falta para Listo: pago, datos de envío o compra mínima (L17 "si").
- S29 Listo se calcula, nadie lo marca: pidió cerrar, lo acreditado cubre el pedido y lo ya enviado, datos de envío completos y compra mínima. Vuelve solo a Abierto si alguna deja de cumplirse (L17 "si").
- S30 Cancelar un pedido con un motivo: las prendas vuelven a estar disponibles y su valor deja de deberse; si ya había pagado, queda a favor (L17 "si").
- S31 Despachar una parte: se tildan las prendas que salen y "Despachar estas" separa el pedido; lo tildado pasa a Listo si cumple las condiciones y el resto sigue Abierto; avisa si alguna parte no llega al mínimo o pierde el envío gratis (L17 "si").
- S32 Sin contador de bajas por clienta ("no esto no", L17).
- S33 Pendientes tiene cuatro listas: Pagos por acreditar (clienta, monto, cuenta, número de operación), Clientas que deben (de mayor a menor deuda), Pidió cerrar y le falta algo (con lo que le falta) y Altas por completar (con los datos que faltan). Sin Deuda vencida ni Pagados que siguen sumando "por ahora"; Con reclamo es de la etapa 4 (L19).
- S34 Cerrar el vivo: "Cerrar vivo" muestra la lista de pedidos del vivo (clienta, prendas, total), que se pueden abrir para revisar; con "Aceptar" el vivo se cierra y los precios del vivo dejan de valer (L21 "si").
- S35 Resumen del cierre: total vendido y lista de descuentos (artículo, precio de lista, precio del vivo, porcentaje), guardado en el vivo (L21 "si").
- S36 La boleta queda fuera por ahora: "luego vemos como armamos la boleta, no e surgente"; "es un pdf q se deberia enviar automaticamente pero lo dejamos para mas adelante" (L21).
- S37 Acreditar es manual por ahora (S25); verificar con la API de Mercado Pago queda para el futuro: "la idea es verificar con la api de mercado pago pero por ahora es manual porque es una tarea futura esa" (L24).
- S38 Ficha de la clienta con botón WhatsApp (abre su chat) y lista de clientas con buscador (nombre, teléfono, @tiktok) y filtros Todas / Deben / A favor / Alta por completar (L24).
- S39 Los datos de la clienta se editan desde su ficha con un lápiz (L24).
- S40 Precios del artículo opcionales al crearlo; cada uno por separado ("Sin precio" si falta) (L28 "si los precios son opcionales").
- S41 Cuenta bancaria: alias de 6 a 20 letras, números, puntos o guiones, o CBU de exactamente 22 números; una cuenta nueva no queda activa sola ("Usar esta"); montos de Ajustes mayores a 0, sin relación entre ellos (L28 "si").
- S42 Sin valores iniciales: "no hacen falta valores iniciales" (L31). Los montos de Ajustes arrancan sin definir y los catálogos de cuentas y transportes, vacíos. Reemplaza L30 punto 5 y "viene con Vía Cargo y Correo Argentino" de S12.
- S12 Catálogo de transportes como el de colores: viene con Vía Cargo y Correo Argentino y cualquier usuario agrega otro desde la app (L6 "si").

## Tasks

| ID  | Specs                   | Tarea                                                                                                                                   | Ruta   | Commit |
| --- | ----------------------- | --------------------------------------------------------------------------------------------------------------------------------------- | ------ | ------ |
| T1  | —                       | Definición con la usuaria (L1-L21)                                                                                                      | inline | —      |
| T2  | S1, S2, S40             | Artículos: precio de lista y precio de outlet según `design/lenguaje/15-precios-articulo.html`                                          | worker | —      |
| T3  | S12, S18, S23, S26, S41 | Ajustes según `design/lenguaje/14-ajustes.html` (B): compra mínima, envío gratis, seña, cuentas bancarias (con la activa) y transportes | worker | —      |
| T4  | S7-S11                  | Clientas: alta rápida y ficha con los datos para completar                                                                              | —      | —      |
| T5  | S10, S19-S22, S24       | Cuenta de la clienta: registrar pago (la seña es el primero), comprobante repetido, anular, devolución, acreditado                      | —      | —      |
| T6  | S3-S6, S13-S17          | Vivo: abrir, prenda en pantalla, caja de texto, precio del vivo, reserva, agotado                                                       | —      | —      |
| T7  | S27-S31                 | Pedido: cambios, Pidió cerrar, Listo calculado, cancelar, despachar una parte                                                           | —      | —      |
| T8  | S25, S33                | Pendientes: las cuatro listas                                                                                                           | —      | —      |
| T9  | S34, S35                | Cierre del vivo y su resumen                                                                                                            | —      | —      |

Cada pantalla se diseña y se aprueba antes de programarla (L27 de la etapa 1).

Orden para construir (L26): 1 Ajustes (T3) y precios del artículo (T2), que no dependen de nada → 2 Clientas completa (T4 + T5) → 3 Vivo (T6) → 4 Pedido, Pendientes y cierre (T7-T9).

## Log

- L1 "okey volvamos a la etapa 2". Antes se acordó la división de la web: Vivo, Clientas (ficha, cuenta y pedidos) y Pendientes en la etapa 2; Artículos suma precio de lista; sin sección Pedidos aparte hasta la etapa 3; boletas y recordatorios sin envío automático por ahora (la boleta queda lista para mirar). Primera tanda propuesta: 1 precio de lista en el artículo, 2 precio de outlet, 3 un solo pedido Abierto por clienta, 4 la reserva no baja el stock (disponible = stock − reservado), 5 cada prenda guarda su precio, 6 misma variante en el mismo vivo suma cantidad.
- L2 Respuesta: "1. si en el articulo 2. si 3. pero que pasa cuando quiere q le enviemos una parte y que hay q dividir el pedido en dos? tiene algo que ver o estoy hablando de otra cosa? 4. mmm no 5. si 6. no entendi pero creo q si".
- L3 Se explicó: al despachar una parte, lo que sale pasa a Listo y lo que queda sigue Abierto, así que abierto hay uno solo; 6 con el ejemplo "M Negro × 2" en una línea; 4 con números (5 en estantería, 2 vendidas: la primera opción deja stock 5 y muestra "3 disponibles"; la otra baja el stock a 3 al vender).
- L4 "3. joya 6. si 4. la primera opcion". Tanda cerrada: S1-S6.
- L5 Tanda 2 (Clientas) propuesta: 1 datos del alta rápida, 2 teléfono, 3 TikTok, 4 seña como pago (cuenta junto con clientas), 5 datos para completar (nombre y apellido, DNI o CUIT, IVA de lista cerrada, provincia de las 24, localidad, código postal, retiro o envío con transporte y sucursal o domicilio), 6 catálogo de transportes.
- L6 "1. si 2. si 3. si 4. si 5. nombre y apellido no son dos campos disintos, es un solo campo nombre q incluye ambos. dni y cuit. condicion iva, prov, cod ppostal, localidad, retira en local o envio 6. si". Pendiente: si "dni y cuit" son dos datos o uno que acepta cualquiera de los dos.
- L7 "es dni y cuil o cuit. el dni se podria calcular del segundo o no?". Propuesta: un solo campo CUIL/CUIT de 11 números; la app revisa el número de control; el DNI se calcula y se muestra; con CUIT de empresa (30 o 33) no hay DNI.
- L8 "lo segundo no es necesario": no se revisa el número de control (se entendió así: "lo segundo" = revisar el número de control). Tanda 2 cerrada: S7-S12.
- L9 "con lo segundo me referia a la ukltima oracion": lo que no hace falta es el caso del CUIT de empresa (30 o 33); el número de control sí se revisa. Corrige L8.
- L10 Tanda 3 (Vivo): "1. si 2. actualmente funciona muy parecido a esto que decis, quisiera investigar si hay formas mas eficientes y rapidas de registrar las ventas porque muchas clientas piden por el chat muy rapido y a veces se demora bastante o es poco eficiente 3. si 4. por ahora no 5. no eso no 6. si". Pendiente: cómo se carga una prenda (punto 2), a investigar.
- L11 Propuestas para cargar más rápido: A prenda en pantalla (se fija la prenda una vez y cada venta es clienta + variante), B una línea de teclado sobre A, C leer el chat de TikTok (sin API oficial: solo librerías no oficiales o servicios pagos, se rompen, riesgo con las reglas de TikTok), D dos personas cargando a la vez. Respuesta: "A: actualmente en el sistema viejo funciona asi B: como funcionaria eso? C: parece q no hay forma D: no". C y D descartadas.
- L12 Se explicó B con un ejemplo (`mar m ne` + Enter, `x2`, `out`, agotado antes de Enter, deshacer). "vamos a hacerlo con a y b como dijiste". Tanda 3 cerrada: S13-S17.
- L13 Tanda 4 (Cuenta y cobro) propuesta: 1 catálogo de cuentas bancarias con una activa, 2 registrar pago con foto, 3 comprobante repetido, 4 anular en vez de editar, 5 registrar devolución con foto, 6 compra mínima y envío gratis fijos en el código.
- L14 "1. dale 2. la foto no es necesaria guardarla. hay un cambio en el proceso definido, el pago se deja registrado en el sistema y luego se marca como acreditado. 3. si 4. si 5. claro pero sin foto, simplemente se cargan los mismos datos como cuando se registra un cobro 6. son valores que pueden cambiar mas que algo fijo en el codigo por eso lo pasaria a ajuste o algo asi". Pendiente: cuándo baja la deuda con un pago sin acreditar, dónde se acredita, qué más va en Ajustes.
- L15 Respuestas: "Solo al acreditarse (recomendado)"; "Lista en Pendientes (recomendado)"; en Ajustes "Monto de la seña, Cuentas bancarias, Transportes". Tanda 4 cerrada: S18-S26. Ajustes entra en esta etapa como sección.
- L16 Tanda 5 (pedido) propuesta: 1 cambios, 2 "Pidió cerrar", 3 Listo calculado, 4 cancelar, 5 despachar una parte, 6 contador de bajas por clienta.
- L17 "1. si 2. si 3. si 4. si 5. si 6. no esto no". Tanda 5 cerrada: S27-S32.
- L18 Tanda 6 (Pendientes) propuesta: 1 Pagos por acreditar, 2 Clientas que deben, 3 Deuda vencida (recomendado no), 4 Pidió cerrar y le falta algo, 5 Pagados que siguen sumando, 6 Altas por completar.
- L19 "1. bueno 2. bueno 3. por ahora no 4. si 5. por ahora no 6. si". Tanda 6 cerrada: S33.
- L20 Tanda 7 (cierre del vivo y boleta) propuesta: 1 cerrar el vivo, 2 resumen del cierre, 3 qué trae la boleta, 4 copiar o abrir WhatsApp.
- L21 "1. si 2. si 3. luego vemos como armamos la boleta, no e surgente 4. no, es un pdf q se deberia enviar automaticamente pero lo dejamos para mas adelante". Tanda 7 cerrada: S34-S36. Definición cerrada; tareas T2-T9.
- L22 "dale arranca": definición commiteada (`f7d6f8f`) y se diseña Clientas (T4, T5). Propuesta `design/lenguaje/12-clientas.html`: A lista fija + ficha en columna noche (recomendada), B lista ancha + ficha en página propia, C ficha como panel sobre la lista; diálogos compartidos (alta rápida con la seña, registrar pago con el error de número repetido, registrar devolución, anular con motivo) y teléfono (390 px, versión A). Pendiente de elección; sin código.
- L23 "/home/valerubio7/Downloads/Kation-clientas.html siento q deberia ser algo mas parecido a eso junto al estilo que venimos manejando". 12 rechazado. Referencia copiada a `design/referencias/kation-clientas.html`. Propuesta `design/lenguaje/13-clientas.html` siguiendo su estructura (lista con filas; ficha con bloque naranja de la clienta y acciones, bloques Debe / Por acreditar / Pedido abierto y tarjeta Cuenta). Sin dibujar lo que ninguna spec cubre.
- L24 Sobre lo de la referencia: Mercado Pago "la idea es verificar con la api de mercado pago pero por ahora es manual porque es una tarea futura esa"; extras: "Botón WhatsApp en la ficha, Buscador y filtros en la lista" y "los colores, la ui pero adaptandola a lo que ya venimos haciendo"; editar datos: "Sí, con un lápiz (recomendado)". Sin ciudad en el alta rápida ni alta completa de una vez.
- L25 Sobre 13 actualizado: "empeza solo implmentando la lista". Se consultaron las decisiones técnicas de la lista; la lista dependía de cosas que no existen (compras, pagos, seña, transportes).
- L26 "entonces no conviene empezar a programar con algo q no requiera algo qya existe?". Nuevo orden por dependencias: Ajustes y precios → Clientas completa → Vivo → resto. "dale vamos con 1": se diseñan Ajustes (T3) y los precios del artículo (T2).
- L27 Propuestas `design/lenguaje/14-ajustes.html` (A una columna, B montos como tarjetas y catálogos lado a lado) y `design/lenguaje/15-precios-articulo.html` (dos campos opcionales en Nuevo artículo; panel "Lista / Outlet" con lápiz en el artículo). Supuestos: precios opcionales, validación de alias o CBU, cuenta nueva no activa, montos mayores a 0.
- L28 "14.B pero trata q al editar el numero no cambie tanto porque se ve feo, al clikear editar q se siga viendo similar, nose si entendes. 15. si m gusta 1. si los precios son opcionales 2. si 3. si 4. si recorda las animaciones o transiciones fluidas y bonitas q venimos usando". 15 aprobado; 14 B elegido, a ajustar.
- L29 Sobre 14 ajustado (solo B, editar en el lugar sin cambiar la tarjeta, animaciones): "dale si". 14 y 15 aprobados.
- L30 Decisiones técnicas de T3 y T2 propuestas: 1 plata en pesos enteros mayores a 0; 2 tabla `settings` de una sola fila con una columna por monto; 3 tabla `bank_accounts` (alias o CBU único, titular, activa) con una sola activa garantizada por la base y "Usar esta" en un solo paso; 4 tabla `transports` con nombre único sin importar mayúsculas, como ubicaciones; 5 montos ($70.000, $250.000, $50.000) y transportes Vía Cargo y Correo Argentino cargados al crear la base, no en los datos de ejemplo; 6 precio de lista y de outlet como columnas opcionales del artículo; 7 módulo `modules/settings`, precios en `modules/stock`, pantalla Ajustes en la barra lateral; 8 dos commits (Ajustes, precios) mostrados antes de commitear. Respuesta: "dale".
- L31 T3 programada por un worker (sin commit): tablas `settings`, `bank_accounts`, `transports`; módulo `modules/settings`; pantalla Ajustes; 216 pruebas, `bun run check` pasa; `bun run db:reset` vació la base local. Mientras tanto: "no hacen falta valores iniciales". Se sacan los valores iniciales.
- L32 T3 sin valores iniciales (sin commit): montos en NULL hasta que se cargan ("Sin definir"), catálogos vacíos con su texto de vacío, "Usar esta" simultáneo da 409 con mensaje. RED (base nueva sin montos; guardar uno deja los otros sin definir; dos "Usar esta" a la vez), GREEN 218 pruebas, `bun run check` pasa. Diferencias con 14: en teléfono queda el riel (no barra de abajo) como en Artículos; el aviso sale abajo como el resto de la app. Por confirmar: la primera cuenta no queda activa sola (S41 literal).
