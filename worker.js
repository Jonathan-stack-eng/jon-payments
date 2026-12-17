import { WorkerEntrypoint } from "cloudflare:workers";

const methods = ["card", "paypal", "yappy"];
const status = { simulation: true, methods };

// Solo Órbita puede invocar este método mediante su service binding.
export default class Pulso extends WorkerEntrypoint {
  simulate(action) {
    switch (action) {
      case "methods": return status;
      case "start": return { simulation: true };
      case "approve": return { state: "verified" };
      case "decline": return { state: "failed" };
      default: throw new Error("Operación no disponible");
    }
  }
  fetch(request) {
    const path = new URL(request.url).pathname;
    if (request.method !== "GET") return new Response(null, { status: 405 });
    if (path === "/api/v1/methods" || path === "/api/v1/health")
      return Response.json(status);
    if (path !== "/") return new Response(null, { status: 404 });
    return new Response(`<!doctype html><html lang="es"><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1"><title>Pulso Pagos</title>
<style>body{background:#102331;color:white;font:18px/1.6 system-ui;margin:12vh auto;padding:24px;max-width:560px}b,a{color:#73e2c5}h1{font-size:clamp(2rem,9vw,4rem);line-height:1}section{background:#1c3546;border-radius:20px;padding:24px;margin:24px 0}a{display:block;padding:10px 0}</style>
<b>● Servicio de simulación</b><h1>Pulso Pagos</h1><p>Prueba el flujo de compra desde Órbita Store. Puedes aprobar o rechazar la operación sin efectuar un cobro.</p>
<section>Visa y Mastercard<br>PayPal<br>Yappy</section>
<a href="https://orbita-store.jon-contabilidad.workers.dev/">Ir a Órbita Store →</a>
<a href="/api/v1/methods">Ver métodos en JSON</a></html>`, {headers:{
      "Content-Type":"text/html; charset=utf-8",
      "Content-Security-Policy":"default-src 'none'; style-src 'unsafe-inline'; frame-ancestors 'none'; base-uri 'none'"
    }});
  }
}
