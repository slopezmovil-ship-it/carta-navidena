/* Tarjeta de Navidad interactiva
 * Lee /data/<enlace>.json y arma la experiencia:
 * regalo → fotos instantáneas → mensaje personal → vale.
 */
const $ = (s) => document.querySelector(s);
const esperar = (ms) => new Promise((r) => setTimeout(r, ms));
const params = new URLSearchParams(location.search);

let datos = null;
let fotoActual = 0;

/* ---------------- Carga de datos ---------------- */
function obtenerEnlace() {
  if (params.get("p")) return params.get("p");
  const ruta = location.pathname.replace(/^\/+|\/+$/g, "");
  if (!ruta || ruta.endsWith(".html")) return "demo";
  return ruta;
}

function rutaArchivo(src) {
  if (!src) return "";
  if (/^(https?:)?\/\//.test(src) || src.startsWith("/") || src.startsWith("data:")) return src;
  return "/" + src;
}

async function cargar() {
  // Enlace de editar: /<enlace>?editar=<llave> abre el portal con la tarjeta cargada
  if (params.get("editar")) {
    location.replace(`/crear?editar=${encodeURIComponent(obtenerEnlace())}&clave=${encodeURIComponent(params.get("editar"))}`);
    return;
  }
  Escena.iniciar();
  const enlace = obtenerEnlace();
  try {
    // Primero las tarjetas fijas del proyecto (data/), luego las creadas en el portal
    let r = await fetch(`/data/${encodeURIComponent(enlace)}.json`, { cache: "no-store" });
    if (!r.ok) r = await fetch(`/api/tarjeta?e=${encodeURIComponent(enlace)}`, { cache: "no-store" });
    if (!r.ok) throw new Error(r.status);
    datos = await r.json();
  } catch (e) {
    mostrarAviso("No encontramos esta tarjeta 🎄<br><small>Revisa que el enlace esté completo.</small>");
    $("#pista").textContent = "";
    return;
  }

  datos.fotos = Array.isArray(datos.fotos) ? datos.fotos : [];
  document.title = `Feliz Navidad, ${datos.nombre || ""} 🎄`;
  $("#titulo").textContent = datos.titulo || `¡Feliz Navidad, ${datos.nombre}!`;
  Escena.ponerInicial((datos.nombre || "").trim().charAt(0).toUpperCase());

  // El cuadro sobre la chimenea usa la foto indicada en "fotoCuadro", o la primera foto
  const fotoCuadro = datos.fotoCuadro !== undefined ? datos.fotoCuadro : (datos.fotos[0] && datos.fotos[0].src);
  if (fotoCuadro) Escena.ponerFotoCuadro(rutaArchivo(fotoCuadro));

  // Precarga de fotos
  datos.fotos.forEach((f) => { const i = new Image(); i.src = rutaArchivo(f.src); });

  prepararRegalo();
}

/* ---------------- Regalo (con bloqueo opcional por fecha) ---------------- */
function fechaApertura() {
  if (!datos.abrirDesde || params.has("vistaprevia")) return null;
  const f = new Date(datos.abrirDesde);
  return isNaN(f) || f <= new Date() ? null : f;
}

function prepararRegalo() {
  const pista = $("#pista");
  let abierto = false;

  const intentarAbrir = () => {
    if (abierto) return;
    if (fechaApertura()) { Escena.sacudir(); return; }
    abierto = true;
    abrirRegalo();
  };
  Escena.alTocarRegalo(intentarAbrir);
  $("#btn-regalo").addEventListener("click", intentarAbrir);

  const actualizar = () => {
    const f = fechaApertura();
    if (!f) { pista.textContent = "Toca el regalo bajo el árbol 🎁"; return; }
    const s = Math.floor((f - new Date()) / 1000);
    const d = Math.floor(s / 86400), h = Math.floor((s % 86400) / 3600);
    const m = Math.floor((s % 3600) / 60), seg = s % 60;
    const dos = (n) => String(n).padStart(2, "0");
    pista.textContent = `Tu regalo se abre en ${d > 0 ? d + (d === 1 ? " día " : " días ") : ""}${dos(h)}:${dos(m)}:${dos(seg)} ⏳`;
    setTimeout(actualizar, 1000);
  };
  actualizar();
}

/* ---------------- Orden de las partes: solo se muestran las que tienen contenido ---------------- */
const hayFotos = () => datos.fotos.length > 0;
const hayMensaje = () => Boolean(String(datos.mensaje || "").trim());
const hayVale = () => Boolean(datos.vale && String(datos.vale.validoPor || "").trim());

// Prepara un botón para la parte que sigue (o para terminar si ya no hay más)
function botonSiguiente(btn, despuesDe) {
  if (despuesDe === "fotos" && hayMensaje()) { btn.textContent = "💌 Leer mi mensaje"; btn.onclick = mostrarMensaje; return; }
  if ((despuesDe === "fotos" || despuesDe === "mensaje") && hayVale()) { btn.textContent = "🎟️ Abrir mi regalo"; btn.onclick = mostrarVale; return; }
  btn.textContent = "🔁 Verlo otra vez"; btn.onclick = repetir;
  $("#credito-final").classList.add("visible");
}

function continuarDesdeRegalo() {
  if (hayFotos()) iniciarFotos();
  else if (hayMensaje()) mostrarMensaje();
  else if (hayVale()) mostrarVale();
  else mostrarFinal();
}

function escapar(t) {
  return String(t).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
}

// Si la tarjeta no tiene fotos, ni carta, ni vale: un saludo final sencillo
function mostrarFinal() {
  mostrarAviso(`¡Feliz Navidad, ${escapar(datos.nombre || "")}! 🎄${datos.de ? `<br><small>Con cariño, ${escapar(datos.de)}</small>` : ""}`);
  $("#credito-final").classList.add("visible");
  confeti(80);
}

function activar(id) {
  document.querySelectorAll(".etapa.activa").forEach((e) => e.classList.remove("activa"));
  if (id) $(id).classList.add("activa");
}

async function abrirRegalo() {
  if (datos.musica !== false) {
    Musica.iniciar(datos.musica ? rutaArchivo(datos.musica) : null);
    const b = $("#btn-musica");
    b.classList.remove("oculto");
    b.onclick = () => { b.textContent = Musica.alternar() ? "🔊" : "🔇"; };
  }
  Escena.enfocar(true);
  document.body.classList.add("enfocado");
  const etapa = $("#etapa-regalo");
  activar("#etapa-regalo");
  await esperar(1000);
  etapa.classList.add("sacudiendo");
  await esperar(1150);
  etapa.classList.remove("sacudiendo");
  etapa.classList.add("abierto");
  confeti(90);
  await esperar(2000);

  continuarDesdeRegalo();
}

/* ---------------- Confeti ---------------- */
function confeti(cantidad) {
  const colores = ["#f5c76b", "#ff4d5e", "#ffffff", "#4dd2ff", "#7dff6a", "#c8102e"];
  for (let i = 0; i < cantidad; i++) {
    const c = document.createElement("div");
    c.className = "confeti";
    const tam = 6 + Math.random() * 8;
    c.style.left = Math.random() * 100 + "vw";
    c.style.width = tam + "px";
    c.style.height = tam * (Math.random() > 0.5 ? 0.45 : 1) + "px";
    c.style.background = colores[i % colores.length];
    c.style.borderRadius = Math.random() > 0.6 ? "50%" : "2px";
    c.style.setProperty("--dx", (Math.random() * 160 - 80).toFixed(0) + "px");
    c.style.setProperty("--giro", (Math.random() * 1080 - 540).toFixed(0) + "deg");
    c.style.animationDuration = (2.4 + Math.random() * 2.6).toFixed(2) + "s";
    c.style.animationDelay = (Math.random() * 0.6).toFixed(2) + "s";
    document.body.appendChild(c);
    setTimeout(() => c.remove(), 6000);
  }
}

/* ---------------- Fotos instantáneas ---------------- */
function iniciarFotos() {
  activar("#etapa-fotos");
  const btn = $("#btn-foto");
  btn.textContent = datos.fotos.length === 1 ? "📸 Tomar la foto" : "📸 Tomar la primera foto";
  $(".contador").textContent = `${datos.fotos.length} ${datos.fotos.length === 1 ? "foto" : "fotos"} para ti`;
  btn.onclick = () => {
    if (fotoActual < datos.fotos.length) revelarFoto(fotoActual++);
  };
}

async function escribir(el, texto, ms = 45) {
  el.textContent = "";
  for (const letra of texto) {
    el.textContent += letra;
    await esperar(ms);
  }
}

async function revelarFoto(i) {
  const btn = $("#btn-foto");
  const salida = $(".salida");
  const foto = datos.fotos[i];
  btn.disabled = true;

  // La foto anterior pasa a la pila, girada un poco
  salida.querySelectorAll(".polaroid:not(.apilada)").forEach((p) => {
    p.style.setProperty("--x", (Math.random() * 40 - 20).toFixed(0) + "px");
    p.style.setProperty("--r", (Math.random() * 14 - 7).toFixed(1) + "deg");
    p.classList.add("apilada");
  });
  // Solo dejamos visibles las últimas 4 de la pila
  const pila = salida.querySelectorAll(".apilada");
  if (pila.length > 4) pila[0].remove();

  const fig = document.createElement("figure");
  fig.className = "polaroid";
  fig.style.setProperty("--r", (Math.random() * 6 - 3).toFixed(1) + "deg");
  fig.innerHTML = `<div class="foto"><img alt=""></div><figcaption></figcaption>`;
  fig.querySelector("img").src = rutaArchivo(foto.src);
  salida.appendChild(fig);

  $(".contador").textContent = `Foto ${i + 1} de ${datos.fotos.length}`;
  const flash = $("#flash");
  flash.classList.remove("dispara");
  void flash.offsetWidth;
  flash.classList.add("dispara");

  await esperar(150);
  fig.classList.add("sale");
  await esperar(1900);
  fig.classList.add("revelando");
  await esperar(4200);
  fig.classList.add("brillo");
  await escribir(fig.querySelector("figcaption"), foto.pie || "");
  await esperar(500);

  if (i < datos.fotos.length - 1) btn.textContent = "📸 Siguiente foto";
  else botonSiguiente(btn, "fotos");
  btn.disabled = false;
}

/* ---------------- Mensaje personal ---------------- */
async function mostrarMensaje() {
  activar("#etapa-mensaje");
  const saludo = datos.saludoCarta || `Querido/a ${datos.nombre}:`;
  $(".carta-saludo").textContent = saludo;
  const cont = $(".carta-texto");
  cont.innerHTML = "";
  const parrafos = String(datos.mensaje || "").split(/\n\s*\n/).filter(Boolean);
  parrafos.forEach((t) => {
    const p = document.createElement("p");
    p.textContent = t.trim();
    cont.appendChild(p);
  });
  $(".carta-firma").textContent = datos.firma || `Con todo nuestro amor,\n${datos.de || ""}`;

  await esperar(1000);
  for (const p of cont.children) {
    p.classList.add("visible");
    p.scrollIntoView({ behavior: "smooth", block: "nearest" });
    await esperar(Math.min(4000, 900 + p.textContent.length * 28));
  }
  $(".carta-firma").classList.add("visible");
  await esperar(900);

  const btn = $("#btn-vale");
  botonSiguiente(btn, "mensaje");
  btn.classList.remove("oculto");
}

/* ---------------- Vale ---------------- */
function mostrarVale() {
  const v = datos.vale;
  $("#vale-para").textContent = datos.nombre || "";
  $("#vale-de").textContent = datos.de || "";
  const valor = $("#vale-valor");
  valor.textContent = v.validoPor;
  // Si parece un monto de dinero ($50, Q100, 25.00…) se muestra grande
  valor.classList.toggle("monto", /^\s*([$€£¢₡Q]|US\$|L\.?|S\/\.?)?\s*\d[\d.,]*\s*$/i.test(v.validoPor));
  $("#vale-nota").textContent = v.nota || "";
  $("#vale-numero").textContent = "N.º " + String(v.numero || 1).padStart(4, "0");
  $("#vale-fecha").textContent = v.vence ? `Válido hasta: ${v.vence}` : `Navidad ${new Date().getFullYear()}`;
  activar("#etapa-vale");
  $("#credito-final").classList.add("visible");
  confeti(60);
  $("#btn-repetir").onclick = repetir;
}

function repetir() {
  location.reload();
}

function mostrarAviso(html) {
  $("#aviso-texto").innerHTML = html;
  document.body.classList.add("enfocado");
  Escena.enfocar(true);
  activar("#aviso");
}

cargar();
