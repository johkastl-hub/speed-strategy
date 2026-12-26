// Schreiblogik fuer zustand.einstellungen und zustand.charakter (Schreiber: oberflaeche). Ohne DOM.
// Jede Aenderung: Zustand beschreiben (Objekte nie ersetzen), speichern, Ereignis senden.

import { E } from '../kern/index.js';

/** Wertebereiche der Einstellungen (ARCHITEKTUR.md, Abschnitt 7). */
export const EINSTELL_BEREICHE = Object.freeze({
  lautstaerke: Object.freeze({ min: 0, max: 1, schritt: 0.01 }),
  musik: Object.freeze({ min: 0, max: 1, schritt: 0.01 }),
  empfindlichkeit: Object.freeze({ min: 0.2, max: 3, schritt: 0.05 }),
  sichtfeldGrad: Object.freeze({ min: 70, max: 110, schritt: 1 }),
});

/** Erlaubte Werte der Altersdarstellung. */
export const ALTER_WERTE = Object.freeze(['alle', 'ab18']);

/** Erlaubte Qualitaetsstufen der Grafik (KONFIG.render.stufen). Leser ist die Zeichenschicht des Kerns. */
export const GRAFIK_WERTE = Object.freeze(['niedrig', 'mittel', 'hoch']);

function runde(wert, bereich) {
  const geklemmt = Math.min(bereich.max, Math.max(bereich.min, wert));
  const gerastert = Math.round(geklemmt / bereich.schritt) * bereich.schritt;
  return Math.min(bereich.max, Math.max(bereich.min, Number(gerastert.toFixed(4))));
}

/**
 * Bringt einen Wert in die gueltige Form des Felds. Ungueltiges ergibt undefined.
 * @param {string} feld  'alter' | 'grafik' | 'lautstaerke' | 'musik' | 'empfindlichkeit' | 'sichtfeldGrad'
 */
export function gueltigeEinstellung(feld, wert) {
  if (feld === 'alter') return ALTER_WERTE.indexOf(wert) >= 0 ? wert : undefined;
  if (feld === 'grafik') return GRAFIK_WERTE.indexOf(wert) >= 0 ? wert : undefined;
  const bereich = EINSTELL_BEREICHE[feld];
  if (!bereich) return undefined;
  const zahl = typeof wert === 'string' && wert.trim() !== '' ? Number(wert) : wert;
  if (typeof zahl !== 'number' || !Number.isFinite(zahl)) return undefined;
  return runde(zahl, bereich);
}

/**
 * @param {object} ctx
 * @returns {{ setze(feld: string, wert: any): boolean, zuruecksetzen(): boolean, bereinige(): boolean }}
 */
export function erzeugeEinstellLogik(ctx) {
  const { zustand, konfig, ereignisse, speicher } = ctx;
  const nutzlast = { einstellungen: zustand.einstellungen };

  function melde() {
    speicher.schreibe('einstellungen', zustand.einstellungen);
    ereignisse.sende(E.EINSTELLUNGEN_GEAENDERT, nutzlast);
  }

  /** Setzt ein Feld. Rueckgabe true, wenn sich der Wert geaendert hat (dann gespeichert und gemeldet). */
  function setze(feld, wert) {
    const neu = gueltigeEinstellung(feld, wert);
    if (neu === undefined || zustand.einstellungen[feld] === neu) return false;
    zustand.einstellungen[feld] = neu;
    melde();
    return true;
  }

  /** Alle Felder auf die Standardwerte aus KONFIG.einstellungen. */
  function zuruecksetzen() {
    let geaendert = false;
    for (const feld of Object.keys(konfig.einstellungen)) {
      if (zustand.einstellungen[feld] !== konfig.einstellungen[feld]) {
        zustand.einstellungen[feld] = konfig.einstellungen[feld];
        geaendert = true;
      }
    }
    if (geaendert) melde();
    return geaendert;
  }

  /** Repariert Werte, die kaputt aus dem Speicher kamen. Sendet kein Ereignis (laeuft beim Aufbau). */
  function bereinige() {
    let geaendert = false;
    for (const feld of Object.keys(konfig.einstellungen)) {
      const gut = gueltigeEinstellung(feld, zustand.einstellungen[feld]);
      const soll = gut === undefined ? konfig.einstellungen[feld] : gut;
      if (zustand.einstellungen[feld] !== soll) { zustand.einstellungen[feld] = soll; geaendert = true; }
    }
    if (geaendert) speicher.schreibe('einstellungen', zustand.einstellungen);
    return geaendert;
  }

  return { setze, zuruecksetzen, bereinige };
}

/**
 * Saeubert einen Namen: keine Steuerzeichen, einfache Leerzeichen, hoechstens max Zeichen. Leer ergibt ersatz.
 */
export function bereinigeName(roh, max, ersatz) {
  const text = roh === null || roh === undefined ? '' : String(roh);
  let aus = '';
  let letztesLeer = true;
  for (const zeichen of text) {
    const code = zeichen.codePointAt(0);
    const leer = code <= 32 || code === 127 || code === 160;
    if (leer) {
      if (!letztesLeer) aus += ' ';
      letztesLeer = true;
    } else {
      aus += zeichen;
      letztesLeer = false;
    }
  }
  aus = Array.from(aus.trim()).slice(0, max).join('').trim();
  return aus === '' ? ersatz : aus;
}

