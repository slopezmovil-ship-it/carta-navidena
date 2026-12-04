// Clave de administrador. Se crea la primera vez que se entra a /adm y se guarda
// (solo su huella) en config/admin.json. Si existe la variable CLAVE_ADMIN en Vercel, esa manda.
import crypto from "node:crypto";
import { guardar, leerTexto } from "./almacen.js";
import { hash } from "./util.js";

const RUTA = "config/admin.json";

async function hashGuardado() {
  if (process.env.CLAVE_ADMIN) return hash(process.env.CLAVE_ADMIN);
  const t = await leerTexto(RUTA);
  return t ? JSON.parse(t).claveHash : null;
}

export async function adminConfigurado() {
  return Boolean(await hashGuardado());
}

export async function esAdmin(clave) {
  if (typeof clave !== "string" || !clave) return false;
  const h = await hashGuardado();
  if (!h) return false;
  const a = Buffer.from(hash(clave), "hex"), b = Buffer.from(h, "hex");
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

export async function configurarAdmin(clave) {
  await guardar(RUTA, JSON.stringify({ claveHash: hash(clave), creada: new Date().toISOString() }), "application/json", 60);
}
