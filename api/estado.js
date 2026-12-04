import { configurado } from "../lib/almacen.js";
import { responder } from "../lib/util.js";

export default function handler(req, res) {
  responder(res, 200, { listo: configurado(), requiereCodigo: Boolean(process.env.CLAVE_PORTAL) });
}
