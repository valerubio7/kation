# Procesos de K y P simplificados — base para Kation

Dec 8, 2026 · @Katia

## Resumen

Toda la operación de K y P se puede llevar con un solo objeto, el pedido, que pasa por cinco estados, y con ocho procesos que tienen una dueña cada uno.

&#91;embedded content: mapa general · 8 procesos\]

La fila del medio es el camino de un pedido. Atención acompaña todo el recorrido y stock alimenta al vivo y a despacho.

Qué cambia frente a hoy:

- **Un pedido por clienta y por envío.** Reemplaza a la bolsa del vivo, al pedido suelto de cada vivo, al grupo y al ticket, que hoy son cuatro cosas distintas.
- **Una cuenta por clienta.** Los pagos entran a su cuenta, no a un pedido. Hay un solo número: cuánto debe o cuánto tiene a favor.
- **Los pasos se disparan solos.** Cuando lo pagado cubre el pedido, están los datos de envío y la clienta pidió cerrarlo, entra solo a despacho. Nadie lo "pasa".
- **La clienta cambia su pedido sin trabas** hasta que despacho lo toma. Desaparecen las 12 horas para confirmar y el permiso para reabrir.
- **Cada dato se pide una vez.** Los datos de envío viven en la ficha.
- **Lo físico manda.** Nada sube a una estantería sin cargarse, y un pedido se bloquea por dónde está el paquete, no por quién tiene permiso.

Sobre el nombre: el pedido es lo que PampaServers llama "grupo" y lo que el equipo y las clientas llaman "bolsa". Con las clientas se sigue diciendo bolsa. En el sistema y en el depósito se dice pedido, para no confundirlo con las bolsas de mercadería.

Está armado con lo que se conoce de la operación a diciembre de 2026 y con el relevamiento del panel de PampaServers. Cada proceso necesita la validación de quien lo hace todos los días.

## Principios

Estas ocho reglas son el criterio para resolver cualquier caso que este documento no cubra.

1. **Un solo objeto.** Todo lo que compra una clienta, por cualquier canal, cae en su pedido.
2. **Pocos estados, muchas listas.** Un estado existe solo si cambia quién actúa o qué se puede hacer. Lo demás ("con deuda", "sin datos") es una lista calculada.
3. **Las condiciones mueven el pedido.** Nadie cambia un estado a mano para avisarle a otra persona.
4. **Cada dato se pide una vez** y queda guardado donde corresponde.
5. **Una regla general antes que una excepción.** Si un caso raro pide regla propia, primero se busca la regla general que lo absorba.
6. **No se revisa todo por las dudas.** Quien recibe el resultado avisa si algo está mal: la clienta con su boleta, despacho al armar.
7. **Cada paso tiene una dueña y un final claro.** "Termina cuando…" se tiene que poder contestar con sí o no.
8. **La clienta decide.** Nunca se elige talle, color ni prenda por ella, y no se la presiona para cerrar.

## El pedido y sus estados

El pedido es todo lo que una clienta va a recibir en un mismo envío, y tiene cinco estados más el de cancelado.

&#91;embedded content: estados del pedido · 5 estados y cancelado\]

Los dos primeros estados admiten cualquier cambio. Desde que despacho toma el pedido, solo despacho puede devolverlo a Listo.

| Estado    | Qué significa                                                               | Quién actúa          | Pasa al siguiente cuando                    |
| --------- | --------------------------------------------------------------------------- | -------------------- | ------------------------------------------- |
| Abierto   | La clienta suma y cambia prendas. Lo que está en el pedido queda reservado. | Clienta y atención   | Se cumplen las cuatro condiciones           |
| Listo     | Entró solo a la cola de despacho.                                           | Despacho             | Una persona de despacho lo toma             |
| En armado | Están buscando y embalando las prendas.                                     | Despacho             | El paquete queda cerrado, con video control |
| Embalado  | Espera al transporte o a que lo retiren.                                    | Transporte o clienta | Sale con guía o lo retiran en el local      |
| Entregado | Terminó.                                                                    | Nadie                | Fin                                         |

### Las cuatro condiciones para pasar a Listo

1. La clienta pidió cerrarlo.
2. Lo que la clienta pagó cubre este pedido y todo lo que ya se le mandó.
3. Los datos de envío están completos.
4. Se cumple la compra mínima.

Listo no lo marca nadie: se calcula. Si una condición deja de cumplirse, por ejemplo la clienta suma una prenda y lo pagado ya no alcanza, el pedido vuelve solo a Abierto.

