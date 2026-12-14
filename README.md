# Jon Payments

Servicio privado de Jonathan Cabrera para probar pagos en USD desde Node.js 24. Funciona como proceso independiente en 127.0.0.1:3040 y no necesita paquetes externos. No contiene rutas de producción.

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
