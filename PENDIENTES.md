# Pendientes — Marea

Sitio de la editorial libertaria Marea. Dominio final: `marea.antarquia.cl`.

## 0. Correo

- [ ] Crear en Riseup el alias `contacto-marea@riseup.net` (entrega en
      `antarquia@riseup.net`) y probar un pedido real de punta a punta.

## 1. Catálogo

El inventario base salió de `MAREA.ods`: **38 títulos** (19 Historia, 17 Praxis
y 2 Hackratas). Se publicaron los **21** que tenían `T=OK`; los otros **17**
quedaron ocultos en el admin.

- [x] Importar los 38 títulos desde el Excel, sin modificarlo.
- [x] Precio único de 1000 CLP para todos los impresos.
- [x] Stock inicial desde la columna `Cantidad`; después se ajusta a mano.
- [x] Ocultar las cantidades de stock en el catálogo y la ficha pública.
- [x] Estrella de destacados en el admin y etiqueta «Destacado» en la web.
- [x] Marca manual de «Nuevo» con triángulo en el admin y cinta diagonal en la portada.
- [x] Nueva colección Hacktivismo (beta): modos **Terminal** verde fósforo y
      **Panfleto** (papel crudo, tinta negra y azul de imprenta), portada con
      barra azul y migración de los dos títulos de Hackratas desde «otros».
      Panfleto usa letra sans condensada incrustada y no lleva glitch; Terminal
      conserva la monoespaciada con glitch.
- [x] Elegir Panfleto como variante clara definitiva de Hacktivismo; las demás
      variantes de prueba (Protocolo, Cifra, Clave, Plano, Blueprint, Claro) se
      retiraron del selector y migran a Panfleto.
- [ ] Publicar en producción los títulos de Hacktivismo (`m-103` y `m-104`)
      cuando tengan sinopsis editorial y licencia revisada. En beta, `m-103`
      quedó publicado como prueba visual con el PDF de Editorial Gato Negro
      (`pdfs/hacktivismo-software-libre-y-anarquismo-varios-autores.pdf`);
      `m-104` sigue oculto.
- [x] Registrar ventas desde el admin y panel de ventas e inventario con gráficas.
- [x] Dejar en 0 las ventas antiguas de Hackratas; no cuentan en el panel.
- [x] Editar «Base» y el precio directamente en la tabla, sin abrir la ficha.
- [x] Separar `impreso` de `publicado` para distinguir «Solo digital», «Agotado»
      y «Oculto».
- [ ] **Sinopsis de los 17 ocultos**: escribirla antes de publicarlos.
- [ ] **Clasificación de los ocultos**: revisar una por una con la editorial.
- [ ] **Año**: hoy no se muestra en las fichas.
- [ ] **Portadas reales**: las públicas usan portada SVG generada. Las ediciones
      especiales con imagen se resolverán más adelante, probablemente en eventos.
- [ ] **Títulos dudosos**: «Ai Ferri Corti» (¿es el título o una expresión?) y
      «Golpear donde duele y El buque de los necios» (¿dos textos en un cuadernillo?).
- [ ] **«Contra los jueces»**: la planilla dice 180 páginas y $2.000; parece un
      libro, no un cuadernillo. Confirmar.

## 2. PDFs

Los 21 cuadernillos públicos están en `pdfs/`, servidos desde el mismo sitio,
más la copia de prueba de `m-103` para beta. El contador privado de descargas
los registra en `/api/descargas`.

- [x] Definir dónde viven los PDFs (mismo sitio, `pdfs/`).
- [x] Subirlos y rellenar `archivo` en cada ficha.
- [ ] **Licencias**: confirmar la de cada texto antes de difundirlo fuera del sitio.

## 3. Contenido del WordPress viejo

`porlaanarquia.wordpress.com/catalogos/` tiene **31 publicaciones** con portada y
enlace de Mega (18 antiguas, 11 actuales, 2 hackratas). El WordPress se va a retirar.

- [ ] Rescatar las 31 portadas y sus descripciones.
- [ ] Verificar los enlaces de Mega (2016–2019; varios pueden estar caídos).
- [ ] Cruzar esas 31 fichas con las 38 del inventario y unificar duplicados.

## 4. Publicación

- [x] Migrar de GitHub Pages a Cloudflare Workers.
- [x] Beta en `develop` → https://marea-beta.antarquia.cl/
- [x] Admin propio en `/admin` sobre Durable Object con SQLite.
- [x] Retirar Pages CMS y sus archivos de configuración.
- [x] Pasar el release de beta a producción (`main` → https://marea.antarquia.cl/).
- [x] Verificar en producción: catálogo de 21, precios 1000, stock oculto,
      login, panel de ventas y export (10 dic 2026).
- [ ] Retirar el aviso del WordPress viejo y enlazar el catálogo desde
      `porlaanarquia.antarquia.cl`.

## 5. Seguridad y CI

- [x] Escapado del catálogo y validación de esquemas (`http(s)` o relativo).
- [x] CSP en `index.html` y en `/admin`.
- [x] Cookie de sesión `HttpOnly`, `SameSite=Strict` y firma HMAC.
- [x] Límite de intentos de login por IP.
- [x] CI: catálogo, sintaxis de JS, HTML y gitleaks.
- [x] `LICENSE`, `SECURITY.md`, `robots.txt`, `.editorconfig`, `.gitattributes`.
- [ ] Revisar que el token de Cloudflare tenga solo los permisos necesarios
      (Workers Scripts; el deploy no necesita D1).

## 6. Decisiones de diseño

- [x] **Estética definitiva: Xilografía** (4 nov 2026). Papel crudo, tinta negra
      y bermellón, con colores planos. Ver [`ESTETICA.md`](ESTETICA.md).
- [x] Logo oficial `assets/sello-rojo.png` en cabecera, portada, pie y fichas.
- [x] Marca visible `M.A.R.E.A.`, sin subtítulo.
- [x] Manifiesto definitivo en Difusión y su introducción en Inicio.
- [x] Pedido por correo, solo Santiago y pago fuera del sitio.
- [ ] **Fuentes**: evaluar una Mincho self-hosteada y subseteada para titulares
      (la CSP prohíbe fuentes externas). Hoy todo va con pilas del sistema.
- [ ] Revisar el contraste del bermellón en textos pequeños (hoy se usa solo en
      titulares, sellos y botones).

## 7. Después

- [ ] Revisar accesibilidad con teclado y lector de pantalla en tema claro y oscuro.
- [ ] Evaluar Instagram como canal secundario; por ahora solo correo.
- [ ] Documentar el respaldo del Durable Object (exportar CSV/JSON desde el admin).
