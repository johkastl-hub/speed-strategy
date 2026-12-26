// Zeichenschicht des Kerns: Einstellungen des Renderers nach dem Rezept der Grafikprobe (Weg A, ohne
// Nachbearbeitung), interne Aufloesung als Pixelbudget, die eine Schattenkarte und die drei Qualitaetsstufen.
// OHNE DOM: Groessen bekommt der Zeichner gereicht. Ohne Renderer (kopflos in Node) merkt er sich nur die Angaben,
// alle Aufrufe bleiben erlaubt und wirkungslos. Erzeugt von src/kern/aufbau.js als ctx.zeichner.
//
// Abmachung mit dem Modul welt (ARCHITEKTUR.md Abschnitt 4.2):
//   welt legt Licht, Himmelslicht und Nebel an. Genau EIN Richtungslicht darf Schatten werfen. welt stellt es auf
//   (Ort, Ziel, Schattenkamera) und meldet es mit ctx.zeichner.meldeSchattenlicht(licht) an. Den Rest macht der
//   Zeichner: Groesse der Karte, Weichheit, Ein und Aus je Qualitaetsstufe, und er rechnet die Karte nur neu, wenn
//   jemand ctx.zeichner.schattenNeu() ruft.

import * as THREE from 'three';
import { E } from './ereignisse.js';

/**
 * @param {{ renderer?: object|null, konfig: object, zustand: object, ereignisse: object }} o
 */
