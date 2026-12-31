# M.A.R.E.A. · Editorial Anarquista

Sitio de la editorial libertaria M.A.R.E.A. Dos funciones: **descargar los PDF
gratis** y **encargar los impresos** para sostener la imprenta. El acceso al
texto nunca se paga.

- **Producción**: https://marea.antarquia.cl/
- **Beta**: https://marea-beta.antarquia.cl/
- **Stack**: HTML + CSS + JavaScript vanilla, Cloudflare Worker y un Durable
  Object con SQLite. Sin frameworks, sin CDN.
- **Contacto**: contacto-marea@riseup.net

## Cómo funciona

- Todos los impresos valen **1000 CLP**.
- La entrega es **solo en Santiago** y se coordina por correo.
- El pago se acuerda **fuera del sitio**. No hay pasarela ni campos de pago.
- El pedido no se guarda en el servidor: el carrito vive en `localStorage` y
  «Armar pedido» abre el correo con el resumen. También se puede copiar.
- Los PDF se descargan libres, con o sin compra.

## Estética

El sitio usa una sola estética, **Xilografía**: papel crudo, tinta negra y
bermellón para el sello y los acentos. Dos tintas planas, esquinas rectas,
filetes y portadas generadas en SVG. Sin texturas, tramas, degradados ni sombras.

El logo es `assets/sello-rojo.png`; el tema claro/noche (`data-theme`) se guarda
en `localStorage` (`marea_tema_v1`) y se aplica antes de pintar. Detalle de
tokens y reglas: [`ESTETICA.md`](ESTETICA.md).

La colección **Hacktivismo** (`/hacktivismo`) tiene una variante propia con dos
modos visuales que se eligen en la cabecera (`data-hackmodo`): **Terminal**
(negro puro, verde fósforo, monoespaciada, con brillo, glitch y líneas de barrido;
es el modo por defecto) y **Panfleto** (papel crudo `#f3efe4`, paneles `#fbf8f0`,
tinta negra `#14120d`, acento azul de imprenta `#1d4ed8` y negro, con letra sans
condensada Liberation Sans Narrow y sin glitch). Las fuentes son propias o del
sistema, sin peticiones externas. Las portadas generadas mantienen el papel crudo
con la barra de acento azul. El tema se activa con
`data-coleccion="hacktivismo"` en `<html>`, recuerda el modo en `localStorage`
(`marea_hackmodo_v1`) y se retira al volver a otra colección. Los valores
antiguos de modo claro (`claro`, `blueprint`, `plano`, `protocolo`, `cifra`,
`clave`) se migran a `panfleto`.

## Estructura

```
index.html          Vistas públicas y modales
style.css           Tokens de Xilografía y componentes
app.js              Router, catálogo, carrito, modales y portadas SVG
config.js           window.MAREA_PDF_BASE (base de los PDF)
catalogo.json       Respaldo público si /api/catalogo no responde
admin.html          Inventario privado (/admin)
admin.css           Estilos del inventario
admin.js            Login, tabla, destacados, nuevos, ventas y panel
worker/index.js     Worker: assets, PDFs, contador y rutas
worker/admin.js     API del catálogo y del inventario
worker/inventario.js Durable Object con SQLite y siembra inicial
worker/seed.js      Los 38 títulos importados de MAREA.ods
pdfs/               PDFs servidos junto al sitio
assets/             Sello rojo, favicon y tipografías de las portadas
scripts/            build.mjs y validar.mjs
.github/            CI y despliegues a Cloudflare Workers
```

## Catálogo e inventario

La fuente de verdad es el Durable Object `Inventario`, con SQLite. Se siembra
solo la primera vez con `worker/seed.js`:

- **38 títulos** importados de `MAREA.ods` (hojas Historia, Praxis y Hackratas).
  Los dos de Hackratas viven ahora en la colección `hacktivismo`.