/**
 * @param {object} ctx
 * @returns {{ setzeFarbe(feld: string, farbe: string): boolean, setzeTeil(gruppe: string, id: string): boolean,
 *             setzeName(name: string): boolean, zufall(zufall?: () => number): boolean, zuruecksetzen(): boolean,
 *             bereinige(): boolean, nameMax: number }}
 */
export function erzeugeCharakterLogik(ctx) {
  const { zustand, konfig, ereignisse, speicher } = ctx;
  const K = konfig.charakter;
  const c = zustand.charakter;
  const nutzlast = { charakter: c };
  const nameMax = (konfig.oberflaeche && konfig.oberflaeche.nameMaxLaenge) || 16;

  function melde() {
    speicher.schreibe('charakter', c);
    ereignisse.sende(E.CHARAKTER_GEAENDERT, nutzlast);
  }
  function farbeAusWahl(feld, farbe) {
    const wahl = K.farbwahl[feld];
    if (!wahl || typeof farbe !== 'string') return undefined;
    const klein = farbe.toLowerCase();
    return wahl.find((f) => f.toLowerCase() === klein);
  }
  function teilAusWahl(gruppe, id) {
    const wahl = K.teile[gruppe];
    return wahl && wahl.some((t) => t.id === id) ? id : undefined;
  }

  /** Setzt eine Farbe. Erlaubt sind nur die Werte aus KONFIG.charakter.farbwahl[feld]. */
  function setzeFarbe(feld, farbe) {
    const neu = farbeAusWahl(feld, farbe);
    if (neu === undefined || c.farben[feld] === neu) return false;
    c.farben[feld] = neu;
    melde();
    return true;
  }

  /** Setzt ein Ausruestungsteil. Erlaubt sind nur die Kennungen aus KONFIG.charakter.teile[gruppe]. */
  function setzeTeil(gruppe, id) {
    const neu = teilAusWahl(gruppe, id);
    if (neu === undefined || c.teile[gruppe] === neu) return false;
    c.teile[gruppe] = neu;
    melde();
    return true;
  }

  function setzeName(name) {
    const neu = bereinigeName(name, nameMax, K.standard.name);
    if (c.name === neu) return false;
    c.name = neu;
    melde();
    return true;
  }

  /** Wuerfelt Farben und Teile neu (der Name bleibt). zufall liefert Zahlen in [0, 1). */
  function zufall(zufallsZahl = Math.random) {
    const wahl = (liste) => liste[Math.min(liste.length - 1, Math.floor(zufallsZahl() * liste.length))];
    let geaendert = false;
    for (const feld of Object.keys(K.farbwahl)) {
      const neu = wahl(K.farbwahl[feld]);
      if (c.farben[feld] !== neu) { c.farben[feld] = neu; geaendert = true; }
    }
    for (const gruppe of Object.keys(K.teile)) {
      const neu = wahl(K.teile[gruppe]).id;
      if (c.teile[gruppe] !== neu) { c.teile[gruppe] = neu; geaendert = true; }
    }
    if (geaendert) melde();
    return geaendert;
  }

  /** Farben und Teile zurueck auf KONFIG.charakter.standard (der Name bleibt). */
  function zuruecksetzen() {
    let geaendert = false;
    for (const feld of Object.keys(K.standard.farben)) {
      if (c.farben[feld] !== K.standard.farben[feld]) { c.farben[feld] = K.standard.farben[feld]; geaendert = true; }
    }
    for (const gruppe of Object.keys(K.standard.teile)) {
      if (c.teile[gruppe] !== K.standard.teile[gruppe]) { c.teile[gruppe] = K.standard.teile[gruppe]; geaendert = true; }
    }
    if (geaendert) melde();
    return geaendert;
  }

  /** Repariert einen Charakter, der kaputt aus dem Speicher kam. Sendet kein Ereignis (laeuft beim Aufbau). */
  function bereinige() {
    let geaendert = false;
    if (!c.farben || typeof c.farben !== 'object') { c.farben = {}; geaendert = true; }
    if (!c.teile || typeof c.teile !== 'object') { c.teile = {}; geaendert = true; }
    for (const feld of Object.keys(K.farbwahl)) {
      const gut = farbeAusWahl(feld, c.farben[feld]);
      const soll = gut === undefined ? K.standard.farben[feld] : gut;
      if (c.farben[feld] !== soll) { c.farben[feld] = soll; geaendert = true; }
    }
    for (const gruppe of Object.keys(K.teile)) {
      const soll = teilAusWahl(gruppe, c.teile[gruppe]) === undefined ? K.standard.teile[gruppe] : c.teile[gruppe];
      if (c.teile[gruppe] !== soll) { c.teile[gruppe] = soll; geaendert = true; }
    }
    const name = bereinigeName(c.name, nameMax, K.standard.name);
    if (c.name !== name) { c.name = name; geaendert = true; }
    if (geaendert) speicher.schreibe('charakter', c);
    return geaendert;
  }

  return { setzeFarbe, setzeTeil, setzeName, zufall, zuruecksetzen, bereinige, nameMax };
}
