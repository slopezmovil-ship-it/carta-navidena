// Sube una foto (ya reducida en el teléfono) a la carpeta de su tarjeta.
// POST /api/foto   cabeceras: x-enlace, x-clave   cuerpo: la imagen
import { configurado, guardar, leerTexto } from "../lib/almacen.js";
import { responder, leerCuerpo, claveValida, enlaceValido, aleatorio } from "../lib/util.js";
import { esAdmin } from "../lib/admin.js";

const MAX = 4 * 1024 * 1024;

function tipoImagen(b) {
  if (b.length > 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return ["image/jpeg", "jpg"];
  if (b.length > 8 && b.toString("hex", 0, 8) === "89504e470d0a1a0a") return ["image/png", "png"];
  if (b.length > 12 && b.toString("ascii", 0, 4) === "RIFF" && b.toString("ascii", 8, 12) === "WEBP") return ["image/webp", "webp"];
  return null;
}

export default async function handler(req, res) {
  if (req.method !== "POST") return responder(res, 405, { error: "Método no permitido" });
  if (!configurado()) return responder(res, 503, { error: "El almacenamiento no está activado" });
  try {
    const enlace = req.headers["x-enlace"], clave = req.headers["x-clave"];
    if (!enlaceValido(enlace)) return responder(res, 400, { error: "Enlace inválido" });
    const actual = await leerTexto(`tarjetas/${enlace}/tarjeta.json`);
    if (!actual || !(claveValida(clave, JSON.parse(actual).claveHash) || (await esAdmin(clave)))) return responder(res, 403, { error: "Sin permiso" });

    const cuerpo = await leerCuerpo(req, MAX);
    const tipo = tipoImagen(cuerpo);
    if (!tipo) return responder(res, 415, { error: "El archivo no es una imagen válida" });

    const url = await guardar(`tarjetas/${enlace}/foto-${Date.now().toString(36)}-${aleatorio(4)}.${tipo[1]}`, cuerpo, tipo[0]);
    responder(res, 200, { url });
  } catch (e) {
    if (e.estado === 413) return responder(res, 413, { error: "La foto es demasiado grande" });
    console.error(e);
    responder(res, 500, { error: "No se pudo guardar la foto" });
  }
}