### Despachar una parte

La clienta puede pedir que salga una parte de su pedido aunque el resto no esté pagado.

&#91;embedded content: despachar una parte · ejemplo\]

1. Atención toca "despachar una parte" y elige las prendas, por ejemplo las de un vivo.
2. El sistema separa el pedido en dos. Lo que sale pasa a Listo. Lo que queda sigue Abierto y la clienta puede seguir sumando.

Condiciones:

- Lo que la clienta pagó tiene que cubrir lo que sale, más lo que ya se le mandó.
- Cada parte tiene que llegar al mínimo de $70.000 para salir.
- El envío gratis desde $250.000 se mide en cada envío por separado. Se le avisa a la clienta antes de separar.

### El pago no es un estado

El pedido no guarda pagos. Los pagos están en la cuenta de la clienta, que muestra un solo número: cuánto debe o cuánto tiene a favor. "Pendiente de pago", "parcial" y "pagado" dejan de existir como estados.

### Listas de trabajo

Atención no recorre pedidos uno por uno: trabaja sobre listas que se calculan solas.

| Lista                        | Qué contiene                                               | Qué se hace                              |
| ---------------------------- | ---------------------------------------------------------- | ---------------------------------------- |
| Clientas que deben           | Clientas con deuda en su cuenta                            | Cobrar antes del lunes                   |
| Deuda vencida                | Clientas que siguen debiendo después del corte             | Reclamar el pago                         |
| Pidió cerrar y le falta algo | Falta pago, datos de envío o mínimo                        | Resolver lo que falta                    |
| Pagados que siguen sumando   | Pedidos cubiertos por lo pagado, sin pedido de cierre      | Nada; preguntarle si pasan 7 días        |
| Con reclamo                  | Pedidos entregados con un reclamo abierto                  | Resolver en 48 horas hábiles             |
| Altas por completar          | Clientas con alta rápida que todavía no mandaron sus datos | Recordárselo cuando pagan o piden cerrar |

## Proceso 1: alta de clienta

El alta tiene dos pasos: uno rápido, que deja comprar en el momento, y otro que la completa antes del primer despacho.

**Dueña:** quien hace altas durante el vivo; fuera del vivo, atención.

&#91;embedded content: alta de clienta · 2 pasos\]

Los cuadros en color son lo que la clienta ya puede hacer después de cada paso.

### Paso 1: alta rápida, para comprar ya

1. **Verificar que es emprendedora.** Foto del emprendimiento o captura de un chat con una clienta suya.
2. **Cargar lo básico:** nombre, teléfono y usuario de TikTok.
3. **Registrar la seña** de $50.000, que va al alias fijo. Los datos de la seña se mandan solo por chat privado. Es el primer movimiento de su cuenta.
4. **Abrir su primer pedido.** Ya puede comprar en ese vivo.

La clienta queda con el **alta por completar**.

### Paso 2: completar el alta

1. Con la primera boleta le llega un mensaje que le pide los datos que faltan.
2. Los datos son: nombre y apellido, DNI o CUIT, localidad, provincia y código postal, y si retira en el local o quiere envío, con transporte y sucursal.
3. Ella responde por el chat y atención los carga en su ficha.
4. Con todos los datos cargados, el alta queda terminada y se la suma al grupo de clientas de WhatsApp.

**Termina cuando:** todos los datos están cargados en su ficha. Hasta entonces la clienta figura en la lista "Altas por completar".

Reglas:

- Con el alta por completar la clienta puede comprar, pero su pedido no pasa a Listo: no se despacha.
- Atención sigue la lista "Altas por completar" y se lo recuerda a la clienta cuando paga o pide cerrar.
- La seña se paga una sola vez, para ser clienta. Los pedidos siguientes no llevan seña.
- La seña entra a su cuenta como cualquier pago y se descuenta sola de lo que compre. Así nadie paga el total sin descontarla.
- Los datos de envío no se vuelven a pedir ni se confirman. El pedido sale al destino guardado, y la respuesta al cierre lo menciona ("Sale a tu sucursal de siempre") por si la clienta quiere cambiarlo.
- Un solo formato de teléfono y una lista cerrada de condición de IVA. Hoy conviven "monotributo" y "monotributista", y teléfonos con y sin 549.

## Proceso 2: el vivo

El vivo tiene tres momentos: abrir el vivo, cargar pedidos mientras se vende, y un cierre que deja las boletas programadas.

