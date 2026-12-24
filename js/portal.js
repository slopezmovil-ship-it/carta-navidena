/* Portal de autoservicio: arma una tarjeta, sube las fotos y entrega el enlace. */
(() => {
  "use strict";
  const $ = (s) => document.querySelector(s);
  const MAX_FOTOS = 1;
  let maxFotos = MAX_FOTOS; // una tarjeta vieja con más fotos las conserva, pero no puede agregar
  const params = new URLSearchParams(location.search);
  let fotos = []; // { archivo?: File, url?: string, vista: string, pie: string }
  let cuadro = 0;
  let edicion = null; // { enlace, clave } al editar una tarjeta existente
  let requiereCodigo = false;

  /* ---------- avisos ---------- */
  function avisar(msg, error = false) {
    const a = $("#aviso");
    a.textContent = msg; a.hidden = !msg; a.classList.toggle("error", error);
    if (msg) a.scrollIntoView({ behavior: "smooth", block: "center" });
  }

  /* ---------- mis tarjetas (guardadas en este navegador) ---------- */
  const CLAVE_LS = "mis-tarjetas-navidad";
  const misTarjetas = () => { try { return JSON.parse(localStorage.getItem(CLAVE_LS)) || []; } catch { return []; } };
  function recordar(t) {
    const lista = misTarjetas().filter((x) => x.enlace !== t.enlace);
    lista.unshift(t);
    localStorage.setItem(CLAVE_LS, JSON.stringify(lista.slice(0, 30)));
    pintarMisTarjetas();
  }
  function pintarMisTarjetas() {
    const lista = misTarjetas();
    $("#mis-tarjetas").hidden = !lista.length;
    const ul = $("#lista-tarjetas"); ul.innerHTML = "";
    lista.forEach((t) => {
      const li = document.createElement("li");
      const nombre = document.createElement("strong"); nombre.textContent = t.nombre;
      if (t.borrador) { const c = document.createElement("span"); c.className = "chip-borrador"; c.textContent = "borrador"; nombre.appendChild(c); }
      const enlaces = document.createElement("span");
      const editar = document.createElement("a"); editar.href = enlaceEditar(t.enlace, t.clave);
      if (t.borrador) { editar.textContent = "Seguir editando"; enlaces.append(editar); }
      else {
        const ver = document.createElement("a"); ver.href = `/${t.enlace}?vistaprevia`; ver.target = "_blank"; ver.textContent = "Ver";
        editar.textContent = "Editar"; enlaces.append(ver, " · ", editar);
      }
      li.append(nombre, enlaces); ul.appendChild(li);
    });
  }
  const enlaceTarjeta = (e) => `${location.origin}/${e}`;
  // El enlace de editar es el mismo de la tarjeta, con la llave al final
  const enlaceEditar = (e, c) => `${location.origin}/${e}?editar=${encodeURIComponent(c)}`;

  /* ---------- fotos ---------- */
  function pintarFotos() {
    const cont = $("#fotos"); cont.innerHTML = "";
    if (cuadro >= fotos.length) cuadro = 0;
    fotos.forEach((f, i) => {
      const item = document.createElement("div"); item.className = "foto-item";
      const img = document.createElement("img"); img.src = f.vista; img.alt = "";
      const der = document.createElement("div");
      const pie = document.createElement("input");
      pie.maxLength = 90; pie.placeholder = "Pie de foto (ej. Nuestro viaje a la playa)"; pie.value = f.pie;
      pie.addEventListener("input", () => { f.pie = pie.value; });
      const ctl = document.createElement("div"); ctl.className = "foto-controles";
      const btn = (txt, fn, cls) => { const b = document.createElement("button"); b.type = "button"; b.textContent = txt; if (cls) b.className = cls; b.onclick = fn; ctl.appendChild(b); return b; };
      if (fotos.length > 1) btn("★ Cuadro", () => { cuadro = i; pintarFotos(); }, i === cuadro ? "activo" : "");
      if (i > 0) btn("↑", () => { [fotos[i - 1], fotos[i]] = [fotos[i], fotos[i - 1]]; if (cuadro === i) cuadro--; else if (cuadro === i - 1) cuadro++; pintarFotos(); });
      if (i < fotos.length - 1) btn("↓", () => { [fotos[i + 1], fotos[i]] = [fotos[i], fotos[i + 1]]; if (cuadro === i) cuadro++; else if (cuadro === i + 1) cuadro--; pintarFotos(); });
      btn("Quitar", () => { fotos.splice(i, 1); if (cuadro > i) cuadro--; pintarFotos(); }, "quitar");
      der.append(pie, ctl); item.append(img, der); cont.appendChild(item);
    });
    $(".boton-subir").style.display = fotos.length >= maxFotos ? "none" : "";
  }
  $("#selector").addEventListener("change", (e) => {
    const nuevos = [...e.target.files].filter((f) => f.type.startsWith("image/") || /\.(heic|heif)$/i.test(f.name));
    const lugar = Math.max(0, maxFotos - fotos.length);
    const nFotos = (n) => `${n} ${n === 1 ? "foto" : "fotos"}`;
    if (nuevos.length > lugar) avisar(lugar ? `Solo caben ${nFotos(maxFotos)}; se agregó lo que cabía.` : `Ya tienes el máximo (${nFotos(maxFotos)}). Para cambiarla, quita la que está y agrega otra.`);
    nuevos.slice(0, lugar).forEach((archivo) => {
      const f = { archivo, vista: URL.createObjectURL(archivo), pie: "" };
      // Se prepara de una vez: en Android el archivo elegido puede dejar de poder leerse más tarde
      f.lista = prepararFoto(archivo).then((b) => (f.archivo = b)).catch((err) => {
        console.error("Foto no válida", archivo.name, archivo.type, archivo.size, err);
        const i = fotos.indexOf(f);
        if (i >= 0) { fotos.splice(i, 1); if (cuadro > i) cuadro--; pintarFotos(); }
        avisar(`No se pudo abrir la foto «${archivo.name}». Si está solo en la nube (Google Fotos), descárgala al teléfono y vuelve a agregarla.`, true);
        return null;
      });
      fotos.push(f);
    });
    e.target.value = "";
    pintarFotos();
  });

  const seAbre = (b) => new Promise((ok) => { const i = new Image(); i.onload = () => ok(i.naturalWidth > 0); i.onerror = () => ok(false); i.src = URL.createObjectURL(b); });

  // Copia la foto a memoria y la reduce. Si no se puede reducir, usa el original si es liviano.
  async function prepararFoto(archivo) {
    const datos = new Blob([await archivo.arrayBuffer()], { type: archivo.type || "image/jpeg" });
    try { return await comprimir(datos); }
    catch (err) {
      try { return await comprimir(datos, 1200, 0.8, true); } catch {}
      if (datos.size <= 4 * 1024 * 1024 && /^image\/(jpeg|png|webp)$/.test(datos.type) && (await seAbre(datos))) return datos;
      throw err;
    }
  }

  // Reduce la foto en el propio teléfono antes de subirla (más rápido y liviano)
  async function comprimir(archivo, max = 1600, calidad = 0.85, conImagen = false) {
    let img;
    const conElemento = () => new Promise((ok, mal) => { const i = new Image(); i.onload = () => ok(i); i.onerror = mal; i.src = URL.createObjectURL(archivo); });
    if (conImagen) img = await conElemento();
    else {
      try { img = await createImageBitmap(archivo, { imageOrientation: "from-image" }); }
      catch { img = await conElemento(); }
    }
    if (!img.width || !img.height) throw new Error("imagen-vacia");
    const k = Math.min(1, max / Math.max(img.width, img.height));
    const c = document.createElement("canvas");
    c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
    c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
    const blob = await new Promise((ok) => c.toBlob(ok, "image/jpeg", calidad));
    if (!blob) throw new Error("no-se-pudo-leer");
    return blob;
  }

  /* ---------- API ---------- */
  async function api(url, opciones) {
    const r = await fetch(url, opciones);
    let d = {}; try { d = await r.json(); } catch {}
    if (!r.ok) throw new Error(d.error || `Error ${r.status}`);
    return d;
  }

  /* ---------- formulario ---------- */
  const valor = (id) => $("#" + id).value.trim();
  function datosFormulario(urls) {
    const d = {
      nombre: valor("nombre"), de: valor("de"), titulo: valor("titulo"),
      saludoCarta: valor("saludoCarta"), mensaje: $("#mensaje").value.trim(), firma: $("#firma").value.trim(),
      fotos: fotos.map((f, i) => ({ src: urls[i], pie: f.pie.trim() })),
    };
    d.fotoCuadro = urls.length ? urls[cuadro] : null;
    if (valor("abrirDesde")) d.abrirDesde = valor("abrirDesde");
    if (!$("#musica").checked) d.musica = false;
    if (valor("validoPor")) d.vale = { validoPor: valor("validoPor"), nota: valor("nota"), vence: valor("vence") };
    return d;
  }

  // Botones según el estado: nueva, borrador o ya publicada
  function pintarBotones() {
    const esBorrador = !edicion || edicion.borrador;
    $("#btn-borrador").hidden = $("#nota-borrador").hidden = !esBorrador;
    $("#btn-crear").textContent = !edicion ? "🎁 Crear mi tarjeta" : edicion.borrador ? "🎁 Publicar tarjeta" : "💾 Guardar cambios";
  }

  async function enviar(e, comoBorrador = false) {
    if (e) e.preventDefault();
    avisar("");
    if (!valor("nombre")) { avisar("Escribe el nombre de quien recibe la tarjeta.", true); $("#nombre").focus(); return; }
    if (!comoBorrador && !fotos.length && !$("#mensaje").value.trim() && !valor("validoPor")) {
      avisar("Agrega al menos una de estas partes: fotos, un mensaje o el vale.", true); return;
    }
    if (requiereCodigo && !edicion && !valor("codigo")) { avisar("Escribe la clave del portal.", true); $("#codigo").focus(); return; }
    if (!edicion && !$("#acepto").checked) { avisar("Para crear la tarjeta, marca la casilla de abajo: cualquier persona con el enlace puede verla.", true); return; }

    const btn = $("#btn-crear"), prog = $("#progreso");
    btn.disabled = $("#btn-borrador").disabled = true; prog.hidden = false;
    // Espera a que terminen de prepararse las fotos; las que fallen se quitan solas con su aviso
    const antes = fotos.length;
    prog.textContent = "Preparando fotos…";
    await Promise.all(fotos.map((f) => f.lista));
    if (fotos.length < antes) { btn.disabled = $("#btn-borrador").disabled = false; prog.hidden = true; return; }
    try {
      let { enlace, clave } = edicion || {};
      if (!edicion) {
        prog.textContent = "Preparando tu tarjeta…";
        ({ enlace, clave } = await api("/api/tarjeta", {
          method: "POST", headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ accion: "iniciar", nombre: valor("nombre"), codigo: valor("codigo"), acepta: true }),
        }));
        edicion = { enlace, clave, borrador: true };
        recordar({ enlace, clave, nombre: valor("nombre"), borrador: true });
      }
      const urls = [];
      for (let i = 0; i < fotos.length; i++) {
        const f = fotos[i];
        if (!f.url) {
          prog.textContent = `Subiendo foto ${i + 1} de ${fotos.length}…`;
          const r = await api("/api/foto", { method: "POST", headers: { "Content-Type": "image/jpeg", "x-enlace": enlace, "x-clave": clave }, body: f.archivo });
          f.url = r.url;
        }
        urls.push(f.url);
      }
      prog.textContent = "Guardando…";
      const r = await api("/api/tarjeta", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ accion: "guardar", enlace, clave, datos: datosFormulario(urls), borrador: comoBorrador }),
      });
      const comoAdmin = clave === localStorage.getItem("clave-admin");
      edicion.borrador = Boolean(r.borrador);
      if (!comoAdmin) recordar({ enlace, clave, nombre: valor("nombre"), borrador: edicion.borrador });
      if (edicion.borrador) {
        // Se queda en el formulario, ya en modo edición, para seguir cuando quiera
        history.replaceState(null, "", `/crear?editar=${encodeURIComponent(enlace)}&clave=${encodeURIComponent(comoAdmin ? "admin" : clave)}`);
        $("#bloque-acepto").hidden = true; $("#bloque-codigo").hidden = true;
        pintarBotones();
        avisar("💾 Borrador guardado. Nadie lo puede ver todavía. Puedes seguir después desde «Mis tarjetas» en este teléfono, o con tu enlace para editar: " + enlaceEditar(enlace, comoAdmin ? "admin" : clave));
        return;
      }
      mostrarResultado(enlace, comoAdmin ? "admin" : clave);
    } catch (err) {
      avisar(err.message || "Algo salió mal. Intenta de nuevo.", true);
    } finally {
      btn.disabled = $("#btn-borrador").disabled = false; prog.hidden = true;
    }
  }

  function mostrarResultado(enlace, clave) {
    const url = enlaceTarjeta(enlace), urlEditar = enlaceEditar(enlace, clave);
    $("#formulario").hidden = true; $("#resultado").hidden = false;
    $("#enlace").textContent = url;
    $("#enlace-editar").textContent = urlEditar;
    $("#btn-ver").href = `/${enlace}?vistaprevia`;
    $("#btn-whatsapp").href = "https://wa.me/?text=" + encodeURIComponent(`🎄 Tengo una sorpresa de Navidad para ti: ${url}`);
    const copiar = (texto, boton, listo) => async () => {
      try { await navigator.clipboard.writeText(texto); } catch { prompt("Copia el enlace:", texto); return; }
      const antes = boton.textContent; boton.textContent = listo; setTimeout(() => (boton.textContent = antes), 1800);
    };
    $("#btn-copiar").onclick = copiar(url, $("#btn-copiar"), "¡Copiado! ✓");
    $("#btn-copiar-editar").onclick = copiar(urlEditar, $("#btn-copiar-editar"), "¡Copiado! ✓");
    $("#resultado").scrollIntoView({ behavior: "smooth" });
  }

  $("#btn-otra").onclick = () => { location.href = "/crear"; };
  $("#formulario").addEventListener("submit", (e) => enviar(e));
  $("#btn-borrador").addEventListener("click", () => enviar(null, true));

  /* ---------- editar una tarjeta existente ---------- */
  async function cargarEdicion(enlace, clave) {
    const d = await api(`/api/tarjeta?e=${encodeURIComponent(enlace)}&clave=${encodeURIComponent(clave)}`);
    edicion = { enlace, clave, borrador: Boolean(d.borrador) };
    for (const id of ["nombre", "de", "titulo", "saludoCarta", "mensaje", "firma", "abrirDesde"]) $("#" + id).value = d[id] || "";
    $("#musica").checked = d.musica !== false;
    if (d.vale) { $("#validoPor").value = d.vale.validoPor || ""; $("#nota").value = d.vale.nota || ""; $("#vence").value = d.vale.vence || ""; }
    maxFotos = Math.max(MAX_FOTOS, (d.fotos || []).length);
    fotos = (d.fotos || []).map((f) => ({ url: f.src, vista: f.src, pie: f.pie || "" }));
    cuadro = Math.max(0, fotos.findIndex((f) => f.url === d.fotoCuadro));
    pintarFotos();
    pintarBotones();
    $(".cabecera h1").textContent = d.nombre ? `${d.borrador ? "Borrador" : "Editando"}: tarjeta de ${d.nombre}` : "Editar tarjeta";
    $("#bloque-acepto").hidden = true;
    if (clave !== localStorage.getItem("clave-admin")) recordar({ enlace, clave, nombre: d.nombre || enlace, borrador: Boolean(d.borrador) });
  }

  /* ---------- inicio ---------- */
  (async () => {
    pintarMisTarjetas();
    pintarFotos();
    pintarBotones();
    try {
      const estado = await api("/api/estado");
      if (!estado.listo) {
        avisar("El portal todavía no tiene dónde guardar las tarjetas. Quien administra el sitio debe activar Vercel Blob (ver README).", true);
        $("#btn-crear").disabled = true;
        return;
      }
      requiereCodigo = estado.requiereCodigo;
    } catch {
      avisar("No se pudo conectar con el servidor. Revisa tu conexión e intenta de nuevo.", true);
      return;
    }
    if (params.get("editar") && params.get("clave")) {
      // "admin" = el administrador edita con su clave guardada en este navegador
      let clave = params.get("clave");
      if (clave === "admin") clave = localStorage.getItem("clave-admin") || "";
      try { await cargarEdicion(params.get("editar"), clave); $("#bloque-acepto").hidden = true; }
      catch (err) { avisar(`No se pudo abrir la tarjeta para editar: ${err.message}`, true); edicion = null; }
    }
    $("#bloque-codigo").hidden = !(requiereCodigo && !edicion);
  })();
})();
