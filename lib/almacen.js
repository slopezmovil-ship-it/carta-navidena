// Almacenamiento de tarjetas y fotos en Vercel Blob, una carpeta por tarjeta:
//   tarjetas/<enlace>/tarjeta.json
//   tarjetas/<enlace>/foto-xxxx.jpg
// Para pruebas locales (sin Vercel) se puede usar una carpeta: ALMACEN_LOCAL=/ruta
import { put, get, list, del, BlobNotFoundError } from "@vercel/blob";
import fs from "node:fs/promises";
import path from "node:path";

const LOCAL = process.env.ALMACEN_LOCAL;

export function configurado() {
  return Boolean(process.env.BLOB_READ_WRITE_TOKEN || LOCAL);
}

export async function guardar(ruta, cuerpo, tipo, cacheSegundos = 31536000) {
  if (LOCAL) {
    const archivo = path.join(LOCAL, ruta);
    await fs.mkdir(path.dirname(archivo), { recursive: true });
    await fs.writeFile(archivo, cuerpo);
    return `/_local/${ruta}`;
  }
  const r = await put(ruta, cuerpo, {
    access: "public",
    contentType: tipo,
    addRandomSuffix: false,
    allowOverwrite: true,
    cacheControlMaxAge: cacheSegundos,
  });
  return r.url;
}

export async function leerTexto(ruta) {
  if (LOCAL) {
    try { return await fs.readFile(path.join(LOCAL, ruta), "utf8"); } catch { return null; }
  }
  // Los archivos públicos pasan por la caché del CDN de Blob (hasta 60 s), y useCache:false
  // solo funciona con archivos privados. Para leer siempre la última versión (por ejemplo,
  // justo después de publicar) se pide la URL con un parámetro único, que el CDN no tiene guardado.
  const tienda = (process.env.BLOB_READ_WRITE_TOKEN || "").split("_")[3];
  if (tienda) {
    const r = await fetch(`https://${tienda}.public.blob.vercel-storage.com/${ruta}?v=${Date.now()}${Math.random().toString(36).slice(2, 6)}`, { cache: "no-store" });
    if (r.status === 404) return null;
    if (r.ok) return await r.text();
    // cualquier otro error: se intenta con la librería
  }
  try {
    const r = await get(ruta, { access: "public", useCache: false });
    if (!r || r.statusCode !== 200 || !r.stream) return null;
    return await new Response(r.stream).text();
  } catch (e) {
    if (e instanceof BlobNotFoundError) return null;
    throw e;
  }
}

// Solo se aceptan fotos guardadas por este mismo portal, dentro de la carpeta de la tarjeta
export function fotoPermitida(url, enlace) {
  if (typeof url !== "string") return false;
  if (LOCAL) return url.startsWith(`/_local/tarjetas/${enlace}/`);
  try {
    const u = new URL(url);
    return u.protocol === "https:" && u.hostname.endsWith(".public.blob.vercel-storage.com") &&
      u.pathname.startsWith(`/tarjetas/${enlace}/`);
  } catch { return false; }
}

// Lista todos los archivos bajo un prefijo: [{ pathname, url, size, uploadedAt }]
export async function listar(prefijo) {
  if (LOCAL) {
    const base = path.join(LOCAL, prefijo);
    const salida = [];
    async function recorrer(dir) {
      let entradas = [];
      try { entradas = await fs.readdir(dir, { withFileTypes: true }); } catch { return; }
      for (const e of entradas) {
        const f = path.join(dir, e.name);
        if (e.isDirectory()) await recorrer(f);
        else {
          const st = await fs.stat(f);
          const rel = path.relative(LOCAL, f).split(path.sep).join("/");
          salida.push({ pathname: rel, url: `/_local/${rel}`, size: st.size, uploadedAt: st.mtime });
        }
      }
    }
    await recorrer(base.endsWith("/") ? base : path.dirname(base + "x"));
    return salida.filter((b) => b.pathname.startsWith(prefijo));
  }
  const salida = [];
  let cursor;
  do {
    const r = await list({ prefix: prefijo, cursor, limit: 1000 });
    salida.push(...r.blobs.map((b) => ({ pathname: b.pathname, url: b.url, size: b.size, uploadedAt: b.uploadedAt })));
    cursor = r.hasMore ? r.cursor : undefined;
  } while (cursor);
  return salida;
}

// Borra archivos por su URL o ruta
export async function borrar(urls) {
  urls = (Array.isArray(urls) ? urls : [urls]).filter(Boolean);
  if (!urls.length) return;
  if (LOCAL) {
    for (const u of urls) {
      const rel = u.startsWith("/_local/") ? u.slice(8) : u;
      await fs.rm(path.join(LOCAL, rel), { force: true });
    }
    return;
  }
  for (let i = 0; i < urls.length; i += 500) await del(urls.slice(i, i + 500));
}