&#91;embedded content: el vivo · 3 momentos\]

### Antes

1. Armar el muestrario con prendas que estén en estantería y con stock disponible.
2. Abrir el vivo en el sistema. No se carga ningún precio antes: los precios se definen durante el vivo.

### Durante

| Función        | Qué hace                                               |
| -------------- | ------------------------------------------------------ |
| Conducir       | Muestra, vende y define el precio de cada prenda       |
| Cargar pedidos | Lee el chat y suma cada prenda al pedido de la clienta |
| Altas          | Hace el proceso 1 con las clientas nuevas              |

Una misma persona puede cubrir más de una función, salvo conducir y cargar pedidos.

El precio de cada prenda se define sobre la marcha:

1. Quien conduce toma una prenda del muestrario y pregunta a cuánto está.
2. Quien carga la busca en el sistema y le dice el precio de lista.
3. Quien conduce decide a cuánto se vende en ese vivo. Por ejemplo, está a $20.000 y hoy sale a $15.000.
4. Quien carga anota ese precio. Queda como descuento de ese vivo.

Reglas de carga:

- Si quien conduce no cambia el precio, la prenda se vende a su precio de lista.
- El precio del vivo se anota una sola vez por prenda. Las cargas siguientes lo toman solo.
- Ese cambio figura como descuento: se ve el precio de lista tachado, el precio del vivo y el porcentaje. Por ejemplo, $20.000 tachado, $17.000 y 15 % de descuento.
- El descuento vale solo para ese vivo. El precio de lista no cambia, y al terminar el vivo la prenda vuelve a su precio de lista.
- Sumar una prenda a un pedido la reserva al instante.
- Si no hay stock, la prenda no se puede cargar. Quien carga la ve como agotada y avisa en el vivo.
- Al cargar, el sistema avisa en el momento si la clienta tiene deuda vencida, es decir, si no pagó lo del corte anterior.

### Cierre

**Dueña:** quien carga pedidos.

1. Tocar "cerrar vivo". Aparece la lista de todos los pedidos de ese vivo.
2. Quien cierra puede abrirlos y revisarlos uno por uno si quiere. No es obligatorio.
3. Tocar "aceptar". Las boletas quedan programadas y salen solas a la hora de envío configurada, no al cerrar el vivo. Si el vivo termina de madrugada, salen a la mañana.

**Termina cuando:** el vivo está cerrado y las boletas quedaron programadas.

Qué trae la boleta queda a definir.

Revisar los pedidos antes de mandar la boleta es opcional. Si queda un error, la clienta avisa.

Del cierre salen solos el total vendido y la lista de descuentos del vivo, con precio de lista, precio del vivo y descuento por artículo, para quien atiende a la mañana.

### Otros canales

El catálogo web, la venta en el local y WhatsApp suman al mismo pedido, con el precio vigente en ese momento. El canal queda anotado en cada prenda, no crea un pedido aparte.

## Proceso 3: cobro

Cada clienta tiene una sola cuenta: lo que compra suma a lo que debe y lo que transfiere lo resta. Un pago vale desde que atención registra el comprobante, sin verificación contra el banco.

**Dueña:** atención.

1. La clienta manda el comprobante.
2. Atención lo registra en la cuenta de la clienta con monto, cuenta bancaria, fecha y número de operación, y adjunta la imagen. Lo que debe baja en el momento.
3. Atención agradece. Si lo pagado ya cubre su pedido, pregunta si despacha o si sigue sumando.

**Termina cuando:** el pago figura en la cuenta de la clienta.

### La cuenta de la clienta

La cuenta muestra un solo número: cuánto debe la clienta o cuánto tiene a favor. Los pagos no se asignan a un pedido.

| Movimiento                                                   | Efecto en la cuenta  |
| ------------------------------------------------------------ | -------------------- |
| Compra una prenda                                            | Suma a lo que debe   |
| Transfiere, incluida la seña                                 | Resta de lo que debe |
| Da de baja una prenda o se cancela un pedido                 | Resta de lo que debe |
| Una prenda no apareció, o un reclamo se resuelve con crédito | Resta de lo que debe |
| K y P adelanta el envío                                      | Suma a lo que debe   |

Para despachar hay una sola regla: lo que la clienta pagó tiene que cubrir todo lo que ya se le mandó más lo que pide mandar.

Ejemplo, con una clienta nueva:

