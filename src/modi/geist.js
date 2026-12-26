// Geist der Bestzeit im Training (Kuer). Simulation ohne DOM.
//
// Waehrend eines Laufs werden Fusspunkt und Blickrichtung im Abstand training.geistAbtastung aufgezeichnet.
// Wird der Lauf zur Bestzeit, landet die Aufzeichnung unter dem Speicherschluessel "geist". Im naechsten Lauf
// laeuft sie als Figur "hologramm" mit (ohne Kollision, ohne Wesen).

import { winkelUnterschied } from '../kern/index.js';

const FELDER = 4;      // x, y, z, gier je Abtastpunkt
const FASSUNG = 1;

/** @param {object} ctx */
export function erzeugeGeist(ctx) {
  const { zustand, konfig, speicher, szene } = ctx;
  const s = zustand.spieler;
  const T = konfig.modi.training;

  // Aufzeichnung des laufenden Versuchs
  let puffer = new Float32Array(0);
  let anzahl = 0, naechste = 0, ueberlauf = false, abtastung = 0.1;
  // Wiedergabe des Bestlaufs
  let bestlauf = null;         // { daten: Float32Array, anzahl, abtastung, dauer }
  let figur = null;
  let kennung = '';
  const animOpt = { tempo: 0, abstand: 0 };
  /** Lage des Geists (auch ohne Figur gefuehrt, fuer Tests und spaetere Auswertung). */
  const lage = { x: 0, y: 0, z: 0, gier: 0, tempo: 0, sichtbar: false };

  const runde2 = (w) => Math.round(w * 100) / 100;

  /** Kennung der Strecke: ein gespeicherter Geist gilt nur fuer genau diesen Parcours. */
  function streckenKennung(p) {
    if (!p) return '';
    const a = p.start && p.start.pos ? p.start.pos : { x: 0, y: 0, z: 0 };
    const z = p.ziel && p.ziel.mitte ? p.ziel.mitte : { x: 0, y: 0, z: 0 };
    return [p.tore ? p.tore.length : 0, runde2(a.x), runde2(a.y), runde2(a.z), runde2(z.x), runde2(z.y), runde2(z.z)].join(':');
  }

  function entpacke(g) {
    if (!g || typeof g !== 'object' || g.v !== FASSUNG || g.kennung !== kennung) return null;
    if (!Array.isArray(g.daten) || !(g.abtastung > 0) || !(g.dauer >= 0)) return null;
    const n = Math.floor(g.daten.length / FELDER);
    if (n < 2 || (n - 2) * g.abtastung > g.dauer + g.abtastung) return null;
    const daten = new Float32Array(n * FELDER);
    for (let i = 0; i < n * FELDER; i++) {
      const w = g.daten[i];
      if (typeof w !== 'number' || !Number.isFinite(w)) return null;
      daten[i] = w;
    }
    return { daten, anzahl: n, abtastung: g.abtastung, dauer: g.dauer };
  }

  function entferneFigur() {
    if (!figur) return;
    try {
      szene.remove(figur.objekt);
      if (typeof figur.entsorge === 'function') figur.entsorge();
    } catch (f) { ctx.melde(f, 'modi.geist'); }
    figur = null;
  }

  /** Setzt den Geist auf den Stand zur Laufzeit zeit (s). */
  function setze(zeit) {
    if (!bestlauf) { lage.sichtbar = false; return; }
    const b = bestlauf, d = b.daten;
    const t = Math.max(0, Math.min(zeit, b.dauer));
    // Die Punkte 0 bis anzahl - 2 liegen im Raster der Abtastung, der letzte Punkt gehoert zur Zeit dauer.
    let i = Math.floor(t / b.abtastung);
    if (i > b.anzahl - 2) i = b.anzahl - 2;
    const beginn = i * b.abtastung;
    const laenge = i === b.anzahl - 2 ? Math.max(1e-6, b.dauer - beginn) : b.abtastung;
    const f = Math.max(0, Math.min(1, (t - beginn) / laenge));
    const a = i * FELDER, c = a + FELDER;
    lage.x = d[a] + (d[c] - d[a]) * f;
    lage.y = d[a + 1] + (d[c + 1] - d[a + 1]) * f;
    lage.z = d[a + 2] + (d[c + 2] - d[a + 2]) * f;
    lage.gier = d[a + 3] + winkelUnterschied(d[a + 3], d[c + 3]) * f;
    const laeuft = zeit > 0 && zeit < b.dauer;
    lage.tempo = laeuft ? Math.hypot(d[c] - d[a], d[c + 2] - d[a + 2]) / Math.max(laenge, b.abtastung * 0.25) : 0;
    lage.sichtbar = true;
    if (!figur) return;
    const o = figur.objekt;
    o.position.set(lage.x, lage.y, lage.z);
    o.rotation.y = lage.gier;
    // Direkt vor der Kamera wuerde der Geist die Sicht verdecken.
    const dx = lage.x - s.pos.x, dy = lage.y - s.pos.y, dz = lage.z - s.pos.z;
    o.visible = dx * dx + dy * dy + dz * dz > 1.6 * 1.6;
  }

  /**
   * Rundenstart im Training: Aufzeichnung leeren, Bestlauf laden, Figur aufstellen.
   * @param {object|null} parcours  daten.parcours der Welt
   */
  function starte(parcours) {
    entferneFigur();
    bestlauf = null;
    kennung = streckenKennung(parcours);
    abtastung = T.geistAbtastung > 0 ? T.geistAbtastung : 0.1;
    const plaetze = Math.ceil((T.geistMaxDauer > 0 ? T.geistMaxDauer : 300) / abtastung) + 4;
    if (puffer.length !== plaetze * FELDER) puffer = new Float32Array(plaetze * FELDER);
    anzahl = 0; naechste = 0; ueberlauf = false;
    lage.sichtbar = false; lage.tempo = 0;
    if (!parcours || zustand.profil.bestzeit === null) return;
    bestlauf = entpacke(speicher.lies('geist', null));
    if (!bestlauf) return;
    try {
      const figuren = ctx.module.figuren;
      figur = figuren.erzeugeFigur({ art: 'hologramm', charakter: zustand.charakter });
      figur.objekt.name = 'modi:geist';
      szene.add(figur.objekt);
    } catch (f) {
      figur = null;
      ctx.melde(f, 'modi.geist');
    }
    setze(0);
  }

  function schreibe(zeit) {
    if (anzahl * FELDER >= puffer.length) { ueberlauf = true; return; }
    const a = anzahl * FELDER;
    puffer[a] = s.pos.x; puffer[a + 1] = s.pos.y; puffer[a + 2] = s.pos.z; puffer[a + 3] = s.gier;
    anzahl++;
    void zeit;
  }

  /** Einmal je Schritt, solange die Zeit laeuft. zeit = Laufzeit in s. */
  function zeichneAuf(zeit) {
    if (ueberlauf) return;
    if (zeit >= naechste) {
      schreibe(zeit);
      naechste += abtastung;
      if (naechste < zeit) naechste = zeit;     // nach einem Aussetzer nicht nachholen
    }
  }

  /**
   * Der Lauf ist eine neue Bestzeit: Aufzeichnung speichern.
   * @param {number} dauer  reine Laufzeit ohne Zeitstrafen (s)
   */
  function speichere(dauer) {
    if (ueberlauf || anzahl < 1) { speicher.loesche('geist'); return false; }
    schreibe(dauer);                             // Schlusspunkt
    if (ueberlauf) { speicher.loesche('geist'); return false; }
    const daten = new Array(anzahl * FELDER);
    for (let i = 0; i < daten.length; i++) daten[i] = runde2(puffer[i]);
    return speicher.schreibe('geist', { v: FASSUNG, kennung, abtastung, dauer, daten });
  }

  /** Einmal je Schritt im Training. zeit = Laufzeit in s (0 vor dem Start). */
  function schritt(dt, zeit) {
    if (!bestlauf) return;
    setze(zeit);
    if (!figur) return;
    const name = lage.tempo > 1 ? 'laufen' : 'stehen';
    if (figur.animation !== name) figur.setzeAnimation(name);
    animOpt.tempo = lage.tempo;
    // Abstand zum Auge: schaltet bei der Skelettfigur die Sparfassung, die Quaderfigur liest ihn nicht.
    const o = figur.objekt.position;
    animOpt.abstand = Math.hypot(o.x - s.auge.x, o.y + 1 - s.auge.y, o.z - s.auge.z);
    figur.aktualisiere(dt, animOpt);
  }

  /** Nur Browser: Stand zwischen zwei Schritten glaetten. */
  function bild(zeit) { if (bestlauf && figur) setze(zeit); }

  function beende() {
    entferneFigur();
    bestlauf = null;
    lage.sichtbar = false;
  }

  return {
    starte, zeichneAuf, speichere, schritt, bild, beende,
    /** Lage des Geists: { x, y, z, gier, tempo, sichtbar } (nur lesen). */
    lage,
    /** Laeuft ein Bestlauf mit? */
    get aktiv() { return !!bestlauf; },
    /** Die Figur des Geists oder null. */
    get figur() { return figur; },
    /** Zahl der aufgezeichneten Punkte des laufenden Versuchs. */
    get punkte() { return anzahl; },
  };
}
