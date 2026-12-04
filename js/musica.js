/* Música navideña generada en el navegador (sin archivos):
 * caja musical que alterna "Noche de paz" y "Jingle Bells" (ambas de dominio público),
 * con reverberación suave y el crepitar de la chimenea de fondo.
 * Si la tarjeta trae su propio mp3 ("musica" en el .json) se usa ese en lugar de la caja musical.
 */
(() => {
  "use strict";
  let ac = null, maestro, entradaMusica, reverb, timer = null, silencio = false, audioPropio = null;
  let cola = [], pos = 0, inicioCiclo = 0, duracionCiclo = 0, proximoChasquido = 0;

  const SEMI = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
  function hz(n) {
    const m = /^([A-G])(#|b)?(\d)$/.exec(n);
    let semi = SEMI[m[1]] + (m[2] === "#" ? 1 : m[2] === "b" ? -1 : 0) + (parseInt(m[3], 10) + 1) * 12;
    return 440 * Math.pow(2, (semi - 69) / 12);
  }

  /* --- Partituras: [nota, duración en unidades] --- */
  // Noche de paz (Franz Gruber, 1818) en 6/8; unidad = corchea
  const nochePaz = {
    unidad: 0.36,
    melodia: [
      ["G5", 3], ["A5", 1], ["G5", 2], ["E5", 6], ["G5", 3], ["A5", 1], ["G5", 2], ["E5", 6],
      ["D6", 4], ["D6", 2], ["B5", 6], ["C6", 4], ["C6", 2], ["G5", 6],
      ["A5", 4], ["A5", 2], ["C6", 3], ["B5", 1], ["A5", 2], ["G5", 3], ["A5", 1], ["G5", 2], ["E5", 6],
      ["A5", 4], ["A5", 2], ["C6", 3], ["B5", 1], ["A5", 2], ["G5", 3], ["A5", 1], ["G5", 2], ["E5", 6],
      ["D6", 4], ["D6", 2], ["F6", 3], ["D6", 1], ["B5", 2], ["C6", 6], ["E6", 6],
      ["C6", 3], ["G5", 1], ["E5", 2], ["G5", 3], ["F5", 1], ["D5", 2], ["C5", 12],
    ],
    compas: 6,
    acordes: ["C", "C", "C", "C", "G", "G", "C", "C", "F", "F", "C", "C", "F", "F", "C", "C", "G", "G", "C", "C", "C", "G", "C", "C"],
  };
  // Jingle Bells (James Lord Pierpont, 1857), coro en 4/4; unidad = negra
  const cascabeles = {
    unidad: 0.27,
    melodia: [
      ["E5", 1], ["E5", 1], ["E5", 2], ["E5", 1], ["E5", 1], ["E5", 2], ["E5", 1], ["G5", 1], ["C5", 1.5], ["D5", 0.5], ["E5", 4],
      ["F5", 1], ["F5", 1], ["F5", 1.5], ["F5", 0.5], ["F5", 1], ["E5", 1], ["E5", 1], ["E5", 0.5], ["E5", 0.5],
      ["E5", 1], ["D5", 1], ["D5", 1], ["E5", 1], ["D5", 2], ["G5", 2],
      ["E5", 1], ["E5", 1], ["E5", 2], ["E5", 1], ["E5", 1], ["E5", 2], ["E5", 1], ["G5", 1], ["C5", 1.5], ["D5", 0.5], ["E5", 4],
      ["F5", 1], ["F5", 1], ["F5", 1.5], ["F5", 0.5], ["F5", 1], ["E5", 1], ["E5", 1], ["E5", 0.5], ["E5", 0.5],
      ["G5", 1], ["G5", 1], ["F5", 1], ["D5", 1], ["C5", 4],
    ],
    compas: 4,
    acordes: ["C", "C", "C", "C", "F", "C", "D", "G", "C", "C", "C", "C", "F", "C", "G", "C"],
  };
  const ACORDE = { C: ["C4", "G4", "E4"], G: ["G3", "F4", "B3"], F: ["F3", "C4", "A3"], D: ["D4", "F#4", "A3"] };

  function armarCola() {
    const eventos = [];
    let t = 0.4;
    [nochePaz, cascabeles].forEach((cancion) => {
      let u = t;
      cancion.melodia.forEach(([n, d]) => { eventos.push({ t: u, f: hz(n), v: 0.2, d: d * cancion.unidad }); u += d * cancion.unidad; });
      cancion.acordes.forEach((a, i) => {
        const ini = t + i * cancion.compas * cancion.unidad, mitad = (cancion.compas / 2) * cancion.unidad;
        const [raiz, quinta, tercera] = ACORDE[a];
        eventos.push({ t: ini, f: hz(raiz), v: 0.11, d: mitad * 2 });
        eventos.push({ t: ini + mitad * 0.66, f: hz(tercera), v: 0.05, d: mitad });
        eventos.push({ t: ini + mitad, f: hz(quinta), v: 0.07, d: mitad });
      });
      t = u + 2.6;
    });
    eventos.sort((a, b) => a.t - b.t);
    cola = eventos; duracionCiclo = t;
  }

  function impulso(seg = 2.4) {
    const largo = Math.round(ac.sampleRate * seg), buf = ac.createBuffer(2, largo, ac.sampleRate);
    for (let c = 0; c < 2; c++) {
      const d = buf.getChannelData(c);
      for (let i = 0; i < largo; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / largo, 2.6);
    }
    return buf;
  }

  // Nota de caja musical: parciales inarmónicos con caída exponencial
  function campana(t, f, v) {
    const parciales = [[1, 1, 2.2], [2.0, 0.32, 1.1], [3.01, 0.13, 0.6], [5.43, 0.06, 0.3], [8.1, 0.025, 0.15]];
    parciales.forEach(([r, a, caida]) => {
      if (f * r > 12000) return;
      const o = ac.createOscillator(), g = ac.createGain();
      o.type = "sine"; o.frequency.value = f * r;
      g.gain.setValueAtTime(0, t);
      g.gain.linearRampToValueAtTime(v * a, t + 0.004);
      g.gain.exponentialRampToValueAtTime(0.0001, t + caida);
      o.connect(g); g.connect(entradaMusica);
      o.start(t); o.stop(t + caida + 0.05);
    });
  }

  // Chasquido de leña
  let bufRuido = null;
  function chasquido(t, fuerza) {
    if (!bufRuido) {
      bufRuido = ac.createBuffer(1, ac.sampleRate * 0.25, ac.sampleRate);
      const d = bufRuido.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    }
    const src = ac.createBufferSource(), bp = ac.createBiquadFilter(), g = ac.createGain();
    src.buffer = bufRuido; bp.type = "bandpass"; bp.frequency.value = 900 + Math.random() * 4200; bp.Q.value = 0.8 + Math.random() * 2;
    const dur = 0.008 + Math.random() * 0.05;
    g.gain.setValueAtTime(fuerza, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(bp); bp.connect(g); g.connect(maestro);
    src.start(t, Math.random() * 0.15); src.stop(t + dur + 0.02);
  }
  function rumorFuego() {
    const largo = ac.sampleRate * 4, buf = ac.createBuffer(1, largo, ac.sampleRate), d = buf.getChannelData(0);
    let ult = 0; for (let i = 0; i < largo; i++) { ult = (ult + 0.02 * (Math.random() * 2 - 1)) / 1.02; d[i] = ult * 3.5; }
    const src = ac.createBufferSource(), lp = ac.createBiquadFilter(), g = ac.createGain();
    src.buffer = buf; src.loop = true; lp.type = "lowpass"; lp.frequency.value = 500; g.gain.value = 0.16;
    src.connect(lp); lp.connect(g); g.connect(maestro); src.start();
  }

  function programar() {
    const ahora = ac.currentTime, hasta = ahora + 0.35;
    if (!audioPropio) {
      while (true) {
        if (pos >= cola.length) { pos = 0; inicioCiclo += duracionCiclo; }
        const e = cola[pos], te = inicioCiclo + e.t;
        if (te > hasta) break;
        if (te >= ahora - 0.05) campana(Math.max(te, ahora), e.f, e.v);
        pos++;
      }
    }
    while (proximoChasquido < hasta) {
      if (proximoChasquido >= ahora) chasquido(proximoChasquido, 0.04 + Math.pow(Math.random(), 3) * 0.3);
      proximoChasquido += Math.random() < 0.25 ? 0.03 + Math.random() * 0.06 : 0.12 + Math.random() * 0.7;
    }
  }

  function iniciar(urlPropia) {
    if (ac) { ac.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    ac = new AC();
    maestro = ac.createGain(); maestro.gain.value = 0; maestro.connect(ac.destination);
    maestro.gain.linearRampToValueAtTime(0.85, ac.currentTime + 2.5);
    entradaMusica = ac.createGain(); entradaMusica.gain.value = 0.9;
    reverb = ac.createConvolver(); reverb.buffer = impulso();
    const humedo = ac.createGain(); humedo.gain.value = 0.35;
    entradaMusica.connect(maestro); entradaMusica.connect(reverb); reverb.connect(humedo); humedo.connect(maestro);
    rumorFuego();

    if (urlPropia) {
      audioPropio = new Audio(urlPropia); audioPropio.loop = true; audioPropio.volume = 0.55;
      audioPropio.play().catch(() => {});
    } else {
      armarCola();
    }
    inicioCiclo = ac.currentTime; proximoChasquido = ac.currentTime + 0.3;
    timer = setInterval(programar, 90);
    programar();
    document.addEventListener("visibilitychange", () => {
      if (document.hidden) { ac.suspend(); audioPropio && audioPropio.pause(); }
      else if (!silencio) { ac.resume(); audioPropio && audioPropio.play().catch(() => {}); }
    });
  }

  function alternar() {
    if (!ac) return false;
    silencio = !silencio;
    if (silencio) { ac.suspend(); audioPropio && audioPropio.pause(); }
    else { ac.resume(); audioPropio && audioPropio.play().catch(() => {}); }
    return !silencio;
  }

  window.Musica = { iniciar, alternar, activa: () => !!ac && !silencio };
})();