| Qué pasa                                     | Su cuenta queda                             |
| -------------------------------------------- | ------------------------------------------- |
| Se da de alta y paga la seña de $50.000      | $50.000 a favor                             |
| Martes: compra por $100.000                  | Debe $50.000                                |
| Miércoles: transfiere $50.000                | En cero                                     |
| Jueves: compra por $80.000                   | Debe $80.000                                |
| Viernes: pide que le manden lo del martes    | Sale: pagó $100.000 y eso cubre lo que sale |
| Al despachar, K y P adelanta $8.000 de envío | Debe $88.000                                |
| Lunes: transfiere $88.000                    | En cero                                     |

Reglas:

- **Comprobante repetido.** El sistema no deja registrar dos veces el mismo número de operación. Es un control automático y no le da trabajo a nadie.
- **Cuenta bancaria para transferir.** La elige K y P en cada momento; no hay una cuenta fija por día. Atención pasa la que esté activa.
- **Corte semanal.** El lunes a las 24 la cuenta tiene que estar en cero: todo lo pedido hasta el domingo, pago.
- El lunes a la mañana sale solo un recordatorio a las clientas que deben.
- Desde el martes, al cargarle prendas a una clienta con deuda vencida el sistema avisa, pero no lo impide.
- **Pedido impago.** Sus prendas siguen reservadas. Se liberan recién cuando K y P cancela el pedido por falta de pago, y ahí la clienta deja de deberlas.
- **Pagos parciales.** Se aceptan. Cada pago baja lo que debe.
- **Saldo a favor.** Si la cuenta queda a favor, se usa solo en la próxima compra o se devuelve si la clienta lo pide.
- **Envío gratis** desde $250.000 por pedido.
- El comprobante queda guardado en la cuenta de la clienta. El grupo "COMPROBANTES PAGO" deja de hacer falta.

## Proceso 4: cambios y cancelaciones

Cualquier cambio es libre mientras el pedido esté Abierto o Listo; después depende de si el paquete ya está cerrado.

**Dueña:** atención.

| El pedido está       | Qué se puede hacer                              | Cómo                                                                        |
| -------------------- | ----------------------------------------------- | --------------------------------------------------------------------------- |
| Abierto o Listo      | Sumar, sacar o cambiar talle y color            | Atención lo hace directo, sin pedir permiso                                 |
| En armado            | Lo mismo, si el paquete todavía no está cerrado | Atención avisa y despacho lo devuelve a Listo. Recién ahí se hace el cambio |
| Embalado o Entregado | Nada                                            | Lo nuevo va a un pedido nuevo                                               |

Después de un cambio, tres cosas pasan solas:

- La prenda que sale vuelve al stock disponible en el momento.
- La cuenta de la clienta se recalcula. Si lo pagado ya no cubre el pedido, vuelve a Abierto. Si sobra, queda a favor en su cuenta.
- La clienta recibe el total actualizado.

**Termina cuando:** el pedido refleja el cambio y la clienta tiene el total nuevo.

Reglas:

- No hay plazo para confirmar ni prohibición de dar de baja.
- No se limita a todas por lo que hacen pocas. El sistema cuenta las bajas de cada clienta y muestra a quienes dan de baja mucho, para decidir caso por caso.
- Cancelar el pedido entero sigue el mismo criterio: libre hasta que esté embalado. Lo pagado queda a favor en su cuenta o se devuelve.

## Proceso 5: despacho y retiro

Despacho trabaja sobre una cola que se llena sola y tiene dos estaciones: buscar y embalar.

**Dueña:** despacho. Una persona lleva los paquetes al transporte.

&#91;embedded content: despacho · 6 pasos por estación\]

Cada fila es una persona. Las notas chicas marcan cuándo cambia el estado del pedido.

1. **Tomar.** Quien busca toma el primer pedido de la cola. Pasa a En armado.
2. **Buscar.** La lista viene ordenada por estantería. Las prendas van a un canasto con el número del pedido.
3. **Controlar.** Quien embala tilda prenda por prenda contra la lista y revisa calidad y planchado. Las de outlet no se revisan.
4. **Cerrar.** Se graba el video control, se cierra el paquete y se imprimen remito y etiqueta. Pasa a Embalado.
5. **Mandar el video.** Quien embala se lo manda a la clienta por WhatsApp.
6. **Entregar.** Quien lleva el paquete al transporte carga en el pedido la foto del comprobante de envío. Pasa a Entregado y la clienta recibe esa foto.

**Termina cuando:** el pedido tiene cargado el comprobante de envío o la constancia de retiro.

