// Almacenamiento de tarjetas y fotos en Vercel Blob, una carpeta por tarjeta:
//   tarjetas/<enlace>/tarjeta.json
//   tarjetas/<enlace>/foto-xxxx.jpg
// Para pruebas locales (sin Vercel) se puede usar una carpeta: ALMACEN_LOCAL=/ruta
import { put, get, BlobNotFoundError } from "@vercel/blob";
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
  try {
    // useCache:false lee directo del almacenamiento: siempre la versión más reciente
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