- **21 publicados** (los que tenían `T=OK`), **17 ocultos** (posibles textos).
  En beta, `m-103` se publicó solo como prueba visual con el PDF de Editorial
  Gato Negro (`pdfs/hacktivismo-software-libre-y-anarquismo-varios-autores.pdf`);
  en producción sigue oculto.
- Precio único de **1000 CLP**.
- Stock inicial tomado de la columna `Cantidad`; después se ajusta a mano.
- Las ventas antiguas de los dos títulos de Hackratas se dejaron en **0** y no
  cuentan en el panel.

El Excel se usó **solo para la creación inicial**. No se vuelve a leer ni se
modifica. `MAREA.ods` del PC queda intacto.

`/api/catalogo` devuelve solo los títulos publicados. El sitio intenta esa API y,
si falla, usa `catalogo.json` como respaldo estático. La cantidad exacta de
ejemplares no se publica: solo `disponible` (`true`/`false`).

Campos principales de un título:

- `titulo`, `autor`, `coleccion` (`historia`, `praxis` o `hacktivismo`), `paginas`.
  El valor legado `otros` se acepta en la base y se migra a `hacktivismo`.
- `sinopsis`, `archivo` (nombre del PDF o URL `http(s)`), `precio`.
- `disponible`: si hay ejemplares impresos. Sin stock se muestra como **Agotado**;
  el PDF sigue libre. El número de unidades queda solo en el admin.
- `impreso`: distingue una edición impresa agotada de un título **solo digital**.
- `publicado`: si no está marcado, no aparece en el catálogo público.
- `destacado`: lo marca la estrella del admin y el catálogo público lo usa para
  mostrar la etiqueta «Destacado».
- `nuevo`: lo marca el triángulo del admin; el catálogo público muestra una
  cinta diagonal «Nuevo» en la portada. Es manual, no depende de la fecha.

## Admin

El inventario está en **`/admin`**. Se entra con la clave `ADMIN_TOKEN`, la misma
del contador privado de descargas. La clave no se guarda en el navegador: se
cambia por una cookie `HttpOnly` firmada con HMAC-SHA256, válida por 8 horas.

Desde el admin se puede:

- buscar y filtrar por colección, estado, solo destacados o solo nuevos;
- marcar destacados con la estrella y nuevos con el triángulo de la tabla;
- editar título, autoría, colección, páginas, precio, stock, PDF, sinopsis y notas;
- ajustar el precio y la base de vendidos directamente en la tabla;
- sumar o restar stock (queda un movimiento registrado);
- publicar u ocultar títulos;
- crear títulos nuevos;
- exportar todo a CSV o JSON.

La pestaña **Panel de ventas** resume, aparte de la tabla maestra:

- vendidos totales (histórico del Excel + ventas anotadas), ingresos estimados,
  stock total, valor del inventario, stock bajo y agotados;
- ventas registradas por mes y por colección, con gráficas SVG;
- ventas por título (base, ventas, total, ingresos y stock);
- títulos con stock bajo o agotados y los últimos movimientos, paginados de 10
  en 10;

El login tiene límite de 5 intentos cada 10 minutos por IP. La API privada exige
sesión y valida el origen de las escrituras. El panel se sirve en
`/api/admin/panel`.

## Pedidos

El carrito acepta solo títulos impresos con stock, sin mostrar cuántas unidades
quedan. «Armar pedido» muestra el resumen y ofrece:

- **Enviar pedido por correo**: abre `mailto:contacto-marea@riseup.net` con el
  detalle, la entrega solo en Santiago y el pago fuera del sitio.
- **Copiar resumen**: deja el texto listo para pegar en cualquier cliente de correo.
- **Vaciar carrito**.

No hay backend de pedidos, ni pagos, ni datos personales guardados en el sitio.

## Descargas

`app.js` resuelve el enlace en este orden:

1. `archivo` absoluto (`https://…`) → tal cual.
2. `archivo` relativo → `MAREA_PDF_BASE + archivo` (por defecto `pdfs/`).
3. `enlace` externo → tal cual.
4. Nada → botón «Próximamente» deshabilitado.