### Orden de la cola

El más antiguo primero. Si hay que desempatar, por horario de corte de cada transporte. Los retiros en local van en una fila aparte.

### Si una prenda no aparece

Quien busca marca "no está" y despacho decide, según el caso, entre dos caminos:

- **Mandar el pedido sin esa prenda.** Sale del pedido y su valor queda a favor en su cuenta. Atención le avisa a la clienta.
- **Hablar primero con la clienta.** El pedido espera su respuesta.

En los dos casos el stock de esa variante se corrige y queda marcada para recuento. Nunca se reemplaza por otra prenda sin preguntarle.

### Retiro en local

Es el mismo proceso. Cuando el pedido queda Embalado, la clienta recibe el aviso de que puede pasar, hasta las 18. Se entrega a ella o a una persona autorizada en su ficha.

### Envíos

| Quién paga el envío     | A dónde va                                | Transporte                                            |
| ----------------------- | ----------------------------------------- | ----------------------------------------------------- |
| K y P, cuando es gratis | Siempre a sucursal                        | Vía Cargo; si no hay sucursal cerca, Correo Argentino |
| La clienta              | A donde ella quiera: sucursal o domicilio | El que ella elija                                     |

Hay otros transportes para casos o lugares puntuales.

Cuando el envío lo paga la clienta, hay dos formas:

- **Pago en destino.** Lo paga ella al retirar. K y P no cobra nada.
- **Lo adelanta K y P.** El costo se conoce recién al dejar el paquete. Se carga en ese momento en su cuenta.

## Proceso 6: stock

La mercadería tiene tres situaciones, en bulto, en estantería y reservada, y solo se vende lo que está en estantería.

**Dueña:** control de stock.

&#91;embedded content: stock · situaciones de la mercadería\]

| Situación     | Qué se sabe de ella                              | Se puede vender    |
| ------------- | ------------------------------------------------ | ------------------ |
| En bulto      | Artículo y cantidad total, según el packing list | No                 |
| En estantería | Talle, color, cantidad y ubicación               | Sí                 |
| Reservada     | Está en un pedido abierto, listo o en armado     | No, ya tiene dueña |

### Abrir un bulto

1. Contar por talle y color.
2. Cargar las cantidades en el momento, desde el celular, frente a la estantería.
3. Asignar la ubicación.
4. Si el artículo es nuevo, sacarle la foto.

Al guardar, esas unidades pasan de "en bulto" a "en estantería" y quedan a la venta.

**Termina cuando:** todo lo contado está cargado con su ubicación.

Reglas:

- **Nada sube a una estantería sin cargarse.** Estantería y sistema dicen lo mismo, y deja de haber prendas guardadas que no figuran para el vivo.
- Quien cuenta, carga en el momento. No hay conteos en papel ni por WhatsApp que otra persona pasa después.
- Disponible es lo que hay en estantería menos lo reservado. Se calcula, no se carga.
- El muestrario del vivo es una ubicación más. Sus unidades se venden como cualquier otra.
- Outlet es una marca del artículo. Se ve en el pedido y saltea el control de calidad.
- Una prenda que sale de un pedido sin armar vuelve a disponible sola. Si ya estaba en el canasto, vuelve cuando alguien confirma que la guardó.
- No hay inventarios generales periódicos. Cuando despacho busca una prenda y no está, se cuenta ese talle y color y se corrige el número.

### Códigos y clasificación

Esta convención es una propuesta. Queda a definir más adelante.

| Dato                 | Cómo se define                                                                             | Ejemplo                              |
| -------------------- | ------------------------------------------------------------------------------------------ | ------------------------------------ |
| Código del artículo  | Tres letras de la categoría y un número correlativo que asigna el sistema. No cambia nunca | VES-012                              |
| Nombre               | El que se usa en el vivo. No se repite entre artículos                                     | VESTIDO HIBISCO                      |
| Variante             | Talle y color, como datos aparte del código                                                | 3XL, rojo                            |
| Código del proveedor | Dato del artículo, para reconocerlo en el packing list                                     | El que venga en la factura           |
| Clasificación        | Categoría, temporada, outlet y fecha de ingreso, como datos para filtrar                   | Vestido, verano, no outlet, dic 2026 |
| Ubicación            | Estantería y nivel                                                                         | B-3                                  |

El código solo lleva la categoría, que no cambia, para que sea fácil de recordar y de decir en voz alta. Lo que hoy se marca con un prefijo, como NA, pasa a ser un dato del artículo.

