# Estética — M.A.R.E.A.

Estética única: **Xilografía**. Dos tintas planas, papel crudo y tinta negra,
con el bermellón reservado al sello y a los acentos. La referencia es la imprenta
de talla: marcos, filetes, título en bloque y sello estampado.

Sin texturas, sin tramas, sin degradados, sin sombras y sin capas translúcidas.
Todo se resuelve con colores planos. La colección **Hacktivismo** tiene una
variante propia con Terminal verde fósforo y cuatro variantes claras en
evaluación (Protocolo, Cifra, Clave y Panfleto), documentadas más abajo.

## Tokens

Definidos en `style.css` bajo `:root` (claro) y `:root[data-theme=dark]`:

| Token | Claro | Oscuro | Uso |
|---|---|---|---|
| `--bg` | `#e9e1cd` | `#14130f` | fondo |
| `--bg2` | `#f4eddc` | `#1c1a15` | paneles y tarjetas |
| `--ink` | `#17150f` | `#efe7d4` | texto, filetes y botones |
| `--ink2` | `#4a4437` | `#b6ad97` | texto secundario |
| `--line` | `#c3b795` | `#3f3a2e` | líneas suaves |
| `--acento` | `#b5342a` | `#e0574a` | sello, acentos y CTA |
| `--on-acento` | `#f7f1e3` | `#14130f` | texto sobre bermellón |

Tipografías: pila serif del sistema para titulares (`--display`), serif para el
cuerpo (`--body`), sans para botones (`--sans`) y mono para metadatos (`--mono`).
No hay fuentes externas: la CSP solo permite el propio dominio.

## Logo y sello

El logo es `assets/sello-rojo.png` (500×500, fondo transparente). Se usa como
`<img class="logo">` en cabecera, portada, pie y ficha; el tamaño se controla con
`--s` (`style="--s:64px"`). Las portadas generadas no dibujan sello.

## Portadas

`portada()` en `app.js` usa la imagen de `catalogo.json` si existe; si no, dibuja
`portadaXilo()`: papel crudo `#ede6d4`, doble marco negro, título en bloque en
mayúsculas, barra de acento a la izquierda y etiqueta al pie con el autor.

La barra de acento tiene alto fijo (132 unidades), independiente del título. La
colección decide los acentos: Historia = barra bermellón (`#b5342a`) y etiqueta
negra; Praxis = barra negra y etiqueta bermellón; Hacktivismo = barra azul
(`#1f6feb`) y etiqueta negra. El título se ajusta solo: baja de cuerpo (de 30 a
12 px) y gana líneas (hasta 6) para no superar la barra; solo se recorta con
elipsis si el texto excede ese límite. El nombre del autor va en Liberation Sans
dentro de la etiqueta, con ancho y aire respecto al marco. La portada no lleva
marca, colección, sello ni líneas decorativas.

## Colección Hacktivismo

La ruta `/hacktivismo` activa `data-coleccion="hacktivismo"` en `<html>` y
aplica una variante propia sobre la misma estructura de Xilografía. El modo se
elige en la cabecera con un `<select>` y se guarda en `data-hackmodo` y en
`localStorage` (`marea_hackmodo_v1`); por defecto es `terminal`.

| Modo | Fondo / paneles | Tinta | Acento | Detalles |
|---|---|---|---|---|
| `terminal` | `#000` / `#031008` | `#c4ffd9` | `#2dff86` | negro puro, verde fósforo, monoespaciada, brillo, glitch y líneas de barrido |
| `protocolo` | `#f0f4f8` / `#fff` | `#111827` | `#0052cc` y `#0284c7` | gris hielo, azul cobalto/eléctrico y grilla técnica de 24 px |
| `cifra` | `#f7f9fc` / `#fff` | `#0a0f1a` | `#0057ff` y `#0091ff` | blanco frío, azul eléctrico y líneas verticales cada 48 px |
| `clave` | `#e9f1fb` / `#fff` | `#0b1424` | `#1d4ed8` y `#0b1424` | azul hielo, azul profundo y trama de puntos de 16 px |
| `panfleto` | `#f3efe4` / `#fbf8f0` | `#14120d` | `#1d4ed8` y `#14120d` | papel crudo, tinta negra y azul de imprenta |

En Terminal las fuentes son pilas monoespaciadas del sistema, con sombra
cromática y una animación de glitch breve en los titulares; la barra del título
parpadea como cursor y hay un velo sutil de líneas horizontales.

Las cuatro variantes claras usan Liberation Sans Narrow Bold (incrustada en
`assets/fonts/LiberationSansNarrow-Bold.woff2`, SIL OFL 1.1) para titulares y
controles, con Liberation Sans para el cuerpo; son letras técnicas condensadas,
sin monoespaciada ni efecto de hacker, y no llevan glitch, sombra cromática ni
parpadeo. El sello se tiñe con un filtro CSS según el modo (azul/verde) y las
portadas generadas siempre usan la barra azul `#1f6feb`.

## Tema claro / oscuro

`data-theme="light|dark"` en `<html>` para el resto del sitio. Se guarda en
`localStorage` (`marea_tema_v1`) y un script en `<head>` lo aplica antes de
pintar para evitar el destello. El botón de la cabecera alterna y actualiza
`<meta name="theme-color">`; queda oculto mientras está activo el tema de
Hacktivismo, que usa su propio selector de modo.

## Reglas de estilo

- Esquinas rectas: sin `border-radius` en paneles, botones ni tarjetas.
- Filetes de 1–2 px; el pie y la cabecera usan trazos más gruesos.
- El bermellón no se usa para párrafos pequeños: solo titulares, sellos, el
  cierre de la portada y botones.
- Nada decorativo que simule papel: ni ruido, ni puntos, ni líneas de fondo.
