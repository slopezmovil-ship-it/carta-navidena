import crypto from "node:crypto";

export function responder(res, estado, datos) {
  res.statusCode = estado;
  res.setHeader("Content-Type", "application/json; charset=utf-8");
  res.setHeader("Cache-Control", "no-store");
  res.end(JSON.stringify(datos));
}

export async function leerCuerpo(req, max) {
  const partes = [];
  let total = 0;
  for await (const trozo of req) {
    total += trozo.length;
    if (total > max) { const e = new Error("demasiado-grande"); e.estado = 413; throw e; }
    partes.push(trozo);
  }
  return Buffer.concat(partes);
}

export const hash = (texto) => crypto.createHash("sha256").update(String(texto)).digest("hex");

export function claveValida(clave, hashGuardado) {
  if (typeof clave !== "string" || !hashGuardado) return false;
  const a = Buffer.from(hash(clave), "hex"), b = Buffer.from(hashGuardado, "hex");
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

const ALFABETO = "abcdefghjkmnpqrstuvwxyz23456789";
export function aleatorio(n) {
  const bytes = crypto.randomBytes(n);
  return Array.from(bytes, (b) => ALFABETO[b % ALFABETO.length]).join("");
}

export function enlaceValido(e) {
  return typeof e === "string" && /^[a-z0-9]+(-[a-z0-9]+)*$/.test(e) && e.length <= 60;
}

export function baseEnlace(nombre) {
  return String(nombre || "")
    .normalize("NFD").replace(/[̀-ͯ]/g, "")
    .toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "")
    .slice(0, 24).replace(/-+$/, "") || "tarjeta";
}

// Limpia un texto: sin caracteres de control (salvo saltos de línea), recortado y con tope de largo
export function texto(v, max, multilinea = false) {
  if (v == null) return "";
  let s = String(v).replace(multilinea ? /[\u0000-\u0009\u000B-\u001F\u007F]/g : /[\u0000-\u001F\u007F]/g, "");
  return s.trim().slice(0, max);
}

// Si el portal tiene clave (variable CLAVE_PORTAL en Vercel), se exige para crear tarjetas
export function codigoPortalOk(codigo) {
  const esperado = process.env.CLAVE_PORTAL;
  if (!esperado) return true;
  const a = Buffer.from(hash(codigo || "")), b = Buffer.from(hash(esperado));
  return crypto.timingSafeEqual(a, b);
}
