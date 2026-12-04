# 🎄 Tarjetas de Navidad interactivas

Portal de autoservicio: cualquiera con el enlace entra a **/crear**, sube sus fotos, escribe su mensaje y el vale, y recibe un **enlace propio** para compartir (por ejemplo `https://carta-navidena.vercel.app/sofia-k7m2x9qa`).

La tarjeta es una sala de noche pintada en canvas: chimenea con fuego que ilumina el cuarto, árbol con luces, cuadro con una foto sobre la chimenea y una mesa con tamal y café. Se mueve con paralaje y tiene música navideña (caja musical con *Noche de paz* y *Jingle Bells*, generada en el navegador) con el crepitar de la chimenea. Al tocar el regalo: **regalo que se desenvuelve → fotos instantáneas que se revelan → carta personal → vale "Válido por:"**.

## Activar el almacenamiento (una sola vez)

Las fotos y textos se guardan en **Vercel Blob**, una carpeta por tarjeta:

```
tarjetas/<enlace>/tarjeta.json
tarjetas/<enlace>/foto-….jpg
```

1. En vercel.com abre el proyecto **carta-navidena** → pestaña **Storage**.
2. **Create** → **Blob**. Si te pregunta el tipo de acceso, elige **Public** (las tarjetas se abren por enlace).
3. Conéctalo al proyecto en todos los entornos (Production, Preview, Development). Vercel crea solo la variable `BLOB_READ_WRITE_TOKEN`.
4. **Deployments** → en el último, menú **⋯** → **Redeploy**.

Listo: `/crear` ya puede guardar tarjetas. Si no está activado, el portal muestra un aviso.

### Clave del portal (opcional, recomendado)

Si no quieres que cualquier desconocido cree tarjetas en tu almacenamiento, en **Settings → Environment Variables** agrega `CLAVE_PORTAL` con la clave que quieras y vuelve a desplegar. El portal la pedirá antes de crear una tarjeta (editar no la pide; usa el enlace de edición).

## Cómo se usa

1. Entra a `/crear`, llena los datos y sube las fotos (se achican en el teléfono antes de subirse).
2. Al terminar recibes:
   - **El enlace de la tarjeta**, para compartir (botón de WhatsApp incluido).
   - **El enlace para editar**, privado: es el mismo enlace con la llave al final (`/<enlace>?editar=<llave>`). Con él cambias textos y fotos; las fotos que quites se borran también de Blob. El navegador también lo recuerda en "Mis tarjetas".
2. Antes de crear, la persona debe aceptar que cualquiera con el enlace puede ver la tarjeta.
3. Agrega `?vistaprevia` al enlace para verla aunque tenga candado por fecha.

## Administración (`/adm`)

No tiene botón en ninguna página: se entra escribiendo `/adm` en la dirección.

- **La primera vez** pide crear la clave de administrador (mínimo 8 caracteres). Se guarda solo su huella en `config/admin.json` dentro de Blob, y el navegador la recuerda.
- **Olvidaste la clave:** en Vercel → Storage → Browse data, borra `config/admin.json` y vuelve a entrar a `/adm` para crear otra. También puedes fijarla con la variable `CLAVE_ADMIN` en Vercel, que tiene prioridad.
- Muestra el **espacio usado** en Blob contra el límite (1 GB por defecto; se cambia con la variable `LIMITE_BLOB_GB`), la lista de tarjetas con **Ver / Editar / Copiar enlace / Eliminar**, y **Limpiar sobrantes** (tarjetas sin terminar de más de un día y fotos que ya no usa ninguna tarjeta).
- **Eliminar** borra la carpeta completa de la tarjeta en Blob (textos y fotos).
- **Editar** como administrador abre `/<enlace>?editar=admin`, que funciona solo en el navegador donde entraste a `/adm`.

## Estructura

```
index.html        ← portada con "Crear una tarjeta" y "Ver ejemplo"
adm.html          ← administración (en /adm, sin enlace visible)
crear.html        ← portal de autoservicio (js/portal.js, css/portal.css)
tarjeta.html      ← la tarjeta (404.html es una copia, de respaldo)
js/escena.js      ← la sala pintada en canvas (fuego, luces, paralaje)
js/musica.js      ← caja musical y sonido de la chimenea
api/              ← funciones de Vercel: estado, tarjeta (crear/leer/editar), foto (subir), adm (administración)
lib/              ← almacenamiento (Vercel Blob) y utilidades
data/demo.json    ← tarjeta de ejemplo fija, en /demo
```

## Seguridad y límites
- Cada tarjeta tiene una clave de edición aleatoria; solo se guarda su huella (hash), nunca la clave.
- Solo se aceptan imágenes reales (JPG, PNG o WebP) de hasta 4 MB, hasta 3 por tarjeta nueva (las tarjetas que ya tenían más las conservan), y solo fotos subidas a la carpeta de esa tarjeta.
- Los enlaces llevan un código al azar para que no se puedan adivinar, y el sitio pide a los buscadores no indexarse.
- Cualquiera que tenga el enlace de una tarjeta puede verla: compártelo solo con quien corresponde.
- Vercel Blob tiene un plan gratuito con límites de espacio y transferencia; revisa el uso en la pestaña Storage.
