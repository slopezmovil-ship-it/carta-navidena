// Tarjetas creadas desde el portal.
//   GET  /api/tarjeta?e=<enlace>[&clave=...]   lee una tarjeta (con clave: verifica permiso de edición)
//   POST /api/tarjeta { accion: "iniciar", nombre, codigo }        reserva un enlace y devuelve la clave de edición
//   POST /api/tarjeta { accion: "guardar", enlace, clave, datos }  guarda o actualiza los textos y fotos
import { configurado, guardar, leerTexto, fotoPermitida, borrar } from "../lib/almacen.js";
import { esAdmin } from "../lib/admin.js";
import {
  responder, leerCuerpo, hash, claveValida, aleatorio, enlaceValido, baseEnlace, texto, codigoPortalOk,
} from "../lib/util.js";

const ruta = (enlace) => `tarjetas/${enlace}/tarjeta.json`;

async function leer(enlace) {
  const t = await leerTexto(ruta(enlace));
  return t ? JSON.parse(t) : null;
}

// Puede editar quien tenga la clave de la tarjeta, o el administrador
async function permiso(clave, t) {
  return claveValida(clave, t.claveHash) || (await esAdmin(clave));
}

function publico(t) {
  const { claveHash, creada, actualizada, borrador, ...resto } = t;
  return resto;
}

const MAX_FOTOS = 3;

// maxFotos: 3 para tarjetas nuevas; las que ya tenían más conservan su cantidad (sin poder pasarla)
function limpiar(d, enlace, maxFotos = MAX_FOTOS) {
  d = d && typeof d === "object" ? d : {};
  const fotos = (Array.isArray(d.fotos) ? d.fotos : [])
    .filter((f) => f && fotoPermitida(f.src, enlace))
    .slice(0, maxFotos)
    .map((f) => ({ src: f.src, pie: texto(f.pie, 90) }));
  const out = {
    nombre: texto(d.nombre, 40),
    de: texto(d.de, 60),
    fotos,
    mensaje: texto(d.mensaje, 3000, true),
  };
  const opcional = { titulo: 60, saludoCarta: 80, firma: 120 };
  for (const [k, max] of Object.entries(opcional)) { const v = texto(d[k], max, k === "firma"); if (v) out[k] = v; }
  if (d.fotoCuadro === null) out.fotoCuadro = null;
  else if (fotos.some((f) => f.src === d.fotoCuadro)) out.fotoCuadro = d.fotoCuadro;
  if (typeof d.abrirDesde === "string" && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(d.abrirDesde)) out.abrirDesde = d.abrirDesde;
  if (d.musica === false) out.musica = false;
  if (d.vale && texto(d.vale.validoPor, 60)) {
    out.vale = { validoPor: texto(d.vale.validoPor, 60) };
    const nota = texto(d.vale.nota, 120), vence = texto(d.vale.vence, 40);
    if (nota) out.vale.nota = nota;
    if (vence) out.vale.vence = vence;
  }
  return out;
}

export default async function handler(req, res) {
  if (!configurado()) return responder(res, 503, { error: "El almacenamiento no está activado" });
  try {
    if (req.method === "GET") {
      const u = new URL(req.url, "http://x");
      const enlace = u.searchParams.get("e"), clave = u.searchParams.get("clave");
      if (!enlaceValido(enlace)) return responder(res, 404, { error: "No existe" });
      const t = await leer(enlace);
      if (!t) return responder(res, 404, { error: "No existe" });
      if (clave !== null) {
        if (!(await permiso(clave, t))) return responder(res, 403, { error: "Clave incorrecta" });
        return responder(res, 200, { ...publico(t), borrador: Boolean(t.borrador) });
      }
      if (t.borrador) return responder(res, 404, { error: "No existe" });
      return responder(res, 200, publico(t));
    }

    if (req.method !== "POST") return responder(res, 405, { error: "Método no permitido" });
    let cuerpo;
    try { cuerpo = JSON.parse((await leerCuerpo(req, 200 * 1024)).toString("utf8")); }
    catch { return responder(res, 400, { error: "Datos inválidos" }); }

    if (cuerpo.accion === "iniciar") {
      if (!codigoPortalOk(cuerpo.codigo)) return responder(res, 403, { error: "Clave del portal incorrecta" });
      if (cuerpo.acepta !== true) return responder(res, 400, { error: "Debes aceptar que cualquier persona con el enlace puede ver la tarjeta" });
      const base = baseEnlace(cuerpo.nombre);
      for (let intento = 0; intento < 5; intento++) {
        const enlace = `${base}-${aleatorio(8)}`;
        if (await leer(enlace)) continue;
        const clave = aleatorio(24);
        const ahora = new Date().toISOString();
        await guardar(ruta(enlace), JSON.stringify({ borrador: true, claveHash: hash(clave), creada: ahora }), "application/json", 60);
        return responder(res, 200, { enlace, clave });
      }
      return responder(res, 500, { error: "No se pudo crear el enlace, intenta de nuevo" });
    }

    if (cuerpo.accion === "guardar") {
      const { enlace, clave } = cuerpo;
      if (!enlaceValido(enlace)) return responder(res, 400, { error: "Enlace inválido" });
      const actual = await leer(enlace);
      if (!actual || !(await permiso(clave, actual))) return responder(res, 403, { error: "Sin permiso para editar esta tarjeta" });
      const datos = limpiar(cuerpo.datos, enlace, Math.max(MAX_FOTOS, (actual.fotos || []).length));
      if (!datos.nombre) return responder(res, 400, { error: "Falta el nombre" });
      // Un borrador no se puede ver con el enlace; una tarjeta ya publicada no vuelve a ser borrador
      const borrador = cuerpo.borrador === true && Boolean(actual.borrador);
      const guardado = { ...datos, claveHash: actual.claveHash, creada: actual.creada, actualizada: new Date().toISOString() };
      if (borrador) guardado.borrador = true;
      await guardar(ruta(enlace), JSON.stringify(guardado), "application/json", 60);
      // Las fotos que se quitaron al editar se borran también del almacenamiento
      const nuevas = new Set(datos.fotos.map((f) => f.src));
      const quitadas = (actual.fotos || []).map((f) => f.src).filter((src) => !nuevas.has(src) && fotoPermitida(src, enlace));
      if (quitadas.length) await borrar(quitadas).catch((e) => console.error("No se pudieron borrar fotos", e));
      return responder(res, 200, { ok: true, enlace, borrador });
    }

    responder(res, 400, { error: "Acción desconocida" });
  } catch (e) {
    console.error(e);
    responder(res, 500, { error: "Error del servidor" });
  }
}
