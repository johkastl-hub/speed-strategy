// Klangwerk: alle Toene des Spiels, per WebAudio erzeugt (keine Tondateien).
// Bekommt einen fertigen AudioContext gereicht und fasst selbst weder window noch document an.
//
// Aufbau des Signalwegs:
//   einzelne Klaenge -> klangBus --+
//   Dauertoene       -> klangBus --+--> daempfer (Tiefpass, in der Pause zu) --> gesamt (Lautstaerke) --> begrenzer --> Ausgang
//   Musik            -> musikBus --+
//
// Jeder Klang besteht aus wenigen Oszillatoren und Rauschstoessen mit kurzen Huellkurven (kein Knacken).
// Die Zahl gleichzeitiger Klaenge ist begrenzt: Ist alles belegt, fallen unwichtige Klaenge weg.

const LEISE = 0.0001;

/**
 * @param {AudioContext} ac
 * @param {{ maxStimmen?: number }} [optionen]
 */
export function erzeugeKlangwerk(ac, optionen = {}) {
  const maxStimmen = Math.max(4, optionen.maxStimmen || 26);

  // ---- Signalweg ----
  const begrenzer = ac.createDynamicsCompressor();
  begrenzer.threshold.value = -12; begrenzer.knee.value = 12; begrenzer.ratio.value = 8;
  begrenzer.attack.value = 0.003; begrenzer.release.value = 0.2;
  const gesamt = ac.createGain();
  gesamt.gain.value = 0;
  const daempfer = ac.createBiquadFilter();
  daempfer.type = 'lowpass'; daempfer.frequency.value = 20000; daempfer.Q.value = 0.5;
  const klangBus = ac.createGain();
  const musikBus = ac.createGain();
  musikBus.gain.value = 0;
  klangBus.connect(daempfer); musikBus.connect(daempfer);
  daempfer.connect(gesamt); gesamt.connect(begrenzer); begrenzer.connect(ac.destination);
  // Messpunkt fuer die Pruefung im Browser (ton.pegel()).
  let messer = null, messFeld = null;
  if (ac.createAnalyser) {
    messer = ac.createAnalyser();
    messer.fftSize = 1024;
    messFeld = new Float32Array(messer.fftSize);
    begrenzer.connect(messer);
  }

  // Zwei Sekunden weisses Rauschen, von allen Rauschklaengen geteilt.
  const rauschLaenge = Math.floor(ac.sampleRate * 2);
  const rauschPuffer = ac.createBuffer(1, rauschLaenge, ac.sampleRate);
  {
    const d = rauschPuffer.getChannelData(0);
    for (let i = 0; i < rauschLaenge; i++) d[i] = Math.random() * 2 - 1;
  }

  let tonhoehe = 1;            // Faktor auf alle Tonhoehen (Zeitlupe)
  let lautGesamt = 0, lautMusik = 0, gedaempft = false;

  // ---- Bausteine ----
  /** Oszillator mit Tonhoehenverlauf f0 nach f1 und Huellkurve. */
  function ton(ziel, art, f0, f1, dauer, laut, start = 0, anstieg = 0.004) {
    const t0 = ac.currentTime + start;
    const osz = ac.createOscillator();
    osz.type = art;
    osz.frequency.setValueAtTime(Math.max(20, f0 * tonhoehe), t0);
    if (f1 && f1 !== f0) osz.frequency.exponentialRampToValueAtTime(Math.max(20, f1 * tonhoehe), t0 + dauer);
    const g = ac.createGain();
    g.gain.setValueAtTime(LEISE, t0);
    g.gain.linearRampToValueAtTime(Math.max(LEISE, laut), t0 + anstieg);
    g.gain.exponentialRampToValueAtTime(LEISE, t0 + dauer);
    osz.connect(g); g.connect(ziel);
    osz.start(t0); osz.stop(t0 + dauer + 0.03);
  }

  /** Rauschstoss durch einen Filter, dessen Frequenz von f0 nach f1 laeuft. */
  function rausch(ziel, filter, f0, f1, guete, dauer, laut, start = 0, anstieg = 0.003) {
    const t0 = ac.currentTime + start;
    const q = ac.createBufferSource();
    q.buffer = rauschPuffer; q.loop = true;
    const fi = ac.createBiquadFilter();
    fi.type = filter; fi.Q.value = guete;
    fi.frequency.setValueAtTime(Math.max(30, f0 * tonhoehe), t0);
    if (f1 && f1 !== f0) fi.frequency.exponentialRampToValueAtTime(Math.max(30, f1 * tonhoehe), t0 + dauer);
    const g = ac.createGain();
    g.gain.setValueAtTime(LEISE, t0);
    g.gain.linearRampToValueAtTime(Math.max(LEISE, laut), t0 + anstieg);
    g.gain.exponentialRampToValueAtTime(LEISE, t0 + dauer);
    q.connect(fi); fi.connect(g); g.connect(ziel);
    q.start(t0, Math.random() * 1.5); q.stop(t0 + dauer + 0.03);
  }

  const NOTE = (halbtoene) => 440 * Math.pow(2, halbtoene / 12);   // Halbtoene ueber dem Kammerton a'
  /** Kleine Tonfolge (Halbtoene ueber a'), fuer Fanfaren und Hinweise. */
  function folge(ziel, art, noten, abstand, dauer, laut, start = 0) {
    for (let i = 0; i < noten.length; i++) ton(ziel, art, NOTE(noten[i]), 0, dauer, laut, start + i * abstand, 0.006);
  }

  // ---- Klaenge: name -> { w: Wichtigkeit 0 bis 2, l: Laenge in s, a: Mindestabstand in s, bau(ziel, p) } ----
  // p: { laut, hoehe, stufe, dauer } je nach Klang
  const K = {
    // Schuesse des Spielers, je Waffe verschieden
    schuss_pistole: { w: 2, l: 0.2, a: 0.03, bau(z) { rausch(z, 'bandpass', 1900, 700, 0.8, 0.11, 0.55); ton(z, 'triangle', 240, 70, 0.09, 0.5); ton(z, 'square', 900, 300, 0.03, 0.12); } },
    schuss_sturmgewehr: { w: 2, l: 0.16, a: 0.03, bau(z) { rausch(z, 'highpass', 900, 500, 0.6, 0.08, 0.42); ton(z, 'square', 170, 60, 0.07, 0.3); rausch(z, 'lowpass', 600, 200, 0.5, 0.12, 0.25); } },
    schuss_schrotflinte: { w: 2, l: 0.45, a: 0.05, bau(z) { rausch(z, 'lowpass', 1500, 300, 0.4, 0.26, 0.8); ton(z, 'sine', 130, 38, 0.24, 0.8); rausch(z, 'bandpass', 2600, 900, 0.7, 0.08, 0.35); rausch(z, 'highpass', 3000, 2000, 0.5, 0.05, 0.2, 0.3); } },
    schuss_scharfschuetzengewehr: { w: 2, l: 0.9, a: 0.05, bau(z) { rausch(z, 'highpass', 2200, 1200, 0.6, 0.06, 0.7); ton(z, 'sine', 190, 34, 0.4, 0.9); rausch(z, 'lowpass', 900, 180, 0.4, 0.7, 0.45, 0.02, 0.01); ton(z, 'sawtooth', 1500, 300, 0.12, 0.1); } },
    schuss_leise: { w: 2, l: 0.14, a: 0.03, bau(z) { rausch(z, 'lowpass', 1000, 400, 0.6, 0.1, 0.22); ton(z, 'sine', 300, 120, 0.06, 0.12); } },
    // Schuesse der Gegner (raeumlich)
    gegner_stuermer: { w: 1, l: 0.16, a: 0.03, bau(z) { rausch(z, 'bandpass', 1100, 500, 0.7, 0.09, 0.5); ton(z, 'square', 130, 55, 0.08, 0.32); } },
    gegner_flankierer: { w: 1, l: 0.14, a: 0.03, bau(z) { rausch(z, 'bandpass', 2300, 1100, 0.9, 0.07, 0.45); ton(z, 'triangle', 330, 120, 0.06, 0.3); } },
    gegner_scharfschuetze: { w: 2, l: 0.8, a: 0.05, bau(z) { rausch(z, 'highpass', 1800, 900, 0.6, 0.07, 0.7); ton(z, 'sine', 160, 36, 0.38, 0.8); rausch(z, 'lowpass', 800, 200, 0.4, 0.6, 0.4, 0.02, 0.01); } },
    gegner_endgegner: { w: 2, l: 0.3, a: 0.04, bau(z) { rausch(z, 'lowpass', 900, 260, 0.5, 0.2, 0.7); ton(z, 'sawtooth', 95, 40, 0.18, 0.55); } },

    // Treffer
    treffer: { w: 1, l: 0.12, a: 0.035, bau(z, p) { ton(z, 'sine', 620 * p.hoehe, 190, 0.09, 0.4); rausch(z, 'bandpass', 1400, 600, 1.5, 0.05, 0.14); } },
    treffer_hart: { w: 1, l: 0.14, a: 0.035, bau(z, p) { rausch(z, 'lowpass', 900, 220, 0.6, 0.11, 0.5); ton(z, 'square', 210 * p.hoehe, 70, 0.08, 0.28); } },
    kopftreffer: { w: 2, l: 0.2, a: 0.04, bau(z) { ton(z, 'triangle', 1760, 1320, 0.16, 0.32); ton(z, 'sine', 2640, 0, 0.1, 0.16, 0.02); } },
    schwachstelle: { w: 2, l: 0.3, a: 0.05, bau(z) { ton(z, 'square', 880, 1760, 0.12, 0.2); ton(z, 'triangle', 1320, 2640, 0.2, 0.2, 0.05); } },
    abschuss: { w: 2, l: 0.4, a: 0.05, bau(z) { ton(z, 'triangle', NOTE(3), 0, 0.12, 0.34); ton(z, 'triangle', NOTE(10), 0, 0.22, 0.34, 0.07); rausch(z, 'bandpass', 900, 300, 1, 0.18, 0.25); ton(z, 'sine', 300, 90, 0.2, 0.3); } },
    abschuss_hart: { w: 2, l: 0.45, a: 0.05, bau(z) { rausch(z, 'lowpass', 700, 120, 0.5, 0.3, 0.7); ton(z, 'sawtooth', 150, 45, 0.25, 0.4); ton(z, 'triangle', NOTE(3), 0, 0.1, 0.22, 0.02); ton(z, 'triangle', NOTE(10), 0, 0.2, 0.22, 0.09); } },
    spieler_treffer: { w: 2, l: 0.25, a: 0.06, bau(z, p) { ton(z, 'sine', 170, 60, 0.2, 0.6 * p.laut); rausch(z, 'lowpass', 500, 150, 0.6, 0.14, 0.4 * p.laut); } },
    spieler_treffer_hart: { w: 2, l: 0.32, a: 0.06, bau(z, p) { ton(z, 'sine', 120, 40, 0.28, 0.85 * p.laut); rausch(z, 'lowpass', 800, 100, 0.8, 0.2, 0.65 * p.laut); ton(z, 'sawtooth', 320, 90, 0.1, 0.25 * p.laut); } },
    spieler_tot: { w: 2, l: 1.2, a: 0.5, bau(z) { ton(z, 'sawtooth', 330, 55, 1.0, 0.4, 0, 0.02); ton(z, 'sine', 110, 30, 1.1, 0.6); rausch(z, 'lowpass', 1200, 80, 0.5, 0.9, 0.35); } },
    kiste_treffer: { w: 0, l: 0.1, a: 0.04, bau(z) { rausch(z, 'bandpass', 700, 300, 1.4, 0.07, 0.4); ton(z, 'triangle', 190, 90, 0.05, 0.25); } },
    kiste: { w: 1, l: 0.5, a: 0.08, bau(z) { rausch(z, 'lowpass', 1800, 250, 0.5, 0.32, 0.7); ton(z, 'triangle', 150, 50, 0.2, 0.45); rausch(z, 'bandpass', 2400, 1500, 2, 0.05, 0.3, 0.08); rausch(z, 'bandpass', 1800, 900, 2, 0.06, 0.25, 0.17); } },
    einschlag_nah: { w: 0, l: 0.12, a: 0.05, bau(z) { rausch(z, 'bandpass', 3200, 1400, 2.5, 0.06, 0.3); ton(z, 'triangle', 1500, 500, 0.05, 0.12); } },
    vorbei: { w: 1, l: 0.2, a: 0.08, bau(z) { rausch(z, 'bandpass', 2600, 700, 3, 0.16, 0.3, 0, 0.03); } },

    // Bewegung
    schritt: { w: 0, l: 0.09, a: 0.07, bau(z, p) { rausch(z, 'lowpass', 520 * p.hoehe, 180, 0.8, 0.07, p.laut); ton(z, 'sine', 95 * p.hoehe, 55, 0.05, p.laut * 0.7); } },
    sprung: { w: 1, l: 0.16, a: 0.05, bau(z) { rausch(z, 'bandpass', 420, 1300, 1.2, 0.13, 0.25, 0, 0.02); ton(z, 'sine', 180, 330, 0.1, 0.16); } },
    wandsprung: { w: 1, l: 0.2, a: 0.05, bau(z) { rausch(z, 'bandpass', 700, 2200, 1.2, 0.14, 0.32, 0, 0.015); ton(z, 'triangle', 260, 620, 0.12, 0.22); } },
    luftsprung: { w: 1, l: 0.3, a: 0.05, bau(z) { rausch(z, 'bandpass', 1200, 3400, 0.9, 0.24, 0.4, 0, 0.02); ton(z, 'sawtooth', 160, 480, 0.2, 0.18); } },
    landung: { w: 1, l: 0.22, a: 0.06, bau(z, p) { ton(z, 'sine', 120, 42, 0.16, 0.7 * p.laut); rausch(z, 'lowpass', 700, 160, 0.6, 0.14, 0.5 * p.laut); } },
    rutschen_start: { w: 1, l: 0.25, a: 0.1, bau(z) { rausch(z, 'bandpass', 1600, 600, 0.9, 0.22, 0.35, 0, 0.02); } },
    rutschen_ende: { w: 0, l: 0.12, a: 0.1, bau(z) { rausch(z, 'lowpass', 600, 200, 0.7, 0.1, 0.2); } },
    wandlauf_start: { w: 1, l: 0.14, a: 0.1, bau(z) { rausch(z, 'highpass', 1600, 2600, 0.7, 0.1, 0.22); ton(z, 'triangle', 420, 560, 0.08, 0.14); } },
    wandlauf_ende: { w: 0, l: 0.1, a: 0.1, bau(z) { rausch(z, 'highpass', 2400, 1200, 0.7, 0.08, 0.14); } },
    dash: { w: 2, l: 0.3, a: 0.08, bau(z) { rausch(z, 'bandpass', 320, 2800, 1.1, 0.14, 0.5, 0, 0.02); rausch(z, 'bandpass', 2600, 600, 1.1, 0.16, 0.3, 0.1, 0.02); ton(z, 'sine', 220, 660, 0.16, 0.2); } },
    haken_start: { w: 2, l: 0.3, a: 0.08, bau(z) { ton(z, 'square', 1500, 620, 0.12, 0.22); rausch(z, 'highpass', 3000, 1800, 1, 0.05, 0.3); ton(z, 'triangle', 310, 900, 0.22, 0.2, 0.04); } },
    haken_ende: { w: 1, l: 0.12, a: 0.08, bau(z) { ton(z, 'square', 700, 380, 0.07, 0.16); rausch(z, 'highpass', 2400, 1600, 1, 0.04, 0.2); } },
    haken_fehl: { w: 1, l: 0.16, a: 0.1, bau(z) { ton(z, 'square', 190, 120, 0.12, 0.22); } },
    sprungfeld: { w: 2, l: 0.42, a: 0.1, bau(z) { ton(z, 'sine', 210, 980, 0.3, 0.42, 0, 0.01); ton(z, 'triangle', 420, 1960, 0.34, 0.2, 0.02); rausch(z, 'bandpass', 900, 3600, 1.4, 0.28, 0.25, 0, 0.02); } },
    flug_start: { w: 1, l: 0.3, a: 0.1, bau(z) { rausch(z, 'bandpass', 500, 2400, 0.9, 0.26, 0.4, 0, 0.03); ton(z, 'sawtooth', 90, 240, 0.24, 0.2); } },
    flug_ende: { w: 0, l: 0.22, a: 0.1, bau(z) { rausch(z, 'bandpass', 1600, 400, 0.9, 0.2, 0.25); } },
    flug_leer: { w: 2, l: 0.5, a: 0.2, bau(z) { ton(z, 'sawtooth', 300, 70, 0.42, 0.3); rausch(z, 'bandpass', 1400, 300, 1.2, 0.1, 0.3); rausch(z, 'bandpass', 1000, 300, 1.2, 0.1, 0.25, 0.16); rausch(z, 'bandpass', 700, 250, 1.2, 0.1, 0.2, 0.3); } },
    fluggeraet_neu: { w: 2, l: 0.6, a: 0.2, bau(z) { folge(z, 'triangle', [3, 7, 10, 15], 0.07, 0.22, 0.26); ton(z, 'sine', 330, 1320, 0.35, 0.16); } },
    fluggeraet_wahl: { w: 1, l: 0.14, a: 0.06, bau(z) { folge(z, 'square', [7, 12], 0.05, 0.07, 0.14); } },

    // Waffen
    leer: { w: 1, l: 0.06, a: 0.12, bau(z) { ton(z, 'square', 1300, 900, 0.02, 0.22); rausch(z, 'highpass', 4000, 3000, 1, 0.025, 0.2); } },
    nachladen: { w: 1, l: 0.25, a: 0.1, bau(z, p) { rausch(z, 'bandpass', 1800, 900, 2, 0.05, 0.35); ton(z, 'square', 420, 260, 0.04, 0.16); rausch(z, 'bandpass', 1200, 700, 2, 0.06, 0.32, Math.max(0.12, (p.dauer || 1) * 0.55)); } },
    nachgeladen: { w: 1, l: 0.14, a: 0.1, bau(z) { rausch(z, 'bandpass', 2600, 1400, 2.2, 0.04, 0.4); ton(z, 'square', 620, 880, 0.05, 0.16, 0.05); rausch(z, 'bandpass', 1500, 900, 2, 0.05, 0.3, 0.06); } },
    wechsel: { w: 1, l: 0.16, a: 0.05, bau(z) { rausch(z, 'bandpass', 700, 2200, 1, 0.1, 0.22, 0, 0.02); ton(z, 'square', 520, 0, 0.03, 0.12, 0.09); } },
    zielen_an: { w: 0, l: 0.08, a: 0.05, bau(z) { ton(z, 'sine', 700, 1050, 0.06, 0.12); } },
    zielen_aus: { w: 0, l: 0.08, a: 0.05, bau(z) { ton(z, 'sine', 900, 600, 0.06, 0.09); } },
    aufsatz: { w: 2, l: 0.4, a: 0.1, bau(z) { rausch(z, 'bandpass', 2000, 1200, 2, 0.05, 0.3); folge(z, 'square', [0, 7, 12], 0.06, 0.12, 0.16, 0.05); } },
    messer: { w: 2, l: 0.18, a: 0.08, bau(z) { rausch(z, 'bandpass', 1800, 5200, 1.6, 0.13, 0.4, 0, 0.02); } },
    messer_treffer: { w: 2, l: 0.2, a: 0.08, bau(z) { rausch(z, 'bandpass', 2600, 800, 1.2, 0.1, 0.45); ton(z, 'triangle', 240, 80, 0.12, 0.4); } },

    // Gegner
    gegner_erschienen: { w: 0, l: 0.4, a: 0.1, bau(z) { ton(z, 'sawtooth', 70, 150, 0.32, 0.3, 0, 0.03); rausch(z, 'bandpass', 500, 1500, 1.5, 0.3, 0.2, 0, 0.04); } },
    alarm: { w: 1, l: 0.3, a: 0.15, bau(z) { folge(z, 'square', [5, 10], 0.09, 0.1, 0.2); } },
    zielt: { w: 2, l: 1.5, a: 0.2, bau(z, p) { const d = Math.max(0.3, p.dauer || 1.2); ton(z, 'sine', 640, 1500, d, 0.22, 0, d * 0.7); ton(z, 'triangle', 1280, 3000, d, 0.08, 0, d * 0.8); } },
    boss_offen: { w: 2, l: 0.7, a: 0.3, bau(z) { folge(z, 'sawtooth', [-9, -2, 3], 0.05, 0.5, 0.2); ton(z, 'sine', 880, 1760, 0.4, 0.14, 0.1); } },
    boss_zu: { w: 2, l: 0.4, a: 0.3, bau(z) { ton(z, 'square', 160, 60, 0.3, 0.4); rausch(z, 'lowpass', 900, 200, 0.7, 0.2, 0.4); } },

    // Wellen, Kombo, Stil
    welle_pause: { w: 1, l: 0.8, a: 0.5, bau(z) { folge(z, 'sine', [0, 7], 0.18, 0.5, 0.16); } },
    welle_start: { w: 2, l: 0.8, a: 0.5, bau(z) { folge(z, 'sawtooth', [-12, -5, 0], 0, 0.55, 0.16); folge(z, 'square', [0, 3, 7], 0.08, 0.2, 0.12, 0.05); } },
    welle_boss: { w: 2, l: 1.4, a: 0.5, bau(z) { folge(z, 'sawtooth', [-24, -17, -11], 0, 1.2, 0.24); ton(z, 'sine', 55, 40, 1.2, 0.5, 0, 0.05); rausch(z, 'lowpass', 300, 1200, 0.8, 1.0, 0.25, 0, 0.3); } },
    welle_geschafft: { w: 2, l: 0.8, a: 0.5, bau(z) { folge(z, 'triangle', [0, 4, 7, 12], 0.09, 0.3, 0.24); } },
    kombo_stufe: { w: 1, l: 0.3, a: 0.1, bau(z, p) { const n = Math.min(14, p.stufe || 0); folge(z, 'triangle', [n, n + 7], 0.05, 0.14, 0.18); } },
    kombo_verloren: { w: 1, l: 0.4, a: 0.3, bau(z) { folge(z, 'triangle', [3, -2, -9], 0.09, 0.18, 0.18); } },
    stil: { w: 0, l: 0.1, a: 0.05, bau(z, p) { ton(z, 'sine', NOTE(Math.min(19, (p.stufe || 0) * 2 + 3)), 0, 0.08, 0.13); } },
    zeitlupe_start: { w: 2, l: 0.9, a: 0.3, bau(z) { ton(z, 'sine', 520, 70, 0.8, 0.4, 0, 0.02); rausch(z, 'lowpass', 4000, 200, 0.7, 0.8, 0.25, 0, 0.02); } },
    zeitlupe_ende: { w: 2, l: 0.5, a: 0.3, bau(z) { ton(z, 'sine', 90, 620, 0.4, 0.3, 0, 0.03); rausch(z, 'lowpass', 300, 5000, 0.7, 0.4, 0.2, 0, 0.05); } },
    level: { w: 2, l: 1.1, a: 0.5, bau(z) { folge(z, 'square', [0, 4, 7, 12, 16], 0.09, 0.26, 0.2); folge(z, 'triangle', [12, 16, 19, 24], 0.09, 0.4, 0.14, 0.09); } },
    training_start: { w: 2, l: 0.4, a: 0.3, bau(z) { ton(z, 'square', NOTE(12), 0, 0.3, 0.2); } },
    tor: { w: 2, l: 0.3, a: 0.1, bau(z, p) { const n = Math.min(12, p.stufe || 0); folge(z, 'triangle', [n + 3, n + 10], 0.07, 0.16, 0.24); } },
    ziel: { w: 2, l: 1.0, a: 0.5, bau(z) { folge(z, 'triangle', [0, 4, 7, 12], 0.1, 0.3, 0.26); folge(z, 'sine', [12, 19], 0.1, 0.5, 0.16, 0.4); } },
    bestzeit: { w: 2, l: 1.4, a: 0.5, bau(z) { folge(z, 'square', [0, 4, 7, 12, 16, 19, 24], 0.08, 0.3, 0.18, 0.5); } },

    // Fundstuecke und Lockvogel
    truhe: { w: 2, l: 0.9, a: 0.3, bau(z) { folge(z, 'sine', [7, 12, 16, 19, 24], 0.07, 0.4, 0.2); folge(z, 'triangle', [19, 24, 28], 0.1, 0.3, 0.1, 0.12); rausch(z, 'highpass', 5000, 8000, 0.8, 0.5, 0.08, 0, 0.1); } },
    fund_munition: { w: 1, l: 0.2, a: 0.1, bau(z) { rausch(z, 'bandpass', 2200, 1400, 2, 0.04, 0.35); rausch(z, 'bandpass', 1600, 1000, 2, 0.05, 0.3, 0.07); ton(z, 'square', 660, 0, 0.05, 0.1, 0.07); } },
    fund_klein: { w: 1, l: 0.14, a: 0.1, bau(z) { folge(z, 'sine', [7, 14], 0.05, 0.08, 0.16); } },
    fund_fluggeraet: { w: 2, l: 0.6, a: 0.2, bau(z) { ton(z, 'sawtooth', 110, 660, 0.4, 0.2, 0, 0.03); folge(z, 'triangle', [7, 12, 19], 0.08, 0.2, 0.2, 0.15); } },
    fund_aufsatz: { w: 2, l: 0.4, a: 0.2, bau(z) { folge(z, 'square', [5, 12, 17], 0.06, 0.12, 0.16); } },
    fund_lockvogel: { w: 2, l: 0.4, a: 0.2, bau(z) { ton(z, 'sine', 900, 1500, 0.1, 0.18); ton(z, 'sine', 1500, 800, 0.12, 0.18, 0.1); ton(z, 'sine', 800, 1700, 0.12, 0.18, 0.2); } },
    heilung: { w: 1, l: 0.6, a: 0.2, bau(z) { folge(z, 'sine', [0, 4, 7], 0.09, 0.4, 0.2); } },
    lockvogel_start: { w: 1, l: 0.5, a: 0.2, bau(z) { ton(z, 'sine', 500, 1400, 0.16, 0.26); ton(z, 'triangle', 1400, 700, 0.18, 0.2, 0.14); ton(z, 'sine', 700, 1900, 0.16, 0.2, 0.28); } },
    lockvogel_ende: { w: 1, l: 0.5, a: 0.2, bau(z) { ton(z, 'sawtooth', 1300, 140, 0.4, 0.2); rausch(z, 'bandpass', 3000, 500, 2, 0.35, 0.2); } },

    // Menue und Runde
    menue_klick: { w: 2, l: 0.08, a: 0.03, bau(z) { ton(z, 'triangle', 880, 660, 0.06, 0.2); } },
    menue_wechsel: { w: 2, l: 0.1, a: 0.03, bau(z) { ton(z, 'triangle', 660, 990, 0.07, 0.16); } },
    menue_zurueck: { w: 2, l: 0.1, a: 0.03, bau(z) { ton(z, 'triangle', 660, 440, 0.08, 0.18); } },
    menue_start: { w: 2, l: 0.5, a: 0.2, bau(z) { folge(z, 'square', [0, 7, 12], 0.06, 0.16, 0.18); rausch(z, 'bandpass', 600, 3000, 1.2, 0.3, 0.2, 0, 0.05); } },
    runde_start: { w: 2, l: 0.6, a: 0.5, bau(z) { ton(z, 'sawtooth', 110, 220, 0.4, 0.22, 0, 0.02); rausch(z, 'bandpass', 400, 2600, 1, 0.4, 0.22, 0, 0.1); } },
    runde_ende: { w: 2, l: 1.0, a: 0.5, bau(z) { folge(z, 'triangle', [7, 3, 0], 0.16, 0.45, 0.22); } },
    runde_ende_tod: { w: 2, l: 1.4, a: 0.5, bau(z) { folge(z, 'sawtooth', [-5, -9, -12, -17], 0.2, 0.6, 0.16); } },
  };

  // ---- Stimmenverwaltung ----
  const reserve = 6;                                        // Plaetze, die nur wichtige Klaenge bekommen
  const enden = new Float64Array(maxStimmen + reserve);     // Endzeit je Platz
  const zuletzt = Object.create(null);                      // name -> letzte Startzeit
  const gespielt = Object.create(null);                     // name -> wie oft wirklich gespielt
  let verworfen = 0;
  const pArbeit = { laut: 1, hoehe: 1, stufe: 0, dauer: 0 };

  /** Zahl der gerade belegten Plaetze. */
  function belegt() {
    const jetzt = ac.currentTime;
    let n = 0;
    for (let i = 0; i < enden.length; i++) if (enden[i] > jetzt) n++;
    return n;
  }

  /**
   * Spielt einen Klang.
   * @param {string} name  Schluessel aus der Klangtabelle
   * @param {{ laut?: number, seite?: number, hoehe?: number, stufe?: number, dauer?: number }} [o]
   *   laut: Faktor auf die Lautstaerke (0 bis rund 1,5), seite: -1 links bis 1 rechts
   * @returns {boolean} ob er gespielt wurde
   */
  function spiele(name, o) {
    const k = K[name];
    if (!k) throw new Error('Unbekannter Klang "' + name + '"');
    const jetzt = ac.currentTime;
    if (zuletzt[name] !== undefined && jetzt - zuletzt[name] < k.a) { verworfen++; return false; }
    const laut = o && o.laut !== undefined ? o.laut : 1;
    if (!(laut > 0.004)) return false;
    // Freien Platz suchen: Unwichtiges nur in den ersten maxStimmen Plaetzen, Wichtiges auch in der Reserve.
    const grenze = k.w >= 2 ? enden.length : (k.w === 1 ? maxStimmen : Math.floor(maxStimmen * 0.7));
    let platz = -1;
    for (let i = 0; i < grenze; i++) if (enden[i] <= jetzt) { platz = i; break; }
    if (platz < 0) { verworfen++; return false; }
    enden[platz] = jetzt + k.l;
    zuletzt[name] = jetzt;
    gespielt[name] = (gespielt[name] || 0) + 1;

    pArbeit.laut = 1; pArbeit.hoehe = (o && o.hoehe) || 1; pArbeit.stufe = (o && o.stufe) || 0; pArbeit.dauer = (o && o.dauer) || 0;
    // Eigener kleiner Zweig je Klang: Lautstaerke und Seite.
    const seite = o && o.seite ? o.seite : 0;
    const g = ac.createGain();
    g.gain.value = laut;
    if (seite !== 0 && ac.createStereoPanner) {
      const pan = ac.createStereoPanner();
      pan.pan.value = seite < -1 ? -1 : (seite > 1 ? 1 : seite);
      g.connect(pan); pan.connect(klangBus);
    } else {
      g.connect(klangBus);
    }
    k.bau(g, pArbeit);
    return true;
  }

  // ---- Dauertoene: laufen immer, stumm bis setze() sie aufdreht ----
  function rauschQuelle() {
    const q = ac.createBufferSource();
    q.buffer = rauschPuffer; q.loop = true;
    q.start(ac.currentTime, Math.random() * 1.5);
    return q;
  }
  function osz(art, f) {
    const o = ac.createOscillator();
    o.type = art; o.frequency.value = f;
    o.start(ac.currentTime);
    return o;
  }
  function filterKnoten(art, f, guete) {
    const fi = ac.createBiquadFilter();
    fi.type = art; fi.frequency.value = f; fi.Q.value = guete;
    return fi;
  }
  function pegel(wert) {
    const g = ac.createGain();
    g.gain.value = wert;
    return g;
  }

  /** Baut einen Dauerton: quellen -> ausgang (Lautstaerke 0) -> Seite -> klangBus. */
  function dauerton(baue) {
    const ausgang = pegel(0);
    let pan = null;
    if (ac.createStereoPanner) { pan = ac.createStereoPanner(); ausgang.connect(pan); pan.connect(klangBus); }
    else ausgang.connect(klangBus);
    const teile = baue(ausgang) || {};
    const d = {
      laut: 0, seite: 0, hoehe: 1,
      /** Lautstaerke 0 bis 1, Seite -1 bis 1, hoehe als Faktor auf die Filter- oder Tonfrequenz. */
      setze(laut, seite = 0, hoehe = 1) {
        const jetzt = ac.currentTime;
        if (Math.abs(laut - d.laut) > 0.004) { d.laut = laut; ausgang.gain.setTargetAtTime(Math.max(0, laut), jetzt, 0.045); }
        if (pan && Math.abs(seite - d.seite) > 0.02) { d.seite = seite; pan.pan.setTargetAtTime(seite, jetzt, 0.06); }
        if (teile.stimme && Math.abs(hoehe - d.hoehe) > 0.01) { d.hoehe = hoehe; teile.stimme(hoehe, jetzt); }
      },
    };
    return d;
  }

  const dauer = {
    // Fahrtwind: je schneller, desto lauter und heller.
    wind: dauerton((aus) => {
      const fi = filterKnoten('bandpass', 500, 0.7);
      rauschQuelle().connect(fi); fi.connect(aus);
      return { stimme(h, t) { fi.frequency.setTargetAtTime(500 * h, t, 0.1); } };
    }),
    rutschen: dauerton((aus) => {
      const fi = filterKnoten('bandpass', 950, 1.1), tief = filterKnoten('lowpass', 260, 0.7), tg = pegel(0.7);
      const q = rauschQuelle();
      q.connect(fi); fi.connect(aus); q.connect(tief); tief.connect(tg); tg.connect(aus);
      return { stimme(h, t) { fi.frequency.setTargetAtTime(950 * h, t, 0.08); } };
    }),
    wandlauf: dauerton((aus) => {
      const fi = filterKnoten('highpass', 1900, 0.8);
      rauschQuelle().connect(fi); fi.connect(aus);
    }),
    jetpack: dauerton((aus) => {
      const fi = filterKnoten('lowpass', 780, 0.9), tf = filterKnoten('lowpass', 300, 0.7), tg = pegel(0.5);
      rauschQuelle().connect(fi); fi.connect(aus);
      osz('sawtooth', 62).connect(tf); tf.connect(tg); tg.connect(aus);
    }),
    hoverboard: dauerton((aus) => {
      const fi = filterKnoten('lowpass', 540, 2), schweb = pegel(0.6), tiefe = pegel(0.35);
      osz('sawtooth', 98).connect(fi); osz('sawtooth', 99.6).connect(fi); osz('triangle', 196.8).connect(fi);
      fi.connect(schweb); schweb.connect(aus);
      osz('sine', 6.5).connect(tiefe); tiefe.connect(schweb.gain);
    }),
    raketenschuhe: dauerton((aus) => {
      const fi = filterKnoten('bandpass', 2300, 0.8), tf = filterKnoten('lowpass', 520, 0.8), tg = pegel(0.3);
      rauschQuelle().connect(fi); fi.connect(aus);
      osz('square', 140).connect(tf); tf.connect(tg); tg.connect(aus);
    }),
    haken: dauerton((aus) => {
      const fi = filterKnoten('lowpass', 1400, 1.5), g = pegel(0.5), hub = pegel(14);
      const o = osz('sawtooth', 330);
      osz('sine', 11).connect(hub); hub.connect(o.frequency);
      o.connect(fi); fi.connect(g); g.connect(aus);
    }),
    // Summen der unsichtbaren Truhe: tiefer Ton mit langsamer Schwebung.
    truhe: dauerton((aus) => {
      const kern = pegel(0.7), schweb = pegel(0.25);
      const a = osz('sine', 96), b = osz('sine', 96 * 2.012), c = osz('triangle', 96 * 3.02);
      const cg = pegel(0.12), bg = pegel(0.35);
      a.connect(kern); b.connect(bg); bg.connect(kern); c.connect(cg); cg.connect(kern);
      kern.connect(aus);
      osz('sine', 4.2).connect(schweb); schweb.connect(kern.gain);
      return { stimme(h, t) { a.frequency.setTargetAtTime(96 * h, t, 0.1); b.frequency.setTargetAtTime(96 * 2.012 * h, t, 0.1); c.frequency.setTargetAtTime(96 * 3.02 * h, t, 0.1); } };
    }),
  };

  return {
    kontext: ac,
    klangBus, musikBus, rauschPuffer,
    dauer,
    namen: Object.keys(K),
    gespielt,
    maxStimmen,
    belegt,
    spiele,
    /** Gibt es diesen Klang? */
    kennt(name) { return !!K[name]; },
    get verworfen() { return verworfen; },
    get lautGesamt() { return lautGesamt; },
    get lautMusik() { return lautMusik; },
    get gedaempft() { return gedaempft; },
    get tonhoehe() { return tonhoehe; },

    /** Gesamtlautstaerke und Musikanteil (beide 0 bis 1). */
    setzeLautstaerke(gesamtWert, musikWert) {
      lautGesamt = Math.max(0, Math.min(1, gesamtWert));
      lautMusik = Math.max(0, Math.min(1, musikWert));
      const jetzt = ac.currentTime;
      gesamt.gain.setTargetAtTime(lautGesamt * (gedaempft ? 0.5 : 1), jetzt, 0.03);
      musikBus.gain.setTargetAtTime(lautMusik, jetzt, 0.05);
    },

    /** Pause: alles dumpf und leiser. */
    setzeGedaempft(an) {
      gedaempft = !!an;
      const jetzt = ac.currentTime;
      daempfer.frequency.setTargetAtTime(gedaempft ? 650 : 20000, jetzt, 0.08);
      gesamt.gain.setTargetAtTime(lautGesamt * (gedaempft ? 0.5 : 1), jetzt, 0.05);
    },

    /** Faktor auf alle Tonhoehen neuer Klaenge (Zeitlupe: unter 1). */
    setzeTonhoehe(faktor) { tonhoehe = Math.max(0.4, Math.min(1.5, faktor)); },

    /** Alle Dauertoene sofort leise (Rundenende, Menue). */
    stilleDauertoene() { for (const n of Object.keys(dauer)) dauer[n].setze(0, 0, 1); },

    /** Spitzenwert am Ausgang, 0 bis 1 (nur zur Pruefung im Browser). */
    pegel() {
      if (!messer || !messer.getFloatTimeDomainData) return 0;
      messer.getFloatTimeDomainData(messFeld);
      let max = 0;
      for (let i = 0; i < messFeld.length; i++) { const v = Math.abs(messFeld[i]); if (v > max) max = v; }
      return max;
    },
  };
}
