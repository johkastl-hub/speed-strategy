// Einstieg im Browser: Ladebildschirm, Lager, Renderer, Fenstergroesse, Bildschleife, Fehlerkasten, Autopilot,
// Fotohilfe und window.__spiel.
// Die eigentliche Verdrahtung der Module steht in src/kern/aufbau.js (ohne DOM, auch fuer Node).
// Die Module werden einzeln nachgeladen (src/lader.js). Faellt eines beim Laden aus, springt sein Stummel ein
// und der Fehlerkasten meldet es.
//
// Ablauf: Module laden, Renderer anlegen, Startpaket des Lagers laden (Ladebildschirm mit Balken), Spiel aufbauen,
// Ladebildschirm weg, Menue. Mit ?autopilot=1 oder ?foto=<nr> startet danach von selbst eine Runde.
//
// Adresszusaetze:
//   ?autopilot=1          Skript steuert den Spieler, keine Zeigersperre, Runde startet von selbst
//   &modus=training       Modus fuer den Autopiloten und die Fotohilfe (Standard: ueberleben)
//   &saat=123             Saat des Zufallsgenerators (Standard: Uhrzeit, im Autopilot die feste Saat aus KONFIG)
//   &nur=bewegung,welt    nur diese Module echt laden, alle anderen als Stummel (zum Pruefen eines einzelnen Moduls)
//   &stummel=1            alle Module als Stummel
//   &grafik=niedrig       Qualitaetsstufe: niedrig, mittel oder hoch (KONFIG.render.stufen), gilt fuer diesen Aufruf
//   &lager=aus            nichts laden: Das Spiel zeigt ueberall die Quaderfassungen (Pruefung des Rueckfalls)
//   ?foto=3               Fotohilfe: startet eine Runde ohne Autopilot, stellt Blickpunkt 3 ein und friert ein
//   &hud=0  &waffe=0  &gegner=6  &rolle=gemischt     Zusaetze zur Fotohilfe (siehe src/fotohilfe.js)
//   &bewegt=1             Fotohilfe: Die Simulation steht, aber Bewegungen der Darstellung laufen weiter (Figuren, Effekte)

import * as THREE from 'three';
import { baueSpiel } from './kern/aufbau.js';
import { ladeModule } from './lader.js';
import { E, KONFIG, standardAutopilot } from './kern/index.js';
import { lager } from './lager/index.js';
import { erzeugeFotohilfe } from './fotohilfe.js';

const param = new URLSearchParams(window.location.search);
const mitAutopilot = param.get('autopilot') === '1';
const mitFoto = param.has('foto');
const melde = (text) => { if (window.__meldeFehler) window.__meldeFehler(text); };

// ---- Ladebildschirm (Element aus index.html) ----
const ladeschirm = document.getElementById('ladeschirm');
const ladeBalken = document.getElementById('ladebalken-fuellung');
const ladeText = document.getElementById('ladetext');
function zeigeLaden(anteil, text) {
  if (ladeBalken) ladeBalken.style.width = Math.round(Math.max(0, Math.min(1, anteil)) * 100) + '%';
  if (ladeText && text) ladeText.textContent = text;
}
function blendeLadenAus() {
  if (!ladeschirm) return;
  ladeschirm.classList.add('fertig');
  window.setTimeout(() => { ladeschirm.style.display = 'none'; }, 450);
}

function auswertung(liste) {
  if (!liste.length) return { mittel: 0, p95: 0, bilder: 0 };
  const s = liste.slice().sort((a, b) => a - b);
  let summe = 0;
  for (let i = 0; i < s.length; i++) summe += s[i];
  return { mittel: +(summe / s.length).toFixed(2), p95: +s[Math.min(s.length - 1, Math.floor(s.length * 0.95))].toFixed(2), bilder: s.length };
}
function merke(liste, wert, grenze = 120) { liste.push(wert); if (liste.length > grenze) liste.shift(); }

