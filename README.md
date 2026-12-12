# ANSI BBS Viewer (Thunderbird)

Extensión para Thunderbird (128+, MV3) que agrega un botón **"Modo ANSI"** en la barra de
acciones del mensaje. Al presionarlo, toma el mensaje crudo, interpreta las secuencias ANSI
(colores, posicionamiento de cursor, bloques CP437) y lo dibuja como lo haría un visor de
ANSI de DOS/BBS. No hace ninguna detección automática: solo trabaja cuando se aprieta el botón.

- Botón "Modo ANSI": superpone el render sobre el panel del mensaje. Se vuelve con
  "✕ Texto normal", con `Esc`, o apretando el botón otra vez.
- Menú contextual en la lista de mensajes: "Ver en modo ANSI (pestaña nueva)".
- Opciones: zoom, charset (Auto / UTF-8 / CP437), columnas (80/132/160), iCE colors,
  copiar texto plano, guardar PNG.

### Así se ve

Un mensaje de FidoNet con arte ANSI, tal como lo muestra Thunderbird normalmente:

![Mensaje con secuencias ANSI sin interpretar](docs/antes.png)

El mismo mensaje después de apretar **Modo ANSI** (el botón que marca la flecha):

![Mensaje mostrado en Modo ANSI](docs/despues.png)

## Soporte ANSI

SGR (colores 16, 256 y truecolor, bold → color brillante, blink, inverse), movimiento de
cursor `A B C D E F G H f d`, `J`, `K`, `s/u`, `ESC 7/8`, PabloDraw `t` (24 bits), tabs,
fin en `^Z` (SAUCE), líneas kludge FidoNet `^A`. `ESC[2J` abre una "página" nueva debajo en
lugar de borrar la anterior. Si el gateway sacó los ESC (o los convirtió a `←`), los repara.

Los bloques (`█▀▄▌▐░▒▓`, cuadrantes) y las líneas de caja simples/dobles se dibujan
geométricamente para que encajen sin huecos; el resto de los caracteres usa la fuente.
Para un look VGA auténtico, instalá **"Px437 IBM VGA 8x16"** de *The Ultimate Oldschool PC
Font Pack* (int10h.org). Evitá "Perfect DOS VGA 437": mapea glifos por byte y no por Unicode.

## Instalar para desarrollo

**Opción A: temporal (recomendada mientras se edita)**
Herramientas → Herramientas para desarrolladores → *Depurar complementos* →
*Cargar complemento temporal…* → elegir `manifest.json`. Tiene botón *Recargar* tras cada cambio.
Se pierde al cerrar Thunderbird.

**Opción B: proxy file (el "symlink")**
Crear `<perfil>/extensions/ansi-bbs-viewer@bbs.docksud.com.ar` con la ruta absoluta de este
directorio como único contenido, y reiniciar Thunderbird. Si aparece desactivada, activarla en
Complementos y temas. Después de cambiar el código hay que reiniciar Thunderbird.

**Opción C: paquete**
`./build.sh` genera `ansiviewer.xpi` → Complementos → ⚙ → *Instalar complemento desde archivo*.

## Notas técnicas

- El visor del panel se carga con `scripting.messageDisplay.registerScripts`. Thunderbird lo
  inyecta en cada mensaje mostrado, pero solo queda escuchando: no analiza nada hasta el clic.
- Thunderbird muestra los mensajes con JavaScript desactivado, y en ese caso un `<canvas>` no
  se pinta. Por eso se dibuja en un canvas fuera del documento y se muestra como `<img>` PNG.
- `tools/`: cliente Marionette para depurar en vivo (`MOZ_REMOTE_ALLOW_SYSTEM_ACCESS=1
  thunderbird --marionette`): `node tools/tb.js tools/reload.js`, `probe.js`, `load-temp.js`.

## Archivos

- `background.js`: botón, obtiene el mensaje crudo (`messages.getRaw`) e inyecta el visor.
- `content.js`: overlay en el panel del mensaje (shadow DOM).
- `lib/mime.js`: extrae el `text/plain` (multipart, base64, quoted-printable).
- `lib/ansi.js`: decodificación (UTF-8/CP437), intérprete ANSI y render en canvas.
- `lib/ui.js`: barra de herramientas y canvas, compartido por el overlay y la pestaña.
- `viewer/`: pestaña de visualización. Abierta sin `?id=` permite abrir archivos `.ans`/`.eml`.
- `test/`: para probar con mensajes propios (`.eml`); no se versionan (ver `.gitignore`).

## Licencia

GPL-3.0. Ver [LICENSE](LICENSE).