export function erzeugeZeichner({ renderer = null, konfig, zustand, ereignisse }) {
  const R = konfig.render;
  const gueltig = (name) => (typeof name === 'string' && Object.prototype.hasOwnProperty.call(R.stufen, name) ? name : null);

  let stufe = gueltig(zustand.einstellungen.grafik) || R.stufe;
  let licht = null;
  let neu = false, rest = 0, anfragen = 0, gerechnet = 0;
  let fensterB = 1280, fensterH = 720, pixelVerhaeltnis = 1, breite = 0, hoehe = 0;

  if (renderer) {
    renderer.setPixelRatio(1);                              // die Groesse kommt allein aus dem Pixelbudget
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.NeutralToneMapping;        // Tonwertkurve der Probe: Neon brennt nicht aus
    renderer.toneMappingExposure = R.belichtung;
    renderer.shadowMap.enabled = true;                      // bleibt an, die Stufe schaltet am Licht
    renderer.shadowMap.type = THREE.PCFShadowMap;
    renderer.shadowMap.autoUpdate = false;                  // die Karte wird nur auf Zuruf neu gerechnet
  }

  function wendeGroesseAn() {
    const mp = R.stufen[stufe].megapixel;
    const f = Math.min(pixelVerhaeltnis, Math.sqrt(mp * 1e6 / Math.max(1, fensterB * fensterH)));
    const b = Math.max(1, Math.round(fensterB * f)), h = Math.max(1, Math.round(fensterH * f));
    if (b === breite && h === hoehe) return;
    breite = b; hoehe = h;
    if (renderer) renderer.setSize(b, h, false);
  }

  function wendeSchattenAn() {
    if (!licht) return;
    const an = !!R.stufen[stufe].schatten;
    if (licht.castShadow !== an) licht.castShadow = an;
    neu = true;
  }

  const zeichner = {
    /** true, wenn wirklich gezeichnet wird (Browser). */
    aktiv: !!renderer,
    /** Name der geltenden Qualitaetsstufe: 'niedrig', 'mittel' oder 'hoch'. */
    get stufe() { return stufe; },
    /** true, wenn die geltende Stufe Schatten zeichnet. */
    get schatten() { return !!R.stufen[stufe].schatten; },
    /** Pixelbudget der geltenden Stufe in Megapixeln. */
    get megapixel() { return R.stufen[stufe].megapixel; },
    /** Interne Aufloesung in Pixeln (0, solange keine Groesse gesetzt ist). */
    get breite() { return breite; },
    get hoehe() { return hoehe; },
    /** Das angemeldete Schattenlicht oder null. */
    get schattenlicht() { return licht; },
    /** Wie oft eine neue Schattenkarte verlangt wurde (fuer Tests). */
    get schattenAnfragen() { return anfragen; },
    /** Wie oft die Schattenkarte wirklich neu gerechnet wurde (nur mit Renderer). */
    get schattenGerechnet() { return gerechnet; },

    /**
     * Meldet das eine Richtungslicht an, das Schatten wirft. NUR welt ruft das, in lade() nach dem Aufstellen
     * des Lichts, und in entlade() mit null. welt stellt vorher selbst ein: licht.position, licht.target.position
     * und die Schattenkamera (licht.shadow.camera.left, right, top, bottom, near, far, danach
     * updateProjectionMatrix). Der Zeichner setzt die Groesse der Karte (render.schattenKarte), die Weichheit,
     * schaltet castShadow nach der Qualitaetsstufe und verlangt eine neue Karte. Ein frueher angemeldetes Licht
     * wird abgemeldet und seine Karte freigegeben.
     * @param {THREE.DirectionalLight|null} neuesLicht
     * @param {{ bias?: number, normalBias?: number, radius?: number }} [o] nur wenn die Vorgaben aus KONFIG.render nicht passen
     */
    meldeSchattenlicht(neuesLicht, o = {}) {
      if (licht && licht !== neuesLicht) {
        licht.castShadow = false;
        if (licht.shadow && typeof licht.shadow.dispose === 'function') licht.shadow.dispose();
      }
      licht = neuesLicht || null;
      if (!licht) return;
      const s = licht.shadow;
      s.mapSize.set(R.schattenKarte, R.schattenKarte);
      s.autoUpdate = false;
      s.bias = o.bias === undefined ? R.schattenBias : o.bias;
      s.normalBias = o.normalBias === undefined ? R.schattenNormalBias : o.normalBias;
      s.radius = o.radius === undefined ? R.schattenRadius : o.radius;
      licht.castShadow = zeichner.schatten;
      anfragen++; neu = true;
    },

    /**
     * Verlangt eine neu gerechnete Schattenkarte, weil sich etwas bewegt hat, das Schatten wirft.
     * Der Kern ruft das selbst nach dem Anmelden des Lichts und 1,5 Sekunden lang nach jedem E.KISTE_ZERSTOERT.
     * Alles andere (bewegte Plattformen, ein Tor) meldet das Modul, das es bewegt.
     * @param {number} [sekunden] so lange in jedem Bild neu rechnen (fuer Dinge, die eine Weile fallen), Vorgabe nur einmal
     */
    schattenNeu(sekunden = 0) {
      anfragen++; neu = true;
      if (sekunden > rest) rest = sekunden;
    },

    /**
     * Schaltet die Qualitaetsstufe, ohne sie zu speichern (fuer Pruefskripte). Der uebliche Weg ist das Feld
     * zustand.einstellungen.grafik mit anschliessendem E.EINSTELLUNGEN_GEAENDERT: dem folgt der Zeichner von selbst.
     * @returns {boolean} false bei unbekanntem Namen
     */
    setzeStufe(name) {
      if (!gueltig(name)) return false;
      if (name === stufe) return true;
      stufe = name;
      wendeSchattenAn();
      wendeGroesseAn();
      return true;
    },

    /** Nur haupt.js: Groesse des Fensters in CSS-Pixeln und Pixelverhaeltnis des Bildschirms. */
    passeGroesseAn(b, h, verhaeltnis = 1) {
      fensterB = Math.max(1, b); fensterH = Math.max(1, h); pixelVerhaeltnis = Math.max(0.25, verhaeltnis || 1);
      wendeGroesseAn();
    },

    /** Nur haupt.js, vor jedem Bild: gibt eine verlangte Schattenkarte an den Renderer weiter. */
    vorBild(dtEcht = 0) {
      if (rest > 0) { rest = Math.max(0, rest - dtEcht); neu = true; }
      if (!neu) return false;
      neu = false;
      if (!renderer || !licht || !licht.castShadow) return false;
      licht.shadow.needsUpdate = true;
      renderer.shadowMap.needsUpdate = true;
      gerechnet++;
      return true;
    },
  };

  // Der Zeichner folgt dem Einstellungsfeld und kuemmert sich selbst um fallende Kisten.
  ereignisse.an(E.EINSTELLUNGEN_GEAENDERT, () => {
    const name = gueltig(zustand.einstellungen.grafik);
    if (name) zeichner.setzeStufe(name);
  });
  ereignisse.an(E.KISTE_ZERSTOERT, () => zeichner.schattenNeu(R.schattenNachKisteSekunden));

  return zeichner;
}
