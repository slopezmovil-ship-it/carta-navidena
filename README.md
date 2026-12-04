# 🎄 Tarjeta de Navidad interactiva

Sala de noche pintada en canvas: chimenea con fuego de partículas que ilumina el cuarto, árbol de miles de agujas con luces que titilan, cuadro familiar sobre la chimenea, y en primer plano (desenfocado, como en una foto) una mesa con tamal y café humeante. La escena se mueve con paralaje al mover el dedo, el mouse o inclinar el teléfono.

Al tocar el regalo empieza la **música navideña** (caja musical con *Noche de paz* y *Jingle Bells*, generada en el navegador, más el crepitar de la chimenea) y luego:
**el regalo se desenvuelve → fotos instantáneas que se revelan con su pie de foto → mensaje personal → vale "Válido por:"**.

Cada persona tiene **su propio enlace**: `https://TU-PROYECTO.vercel.app/sofia-k7m2`

## Estructura

```
data/            ← un archivo .json por persona (el nombre del archivo = su enlace)
fotos/<enlace>/  ← las fotos de esa persona
crear.html       ← formulario para generar el .json sin tocar código
tarjeta.html     ← la tarjeta (no hace falta tocarla)
404.html         ← copia de tarjeta.html, respaldo por si Vercel no aplica la regla de enlaces
js/escena.js     ← la sala pintada en canvas (fuego, luces, paralaje)
js/musica.js     ← la música de caja musical y el sonido de la chimenea
```

## Crear la tarjeta de alguien

1. Abre `/crear` (en tu sitio de Vercel, o abriendo `crear.html` en el navegador).
2. Llena nombre, fotos con su pie, mensaje y vale. Pulsa **Generar** y **Descargar**.
3. Guarda el archivo descargado en `data/` (por ejemplo `data/sofia-k7m2.json`).
4. Crea la carpeta `fotos/sofia-k7m2/` y copia ahí las fotos con los mismos nombres.
5. Vuelve a publicar. El enlace queda en `https://TU-PROYECTO.vercel.app/sofia-k7m2`.

Usa `data/demo.json` como ejemplo. Campos:

| Campo | Qué es |
|---|---|
| `nombre` | Nombre de la persona |
| `de` | De parte de quién |
| `titulo` | (opcional) Título grande arriba |
| `fotos` | Lista de `{ "src": "fotos/.../foto.jpg", "pie": "texto" }` |
| `saludoCarta`, `mensaje`, `firma` | La carta. En `mensaje`, `\n\n` separa párrafos |
| `vale.validoPor` | Lo que quieras: `"$50.00"` (se ve grande, como monto) o `"Un día de pizza y películas"` |
| `vale.nota`, `vale.vence` | (opcional) Nota pequeña y fecha de vencimiento |
| `abrirDesde` | (opcional) `"2026-12-24T18:00"`: antes de esa hora el regalo tiene candado con cuenta regresiva |
| `fotoCuadro` | (opcional) Foto del cuadro sobre la chimenea. Si no se pone, usa la primera foto. `null` = sin cuadro |
| `musica` | (opcional) Ruta a un .mp3 propio en lugar de la caja musical. `false` = sin música |

**Vista previa antes de la fecha:** agrega `?vistaprevia` al final del enlace.

**Fotos:** cuadradas se ven mejor (se recortan al centro). Reduce su tamaño a ~1200 px para que carguen rápido.

## Publicar en Vercel

**Opción A, desde la terminal (sin GitHub):**
```bash
npm i -g vercel
cd navidad
vercel          # la primera vez te pide iniciar sesión y crear el proyecto
vercel --prod   # publica la versión final
```
Cada vez que agregues a alguien, vuelve a correr `vercel --prod`.

**Opción B, con GitHub:** sube esta carpeta a un repositorio, y en vercel.com → *Add New → Project* importa el repositorio. No hace falta configurar nada (no tiene build). Cada cambio que subas se publica solo.

## Privacidad
- Los enlaces llevan un código al azar para que no se puedan adivinar.
- El sitio le pide a Google que no lo indexe (`noindex` + `robots.txt`).
- Aun así, cualquiera que tenga el enlace puede ver la tarjeta: compártelo solo con quien corresponde.
