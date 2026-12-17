# Pulso Pagos

[Abrir Pulso Pagos](https://pulso-pagos.jon-contabilidad.workers.dev/) · [Métodos de prueba](https://pulso-pagos.jon-contabilidad.workers.dev/api/v1/methods)

El Worker publica el estado y los métodos de simulación. Órbita Store solicita aprobaciones y rechazos por un service binding. El Worker no contiene claves bancarias ni procesa pagos reales. Despliega con wrangler deploy antes de publicar la tienda.

API local de pagos de prueba con adaptadores para PayPal, Yappy y tarjetas mediante PagueloFácil.

Separé el procesamiento de pagos de [Jon Commerse](https://github.com/Jonathan-stack-eng/jon-commerse) para poder probar aprobaciones, rechazos y respuestas de proveedores sin realizar cobros reales.

![Informe de ejecución de las cuatro pruebas de los adaptadores de pagos](.github/vista.png)

*Salida de `node --test --test-reporter=spec` presentada como informe. Las pruebas usan respuestas simuladas.*

## Qué valida cada integración

| Proveedor | Comprobación |
| --- | --- |
| PayPal | El identificador de la orden, la referencia, el importe y la moneda coinciden con la captura. |
| Yappy | El servicio verifica la firma de la notificación antes de aceptar el resultado. |
| PagueloFácil | La tarjeta se introduce en el formulario alojado. El servicio limita los destinos de redirección y la conciliación es manual. |

El [servidor HTTP](server.js) escucha en `127.0.0.1:3040` y autentica las solicitudes con una clave compartida. Los [adaptadores](providers.js) anuncian los métodos configurados. Las [pruebas](test/providers.test.js) pueden ejecutarse con Node.js 24 sin credenciales externas.

## Inicio rápido

1. Copia `.env.example` a `.env`. Define una clave aleatoria de 32 bytes o más en JON_PAYMENTS_KEY y usa el mismo valor en el servidor de la tienda. Nunca la envíes al navegador.
2. Deja JON_SIMULATION=1 para simular aprobación o rechazo sin conexiones externas. Ejecuta `node server.js` y en otra terminal inicia Jon Commerse.
3. Ejecuta `node --test`. Las pruebas sustituyen las respuestas de los proveedores y no mueven dinero.

## Contrato independiente

Envía POST a la raíz con JSON y Authorization Bearer con la clave compartida. La acción methods devuelve métodos disponibles y el indicador simulation. La acción start necesita method (card, paypal o yappy), ref de 15 caracteres hexadecimales y total en centavos. Para Yappy incluye alias, un número panameño de prueba sin prefijo. Conserva la referencia y el identificador remote en tu backend.

En simulación, approve y decline devuelven verified y failed. En sandbox, capture requiere el identificador remote de PayPal guardado al crear la orden. Para Yappy, notice recibe los parámetros de notificación en el objeto notice y valida la firma. Los errores devuelven 422 y una clave incorrecta devuelve 403.

## Proveedores de prueba

Cambia JON_SIMULATION a 0 y reinicia. Solo se anuncian métodos con configuración. Utiliza exclusivamente cuentas y datos de prueba.

- [PayPal Orders v2](https://developer.paypal.com/api/orders/v2/) usa PAYPAL_CLIENT_ID y PAYPAL_SECRET del sandbox. Configura JON_ORIGIN con el origen de la tienda. La aprobación del comprador inicia la captura en el servidor.
- [Yappy](https://www.yappy.com.pa/comercial/desarrolladores/boton-de-pago-yappy-nueva-integracion/) necesita YAPPY_MERCHANT_ID, YAPPY_SECRET_BASE64 y un JON_ORIGIN HTTPS público idéntico al dominio de pruebas registrado. El IPN llega a la tienda en /api/v1/yappy. Solo el estado E firmado acredita la prueba.
- [PagueloFácil](https://developers.paguelofacil.com/guias/enlace-de-pago) necesita PF_CCLW del sandbox. Los datos de Visa y Mastercard se introducen en la página alojada. Coteja el importe y la referencia en el panel sandbox antes de confirmar manualmente la prueba en la tienda.

No expongas el puerto 3040 a Internet. El servicio no almacena pedidos ni sustituye una conciliación contable. La disponibilidad de marcas y medios de prueba depende de cada proveedor. No se ha certificado la integración con cuentas comerciales.

---

[Jonathan Cabrera](https://github.com/Jonathan-stack-eng) · [LinkedIn](https://www.linkedin.com/in/jonathan-cabrera-16b753243/)