### Colores y talles

Colores y talles se eligen de listas cerradas, iguales para todos los artículos. Nadie los escribe a mano.

Hoy conviven "XXL" y "2XL", colores cargados como números ("03", "04") y abreviaturas como "CREMA C/AZUL".

**Colores**

- Una sola lista de colores para toda la empresa. Quien carga elige de la lista.
- El nombre empieza por el color base y sigue con el tono: Rosa, Rosa claro, Rosa viejo, Rosa oscuro.
- Si un artículo viene en un solo rosa, es "Rosa". Si viene en varios, cada uno lleva su tono.
- Dos colores: el principal, "con" y el secundario. Por ejemplo, Crema con azul.
- Estampados: "Estampado" y el color de base. Por ejemplo, Estampado rosa.
- Sin números ni abreviaturas. Si el proveedor manda el color como número, se traduce a la lista al cargar.
- Un color nuevo lo agrega una sola persona, la dueña de la lista.

**Talles**

- Tres listas: letras (XS, S, M, L, XL, 2XL, 3XL y siguientes), números y Único.
- Cada artículo usa la lista que coincide con su etiqueta, para que despacho encuentre la prenda.
- Siempre 2XL, 3XL, 4XL. Nunca XXL ni XXXL.
- Una tabla de equivalencias entre números y letras, definida una sola vez por K y P, para responder a la clienta que pregunta.

La lista de colores y la tabla de equivalencias quedan a armar.

La mudanza al galpón es el momento para empezar: cada prenda que entra a una estantería nueva se carga con su ubicación.

## Proceso 7: atención por WhatsApp

Casi todos los mensajes de una clienta piden una de siete cosas, y cada una se resuelve con una acción sobre su pedido.

**Dueña:** atención.

| La clienta dice                           | Qué se hace                                                   | Dónde está definido     |
| ----------------------------------------- | ------------------------------------------------------------- | ----------------------- |
| Quiero comprar, soy nueva                 | Alta                                                          | Proceso 1               |
| Manda un comprobante                      | Registrar el pago                                             | Proceso 3               |
| Quiero sumar, sacar o cambiar             | Editar el pedido                                              | Proceso 4               |
| Cerrá mi bolsa, despachame                | Anotar el pedido de cierre y decirle qué falta, si falta algo | El pedido y sus estados |
| Dónde está mi pedido                      | Responder con el estado y el comprobante de envío             | Proceso 5               |
| Me llegó mal, me falta algo               | Abrir un reclamo                                              | Proceso 8               |
| Una duda sobre precios, talles u horarios | Responder                                                     | —                       |

### Cómo se trabaja

- Una conversación por clienta, con su pedido a la vista.
- El agente propone la respuesta y la acción. Una persona aprueba, corrige o deja pendiente.
- Dos bandejas: "nos toca a nosotras" y "esperando a la clienta". Nada se elimina ni se rechaza.
- Los audios se transcriben antes de entrar a la bandeja.

**Termina cuando:** la conversación no espera nada de K y P.

### Mensajes que salen solos

Van escritos con la voz de Katia y nadie los arma a mano.

| Cuándo                                             | Mensaje                                       |
| -------------------------------------------------- | --------------------------------------------- |
| A la hora de envío configurada, después de un vivo | Boleta                                        |
| Lunes a la mañana                                  | Recordatorio de pago a las clientas que deben |
| Un pedido de retiro en local queda embalado        | Aviso de que puede pasar a retirarlo          |
| Se carga el comprobante de envío                   | Foto del comprobante                          |

El video control no es automático: lo manda por WhatsApp quien embala.

### Lo que sigue siendo humano

La venta, la recaptación de clientas y la postventa. El sistema se ocupa de lo repetitivo para que la persona que atiende tenga tiempo de vender.

### Fuera de horario

No hay.

## Proceso 8: postventa y reclamos

Un reclamo es una nota sobre un pedido entregado, con uno de tres motivos y una de tres soluciones.

**Dueña:** atención.&#32;

| Motivo                                   | Qué se le pide a la clienta                          |
| ---------------------------------------- | ---------------------------------------------------- |
| Falla en una prenda que no era de outlet | Foto de la falla                                     |
| Faltó una prenda o llegó otra            | Foto de lo recibido; se compara con el video control |
| Problema con el envío                    | Número de guía                                       |

Soluciones que se le ofrecen:

