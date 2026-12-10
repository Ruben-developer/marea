# Seguridad — M.A.R.E.A.

Sitio público servido por un Cloudflare Worker, con un admin privado en `/admin`
y un Durable Object con SQLite para el inventario. No hay pagos ni datos
personales de compra: el pedido se arma por correo.

## Cómo reportar

Escribe a **contacto-marea@riseup.net** con la URL afectada, qué ocurre
y cómo reproducirlo.

Si el fallo permite ejecutar código en el navegador de otra persona o entrar al
admin, no abras un issue público: manda el correo primero.

## Medidas vigentes

- **Escapado** de todo el contenido del catálogo antes de insertarlo en el DOM
  (`esc()` en `app.js`).
- **Validación de esquemas**: `archivo` solo admite ruta relativa o `http(s)`;
  `enlace` debe ser `http(s)`. Se rechazan `javascript:`, `data:` y cualquier
  otro esquema, tanto en el sitio como en `scripts/validar.mjs`.
- **CSP** en `index.html` y en `/admin`: todo se sirve del propio dominio; no hay
  CDN, tipografías de terceros ni peticiones externas.
- **Admin**:
  - clave `ADMIN_TOKEN` (secreto del Worker, nunca en el repositorio);
  - cookie `HttpOnly`, `SameSite=Strict`, `Secure` en HTTPS y firma HMAC-SHA256;
  - sesión de 8 horas;
  - límite de 5 intentos de login cada 10 minutos por IP;
  - las escrituras validan el `Origin`;
  - `X-Robots-Tag: noindex, nofollow` y `Cache-Control: no-store`.
- **Sin datos de pedido**: el carrito vive en `localStorage`; el resumen se envía
  o se copia desde el navegador. No hay pasarela de pago ni campos de tarjeta.
- **CI** (`.github/workflows/ci.yml`): valida el catálogo, la sintaxis del
  JavaScript, el HTML y escanea secretos con gitleaks.

## Alcance

Entra: XSS o inyección vía catálogo, robo o bypass de la sesión del admin,
enlaces maliciosos, dependencias comprometidas.

No entra: errores del catálogo, precios o stock desactualizados, spam al correo,
o cualquier acuerdo de pago y entrega hecho fuera del sitio.
