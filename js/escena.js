/* Escena realista pintada en canvas: sala con chimenea, árbol y mesa con tamal y café.
 * Capas con paralaje (pared, árbol, mesa al frente), fuego con partículas,
 * luces que titilan, vapor del café y luz del fuego que ilumina el cuarto.
 */
(() => {
  "use strict";
  const W = 600, H = 900, P = 30; // P: margen (px) para el paralaje
  const TAU = Math.PI * 2;
  const cv = document.getElementById("c-escena");
  const ctx = cv.getContext("2d");
  const cf = document.getElementById("c-frente");
  const fctx = cf.getContext("2d");

  let dpr = 1, cw = 0, ch = 0, s = 1, ox = 0, oy = 0, X0 = 0, X1 = W, Y0 = 0, gy = 20;
  let capaFondo, capaMedio, capaFrente, spriteRegalo;
  let lucesArbol = [], focos = [];
  let llamas = [], chispas = [], vapor = [];
  const par = { x: 0, y: 0 }, parObj = { x: 0, y: 0 };
  let fotoCuadro = null;
  let inicial = "", cbRegalo = null, sacudidaT = -10, enfocado = false, numCuadro = 0;
  let ultimo = performance.now();
  const t0 = performance.now();

  /* ---------- utilidades ---------- */
  function semilla(a) {
    return function () {
      a |= 0; a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  let R = semilla(11);
  const rr = (a, b) => a + (b - a) * R();
  const azar = (a, b) => a + (b - a) * Math.random();
  const elegir = (arr) => arr[Math.floor(R() * arr.length)];

  function lienzo(w, h) { const c = document.createElement("canvas"); c.width = Math.max(1, w); c.height = Math.max(1, h); return c; }
  function rrect(g, x, y, w, h, r) {
    g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r);
    g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath();
  }
  function circulo(g, x, y, r) { g.beginPath(); g.arc(x, y, r, 0, TAU); }
  function rgb(c, k = 1, a = 1) { return `rgba(${Math.min(255, c[0] * k) | 0},${Math.min(255, c[1] * k) | 0},${Math.min(255, c[2] * k) | 0},${a})`; }
  function mezcla(c, d, t) { return [c[0] + (d[0] - c[0]) * t, c[1] + (d[1] - c[1]) * t, c[2] + (d[2] - c[2]) * t]; }

  let ruidoC = null;
  function ruido() {
    if (ruidoC) return ruidoC;
    const c = lienzo(200, 200), g = c.getContext("2d"), im = g.createImageData(200, 200);
    for (let i = 0; i < im.data.length; i += 4) { const v = Math.random() * 255; im.data[i] = im.data[i + 1] = im.data[i + 2] = v; im.data[i + 3] = 255; }
    g.putImageData(im, 0, 0);
    return (ruidoC = c);
  }
  function textura(g, x, y, w, h, alfa, modo = "overlay") {
    g.save(); g.globalAlpha = alfa; g.globalCompositeOperation = modo;
    const pat = g.createPattern(ruido(), "repeat");
    if (pat.setTransform && window.DOMMatrix) pat.setTransform(new DOMMatrix().scale(1 / (s * dpr)));
    g.fillStyle = pat; g.fillRect(x, y, w, h); g.restore();
  }
  function luz(g, x, y, r, c, a, modo = "screen") {
    g.save(); g.globalCompositeOperation = modo;
    const gr = g.createRadialGradient(x, y, 0, x, y, r);
    gr.addColorStop(0, rgb(c, 1, a)); gr.addColorStop(1, rgb(c, 1, 0));
    g.fillStyle = gr; g.fillRect(x - r, y - r, 2 * r, 2 * r); g.restore();
  }
  function sombra(g, x, y, rx, ry, a = 0.55) {
    g.save(); g.translate(x, y); g.scale(1, ry / rx);
    const gr = g.createRadialGradient(0, 0, 0, 0, 0, rx);
    gr.addColorStop(0, `rgba(0,0,0,${a})`); gr.addColorStop(1, "rgba(0,0,0,0)");
    g.fillStyle = gr; g.fillRect(-rx, -rx, 2 * rx, 2 * rx); g.restore();
  }
  function sprite(c, tam = 64) {
    const cn = lienzo(tam, tam), g = cn.getContext("2d");
    const gr = g.createRadialGradient(tam / 2, tam / 2, 0, tam / 2, tam / 2, tam / 2);
    gr.addColorStop(0, rgb(c, 1, 1)); gr.addColorStop(0.35, rgb(c, 1, 0.45)); gr.addColorStop(1, rgb(c, 1, 0));
    g.fillStyle = gr; g.fillRect(0, 0, tam, tam); return cn;
  }
  const SPR = {
    blanco: sprite([255, 245, 215]), amarillo: sprite([255, 205, 90]), naranja: sprite([255, 120, 30]),
    rojo: sprite([200, 50, 15]), calido: sprite([255, 196, 120]), vapor: sprite([255, 255, 255]),
  };
  const spriteColor = {};
  function spriteDe(c) { const k = c.join(","); return spriteColor[k] || (spriteColor[k] = sprite(c)); }

  const VERDES = ["#0b2412", "#0f3019", "#143d20", "#1a4a28", "#215a31", "#2b6a3a", "#357444"];
  function agujas(g, x, y, n, radio, achate = 0.8, colores = VERDES) {
    g.lineCap = "round";
    for (let i = 0; i < n; i++) {
      const a = R() * TAU, d = Math.sqrt(R()) * radio;
      const px = x + Math.cos(a) * d, py = y + Math.sin(a) * d * achate;
      const an = a + rr(-0.7, 0.7), l = rr(3, 7.5);
      g.strokeStyle = colores[Math.min(colores.length - 1, Math.floor((d / radio) * 0.5 * colores.length + R() * colores.length * 0.5))];
      g.lineWidth = rr(0.8, 1.5);
      g.beginPath(); g.moveTo(px, py); g.lineTo(px + Math.cos(an) * l, py + Math.sin(an) * l); g.stroke();
    }
  }
  function bola(g, x, y, r, c) {
    g.fillStyle = "#8a6d2c"; rrect(g, x - r * 0.3, y - r * 1.28, r * 0.6, r * 0.42, 1); g.fill();
    g.fillStyle = "#d8b860"; g.fillRect(x - r * 0.3, y - r * 1.28, r * 0.6, r * 0.12);
    const gr = g.createRadialGradient(x - r * 0.35, y - r * 0.4, r * 0.05, x, y, r);
    gr.addColorStop(0, rgb(mezcla(c, [255, 255, 255], 0.65))); gr.addColorStop(0.3, rgb(c)); gr.addColorStop(0.85, rgb(c, 0.38)); gr.addColorStop(1, rgb(c, 0.2));
    g.fillStyle = gr; circulo(g, x, y, r); g.fill();
    // reflejo cálido del fuego en el borde izquierdo
    g.save(); g.globalCompositeOperation = "screen";
    const gl = g.createLinearGradient(x - r, y, x - r * 0.4, y);
    gl.addColorStop(0, "rgba(255,140,60,.45)"); gl.addColorStop(1, "rgba(255,140,60,0)");
    g.fillStyle = gl; circulo(g, x, y, r); g.fill(); g.restore();
    g.fillStyle = "rgba(255,255,255,.9)"; g.beginPath(); g.ellipse(x - r * 0.38, y - r * 0.42, r * 0.2, r * 0.11, -0.7, 0, TAU); g.fill();
  }

  /* ---------- medición y capas ---------- */
  function medir() {
    dpr = Math.min(window.devicePixelRatio || 1, 1.75);
    cw = window.innerWidth; ch = window.innerHeight;
    const arriba = cw / ch > 1.25 ? 110 : 0;
    s = Math.min(cw / W, (ch - arriba) / H);
    ox = (cw - W * s) / 2; oy = ch - H * s;
    X0 = (-ox - P) / s - 20; X1 = (cw - ox + P) / s + 20; Y0 = (-oy - P) / s - 20;
    const saludo = document.getElementById("saludo");
    const abajoTitulo = saludo ? saludo.getBoundingClientRect().bottom + 14 : 120;
    gy = Math.min(26, (abajoTitulo - oy) / s);

    cv.width = Math.round(cw * dpr); cv.height = Math.round(ch * dpr);
    cv.style.width = cw + "px"; cv.style.height = ch + "px";
    cf.width = Math.round((cw + 2 * P) * dpr); cf.height = Math.round((ch + 2 * P) * dpr);
    cf.style.width = cw + 2 * P + "px"; cf.style.height = ch + 2 * P + "px";
    construir();
  }
  function nuevaCapa() {
    const c = lienzo(Math.round((cw + 2 * P) * dpr), Math.round((ch + 2 * P) * dpr));
    const g = c.getContext("2d");
    g.setTransform(dpr * s, 0, 0, dpr * s, (ox + P) * dpr, (oy + P) * dpr);
    return [c, g];
  }
  function construir() {
    R = semilla(11);
    lucesArbol = []; focos = [];
    let g;
    [capaFondo, g] = nuevaCapa(); dibujarFondo(g);
    [capaMedio, g] = nuevaCapa(); dibujarMedio(g);
    [capaFrente, g] = nuevaCapa(); dibujarFrente(g);
    construirRegalo();
  }

  /* ---------- FONDO: pared, guirnaldas, chimenea, piso ---------- */
  function dibujarFondo(g) {
    // Pared tapizada
    let gr = g.createLinearGradient(0, Math.min(Y0, -300), 0, 632);
    gr.addColorStop(0, "#120304"); gr.addColorStop(0.55, "#3a0e10"); gr.addColorStop(1, "#4a1416");
    g.fillStyle = gr; g.fillRect(X0, Y0, X1 - X0, 632 - Y0);
    g.save(); g.globalAlpha = 0.07; g.fillStyle = "#e8b86a";
    for (let y = Math.floor(Y0 / 90) * 90; y < 470; y += 90) {
      for (let x = Math.floor(X0 / 70) * 70; x < X1; x += 70) {
        const cx = x + (Math.round(y / 90) % 2 ? 35 : 0);
        g.beginPath(); g.moveTo(cx, y - 22); g.bezierCurveTo(cx + 14, y - 10, cx + 14, y + 10, cx, y + 22);
        g.bezierCurveTo(cx - 14, y + 10, cx - 14, y - 10, cx, y - 22); g.fill();
        circulo(g, cx, y - 31, 3); g.fill(); circulo(g, cx, y + 31, 3); g.fill();
        g.beginPath(); g.ellipse(cx - 17, y, 3, 7, 0, 0, TAU); g.fill();
        g.beginPath(); g.ellipse(cx + 17, y, 3, 7, 0, 0, TAU); g.fill();
      }
    }
    g.restore();
    g.fillStyle = "rgba(0,0,0,.10)";
    for (let x = Math.floor(X0 / 35) * 35; x < X1; x += 35) g.fillRect(x, Y0, 2, 470 - Y0);
    textura(g, X0, Y0, X1 - X0, 632 - Y0, 0.12);

    // Zócalo de madera (lambrín)
    gr = g.createLinearGradient(0, 470, 0, 632); gr.addColorStop(0, "#2a130a"); gr.addColorStop(1, "#160904");
    g.fillStyle = gr; g.fillRect(X0, 470, X1 - X0, 162);
    for (let x = Math.floor(X0 / 100) * 100; x < X1; x += 100) {
      g.fillStyle = "rgba(0,0,0,.3)"; g.fillRect(x + 10, 492, 80, 120);
      g.fillStyle = "rgba(255,190,140,.045)"; g.fillRect(x + 12, 494, 76, 116);
      g.strokeStyle = "rgba(255,190,140,.12)"; g.lineWidth = 1;
      g.beginPath(); g.moveTo(x + 10, 612); g.lineTo(x + 90, 612); g.lineTo(x + 90, 492); g.stroke();
    }
    gr = g.createLinearGradient(0, 462, 0, 478); gr.addColorStop(0, "#74401f"); gr.addColorStop(0.45, "#3c1e0f"); gr.addColorStop(1, "#120703");
    g.fillStyle = gr; g.fillRect(X0, 462, X1 - X0, 16);
    gr = g.createLinearGradient(0, 616, 0, 646); gr.addColorStop(0, "#52301a"); gr.addColorStop(0.2, "#2e170b"); gr.addColorStop(1, "#100602");
    g.fillStyle = gr; g.fillRect(X0, 616, X1 - X0, 30);
    textura(g, X0, 462, X1 - X0, 184, 0.14);

    dibujarPiso(g);
    guirnaldaSuperior(g);
    if (fotoCuadro) cuadro(g, 125, 140, fotoCuadro);
    corona(g, 125, 282);
    chimenea(g);

    // Luz cálida horneada: fuego y árbol
    luz(g, 125, 590, 470, [255, 130, 50], 0.28);
    luz(g, 420, 420, 330, [255, 200, 120], 0.12);
    // Viñeta
    g.save(); g.globalCompositeOperation = "multiply";
    gr = g.createRadialGradient(300, 520, 150, 300, 520, 900);
    gr.addColorStop(0, "rgba(255,255,255,1)"); gr.addColorStop(1, "rgba(40,30,30,1)");
    g.fillStyle = gr; g.fillRect(X0, Y0, X1 - X0, 1200 - Y0); g.restore();
  }

  function dibujarPiso(g) {
    const filas = [644, 653, 664, 677, 693, 712, 735, 763, 797, 838, 888, 950, 1030, 1140];
    const tonos = [[92, 52, 28], [108, 62, 33], [80, 44, 23], [99, 57, 31], [86, 49, 27]];
    for (let i = 0; i < filas.length - 1; i++) {
      const y = filas[i], h = filas[i + 1] - y;
      let x = X0 - R() * 250;
      while (x < X1) {
        const w = rr(150, 320), c = elegir(tonos);
        const gr = g.createLinearGradient(0, y, 0, y + h);
        gr.addColorStop(0, rgb(c, 1.08)); gr.addColorStop(1, rgb(c, 0.82));
        g.fillStyle = gr; g.fillRect(x, y, w, h);
        g.strokeStyle = "rgba(30,14,6,.25)"; g.lineWidth = 0.6;
        for (let k = 0; k < 3; k++) {
          const yy = y + rr(0.2, 0.85) * h;
          g.beginPath(); g.moveTo(x + 4, yy); g.bezierCurveTo(x + w * 0.3, yy + rr(-1.5, 1.5), x + w * 0.7, yy + rr(-1.5, 1.5), x + w - 4, yy); g.stroke();
        }
        g.fillStyle = "rgba(10,4,2,.7)"; g.fillRect(x, y, 1.2, h);
        x += w;
      }
      g.fillStyle = "rgba(10,4,2,.75)"; g.fillRect(X0, y, X1 - X0, Math.max(0.8, h * 0.06));
    }
    textura(g, X0, 644, X1 - X0, 600, 0.16);
    // brillo barnizado y oscurecer hacia el frente
    let gr = g.createLinearGradient(0, 644, 0, 720); gr.addColorStop(0, "rgba(255,210,170,.07)"); gr.addColorStop(1, "rgba(255,210,170,0)");
    g.fillStyle = gr; g.fillRect(X0, 644, X1 - X0, 80);
    gr = g.createLinearGradient(0, 700, 0, 1000); gr.addColorStop(0, "rgba(0,0,0,0)"); gr.addColorStop(1, "rgba(0,0,0,.6)");
    g.fillStyle = gr; g.fillRect(X0, 700, X1 - X0, 500);
    luz(g, 125, 660, 260, [255, 120, 40], 0.22);
  }

  function puntosCurva(x0, y0, x1, y1, caida, paso = 4) {
    const pts = [], n = Math.max(2, Math.round(Math.hypot(x1 - x0, y1 - y0) / paso));
    for (let i = 0; i <= n; i++) { const t = i / n; pts.push([x0 + (x1 - x0) * t, y0 + (y1 - y0) * t + Math.sin(t * Math.PI) * caida]); }
    return pts;
  }

  function guirnaldaSuperior(g) {
    const paso = 240, caida = 46;
    const colores = [[255, 70, 60], [255, 190, 60], [70, 170, 255], [90, 230, 120], [255, 140, 40], [240, 110, 220]];
    let n = 0;
    for (let x = Math.floor((X0 - 100) / paso) * paso + 60; x < X1 + paso; x += paso) {
      const pts = puntosCurva(x, gy, x + paso, gy, caida);
      // adornos colgantes desde la guirnalda
      [0.3, 0.72].forEach((t, k) => {
        const p = pts[Math.round(t * (pts.length - 1))];
        const px = p[0];
        let max = 470 - p[1] - 40;
        if (px > 300 && px < 545) max = Math.min(max, 150 - p[1]);
        if (px > 40 && px < 215) { if (fotoCuadro) return; max = Math.min(max, 222 - p[1]); }
        if (max < 18) return;
        const L = rr(18, Math.min(max, 230));
        g.strokeStyle = "rgba(220,190,120,.45)"; g.lineWidth = 0.7;
        g.beginPath(); g.moveTo(px, p[1]); g.lineTo(px, p[1] + L); g.stroke();
        if (R() < 0.3) estrella(g, px, p[1] + L + 10, 11, 4.5, ["#f3e7c9", "#b9ab8a"]);
        else bola(g, px, p[1] + L + 10, rr(8, 12), elegir([[190, 20, 35], [210, 165, 55], [185, 190, 200], [40, 90, 170], [120, 15, 30]]));
      });
      // ramas de pino
      for (const p of pts) { sombra(g, p[0], p[1] + 8, 13, 8, 0.25); }
      for (const p of pts) agujas(g, p[0], p[1], 16, 11, 0.75);
      // piñas y bayas
      for (let k = 0; k < 4; k++) {
        const p = pts[Math.floor(R() * pts.length)];
        g.fillStyle = "#5a3a1e"; g.beginPath(); g.ellipse(p[0], p[1] + 5, 4, 6, 0.3, 0, TAU); g.fill();
        g.strokeStyle = "rgba(0,0,0,.4)"; g.lineWidth = 0.6; for (let j = -1; j <= 1; j++) { g.beginPath(); g.moveTo(p[0] - 4, p[1] + 5 + j * 3); g.lineTo(p[0] + 4, p[1] + 5 + j * 3); g.stroke(); }
      }
      // focos tipo C9
      for (let i = 4; i < pts.length - 2; i += 8) {
        const p = pts[i];
        g.fillStyle = "#2b2b22"; g.fillRect(p[0] - 1.6, p[1] + 2, 3.2, 4);
        focos.push({ x: p[0], y: p[1] + 10, c: colores[n++ % colores.length], f: R() * TAU, v: rr(0.6, 1.6) });
      }
    }
  }

  function estrella(g, x, y, R1, R2, tonos = ["#ffe27a", "#b8860b"]) {
    const pts = [];
    for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + (i * Math.PI) / 5, r = i % 2 ? R2 : R1; pts.push([x + Math.cos(a) * r, y + Math.sin(a) * r]); }
    for (let i = 0; i < 10; i++) {
      const a = pts[i], b = pts[(i + 1) % 10];
      g.beginPath(); g.moveTo(x, y); g.lineTo(a[0], a[1]); g.lineTo(b[0], b[1]); g.closePath();
      g.fillStyle = i % 2 ? tonos[0] : tonos[1]; g.fill();
    }
  }

  function corona(g, cx, cy) {
    sombra(g, cx + 4, cy + 8, 62, 58, 0.45);
    for (let a = 0; a < TAU; a += 0.05) agujas(g, cx + Math.cos(a) * 44, cy + Math.sin(a) * 44, 3, 6, 1, VERDES.slice(0, 3));
    for (let a = 0; a < TAU; a += 0.035) agujas(g, cx + Math.cos(a) * rr(36, 52), cy + Math.sin(a) * rr(36, 52), 5, 10, 1);
    // piñas
    [[-0.6, 1], [2.3, 0.9], [3.8, 1.1]].forEach(([a]) => {
      const x = cx + Math.cos(a) * 44, y = cy + Math.sin(a) * 44;
      const gr = g.createRadialGradient(x - 2, y - 3, 1, x, y, 9); gr.addColorStop(0, "#8a5a2e"); gr.addColorStop(1, "#3a220e");
      g.fillStyle = gr; g.beginPath(); g.ellipse(x, y, 6.5, 9, a, 0, TAU); g.fill();
    });
    // bayas
    for (let k = 0; k < 9; k++) {
      const a = R() * TAU, x = cx + Math.cos(a) * rr(38, 50), y = cy + Math.sin(a) * rr(38, 50);
      for (let j = 0; j < 3; j++) {
        const bx = x + rr(-4, 4), by = y + rr(-4, 4);
        const gr = g.createRadialGradient(bx - 1, by - 1, 0.3, bx, by, 3.2);
        gr.addColorStop(0, "#ff8a8a"); gr.addColorStop(0.4, "#c8102e"); gr.addColorStop(1, "#5a0510");
        g.fillStyle = gr; circulo(g, bx, by, 3.2); g.fill();
      }
    }
    // moño de terciopelo
    lazo(g, cx, cy + 46, 1.1, [170, 16, 34]);
  }

  function lazo(g, x, y, k, c) {
    g.save(); g.translate(x, y); g.scale(k, k);
    const tela = (path, a, b) => {
      const gr = g.createLinearGradient(a[0], a[1], b[0], b[1]);
      gr.addColorStop(0, rgb(c, 0.55)); gr.addColorStop(0.45, rgb(c, 1.25)); gr.addColorStop(1, rgb(c, 0.6));
      g.fillStyle = gr; g.fill(path);
    };
    const colaI = new Path2D("M-3 2 C-8 14 -10 22 -16 32 L-9 30 L-6 36 C-2 24 0 14 2 3 Z");
    const colaD = new Path2D("M3 2 C8 14 10 22 16 32 L9 30 L6 36 C2 24 0 14 -2 3 Z");
    tela(colaI, [-16, 10], [2, 20]); tela(colaD, [16, 10], [-2, 20]);
    const izq = new Path2D("M0 0 C-10 -16 -28 -14 -26 -2 C-24 8 -10 6 0 0 Z");
    const der = new Path2D("M0 0 C10 -16 28 -14 26 -2 C24 8 10 6 0 0 Z");
    tela(izq, [-26, -14], [0, 6]); tela(der, [26, -14], [0, 6]);
    g.fillStyle = "rgba(0,0,0,.25)"; g.beginPath(); g.ellipse(-13, -3, 5, 2.5, -0.2, 0, TAU); g.fill(); g.beginPath(); g.ellipse(13, -3, 5, 2.5, 0.2, 0, TAU); g.fill();
    const gr = g.createRadialGradient(-1, -2, 0.5, 0, 0, 6); gr.addColorStop(0, rgb(c, 1.4)); gr.addColorStop(1, rgb(c, 0.5));
    g.fillStyle = gr; rrect(g, -5, -5, 10, 9, 3); g.fill();
    g.restore();
  }


  function cuadro(g, cx, cy, img) {
    const w = 96, h = 78, m = 9;
    // alambre y clavo
    g.strokeStyle = "rgba(200,180,140,.5)"; g.lineWidth = 0.8;
    g.beginPath(); g.moveTo(cx - w * 0.3, cy - h / 2 + 4); g.lineTo(cx, cy - h / 2 - 16); g.lineTo(cx + w * 0.3, cy - h / 2 + 4); g.stroke();
    g.fillStyle = "#8a7a5a"; circulo(g, cx, cy - h / 2 - 16, 1.6); g.fill();
    sombra(g, cx + 5, cy + 8, w * 0.75, h * 0.75, 0.6);
    // marco dorado
    let gr = g.createLinearGradient(cx - w / 2, cy - h / 2, cx + w / 2, cy + h / 2);
    gr.addColorStop(0, "#f3d588"); gr.addColorStop(0.3, "#9a7426"); gr.addColorStop(0.55, "#e9c46a"); gr.addColorStop(1, "#5e4313");
    g.fillStyle = gr; g.fillRect(cx - w / 2, cy - h / 2, w, h);
    g.strokeStyle = "rgba(60,40,10,.6)"; g.lineWidth = 0.8; g.strokeRect(cx - w / 2 + 3, cy - h / 2 + 3, w - 6, h - 6);
    // paspartú y foto
    g.fillStyle = "#efe6d2"; g.fillRect(cx - w / 2 + m - 3, cy - h / 2 + m - 3, w - 2 * m + 6, h - 2 * m + 6);
    const fw = w - 2 * m, fh = h - 2 * m, x = cx - fw / 2, y = cy - fh / 2;
    const esc = Math.max(fw / img.width, fh / img.height), sw = fw / esc, sh = fh / esc;
    g.drawImage(img, (img.width - sw) / 2, (img.height - sh) / 2, sw, sh, x, y, fw, fh);
    g.save(); g.globalCompositeOperation = "multiply"; g.fillStyle = "rgba(255,200,150,.55)"; g.fillRect(x, y, fw, fh); g.restore();
    g.fillStyle = "rgba(0,0,0,.25)"; g.fillRect(x, y, fw, 2); g.fillRect(x, y, 2, fh);
    // reflejo del vidrio
    gr = g.createLinearGradient(x, y, x + fw, y + fh);
    gr.addColorStop(0.15, "rgba(255,255,255,0)"); gr.addColorStop(0.3, "rgba(255,255,255,.16)"); gr.addColorStop(0.42, "rgba(255,255,255,0)");
    g.fillStyle = gr; g.fillRect(x, y, fw, fh);
  }

  function arco(g) { g.beginPath(); g.moveTo(70, 642); g.lineTo(70, 520); g.quadraticCurveTo(125, 470, 180, 520); g.lineTo(180, 642); g.closePath(); }

  function chimenea(g) {
    sombra(g, 125, 640, 150, 18, 0.6);
    // ladrillos
    g.save(); g.beginPath(); g.rect(30, 398, 190, 244); g.clip();
    g.fillStyle = "#2a1d17"; g.fillRect(30, 398, 190, 244);
    const cols = [[122, 51, 36], [134, 57, 42], [107, 44, 31], [147, 68, 47], [92, 37, 25], [127, 58, 42]];
    for (let r = 0; r * 13 < 244; r++) {
      const y = 398 + r * 13, off = r % 2 ? -17 : 0;
      for (let x = 30 + off; x < 220; x += 34) {
        const c = elegir(cols), gr = g.createLinearGradient(0, y, 0, y + 12);
        gr.addColorStop(0, rgb(c, 1.12)); gr.addColorStop(1, rgb(c, 0.8));
        g.fillStyle = gr; rrect(g, x + 1, y + 1, 32, 11, 1.6); g.fill();
      }
    }
    textura(g, 30, 398, 190, 244, 0.35);
    let gr = g.createRadialGradient(125, 520, 10, 125, 545, 120);
    gr.addColorStop(0, "rgba(0,0,0,.6)"); gr.addColorStop(1, "rgba(0,0,0,0)"); g.fillStyle = gr; g.fillRect(30, 398, 190, 244);
    gr = g.createLinearGradient(30, 0, 220, 0);
    gr.addColorStop(0, "rgba(0,0,0,.4)"); gr.addColorStop(0.22, "rgba(0,0,0,0)"); gr.addColorStop(0.78, "rgba(0,0,0,0)"); gr.addColorStop(1, "rgba(0,0,0,.5)");
    g.fillStyle = gr; g.fillRect(30, 398, 190, 244);
    g.restore();

    // arco de ladrillo
    g.save(); g.lineWidth = 10; g.strokeStyle = "#5a2418";
    g.beginPath(); g.moveTo(70, 642); g.lineTo(70, 520); g.quadraticCurveTo(125, 470, 180, 520); g.lineTo(180, 642); g.stroke();
    g.lineWidth = 1.2; g.strokeStyle = "rgba(255,200,160,.18)";
    g.beginPath(); g.moveTo(64, 642); g.lineTo(64, 518); g.quadraticCurveTo(125, 462, 186, 518); g.lineTo(186, 642); g.stroke();
    g.restore();

    // interior del hogar
    g.save(); arco(g); g.clip();
    gr = g.createLinearGradient(0, 495, 0, 642); gr.addColorStop(0, "#050101"); gr.addColorStop(1, "#1a0a05");
    g.fillStyle = gr; g.fillRect(70, 470, 110, 172);
    g.globalAlpha = 0.35;
    for (let r = 0; r < 12; r++) for (let x = 84 + (r % 2 ? -10 : 0); x < 170; x += 20) { g.fillStyle = elegir(["#3a1a10", "#2c130b", "#44200f"]); g.fillRect(x, 520 + r * 9, 19, 8); }
    g.globalAlpha = 1;
    g.fillStyle = "rgba(0,0,0,.55)";
    g.beginPath(); g.moveTo(70, 520); g.lineTo(88, 532); g.lineTo(88, 630); g.lineTo(70, 642); g.fill();
    g.beginPath(); g.moveTo(180, 520); g.lineTo(162, 532); g.lineTo(162, 630); g.lineTo(180, 642); g.fill();
    g.fillStyle = "#2a2522"; g.beginPath(); g.moveTo(70, 642); g.lineTo(88, 630); g.lineTo(162, 630); g.lineTo(180, 642); g.fill();
    // leños
    lena(g, 126, 627, 96, 15, 5);
    lena(g, 124, 619, 90, 14, -7);
    lena(g, 132, 609, 58, 11, -24);
    // parrilla
    g.strokeStyle = "#0e0b0a"; g.lineWidth = 2.4;
    for (let x = 88; x <= 164; x += 12) { g.beginPath(); g.moveTo(x, 640); g.lineTo(x, 628); g.stroke(); }
    g.beginPath(); g.moveTo(84, 636); g.lineTo(168, 636); g.stroke();
    g.restore();

    // base de piedra
    gr = g.createLinearGradient(0, 638, 0, 656); gr.addColorStop(0, "#7d6a5c"); gr.addColorStop(0.25, "#57473c"); gr.addColorStop(1, "#2a211b");
    g.fillStyle = gr; rrect(g, 16, 638, 218, 16, 2); g.fill(); textura(g, 16, 638, 218, 16, 0.3);

    // repisa de madera
    sombra(g, 125, 404, 130, 12, 0.6);
    [[30, 398], [204, 398]].forEach(([x, y]) => {
      const gc = g.createLinearGradient(x, 0, x + 16, 0); gc.addColorStop(0, "#2c170b"); gc.addColorStop(0.5, "#5a321b"); gc.addColorStop(1, "#22110a");
      g.fillStyle = gc; g.beginPath(); g.moveTo(x, y); g.lineTo(x + 16, y); g.lineTo(x + 16, y + 6); g.quadraticCurveTo(x + 8, y + 22, x + 4, y + 26); g.lineTo(x, y + 26); g.fill();
    });
    gr = g.createLinearGradient(0, 372, 0, 400); gr.addColorStop(0, "#8a5530"); gr.addColorStop(0.18, "#6a3d20"); gr.addColorStop(0.3, "#4a2914"); gr.addColorStop(1, "#24120a");
    g.fillStyle = gr; rrect(g, 8, 372, 234, 26, 3); g.fill();
    g.strokeStyle = "rgba(0,0,0,.28)"; g.lineWidth = 0.6;
    for (let k = 0; k < 6; k++) { const y = rr(380, 396); g.beginPath(); g.moveTo(10, y); g.bezierCurveTo(80, y + rr(-2, 2), 160, y + rr(-2, 2), 240, y); g.stroke(); }
    textura(g, 8, 372, 234, 26, 0.25);

    // velas con portavelas
    [[36, 344, 30], [214, 336, 38]].forEach(([x, y, h]) => {
      const gc = g.createLinearGradient(x - 6, 0, x + 6, 0); gc.addColorStop(0, "#d9cdb0"); gc.addColorStop(0.4, "#fbf3dd"); gc.addColorStop(1, "#b9a985");
      g.fillStyle = gc; rrect(g, x - 6, y, 12, 372 - y - 4, 2); g.fill();
      g.fillStyle = "#f7edd2"; g.beginPath(); g.ellipse(x - 3, y + 6, 1.6, 5, 0, 0, TAU); g.fill();
      g.strokeStyle = "#1a1a1a"; g.lineWidth = 0.8; g.beginPath(); g.moveTo(x, y); g.lineTo(x, y - 3); g.stroke();
      const gb = g.createLinearGradient(x - 10, 0, x + 10, 0); gb.addColorStop(0, "#6b4f1a"); gb.addColorStop(0.4, "#e8c86a"); gb.addColorStop(1, "#5a3f12");
      g.fillStyle = gb; g.beginPath(); g.ellipse(x, 370, 10, 3, 0, 0, TAU); g.fill();
    });

    // guirnalda de la repisa
    const swags = [puntosCurva(10, 376, 86, 378, 16, 3), puntosCurva(86, 378, 164, 378, 18, 3), puntosCurva(164, 378, 240, 376, 16, 3)];
    swags.forEach((pts) => pts.forEach((p) => sombra(g, p[0], p[1] + 6, 10, 6, 0.3)));
    swags.forEach((pts) => pts.forEach((p) => agujas(g, p[0], p[1], 9, 8, 0.7)));
    for (let k = 0; k < 14; k++) {
      const pts = elegir(swags), p = pts[Math.floor(R() * pts.length)];
      const gb = g.createRadialGradient(p[0] - 1, p[1] - 1, 0.3, p[0], p[1], 3);
      gb.addColorStop(0, "#ff9090"); gb.addColorStop(0.45, "#c8102e"); gb.addColorStop(1, "#4a0410");
      g.fillStyle = gb; circulo(g, p[0], p[1], 2.8); g.fill();
    }

    // calcetines
    [[46, [150, 16, 32]], [110, [22, 92, 46]], [174, [150, 16, 32]]].forEach(([x, c], i) => calcetin(g, x, 392, c, i === 1 ? inicial : ""));
  }

  function lena(g, cx, cy, largo, grosor, ang) {
    g.save(); g.translate(cx, cy); g.rotate((ang * Math.PI) / 180);
    const gr = g.createLinearGradient(0, -grosor / 2, 0, grosor / 2);
    gr.addColorStop(0, "#22120a"); gr.addColorStop(0.35, "#5b3a22"); gr.addColorStop(0.62, "#3a2213"); gr.addColorStop(1, "#0e0603");
    g.fillStyle = gr; rrect(g, -largo / 2, -grosor / 2, largo, grosor, grosor / 2); g.fill();
    g.strokeStyle = "rgba(0,0,0,.4)"; g.lineWidth = 0.7;
    for (let i = 0; i < 6; i++) {
      const y = rr(-grosor / 2 + 2, grosor / 2 - 2);
      g.beginPath(); g.moveTo(-largo / 2 + grosor / 2, y); g.bezierCurveTo(-largo / 6, y + rr(-2, 2), largo / 6, y + rr(-2, 2), largo / 2 - grosor / 2, y); g.stroke();
    }
    const ex = largo / 2 - grosor * 0.25;
    g.fillStyle = "#a87a4c"; g.beginPath(); g.ellipse(ex, 0, grosor * 0.28, grosor / 2 - 0.5, 0, 0, TAU); g.fill();
    g.strokeStyle = "rgba(80,40,15,.65)"; g.lineWidth = 0.5;
    for (let k = 1; k < 4; k++) { g.beginPath(); g.ellipse(ex, 0, (grosor * 0.28 * k) / 4, ((grosor / 2 - 0.5) * k) / 4, 0, 0, TAU); g.stroke(); }
    g.restore();
  }

  function calcetin(g, x, y, c, letra) {
    g.save(); g.translate(x, y);
    const forma = new Path2D("M2 12 H28 V52 Q28 68 14 71 L-6 76 Q-20 78 -21 66 Q-21 58 -11 56 L2 53 Z");
    sombra(g, 6, 48, 26, 30, 0.35);
    let gr = g.createLinearGradient(-20, 0, 28, 0); gr.addColorStop(0, rgb(c, 0.6)); gr.addColorStop(0.45, rgb(c, 1.15)); gr.addColorStop(1, rgb(c, 0.55));
    g.fillStyle = gr; g.fill(forma);
    g.save(); g.clip(forma);
    g.strokeStyle = "rgba(255,255,255,.08)"; g.lineWidth = 0.8;
    for (let yy = 14; yy < 80; yy += 3.2) for (let xx = -22; xx < 30; xx += 4) { g.beginPath(); g.moveTo(xx, yy); g.lineTo(xx + 2, yy + 1.8); g.lineTo(xx + 4, yy); g.stroke(); }
    // talón y punta en blanco
    g.fillStyle = "rgba(245,238,226,.9)"; g.beginPath(); g.ellipse(-14, 66, 9, 11, 0.4, 0, TAU); g.fill(); g.beginPath(); g.ellipse(26, 62, 8, 10, 0, 0, TAU); g.fill();
    textura(g, -22, 10, 52, 70, 0.3);
    g.restore();
    // puño peludo
    for (let i = 0; i < 160; i++) {
      const px = rr(0, 30), py = rr(0, 14), v = rr(205, 250);
      g.fillStyle = `rgb(${v},${v - 4},${v - 12})`; circulo(g, px, py, rr(1, 2.2)); g.fill();
    }
    gr = g.createLinearGradient(0, 0, 0, 14); gr.addColorStop(0, "rgba(255,255,255,0)"); gr.addColorStop(1, "rgba(0,0,0,.25)");
    g.fillStyle = gr; g.fillRect(0, 0, 30, 14);
    if (letra) {
      g.font = "700 22px 'Mountains of Christmas', serif"; g.textAlign = "center";
      g.fillStyle = "rgba(0,0,0,.4)"; g.fillText(letra, 15.6, 44.6);
      const gl = g.createLinearGradient(0, 26, 0, 44); gl.addColorStop(0, "#fff0b0"); gl.addColorStop(1, "#c9962e");
      g.fillStyle = gl; g.fillText(letra, 15, 44);
    }
    g.restore();
  }

  /* ---------- MEDIO: árbol y regalos ---------- */
  const ARBOL = { cx: 420, top: 186, base: 616 };
  const NIVELES = [186, 262, 344, 428, 516, 616];
  function anchoArbol(y) {
    const total = (y - ARBOL.top) / (ARBOL.base - ARBOL.top);
    for (let i = 0; i < NIVELES.length - 1; i++) {
      const a = NIVELES[i], b = NIVELES[i + 1];
      if (y >= a && y <= b) {
        const k = (y - a) / (b - a);
        const wa = i === 0 ? 0 : 150 * ((a - ARBOL.top) / (ARBOL.base - ARBOL.top)) * 0.62;
        const wb = 150 * ((b - ARBOL.top) / (ARBOL.base - ARBOL.top)) + 6;
        return wa + (wb - wa) * Math.pow(k, 0.85);
      }
    }
    return 150 * total;
  }

  function dibujarMedio(g) {
    // falda del árbol
    sombra(g, 420, 646, 190, 24, 0.7);
    let gr = g.createRadialGradient(400, 636, 10, 420, 642, 170);
    gr.addColorStop(0, "#8e1a26"); gr.addColorStop(1, "#4a0a12");
    g.fillStyle = gr; g.beginPath(); g.ellipse(420, 640, 168, 19, 0, 0, TAU); g.fill();
    for (let i = 0; i < 260; i++) { const a = R() * TAU, v = rr(205, 245); g.fillStyle = `rgb(${v},${v - 5},${v - 14})`; circulo(g, 420 + Math.cos(a) * 168, 640 + Math.sin(a) * 19, rr(1.5, 3)); g.fill(); }
    // tronco
    gr = g.createLinearGradient(406, 0, 434, 0); gr.addColorStop(0, "#24130a"); gr.addColorStop(0.4, "#5a3820"); gr.addColorStop(1, "#1a0d06");
    g.fillStyle = gr; g.fillRect(407, 596, 26, 44);

    // árbol: niveles de abajo hacia arriba, agujas de oscuro (interior) a claro (puntas)
    g.lineCap = "round";
    for (let i = NIVELES.length - 2; i >= 0; i--) {
      const a = NIVELES[i], b = NIVELES[i + 1];
      if (i < NIVELES.length - 2) {
        // sombra que proyecta este nivel sobre el de abajo
        const wb = anchoArbol(b - 1);
        sombra(g, 420, b + 10, wb * 0.95, 22, 0.55);
      }
      const n = Math.round((b - a) * anchoArbol(b - 1) * 0.42) + 300;
      const agujasNivel = [];
      for (let k = 0; k < n; k++) {
        const y = a + (b - a) * Math.pow(R(), 0.7);
        const w = anchoArbol(y);
        let u = R() * 2 - 1; u = Math.sign(u) * Math.pow(Math.abs(u), 0.8);
        const z = R();
        agujasNivel.push({ x: 420 + u * w, y, u, z, borde: Math.abs(u) });
      }
      agujasNivel.sort((p, q) => p.z - q.z);
      for (const p of agujasNivel) {
        const lado = p.u >= 0 ? 1 : -1;
        const caida = 0.35 + R() * 0.55 + (p.y - a) / (b - a) * 0.3;
        let an = lado > 0 ? caida : Math.PI - caida;
        if (p.borde < 0.3) an = Math.PI / 2 + rr(-1.3, 1.3); // centro: agujas hacia el frente/abajo, sin raya
        const l = rr(5, 11);
        const izq = (1 - p.u) * 0.5; // más luz del lado de la chimenea (izquierda)
        const L = 7 + 26 * p.z * (0.45 + 0.55 * p.borde) + 6 * izq * p.z;
        const H = 128 + 22 * p.z, S = 42 + 14 * p.z;
        g.strokeStyle = `hsl(${H},${S}%,${L}%)`;
        g.lineWidth = rr(1, 1.9);
        g.beginPath(); g.moveTo(p.x, p.y); g.lineTo(p.x + Math.cos(an) * l, p.y + Math.sin(an) * l); g.stroke();
      }
    }
    // tono cálido del fuego y sombra del lado derecho, solo sobre lo pintado
    g.save(); g.globalCompositeOperation = "source-atop";
    gr = g.createLinearGradient(270, 0, 575, 0); gr.addColorStop(0, "rgba(255,120,40,.16)"); gr.addColorStop(0.5, "rgba(0,0,0,0)"); gr.addColorStop(1, "rgba(0,0,0,.35)");
    g.fillStyle = gr; g.fillRect(250, 150, 340, 480); g.restore();

    // esferas
    const colores = [[200, 18, 38], [212, 168, 58], [192, 196, 206], [130, 14, 28], [228, 206, 160], [200, 18, 38], [212, 168, 58]];
    const puestas = [];
    for (let k = 0, intentos = 0; k < 24 && intentos < 600; intentos++) {
      const y = rr(232, 596), w = anchoArbol(y) * 0.82, x = 420 + rr(-w, w);
      if (puestas.some((p) => Math.hypot(p[0] - x, p[1] - y) < 34)) continue;
      puestas.push([x, y]); k++;
      bola(g, x, y, rr(6.5, 9.5), elegir(colores));
    }
    // series de luces cálidas en espiral
    for (let k = 0; k < 220; k++) {
      const p = k / 220, y = ARBOL.top + 18 + (ARBOL.base - ARBOL.top - 26) * Math.pow(p, 0.9);
      const th = p * 9 * TAU + 0.6, frente = Math.cos(th);
      if (frente < -0.15) continue;
      const x = 420 + Math.sin(th) * anchoArbol(y) * 0.9;
      lucesArbol.push({ x, y, f: R() * TAU, v: rr(0.8, 2.4), a: 0.55 + 0.45 * Math.max(0, frente) });
      g.fillStyle = "#fff4cf"; circulo(g, x, y, 1.3); g.fill();
    }
    // estrella facetada
    estrella(g, 420, 172, 24, 10);

    // regalos decorativos (el principal se dibuja animado)
    caja3d(g, 282, 606, 54, 40, 14, [24, 96, 52], [230, 190, 90], "rayas");
    caja3d(g, 500, 600, 56, 46, 16, [32, 64, 140], [235, 235, 240], "puntos");
    caja3d(g, 462, 626, 30, 24, 10, [240, 232, 214], [190, 20, 40], null);
    sombra(g, 425, 760, 70, 10, 0.65);
  }

  function caja3d(g, x, y, w, h, d, col, cinta, patron, lazoGrande = 0.55) {
    const dy = d * 0.45;
    sombra(g, x + w / 2 + d / 2, y + h, w * 0.7 + d, 8, 0.6);
    // lado derecho
    g.beginPath(); g.moveTo(x + w, y); g.lineTo(x + w + d, y - dy); g.lineTo(x + w + d, y + h - dy); g.lineTo(x + w, y + h); g.closePath();
    g.fillStyle = rgb(col, 0.5); g.fill();
    // tapa superior
    g.beginPath(); g.moveTo(x, y); g.lineTo(x + d, y - dy); g.lineTo(x + w + d, y - dy); g.lineTo(x + w, y); g.closePath();
    g.fillStyle = rgb(col, 1.22); g.fill();
    // frente
    let gr = g.createLinearGradient(x, y, x + w, y + h); gr.addColorStop(0, rgb(col, 1.12)); gr.addColorStop(1, rgb(col, 0.72));
    g.fillStyle = gr; g.fillRect(x, y, w, h);
    if (patron) {
      g.save(); g.beginPath(); g.rect(x, y, w, h); g.clip(); g.fillStyle = "rgba(255,255,255,.14)";
      if (patron === "rayas") for (let k = -h; k < w; k += 7) { g.beginPath(); g.moveTo(x + k, y + h); g.lineTo(x + k + h, y); g.lineTo(x + k + h + 2.5, y); g.lineTo(x + k + 2.5, y + h); g.fill(); }
      else for (let yy = y + 4; yy < y + h; yy += 7) for (let xx = x + 4 + ((yy - y) % 14 ? 3.5 : 0); xx < x + w; xx += 7) { circulo(g, xx, yy, 1.1); g.fill(); }
      g.restore();
    }
    const cw2 = Math.max(4, w * 0.13), m = 0.5, dl = 0.17;
    const satin = (x1, y1, x2, y2) => { const s2 = g.createLinearGradient(x1, y1, x2, y2); s2.addColorStop(0, rgb(cinta, 0.7)); s2.addColorStop(0.5, rgb(cinta, 1.2)); s2.addColorStop(1, rgb(cinta, 0.75)); return s2; };
    g.fillStyle = satin(x + w / 2 - cw2 / 2, 0, x + w / 2 + cw2 / 2, 0); g.fillRect(x + w / 2 - cw2 / 2, y, cw2, h);
    g.fillStyle = rgb(cinta, 1.15);
    g.beginPath(); g.moveTo(x + w / 2 - cw2 / 2, y); g.lineTo(x + w / 2 - cw2 / 2 + d, y - dy); g.lineTo(x + w / 2 + cw2 / 2 + d, y - dy); g.lineTo(x + w / 2 + cw2 / 2, y); g.fill();
    g.beginPath();
    g.moveTo(x + d * (m - dl), y - dy * (m - dl)); g.lineTo(x + w + d * (m - dl), y - dy * (m - dl));
    g.lineTo(x + w + d * (m + dl), y - dy * (m + dl)); g.lineTo(x + d * (m + dl), y - dy * (m + dl)); g.fill();
    g.fillStyle = rgb(cinta, 0.6);
    g.beginPath();
    g.moveTo(x + w + d * (m - dl), y - dy * (m - dl)); g.lineTo(x + w + d * (m + dl), y - dy * (m + dl));
    g.lineTo(x + w + d * (m + dl), y + h - dy * (m + dl)); g.lineTo(x + w + d * (m - dl), y + h - dy * (m - dl)); g.fill();
    // brillo
    gr = g.createLinearGradient(x, y, x + w * 0.6, y + h); gr.addColorStop(0, "rgba(255,255,255,.18)"); gr.addColorStop(0.5, "rgba(255,255,255,0)");
    g.fillStyle = gr; g.fillRect(x, y, w, h);
    lazo(g, x + w / 2 + d * m, y - dy * m - 1, (w / 60) * lazoGrande * 1.6, cinta);
  }

  function construirRegalo() {
    // sprite del regalo principal en coordenadas lógicas (340..500, 600..780)
    const c = lienzo(Math.round(160 * s * dpr), Math.round(180 * s * dpr)), g = c.getContext("2d");
    g.setTransform(s * dpr, 0, 0, s * dpr, -340 * s * dpr, -600 * s * dpr);
    caja3d(g, 368, 690, 96, 68, 22, [196, 16, 40], [240, 196, 92], null, 0.85);
    spriteRegalo = c;
  }

  /* ---------- FRENTE: mesa con tamal y café ---------- */
  function dibujarFrente(g) {
    // mesa
    const sup = new Path2D(`M${X0 - 40} 786 L248 797 Q262 798 262 811 L262 820 Q262 830 248 830 L${X0 - 40} 842 Z`);
    let gr = g.createLinearGradient(0, 786, 0, 842); gr.addColorStop(0, "#7a4a28"); gr.addColorStop(0.5, "#5a3519"); gr.addColorStop(1, "#3a210f");
    g.fillStyle = gr; g.fill(sup);
    g.save(); g.clip(sup);
    g.strokeStyle = "rgba(30,12,4,.3)"; g.lineWidth = 0.7;
    for (let k = 0; k < 14; k++) { const y = rr(788, 840); g.beginPath(); g.moveTo(X0 - 40, y + 3); g.bezierCurveTo(0, y + rr(-2, 2), 150, y + rr(-2, 2), 262, y - 1); g.stroke(); }
    textura(g, X0 - 40, 786, 400 - X0, 60, 0.25);
    luz(g, 125, 796, 160, [255, 140, 60], 0.25);
    g.restore();
    g.strokeStyle = "rgba(255,200,150,.35)"; g.lineWidth = 1.2;
    g.beginPath(); g.moveTo(X0 - 40, 786); g.lineTo(248, 797); g.quadraticCurveTo(262, 798, 262, 811); g.stroke();
    gr = g.createLinearGradient(0, 830, 0, 862); gr.addColorStop(0, "#3a210f"); gr.addColorStop(1, "#170b04");
    g.fillStyle = gr; g.beginPath(); g.moveTo(X0 - 40, 842); g.lineTo(248, 830); g.quadraticCurveTo(262, 830, 262, 820); g.lineTo(262, 848); g.quadraticCurveTo(262, 858, 248, 858); g.lineTo(X0 - 40, 870); g.fill();
    g.fillStyle = "#0c0602"; g.fillRect(X0 - 40, 866, 302 - X0, 400);

    // plato
    sombra(g, 76, 822, 78, 13, 0.6);
    gr = g.createLinearGradient(0, 798, 0, 828); gr.addColorStop(0, "#fffaf0"); gr.addColorStop(1, "#bdb3a2");
    g.fillStyle = gr; g.beginPath(); g.ellipse(72, 813, 66, 15, 0, 0, TAU); g.fill();
    gr = g.createLinearGradient(0, 802, 0, 822); gr.addColorStop(0, "#e2d9c8"); gr.addColorStop(1, "#f7f1e6");
    g.fillStyle = gr; g.beginPath(); g.ellipse(72, 811, 50, 10, 0, 0, TAU); g.fill();
    g.strokeStyle = "rgba(180,140,60,.6)"; g.lineWidth = 0.8; g.beginPath(); g.ellipse(72, 812, 60, 13, 0, 0, TAU); g.stroke();

    // tamal en hoja de plátano
    g.save(); g.translate(72, 804); g.rotate(-0.03);
    sombra(g, 2, 8, 58, 9, 0.5);
    const hoja = new Path2D("M-58 4 Q-52 -15 -22 -17 L34 -18 Q60 -15 62 2 Q58 15 30 16 L-30 17 Q-56 15 -58 4 Z");
    gr = g.createLinearGradient(0, -18, 0, 17); gr.addColorStop(0, "#3d7a33"); gr.addColorStop(0.5, "#24561f"); gr.addColorStop(1, "#123512");
    g.fillStyle = gr; g.fill(hoja);
    g.save(); g.clip(hoja);
    g.strokeStyle = "rgba(120,180,90,.35)"; g.lineWidth = 0.6;
    for (let i = -60; i < 64; i += 5) { g.beginPath(); g.moveTo(i, -18); g.lineTo(i + 6, 17); g.stroke(); }
    g.fillStyle = "rgba(255,255,255,.12)"; g.beginPath(); g.ellipse(-10, -12, 40, 3, 0, 0, TAU); g.fill();
    g.restore();
    // masa
    const masa = new Path2D("M-38 -4 Q-36 -15 -20 -15 L24 -16 Q38 -15 38 -4 Q37 7 24 8 L-22 9 Q-38 8 -38 -4 Z");
    gr = g.createLinearGradient(0, -16, 0, 9); gr.addColorStop(0, "#f8d77a"); gr.addColorStop(1, "#d39b3e");
    g.fillStyle = gr; g.fill(masa);
    g.save(); g.clip(masa); textura(g, -40, -18, 80, 30, 0.35);
    for (let i = 0; i < 40; i++) { g.fillStyle = `rgba(150,90,20,${rr(0.1, 0.3)})`; circulo(g, rr(-36, 36), rr(-14, 7), rr(0.4, 1)); g.fill(); }
    g.restore();
    // recado (salsa), pollo y papa
    gr = g.createRadialGradient(2, -7, 1, 4, -5, 16); gr.addColorStop(0, "#d4552a"); gr.addColorStop(1, "#8a2410");
    g.fillStyle = gr; g.beginPath(); g.moveTo(-14, -6); g.bezierCurveTo(-12, -14, 10, -15, 18, -9); g.bezierCurveTo(22, -3, 10, 2, -2, 1); g.bezierCurveTo(-12, 1, -16, -2, -14, -6); g.fill();
    g.fillStyle = "rgba(255,230,200,.5)"; g.beginPath(); g.ellipse(2, -10, 6, 1.4, -0.1, 0, TAU); g.fill();
    gr = g.createLinearGradient(-8, -10, 0, -2); gr.addColorStop(0, "#f2dcb0"); gr.addColorStop(1, "#b98c55");
    g.fillStyle = gr; g.beginPath(); g.moveTo(-8, -9); g.lineTo(1, -11); g.lineTo(4, -4); g.lineTo(-5, -2); g.closePath(); g.fill();
    g.fillStyle = "#efd98a"; rrect(g, 8, -8, 7, 6, 1.5); g.fill();
    g.fillStyle = "#6f7d2a"; circulo(g, -20, -6, 2.4); g.fill();
    // borde de hoja doblado al frente
    gr = g.createLinearGradient(0, 2, 0, 16); gr.addColorStop(0, "#2f6a2a"); gr.addColorStop(1, "#143a14");
    g.fillStyle = gr; g.beginPath(); g.moveTo(-50, 6); g.quadraticCurveTo(0, 2, 52, 4); g.quadraticCurveTo(48, 14, 28, 15); g.lineTo(-30, 16); g.quadraticCurveTo(-48, 14, -50, 6); g.fill();
    g.restore();

    // taza de café sobre su plato
    sombra(g, 196, 818, 42, 10, 0.6);
    gr = g.createLinearGradient(0, 804, 0, 820); gr.addColorStop(0, "#fbf6ec"); gr.addColorStop(1, "#b5aa96");
    g.fillStyle = gr; g.beginPath(); g.ellipse(192, 812, 32, 7.5, 0, 0, TAU); g.fill();
    g.fillStyle = "rgba(0,0,0,.18)"; g.beginPath(); g.ellipse(192, 810, 20, 4, 0, 0, TAU); g.fill();
    // asa
    g.lineWidth = 5.5; gr = g.createLinearGradient(210, 0, 232, 0); gr.addColorStop(0, "#d8cfbd"); gr.addColorStop(1, "#8f846f");
    g.strokeStyle = gr; g.beginPath(); g.moveTo(210, 784); g.bezierCurveTo(232, 780, 234, 806, 210, 803); g.stroke();
    // cuerpo
    const taza = new Path2D("M172 778 H212 L210 800 Q208 810 198 810 H186 Q176 810 174 800 Z");
    gr = g.createLinearGradient(172, 0, 212, 0); gr.addColorStop(0, "#f6efe2"); gr.addColorStop(0.35, "#fffaf2"); gr.addColorStop(1, "#a59a85");
    g.fillStyle = gr; g.fill(taza);
    g.save(); g.clip(taza);
    gr = g.createLinearGradient(172, 0, 212, 0); gr.addColorStop(0, "#9e1a22"); gr.addColorStop(0.35, "#c8262e"); gr.addColorStop(1, "#5a0c12");
    g.fillStyle = gr; g.fillRect(170, 788, 44, 6);
    g.restore();
    // borde y café con crema
    g.fillStyle = "#fffcf5"; g.beginPath(); g.ellipse(192, 778, 20, 4.6, 0, 0, TAU); g.fill();
    gr = g.createRadialGradient(190, 778, 0.5, 192, 778, 17);
    gr.addColorStop(0, "#5a2e14"); gr.addColorStop(0.7, "#2a1208"); gr.addColorStop(1, "#7a4a26");
    g.fillStyle = gr; g.beginPath(); g.ellipse(192, 778.6, 17, 3.4, 0, 0, TAU); g.fill();
    g.fillStyle = "rgba(255,230,200,.35)"; g.beginPath(); g.ellipse(186, 777.6, 5, 0.9, 0, 0, TAU); g.fill();

    // primer plano en penumbra
    g.save(); g.globalCompositeOperation = "source-atop";
    gr = g.createLinearGradient(0, 780, 0, 880); gr.addColorStop(0, "rgba(0,0,0,0)"); gr.addColorStop(1, "rgba(0,0,0,.5)");
    g.fillStyle = gr; g.fillRect(X0 - 40, 760, 400 - X0, 400);
    g.restore();
  }

  /* ---------- animación por cuadro ---------- */
  function ponerT(g, o, extra = 0) { g.setTransform(dpr * s, 0, 0, dpr * s, (ox + o.x + extra) * dpr, (oy + o.y + extra) * dpr); }
  function parpadeo(t) { return 0.84 + 0.07 * Math.sin(t * 7.3) + 0.05 * Math.sin(t * 13.1 + 1) + 0.04 * Math.sin(t * 23.7 + 2) + azar(-0.02, 0.02); }

  function fuego(g, t, dt, I) {
    const n = Math.round(dt * 150);
    for (let i = 0; i < n; i++) {
      const x = azar(92, 160), centro = 1 - Math.abs(x - 126) / 34;
      llamas.push({ x, y: azar(614, 626), vx: azar(-6, 6), vy: azar(-60, -95) * (0.7 + centro * 0.6), vida: 0, max: azar(0.5, 1.05) * (0.6 + centro * 0.6), r: azar(6.5, 12) });
    }
    if (Math.random() < dt * 5) chispas.push({ x: azar(100, 150), y: 610, vx: azar(-15, 15), vy: azar(-70, -130), vida: 0, max: azar(0.8, 1.6) });

    g.save(); arco(g); g.clip();
    g.globalCompositeOperation = "lighter";
    let gr = g.createRadialGradient(126, 612, 4, 126, 600, 100);
    gr.addColorStop(0, `rgba(255,140,40,${0.55 * I})`); gr.addColorStop(1, "rgba(255,80,10,0)");
    g.fillStyle = gr; g.fillRect(70, 470, 110, 172);
    for (let i = llamas.length - 1; i >= 0; i--) {
      const p = llamas[i]; p.vida += dt;
      const f = p.vida / p.max;
      if (f >= 1) { llamas.splice(i, 1); continue; }
      p.vx += (126 - p.x) * dt * 1.6;
      p.x += (p.vx + Math.sin(t * 6 + p.y * 0.12) * 12) * dt; p.y += p.vy * dt;
      const r = p.r * (1 - f * 0.75);
      const spr = f < 0.12 ? SPR.blanco : f < 0.42 ? SPR.amarillo : f < 0.72 ? SPR.naranja : SPR.rojo;
      g.globalAlpha = Math.min(1, (1 - f) * 0.42) * I;
      g.drawImage(spr, p.x - r, p.y - r * 1.9, r * 2, r * 3.8);
    }
    g.globalAlpha = 0.9 * I;
    gr = g.createRadialGradient(126, 630, 2, 126, 630, 46);
    gr.addColorStop(0, "rgba(255,150,50,.75)"); gr.addColorStop(0.5, "rgba(230,60,10,.4)"); gr.addColorStop(1, "rgba(255,40,0,0)");
    g.fillStyle = gr; g.save(); g.translate(126, 630); g.scale(1, 0.25); g.translate(-126, -630); g.fillRect(70, 580, 110, 100); g.restore();
    g.globalAlpha = 1;
    g.restore();

    // chispas que suben
    g.save(); g.globalCompositeOperation = "lighter";
    for (let i = chispas.length - 1; i >= 0; i--) {
      const p = chispas[i]; p.vida += dt; const f = p.vida / p.max;
      if (f >= 1 || p.y < 470) { chispas.splice(i, 1); continue; }
      p.x += (p.vx + Math.sin(t * 9 + i) * 20) * dt; p.y += p.vy * dt;
      if (p.y < 500 && (p.x < 76 || p.x > 174)) { chispas.splice(i, 1); continue; }
      g.globalAlpha = 1 - f; g.drawImage(SPR.amarillo, p.x - 2.5, p.y - 2.5, 5, 5);
    }
    g.restore();
    // reflejo en el piso y la base
    g.save(); g.globalCompositeOperation = "lighter";
    gr = g.createRadialGradient(126, 668, 2, 126, 668, 80);
    gr.addColorStop(0, `rgba(255,130,40,${0.32 * I})`); gr.addColorStop(1, "rgba(255,130,40,0)");
    g.translate(126, 668); g.scale(1, 0.45); g.translate(-126, -668); g.fillStyle = gr; g.fillRect(40, 580, 180, 180);
    g.restore();
  }

  function velas(g, t) {
    [[36, 338], [214, 330]].forEach(([x, y], i) => {
      const fl = 1 + 0.08 * Math.sin(t * 11 + i * 3) + 0.05 * Math.sin(t * 23 + i);
      g.save(); g.globalCompositeOperation = "lighter";
      g.globalAlpha = 0.45; g.drawImage(SPR.calido, x - 22, y - 22, 44, 44);
      g.globalAlpha = 1;
      g.translate(x, y + 4); g.scale(1, fl);
      const gr = g.createRadialGradient(0, -2, 0.5, 0, -2, 7);
      gr.addColorStop(0, "#fffbe8"); gr.addColorStop(0.4, "#ffd36a"); gr.addColorStop(1, "rgba(255,120,20,0)");
      g.fillStyle = gr; g.beginPath(); g.moveTo(0, -10); g.bezierCurveTo(4, -4, 4, 2, 0, 3); g.bezierCurveTo(-4, 2, -4, -4, 0, -10); g.fill();
      g.restore();
    });
  }

  function dibujarFocos(g, t) {
    g.save(); g.globalCompositeOperation = "lighter";
    for (const f of focos) {
      const k = 0.82 + 0.18 * Math.sin(t * f.v + f.f);
      g.globalAlpha = 0.55 * k; g.drawImage(spriteDe(f.c), f.x - 18, f.y - 18, 36, 36);
      g.globalAlpha = 1;
      g.drawImage(spriteDe(f.c), f.x - 4, f.y - 6, 8, 12);
      g.drawImage(SPR.blanco, f.x - 2.2, f.y - 3, 4.4, 5.4);
    }
    g.restore();
  }

  function dibujarLucesArbol(g, t) {
    g.save(); g.globalCompositeOperation = "lighter";
    for (const l of lucesArbol) {
      const k = 0.6 + 0.4 * Math.sin(t * l.v + l.f);
      g.globalAlpha = l.a * k * 0.75; g.drawImage(SPR.calido, l.x - 8, l.y - 8, 16, 16);
      g.globalAlpha = l.a * k; g.drawImage(SPR.blanco, l.x - 2.2, l.y - 2.2, 4.4, 4.4);
    }
    // estrella: brillo y destello
    const e = 0.75 + 0.25 * Math.sin(t * 1.8);
    g.globalAlpha = 0.5 * e; g.drawImage(SPR.amarillo, 420 - 60, 172 - 60, 120, 120);
    g.globalAlpha = 0.35 * e;
    const gr = g.createLinearGradient(340, 0, 500, 0);
    gr.addColorStop(0, "rgba(255,230,160,0)"); gr.addColorStop(0.5, "rgba(255,240,200,1)"); gr.addColorStop(1, "rgba(255,230,160,0)");
    g.fillStyle = gr; g.fillRect(340, 171, 160, 1.6);
    g.save(); g.translate(420, 172); g.rotate(Math.PI / 2); g.fillRect(-50, -0.8, 100, 1.6); g.restore();
    g.restore();
  }

  function dibujarRegalo(g, t) {
    // halo
    g.save(); g.globalCompositeOperation = "lighter";
    g.globalAlpha = enfocado ? 0 : 0.28 + 0.2 * Math.sin(t * 3);
    g.drawImage(SPR.amarillo, 420 - 110, 722 - 70, 220, 140);
    g.restore();
    let dy = 0, rot = 0;
    const ph = (t % 3.4) / 3.4;
    if (ph > 0.78) { const k = (ph - 0.78) / 0.22; dy = -Math.sin(k * Math.PI) * 9; rot = Math.sin(k * Math.PI * 3) * 0.05 * (1 - k); }
    const ds = t - sacudidaT;
    if (ds < 0.6) rot = Math.sin(ds * 45) * 0.09 * (1 - ds / 0.6);
    g.save(); g.translate(420, 760); g.rotate(rot); g.translate(-420, -760 + dy);
    g.drawImage(spriteRegalo, 340, 600, 160, 180);
    g.restore();
  }

  function dibujarVapor(g, t, dt) {
    if (Math.random() < dt * 9) vapor.push({ x: azar(184, 200), y: 774, vida: 0, max: azar(2.2, 3.4), d: azar(0, TAU) });
    g.save(); g.globalCompositeOperation = "screen";
    for (let i = vapor.length - 1; i >= 0; i--) {
      const p = vapor[i]; p.vida += dt; const f = p.vida / p.max;
      if (f >= 1) { vapor.splice(i, 1); continue; }
      p.y -= 16 * dt; const x = p.x + Math.sin(t * 1.4 + p.d + f * 4) * 6 * f;
      const r = 4 + f * 14;
      g.globalAlpha = Math.sin(f * Math.PI) * 0.16;
      g.drawImage(SPR.vapor, x - r, p.y - r, r * 2, r * 2);
    }
    g.restore();
  }

  function cuadroAnim(ahora) {
    requestAnimationFrame(cuadroAnim);
    numCuadro++;
    if (enfocado && numCuadro % 2) return; // con la escena desenfocada basta con menos cuadros
    const dt = Math.min(0.06, (ahora - ultimo) / 1000); ultimo = ahora;
    const t = (ahora - t0) / 1000;
    const auto = { x: Math.sin(t * 0.23) * 5, y: Math.cos(t * 0.17) * 3 };
    const k = Math.min(1, dt * 3);
    par.x += (parObj.x * 12 + auto.x - par.x) * k; par.y += (parObj.y * 8 + auto.y - par.y) * k;
    const pf = { x: par.x * 0.35, y: par.y * 0.35 }, pm = { x: par.x, y: par.y };
    const I = parpadeo(t);

    ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.clearRect(0, 0, cv.width, cv.height);
    ctx.drawImage(capaFondo, Math.round((-P + pf.x) * dpr), Math.round((-P + pf.y) * dpr));
    ponerT(ctx, pf); fuego(ctx, t, dt, I); velas(ctx, t); dibujarFocos(ctx, t);
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.drawImage(capaMedio, Math.round((-P + pm.x) * dpr), Math.round((-P + pm.y) * dpr));
    ponerT(ctx, pm); dibujarLucesArbol(ctx, t); dibujarRegalo(ctx, t);
    // la luz del fuego respira sobre toda la sala
    ponerT(ctx, pf);
    ctx.save(); ctx.globalCompositeOperation = "lighter";
    const gr = ctx.createRadialGradient(125, 600, 20, 125, 600, 560);
    gr.addColorStop(0, `rgba(255,120,40,${0.1 * I})`); gr.addColorStop(1, "rgba(255,120,40,0)");
    ctx.fillStyle = gr; ctx.fillRect(X0, Y0, X1 - X0, 1100 - Y0); ctx.restore();

    // primer plano (mesa), con su propio paralaje y desenfoque por CSS
    cf.style.transform = `translate(${(par.x * 1.9).toFixed(2)}px, ${(par.y * 1.5).toFixed(2)}px)`;
    fctx.setTransform(1, 0, 0, 1, 0, 0); fctx.clearRect(0, 0, cf.width, cf.height);
    fctx.drawImage(capaFrente, 0, 0);
    fctx.setTransform(dpr * s, 0, 0, dpr * s, (ox + P) * dpr, (oy + P) * dpr);
    dibujarVapor(fctx, t, dt);
  }

  /* ---------- interacción ---------- */
  function aLogico(cx, cy) { return { x: (cx - ox - par.x) / s, y: (cy - oy - par.y) / s }; }
  function sobreRegalo(cx, cy) { const p = aLogico(cx, cy); return p.x > 352 && p.x < 492 && p.y > 640 && p.y < 778; }

  function iniciar() {
    // grano de película y textura de papel compartidos con el resto de la página
    const url = ruido().toDataURL("image/png");
    const grano = document.getElementById("grano");
    if (grano) grano.style.backgroundImage = `url(${url})`;
    document.documentElement.style.setProperty("--ruido", `url(${url})`);
    medir();
    let espera;
    window.addEventListener("resize", () => { clearTimeout(espera); espera = setTimeout(medir, 150); });
    document.addEventListener("pointermove", (e) => {
      parObj.x = (e.clientX / cw - 0.5) * 2; parObj.y = (e.clientY / ch - 0.5) * 2;
      if (!enfocado) document.body.style.cursor = sobreRegalo(e.clientX, e.clientY) ? "pointer" : "";
    });
    window.addEventListener("deviceorientation", (e) => {
      if (e.gamma == null) return;
      parObj.x = Math.max(-1, Math.min(1, e.gamma / 25)); parObj.y = Math.max(-1, Math.min(1, (e.beta - 45) / 25));
    });
    document.addEventListener("click", (e) => {
      if (!enfocado && cbRegalo && sobreRegalo(e.clientX, e.clientY)) cbRegalo();
    });
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => { if (inicial) construir(); });
    requestAnimationFrame(cuadroAnim);
  }

  window.Escena = {
    iniciar,
    alTocarRegalo(cb) { cbRegalo = cb; },
    sacudir() { sacudidaT = (performance.now() - t0) / 1000; },
    ponerInicial(l) { inicial = l; if (capaFondo) construir(); },
    ponerFotoCuadro(url) {
      const img = new Image();
      img.onload = () => { fotoCuadro = img; if (capaFondo) construir(); };
      img.src = url;
    },
    enfocar(v) { enfocado = v; document.body.style.cursor = ""; },
  };
})();