1. Crédito en su cuenta por el valor de la prenda.
2. Quedarse la prenda a precio de outlet, con la diferencia como crédito en su cuenta.
3. Devolución del dinero.

**Termina cuando:** la solución está aplicada y la clienta avisada.

Reglas:

- Una prenda de outlet no admite reclamo por su detalle: se avisó en el vivo y figura en la boleta.
- Meta: resolver en 48 horas hábiles.
- Hasta el tope resuelve atención sola, sin consultar.
- Postventa: quien compró outlet recibe un audio personal preguntando cómo le llegó.

## Dueñas de cada proceso y permisos

Cada proceso tiene una sola función dueña, y cuatro perfiles de permiso alcanzan para toda la empresa.

| Proceso     | Función dueña    | Empieza cuando            | Termina cuando                            |
| ----------- | ---------------- | ------------------------- | ----------------------------------------- |
| 1. Alta     | Altas            | Escribe una clienta nueva | Datos completos en la ficha               |
| 2. Vivo     | Carga de pedidos | Se abre el vivo           | Vivo cerrado y boletas programadas        |
| 3. Cobro    | Atención         | Llega un comprobante      | El pago figura en la cuenta de la clienta |
| 4. Cambios  | Atención         | La clienta pide un cambio | Pedido actualizado y total enviado        |
| 5. Despacho | Despacho         | El pedido pasa a Listo    | Comprobante de envío cargado o retiro     |
| 6. Stock    | Control de stock | Llega un bulto            | Contado, cargado y ubicado                |
| 7. Atención | Atención         | Entra un mensaje          | La conversación no espera nada de K y P   |
| 8. Reclamos | Atención         | La clienta reclama        | Solución aplicada y avisada               |

### Perfiles de permiso

| Perfil           | Qué puede hacer                                                                          |
| ---------------- | ---------------------------------------------------------------------------------------- |
| Vivo             | Abrir y cerrar vivos, cargar pedidos, dar altas                                          |
| Atención         | Todo sobre clientas y pedidos abiertos o listos, registrar pagos, reclamos hasta el tope |
| Despacho y stock | Tomar, armar y entregar pedidos; cargar y ubicar stock                                   |
| Administración   | Precios, cuentas, reclamos sobre el tope, usuarios                                       |

- Cada persona entra con su usuario, también en las computadoras compartidas, para saber quién hizo qué.
- No existe el permiso de "reabrir". Lo que se puede cambiar lo define el estado del pedido.

## Qué desaparece

Trece piezas del sistema actual dejan de hacer falta cuando el proceso se simplifica.

| Tema                         | Hoy                                                        | Propuesto                                    |
| ---------------------------- | ---------------------------------------------------------- | -------------------------------------------- |
| Qué se sigue                 | Bolsa del vivo, pedido por vivo, grupo y ticket            | Un solo pedido                               |
| Estados                      | Unos 13 de ticket, más 3 de pago                           | 5 y cancelado; el pago no es un estado       |
| Tipos de ticket              | 11                                                         | Ninguno; el reclamo es una nota del pedido   |
| Después del vivo             | 12 horas para confirmar, sin poder dar de baja             | Boleta automática y cambios libres           |
| Seña                         | Caso aparte, que confunde al pagar el total                | Primer movimiento de la cuenta de la clienta |
| Datos de envío               | Se piden al momento de despachar                           | Una vez, en el alta                          |
| Pase a despacho              | Lo hace atención a mano                                    | Automático                                   |
| Comprobantes                 | Grupo de WhatsApp y carga manual                           | Guardados en la cuenta de la clienta         |
| Cambios con el pedido pagado | Solo Katia y Barbi pueden reabrir                          | Atención, hasta que esté embalado            |
| Stock nuevo                  | "Variante sin atributos", prefijo NA, conteos por WhatsApp | En bulto o en estantería                     |
| Descuentos del vivo          | La lista se arma aparte al terminar                        | Sale del cierre del vivo                     |
| Usuarios                     | 17 usuarios, 8 administradores, 7 áreas                    | 4 perfiles, 2 administradoras                |
| Pagos                        | Se anotan pedido por pedido, con el saldo a favor aparte   | Una cuenta por clienta, con un solo número   |

### Lo que se puede aplicar antes de tener Kation

- Boleta con "total − ya pagaste = te falta".
- Datos de envío completos en la ficha de cada clienta.
- Registrar cada comprobante con su número de operación.
- La regla de estantería, desde la mudanza al galpón.
- Cambios libres mientras el pedido no esté en despacho.