## Contador privado de descargas

Cada descarga completa de un PDF se cuenta en un Durable Object de Cloudflare,
sin cookies, sin IPs y sin servicios de terceros. Guarda el total histórico por
archivo y el detalle diario (hasta 365 días).

No hay contador visible en el sitio. La consulta es un JSON privado en
`/api/descargas`, protegido con un token Bearer (`ADMIN_TOKEN`). Sin token
responde 401 y el endpoint no se enlaza desde ninguna página.

### Configurar el token

El token debe ser largo (32 bytes o más) y se guarda como secreto del Worker,
nunca en el repositorio:

```bash
openssl rand -hex 32 > ~/.config/antarquia/marea-descargas.token
chmod 600 ~/.config/antarquia/marea-descargas.token

npx wrangler secret put ADMIN_TOKEN --config wrangler.beta.jsonc
npx wrangler secret put ADMIN_TOKEN --config wrangler.jsonc
```

En GitHub Actions, el secreto `DESCARGAS_TOKEN` se carga como `ADMIN_TOKEN` en
cada despliegue (ver `deploy-beta.yml` y `deploy-workers.yml`). Ese mismo valor
es la clave del admin.

### Consultar

```bash
scripts/descargas.sh          # tabla de totales
scripts/descargas.sh --csv    # CSV para planilla
```

El script lee el token de `MAREA_DESCARGAS_TOKEN` o de
`~/.config/antarquia/marea-descargas.token`. También se puede consultar a mano:

```bash
curl -H "Authorization: Bearer $TOKEN" \
  "https://marea.antarquia.cl/api/descargas?days=30"
```

Para beta, cambiar la base:

```bash
MAREA_BASE=https://marea-beta.antarquia.cl scripts/descargas.sh
```

## Desarrollo local

```bash
npm ci
npm run dev
```

`npm run dev` construye `dist/` y levanta `wrangler dev`. El inventario local se
guarda en `.wrangler/state` y se siembra solo la primera vez.

Para el admin local, crear `.dev.vars` con el mismo formato de
`.dev.vars.example`:

```
ADMIN_TOKEN=una-clave-larga
```

Abrir `http://localhost:8787/` y `http://localhost:8787/admin`.

Un servidor estático (`python3 -m http.server`) sigue sirviendo el catálogo
público con el respaldo `catalogo.json`, pero no permite usar el admin.

Antes de publicar:

```bash
node scripts/validar.mjs
npx --yes html-validate@9 index.html admin.html
```

## Publicación

El sitio se sirve desde **Cloudflare Workers** con assets estáticos:

- Producción: `main` → **https://marea.antarquia.cl/** (`deploy-workers.yml`).
- Beta: `develop` → **https://marea-beta.antarquia.cl/** (`deploy-beta.yml`).

`scripts/build.mjs` copia a `dist/` solo lo publicable. El Worker sirve
`index.html` ante cualquier ruta desconocida
(`not_found_handling: "single-page-application"`), por eso el router usa rutas
reales (`/catalogo`, `/catalogo/descarga`) sin `#`.

Para desplegar a mano:

```bash
npm ci
npm run build
npx wrangler deploy --config wrangler.jsonc       # producción
npx wrangler deploy --config wrangler.beta.jsonc  # beta
```

El binding `INVENTARIO` se crea con la migración `v2` de `wrangler.jsonc` en el
primer despliegue. Los datos persisten entre despliegues.

## Origen del catálogo

Los 38 títulos salen de `MAREA.ods`, el inventario real de la editorial:

- 19 en la hoja **Historia**, 17 en **Praxis** y 2 en **Hackratas**.
- La columna `T=OK` definió los 21 publicados.
- Los otros 17 quedaron ocultos, listos para publicar cuando el texto esté listo.
- Las portadas siguen siendo SVG generadas; las ediciones especiales con imagen
  se resolverán más adelante, probablemente en eventos y no en la web.
