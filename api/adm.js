// Administración (solo con clave de administrador).
// POST /api/adm { accion, clave, ... }
//   estado      → si ya hay clave creada (no requiere clave)
//   configurar  → crea la clave la primera vez { nueva }
//   listar      → tarjetas, tamaños y uso total del almacenamiento
//   eliminar    → borra la carpeta completa de una tarjeta { enlace }
//   limpiar     → borra borradores sin tocar por más de 30 días, carpetas rotas y fotos que ya no usa ninguna tarjeta
import { configurado, listar, borrar, leerTexto } from "../lib/almacen.js";
import { adminConfigurado, esAdmin, configurarAdmin } from "../lib/admin.js";
import { responder, leerCuerpo, enlaceValido } from "../lib/util.js";

const LIMITE_GB = Number(process.env.LIMITE_BLOB_GB || 1);

async function inventario() {
  const archivos = await listar("tarjetas/");
  const carpetas = new Map();
  for (const a of archivos) {
    const enlace = a.pathname.split("/")[1];
    if (!enlace) continue;
    if (!carpetas.has(enlace)) carpetas.set(enlace, { enlace, archivos: [], bytes: 0 });
    const c = carpetas.get(enlace);
    c.archivos.push(a); c.bytes += a.size;
  }
  return carpetas;
}

async function leerTarjeta(enlace) {
  try { const t = await leerTexto(`tarjetas/${enlace}/tarjeta.json`); return t ? JSON.parse(t) : null; } catch { return null; }
}

export default async function handler(req, res) {
  if (!configurado()) return responder(res, 503, { error: "El almacenamiento no está activado" });
  if (req.method !== "POST") return responder(res, 405, { error: "Método no permitido" });
  let c;
  try { c = JSON.parse((await leerCuerpo(req, 20 * 1024)).toString("utf8")); }
  catch { return responder(res, 400, { error: "Datos inválidos" }); }

  try {
    if (c.accion === "estado") return responder(res, 200, { configurada: await adminConfigurado() });

    if (c.accion === "configurar") {
      if (await adminConfigurado()) return responder(res, 409, { error: "La clave de administrador ya existe" });
      if (typeof c.nueva !== "string" || c.nueva.length < 8) return responder(res, 400, { error: "La clave debe tener al menos 8 caracteres" });
      await configurarAdmin(c.nueva);
      return responder(res, 200, { ok: true });
    }

    if (!(await esAdmin(c.clave))) return responder(res, 403, { error: "Clave de administrador incorrecta" });

    if (c.accion === "listar") {
      const carpetas = await inventario();
      const tarjetas = await Promise.all([...carpetas.values()].map(async (carpeta) => {
        const t = await leerTarjeta(carpeta.enlace) || {};
        return {
          enlace: carpeta.enlace, nombre: t.nombre || "", de: t.de || "",
          creada: t.creada || null, actualizada: t.actualizada || null,
          borrador: Boolean(t.borrador) || !t.nombre,
          fotos: (t.fotos || []).length,
          archivos: carpeta.archivos.length, bytes: carpeta.bytes,
        };
      }));
      tarjetas.sort((a, b) => String(b.creada || "").localeCompare(String(a.creada || "")));
      const otros = await listar("config/");
      const bytes = tarjetas.reduce((s, t) => s + t.bytes, 0) + otros.reduce((s, a) => s + a.size, 0);
      return responder(res, 200, { tarjetas, uso: { bytes, limite: LIMITE_GB * 1024 ** 3, archivos: tarjetas.reduce((s, t) => s + t.archivos, 0) + otros.length } });
    }

    if (c.accion === "eliminar") {
      if (!enlaceValido(c.enlace)) return responder(res, 400, { error: "Enlace inválido" });
      const archivos = await listar(`tarjetas/${c.enlace}/`);
      await borrar(archivos.map((a) => a.url));
      return responder(res, 200, { ok: true, borrados: archivos.length });
    }

    if (c.accion === "limpiar") {
      const carpetas = await inventario();
      const unDia = Date.now() - 24 * 3600 * 1000, treintaDias = Date.now() - 30 * 24 * 3600 * 1000;
      let borrados = 0, tarjetasBorradas = 0;
      const borrarCarpeta = async (carpeta) => { await borrar(carpeta.archivos.map((a) => a.url)); borrados += carpeta.archivos.length; tarjetasBorradas++; };
      for (const carpeta of carpetas.values()) {
        const t = await leerTarjeta(carpeta.enlace);
        if (!t) {
          // carpeta sin tarjeta.json: solo si nadie la toca desde hace un día
          const ultimo = Math.max(0, ...carpeta.archivos.map((a) => new Date(a.uploadedAt).getTime()));
          if (ultimo < unDia) await borrarCarpeta(carpeta);
          continue;
        }
        if (t.borrador) {
          const tocada = Date.parse(t.actualizada || t.creada || 0) || 0;
          if (tocada < treintaDias) { await borrarCarpeta(carpeta); continue; }
          if (!Array.isArray(t.fotos)) continue; // borrador recién empezado: no se tocan sus fotos
        }
        const enUso = new Set((t.fotos || []).map((f) => f.src));
        // fotos que ya nadie usa (con un margen de una hora por si alguien está editando)
        const sobrantes = carpeta.archivos.filter((a) => !a.pathname.endsWith("/tarjeta.json") && !enUso.has(a.url) && new Date(a.uploadedAt).getTime() < Date.now() - 3600 * 1000);
        await borrar(sobrantes.map((a) => a.url));
        borrados += sobrantes.length;
      }
      return responder(res, 200, { ok: true, borrados, tarjetasBorradas });
    }

    responder(res, 400, { error: "Acción desconocida" });
  } catch (e) {
    console.error(e);
    responder(res, 500, { error: "Error del servidor" });
  }
}