async function starteAlles() {
  zeigeLaden(0.03, 'Module laden');
  const nur = param.get('stummel') === '1' ? [] : (param.get('nur') ? param.get('nur').split(',').map((t) => t.trim()).filter(Boolean) : null);
  const geladen = await ladeModule({ nur, ersatz: true });
  for (const a of geladen.ausfaelle) {
    melde('Modul "' + a.name + '" laesst sich nicht laden, sein Stummel springt ein: ' + ((a.fehler && a.fehler.stack) ? a.fehler.stack : a.fehler));
  }

  const dom = {
    behaelter: document.getElementById('spiel'),
    leinwand: document.getElementById('leinwand'),
    effektEbene: document.getElementById('effekt-ebene'),
    oberflaeche: document.getElementById('oberflaeche'),
  };

  // ---- Renderer (Tonwertkurve, Farbraum, Schatten und Groesse stellt ctx.zeichner ein) ----
  const renderer = new THREE.WebGLRenderer({ canvas: dom.leinwand, antialias: true, powerPreference: 'high-performance' });
  renderer.autoClear = false;                       // zwei Durchgaenge: Welt, dann Waffenmodell
  renderer.info.autoReset = false;                  // Zaehler gelten fuer beide Durchgaenge eines Bildes
  const gl = renderer.getContext();

  // ---- Lager: Startpaket vor dem Menue laden. Fehlt etwas, laeuft das Spiel mit Quaderfassungen weiter. ----
  lager.setzeRenderer(renderer);
  let ladeErgebnis = { geladen: [], fehlend: [] };
  const ladeBeginn = performance.now();
  if (param.get('lager') !== 'aus') {
    zeigeLaden(0.08, 'Modelle und Texturen laden');
    try {
      ladeErgebnis = await lager.lade('start', {
        beiFortschritt: (anteil, kennung, fertig, gesamt) => zeigeLaden(0.08 + 0.84 * anteil, 'Modelle und Texturen laden (' + fertig + ' von ' + gesamt + ')'),
      });
    } catch (f) {
      melde('Lager: Laden gescheitert, das Spiel nimmt die Quaderfassungen: ' + ((f && f.stack) ? f.stack : f));
    }
  }
  const ladeDauer = Math.round(performance.now() - ladeBeginn);
  zeigeLaden(0.95, 'Spiel aufbauen');

  const saat = param.has('saat') ? Number(param.get('saat')) : (mitAutopilot ? KONFIG.kern.saat : (Date.now() >>> 0));

  const ctx = baueSpiel(geladen.module, {
    kopflos: false, dom, renderer, fenster: window, saat,
    nachBild: zeichne,
    beiFehler: (eintrag) => melde((eintrag.quelle ? eintrag.quelle + ': ' : '') + (eintrag.stapel || eintrag.text)),
  });
  const zeichner = ctx.zeichner;
  lager.beiMeldung((text) => ctx.melde(String(text).replace(/^Lager: /, ''), 'lager'));

  // Qualitaetsstufe aus der Adresse: setzt das Einstellungsfeld fuer diesen Aufruf (gespeichert wird es erst,
  // wenn die Oberflaeche die Einstellungen schreibt).
  if (param.has('grafik')) {
    const wunsch = param.get('grafik');
    if (KONFIG.render.stufen[wunsch]) {
      ctx.zustand.einstellungen.grafik = wunsch;
      ctx.ereignisse.sende(E.EINSTELLUNGEN_GEAENDERT, { einstellungen: ctx.zustand.einstellungen });
    } else {
      melde('Adresse: unbekannte Qualitaetsstufe "' + wunsch + '". Erlaubt: ' + Object.keys(KONFIG.render.stufen).join(', '));
    }
  }

  // Zweite Kamera fuer das Waffenmodell der Ich-Sicht (Ebene 1, festes Sichtfeld, eigener Tiefenpuffer).
  const sichtKamera = new THREE.PerspectiveCamera(KONFIG.render.sichtmodellSichtfeldGrad, 16 / 9, 0.01, 20);
  sichtKamera.layers.set(KONFIG.render.sichtEbene);
  sichtKamera.matrixAutoUpdate = false;
  sichtKamera.matrixWorldAutoUpdate = false;
  ctx.sichtKamera = sichtKamera;

  function passeGroesseAn() {
    const b = dom.behaelter.clientWidth || window.innerWidth || 1280;
    const h = dom.behaelter.clientHeight || window.innerHeight || 720;
    // Interne Aufloesung nach dem Pixelbudget der Qualitaetsstufe, die Leinwand fuellt per CSS das Fenster.
    zeichner.passeGroesseAn(b, h, window.devicePixelRatio || 1);
    ctx.kamera.aspect = b / h; ctx.kamera.updateProjectionMatrix();
    sichtKamera.aspect = b / h; sichtKamera.updateProjectionMatrix();
  }
  window.addEventListener('resize', passeGroesseAn);
  passeGroesseAn();

  // Lichter der Welt beleuchten auch das Waffenmodell (Ebene 1). Danach die Shader der Lagermodelle fuer
  // genau dieses Licht vorwaermen, damit der erste Gegner nicht ruckelt.
  ctx.ereignisse.an(E.WELT_GELADEN, () => {
    ctx.szene.traverse((o) => { if (o.isLight) o.layers.enable(KONFIG.render.sichtEbene); });
    lager.waermeVor(ctx.kamera, ctx.szene);
  });

  // ---- Zeitmessung ueber die Grafikkarte (wenn der Browser sie anbietet), sonst Zeit fuer den Zeichenauftrag ----
  const zeitErw = gl.getExtension ? gl.getExtension('EXT_disjoint_timer_query_webgl2') : null;
  const offeneAbfragen = [];
  const zeitenGpu = [], zeitenCpu = [];
  let lauf = null;                     // laufende Messung (window.__spiel.messung)
  function holeAbfragen() {
    while (offeneAbfragen.length) {
      const q = offeneAbfragen[0];
      if (!gl.getQueryParameter(q, gl.QUERY_RESULT_AVAILABLE)) {
        if (offeneAbfragen.length > 12) { gl.deleteQuery(offeneAbfragen.shift()); continue; }
        break;
      }
      if (!gl.getParameter(zeitErw.GPU_DISJOINT_EXT)) {
        const ms = gl.getQueryParameter(q, gl.QUERY_RESULT) / 1e6;
        merke(zeitenGpu, ms);
        if (lauf && lauf.start) lauf.gpu.push(ms);
      }
      gl.deleteQuery(q);
      offeneAbfragen.shift();
    }
  }

  let waffeSichtbar = true;            // die Fotohilfe kann den zweiten Durchgang abschalten
  function male() {
    const szene = ctx.szene;
    renderer.info.reset();
    renderer.clear();
    renderer.render(szene, ctx.kamera);
    if (ctx.zustand.phase === 'menue' || !waffeSichtbar) return;
    // Zweiter Durchgang: nur Ebene 1 ueber frischem Tiefenpuffer, ohne Hintergrund.
    sichtKamera.matrixWorld.copy(ctx.kamera.matrixWorld);
    sichtKamera.matrixWorldInverse.copy(ctx.kamera.matrixWorldInverse);
    const hintergrund = szene.background;
    const autoUpdate = szene.matrixWorldAutoUpdate;
    szene.background = null;
    szene.matrixWorldAutoUpdate = false;
    renderer.clearDepth();
    renderer.render(szene, sichtKamera);
    szene.background = hintergrund;
    szene.matrixWorldAutoUpdate = autoUpdate;
  }
  function zeichne(dtEcht) {
    zeichner.vorBild(dtEcht || 0);     // verlangte Schattenkarte an den Renderer weitergeben
    let q = null;
    if (zeitErw) { holeAbfragen(); q = gl.createQuery(); gl.beginQuery(zeitErw.TIME_ELAPSED_EXT, q); }
    const t0 = performance.now();
    male();
    const cpu = performance.now() - t0;
    if (q) { gl.endQuery(zeitErw.TIME_ELAPSED_EXT); offeneAbfragen.push(q); }
    merke(zeitenCpu, cpu);
    if (lauf && lauf.start) {
      lauf.cpu.push(cpu);
      const r = renderer.info.render;
      if (r.calls > lauf.maxAufrufe) lauf.maxAufrufe = r.calls;
      if (r.triangles > lauf.maxDreiecke) lauf.maxDreiecke = r.triangles;
      lauf.summeAufrufe += r.calls;
    }
  }
  function zeichenzeit() {
    const mitGpu = zeitenGpu.length >= 10;
    return Object.assign({ quelle: mitGpu ? 'grafikkarte' : 'auftrag' }, auswertung(mitGpu ? zeitenGpu : zeitenCpu));
  }

  // ---- Bildschleife mit Bildraten-Messung ----
  let letztes = performance.now();
  let bildrate = 0, bilder = 0, messStart = letztes, schritteGesamt = 0;
  let eingefroren = false;             // Fotohilfe: Simulation steht, Bilder laufen weiter
  let standBewegt = false;             // Fotohilfe: im Stand bekommt bild() trotzdem Zeit (Figuren und Effekte bewegen sich)
  function takt(jetzt, ausUhr = false) {
    const abstand = jetzt - letztes;
    const dt = Math.max(0, abstand / 1000);
    letztes = jetzt;
    try {
      // Eingefroren: kein Simulationsschritt. bild() bekommt die Zeit 0 (alles steht) oder, mit "bewegt", die echte Zeit.
      if (eingefroren) ctx.schleife.vor(standBewegt ? Math.min(dt, 0.1) : 0, 0);
      // Im Autopilot darf die Simulation aufholen (verdeckter oder gedrosselter Tab), sonst gilt die uebliche Kappe.
      else schritteGesamt += mitAutopilot ? ctx.schleife.vor(dt, 40) : ctx.schleife.vor(dt);
    } catch (f) {
      ctx.melde(f, 'schleife');
    }
    bilder++;
    if (jetzt - messStart >= 500) {
      bildrate = Math.round(bilder * 1000 / (jetzt - messStart));
      bilder = 0; messStart = jetzt;
    }
    if (lauf) fuehreMessung(jetzt, abstand, ausUhr);
  }
  function schleife(jetzt) {
    takt(jetzt);
    window.requestAnimationFrame(schleife);
  }

  // ---- Messung: echte Bildschleife ueber eine Zeitspanne ----
  function fuehreMessung(jetzt, abstand, ausUhr) {
    const l = lauf;
    if (!l.start) { l.start = jetzt; return; }
    if (ausUhr || document.visibilityState !== 'visible') l.sichtbar = false;
    l.abstaende.push(abstand);
    if ((jetzt - l.start) / 1000 >= l.dauer) beendeMessung(false);
  }
  function beendeMessung(abgebrochen) {
    const l = lauf;
    if (!l) return;
    window.clearTimeout(l.waechter);
    lauf = null;
    const a = auswertung(l.abstaende), c = auswertung(l.cpu), g = auswertung(l.gpu);
    const genugBilder = a.bilder >= l.dauer * 10;
    const gueltig = !abgebrochen && genugBilder && l.sichtbar;
    const mitGpu = g.bilder >= Math.max(10, a.bilder * 0.5);
    const zeit = mitGpu ? g : c;
    const W = KONFIG.render.richtwerte;
    l.fertig({
      gueltig,
      grund: gueltig ? '' : 'Die Bildschleife lief nicht durchgehend. Das Fenster war nicht sichtbar oder der Browser hat gebremst.',
      dauerSekunden: l.dauer, bilder: a.bilder,
      bilderJeSekunde: a.mittel > 0 ? +(1000 / a.mittel).toFixed(1) : 0,
      bildabstand: a,
      zeichenzeit: Object.assign({ quelle: mitGpu ? 'grafikkarte' : 'auftrag' }, zeit),
      zeichenzeitAuftrag: c,
      zeichenaufrufeHoechstens: l.maxAufrufe,
      zeichenaufrufeMittel: l.cpu.length ? Math.round(l.summeAufrufe / l.cpu.length) : 0,
      dreieckeHoechstens: l.maxDreiecke,
      aufloesung: zeichner.breite + ' x ' + zeichner.hoehe, megapixel: +(zeichner.breite * zeichner.hoehe / 1e6).toFixed(2),
      grafik: zeichner.stufe, schatten: zeichner.schatten,
      richtwerte: {
        zeichenaufrufe: W.zeichenaufrufe, dreiecke: W.dreiecke, zeichenzeitMittelMs: W.zeichenzeitMittelMs,
        eingehalten: l.maxAufrufe <= W.zeichenaufrufe && l.maxDreiecke <= W.dreiecke && (!mitGpu || g.mittel <= W.zeichenzeitMittelMs),
        zeichenzeitGeprueft: mitGpu,
      },
    });
  }
  /**
   * Misst die echte Bildschleife ueber die angegebene Zeit.
   * @param {number} [sekunden] 2 bis 120, Vorgabe 10
   * @returns {Promise<object>} Bildrate, Zeichenzeit (Mittel und schlechteste 5 Prozent), Zeichenaufrufe, Dreiecke
   */
  function messung(sekunden = 10) {
    if (lauf) return lauf.zusage;
    const dauer = Math.max(2, Math.min(120, Number(sekunden) || 10));
    const l = { dauer, start: 0, abstaende: [], cpu: [], gpu: [], maxDreiecke: 0, maxAufrufe: 0, summeAufrufe: 0, sichtbar: document.visibilityState === 'visible' };
    l.zusage = new Promise((ok) => { l.fertig = ok; });
    // Waechter: ruht die Bildschleife (Fenster nicht sichtbar), endet die Messung trotzdem und sagt das.
    l.waechter = window.setTimeout(() => beendeMessung(true), (dauer + 5) * 1000);
    lauf = l;
    return l.zusage;
  }
  /**
   * Zeichnet n Bilder hintereinander, ohne die Simulation. Nach jedem Bild wird ein Pixel gelesen, das zwingt die
   * Grafikkarte, fertig zu zeichnen. So ist die Zeit je Bild ehrlich, auch wenn die Bildschleife ruht.
   */
  const einPixel = new Uint8Array(4);
  function misst(n = 60) {
    const lies = () => { gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, einPixel); };
    for (let k = 0; k < 4; k++) { male(); lies(); }
    const zeiten = [];
    for (let k = 0; k < n; k++) {
      const t0 = performance.now();
      male(); lies();
      zeiten.push(performance.now() - t0);
    }
    renderer.resetState();
    return Object.assign(auswertung(zeiten), {
      zeichenaufrufe: renderer.info.render.calls, dreiecke: renderer.info.render.triangles,
      aufloesung: zeichner.breite + ' x ' + zeichner.hoehe, grafik: zeichner.stufe,
    });
  }

  // ---- Fotohilfe ----
  const fotohilfe = erzeugeFotohilfe({
    ctx, dom,
    friere: (an, bewegt = false) => { eingefroren = !!an; standBewegt = !!(an && bewegt); },
    zeigeWaffe: (an) => { waffeSichtbar = !!an; },
  });
  /** Nimmt alles zurueck, was die Fotohilfe verstellt hat (Stillstand, ausgeblendete Oberflaeche, Waffe aus). */
  function loeseFoto() {
    eingefroren = false; standBewegt = false; waffeSichtbar = true;
    fotohilfe.zeigeOberflaeche(true);
  }

  // ---- Offene Schnittstelle fuer die automatische Pruefung ----
  window.__spiel = {
    ctx,
    zustand: ctx.zustand,
    lager,
    autopilot: mitAutopilot,
    /** Namen der echt geladenen Module (alle anderen laufen als Stummel). */
    echt: geladen.echt.slice(),
    /** Module, die beim Laden ausgefallen sind: [{ name, text }]. */
    ausfaelle: geladen.ausfaelle.map((a) => ({ name: a.name, text: String((a.fehler && a.fehler.message) || a.fehler) })),
    /** Was das Lager vor dem Menue geladen hat: { geladen: [Kennungen], fehlend: [Kennungen], dauerMs }. */
    laden: { geladen: ladeErgebnis.geladen.slice(), fehlend: ladeErgebnis.fehlend.slice(), dauerMs: ladeDauer },
    /** Bilder je Sekunde, gemittelt ueber eine halbe Sekunde. */
    get bildrate() { return bildrate; },
    /** Zahl der bisher gerechneten Simulationsschritte. */
    get schritte() { return schritteGesamt; },
    /** Alle abgefangenen Fehler als Texte (Modulfehler, Ereignisfehler, window.onerror). Leer = alles gut. */
    get fehler() { return (window.__fehler || []).slice(); },
    /** Kurzer Ueberblick fuer Pruefskripte. */
    lage() {
      const z = ctx.zustand, s = z.spieler;
      return {
        phase: z.phase, modus: z.modus, zeit: +z.zeit.toFixed(2), tick: z.tick, bildrate,
        spieler: { x: +s.pos.x.toFixed(2), y: +s.pos.y.toFixed(2), z: +s.pos.z.toFixed(2), tempo: +s.tempo.toFixed(2), leben: s.leben.wert, art: s.bewegungsart },
        waffe: z.waffen.aktuell, welle: z.runde.welle, punkte: z.runde.punkte, gegner: z.gegner.liste.length,
        zeichenaufrufe: renderer.info.render.calls, dreiecke: renderer.info.render.triangles,
        aufloesung: zeichner.breite + ' x ' + zeichner.hoehe, megapixel: +(zeichner.breite * zeichner.hoehe / 1e6).toFixed(2),
        grafik: zeichner.stufe, schatten: zeichner.schatten, schattenGerechnet: zeichner.schattenGerechnet,
        zeichenzeit: zeichenzeit(),
        lager: lager.bereit, eingefroren,
        fehler: (window.__fehler || []).length,
      };
    },
    messung,
    misst,
    /** Fotohilfe: fester Blickpunkt, Simulation eingefroren. Siehe src/fotohilfe.js und ARCHITEKTUR.md Abschnitt 13. */
    foto: fotohilfe.foto,
    /** Stellt Gegner vor die Kamera: fotoGegner(anzahl, { rolle, abstand }). */
    fotoGegner: fotohilfe.fotoGegner,
    /** Liste der Blickpunkte: blickpunkte('arena') oder blickpunkte('parcours'). */
    blickpunkte: fotohilfe.blickpunkte,
    /**
     * Simulation anhalten (true) oder weiterlaufen lassen (false). Bilder laufen immer. Mit { bewegt: true } steht nur
     * die Simulation, die Darstellung bekommt weiter Zeit: Figuren spielen ihre Bewegung, Effekte laufen aus.
     */
    friere: (an = true, o = {}) => { eingefroren = !!an; standBewegt = !!(an && o && o.bewegt); },
    /** Startet eine Runde und nimmt vorher alles zurueck, was die Fotohilfe verstellt hat. */
    starte: (modus) => { loeseFoto(); ctx.spiel.starte(modus); },
    zumMenue: () => { loeseFoto(); ctx.spiel.zumMenue(); },
  };

  // Ladebildschirm weg, erst jetzt ist das Menue zu sehen.
  zeigeLaden(1, 'Fertig');
  blendeLadenAus();
  window.requestAnimationFrame(schleife);

  const modus = param.get('modus') === 'training' ? 'training' : 'ueberleben';
  if (mitFoto) {
    // ---- Fotohilfe aus der Adresse ----
    const bild = fotohilfe.foto(param.get('foto') || 1, {
      satz: param.get('satz') || (modus === 'training' ? 'parcours' : 'arena'),
      hud: param.get('hud') !== '0', waffe: param.get('waffe') !== '0',
      gegner: Number(param.get('gegner')) || 0, rolle: param.get('rolle') || undefined,
      bewegt: param.get('bewegt') === '1',
    });
    if (!bild) melde('Fotohilfe: Blickpunkt "' + param.get('foto') + '" gibt es nicht.');
  } else if (mitAutopilot) {
    // ---- Autopilot ----
    ctx.eingabe.setzeAutopilot(standardAutopilot());
    ctx.spiel.starte(modus);
    // Ist der Tab verdeckt, ruft der Browser keine Bilder ab. Dann treibt eine Uhr die Simulation weiter.
    window.setInterval(() => {
      const jetzt = performance.now();
      if (jetzt - letztes > 150) takt(jetzt, true);
    }, 100);
  }
}

starteAlles().catch((f) => {
  melde('Start gescheitert: ' + ((f && f.stack) ? f.stack : f));
  if (ladeText) ladeText.textContent = 'Start gescheitert. Einzelheiten stehen im roten Kasten unten links.';
});