## Decisiones de Katia

Estos puntos cambian el código según lo que se decida; cada uno trae una recomendación.

| Decisión                                                 | Recomendación                                                                                                     | Riesgo o duda                                                                  |
| -------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------ |
| Cambios y bajas libres hasta que despacho toma el pedido | Decidido: sí, sin plazo, contando las bajas de cada clienta                                                       | Más prendas reservadas en el vivo que después se caen                          |
| Pedido impago después del lunes                          | Al cargar solo se avisa. Las prendas siguen reservadas hasta que K y P cancela el pedido por impago               | Falta definir quién cancela y a los cuántos días                               |
| Seña de una clienta nueva que no llega a comprar         | Queda a favor en su cuenta y se devuelve si la pide                                                               | Altas que ocupan tiempo y no compran                                           |
| Compra mínima de $70.000                                 | Por pedido: cada envío llega a $70.000, también cuando se despacha una parte                                      | Confirmar si deja de valer que quien ya despachó esa semana no necesita mínimo |
| Dónde ve atención la cuenta activa                       | Administración marca la cuenta activa y atención pasa esa                                                         | Falta definir quién la cambia                                                  |
| Precio del vivo fuera del vivo                           | Vale por cualquier canal hasta las 18 del día siguiente                                                           | Puede bajar la audiencia del vivo                                              |
| Control de pagos                                         | Vale el comprobante. Sugerencia: una vez por semana, comparar el total registrado con lo que entró en cada cuenta | Sin ningún control, un comprobante falso no se descubre                        |
| Tope para que atención resuelva reclamos sola            | Fijar un monto                                                                                                    | Sin tope, todo reclamo sube a administración                                   |
| Prenda que no aparece al armar                           | Decidido: lo resuelve despacho en el momento, mandando sin la prenda o hablando antes con la clienta              | Sin un criterio escrito, cada una puede resolverlo distinto                    |
| Costo del envío por debajo de $250.000                   | Pago en destino: no se cobra. Si lo adelanta K y P: se carga en su cuenta al despachar                            | Falta definir si se cobra en el momento o con el corte del lunes               |
| Qué trae la boleta                                       | A definir más adelante                                                                                            | Varias reglas de cobro dependen de este contenido                              |
| Convención de códigos de artículo                        | Propuesta: tres letras de la categoría y un número, como VES-012                                                  | A definir más adelante                                                         |
| Lista de colores y equivalencias de talles               | Armar una vez la lista de colores y la tabla de números a letras                                                  | Falta definir quién las arma y quién las mantiene                              |

## Riesgos y validación

El diseño sale de lo que se conoce de la operación, no de verla en persona, así que cada proceso se valida con su dueña antes de programarlo.

### Riesgos

- **Reservas que se caen.** Con bajas libres, una prenda puede quedar reservada en el vivo y liberarse al día siguiente. El conteo de bajas por clienta muestra si pasa seguido.
- **WhatsApp no oficial.** Los mensajes automáticos salen por una conexión que WhatsApp puede bloquear si el volumen sube. Hay que dosificar los envíos o pasar a la API oficial.
- **Pagos sin verificar.** Se confía en el comprobante. Uno falso solo aparece si alguien compara los totales con las cuentas.
- **Stock ya guardado.** El proceso ordena lo que entra desde ahora. Lo que ya está guardado se cuenta en la mudanza al galpón.

### Qué validar y con quién

| Proceso  | Con quién           | Pregunta                                                      |
| -------- | ------------------- | ------------------------------------------------------------- |
| Vivo     | Quien carga pedidos | Qué errores de carga se repiten y cómo evitarlos al cargar    |
| Cobro    | Quien carga         | Cuántos comprobantes falsos o repetidos hubo en el último año |
| Despacho | Equipo de despacho  | Dónde se pierde tiempo: buscar, controlar o esperar datos     |
| Stock    | Control de stock    | Si se puede cargar desde el celular frente a la estantería    |
| Atención | Quien atiende       | Qué mensajes no entran en los siete tipos                     |

### Cómo saber si funciona

Cinco números, medidos antes y después del cambio:

- Horas entre el pago registrado y la entrega al transporte. El panel muestra hoy un promedio de despacho de 1 día y 6 horas.
- Porcentaje de pedidos con cambios después de pagar.
- Prendas que no aparecen por cada 100 armadas.
- Bajas por cada 100 prendas vendidas en vivo.
- Mensajes de WhatsApp por pedido.
