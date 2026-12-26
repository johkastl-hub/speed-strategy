// Schadens- und Lebensmodell: gemeinsame Schnittstelle fuer Spieler, Gegner, Zieldummys, Lockvogel und Kisten.
// Ohne three, ohne DOM.
//
// Ein "Wesen" ist alles, was Leben hat und Schaden nehmen kann. Nur dieses Modul zieht Leben ab.
// Wer Schaden verursacht (waffen, gegner, modi bei Sturz), ruft ctx.schaden.zufuegen(...).
// Wer darauf reagieren will (effekte, ton, oberflaeche, modi, gegner, welt), hoert auf die Ereignisse
// E.SCHADEN_ERLITTEN und E.WESEN_TOT.

import { E } from './ereignisse.js';

/**
 * @typedef {Object} Leben
 * @property {number} wert   aktuelle Lebenspunkte (0 bis max)
 * @property {number} max    Hoechstwert
 * @property {boolean} tot   true, sobald wert 0 erreicht hat
 * @property {number} unverwundbarBis  Spielzeit (zustand.zeit, Sekunden), bis zu der kein Schaden wirkt
 * @property {number} letzterSchadenZeit  Spielzeit des letzten Schadens (-1000 wenn nie)
 */

/**
 * @typedef {Object} Wesen
 * @property {number|string} id
 * @property {'spieler'|'gegner'|'dummy'|'lockvogel'|'kiste'} art
 * @property {string|null} rolle   bei Gegnern 'stuermer', 'scharfschuetze', 'flankierer', 'endgegner'; sonst null
 * @property {'spieler'|'gegner'|'neutral'} team
 * @property {{x:number,y:number,z:number}} pos   Fusspunkt (Mitte der Standflaeche, y = Unterkante) in Metern
 * @property {number} hoehe   Koerperhoehe in Metern (Zielpunkt fuer Gegner: pos.y + hoehe * 0.6)
 * @property {Leben} leben
 * @property {Record<string, number>} zonenFaktor  Schadensfaktor je Trefferzone des Ziels (Standard alle 1)
 * @property {Array<object>} koerper   angemeldete Trefferkoerper (jeweils besitzer = dieses Wesen)
 */

/** Erzeugt ein Lebensobjekt mit vollem Leben. */
export function erzeugeLeben(max) {
  return { wert: max, max, tot: false, unverwundbarBis: 0, letzterSchadenZeit: -1000 };
}

/**
 * Erzeugt die Schadensverwaltung.
 * @param {{ ereignisse: object, zustand: object, kollision: object }} teile
 */
export function erzeugeSchaden({ ereignisse, zustand, kollision }) {
  /** @type {Wesen[]} */
  const liste = [];
  let naechsteId = 1;
  // Wiederverwendete Nutzlasten (Hoerer duerfen sie nicht behalten).
  const nSchaden = { ziel: null, quelle: null, menge: 0, zone: 'koerper', waffe: null, art: 'kugel', punkt: null, normale: null, richtung: null, getoetet: false, rest: 0 };
  const nTot = { wesen: null, quelle: null, waffe: null, zone: 'koerper', art: 'kugel', punkt: null, richtung: null };
  const nHeil = { wesen: null, menge: 0 };

  /**
   * Legt ein Wesen an und traegt es in die Liste ein.
   * @param {{ id?: number|string, art: string, rolle?: string|null, team?: string, pos?: {x,y,z}, hoehe?: number,
   *           leben?: number, zonenFaktor?: Record<string, number> }} angaben
   *   leben: Hoechstleben (Standard 100). Weitere eigene Felder duerfen am zurueckgegebenen Objekt ergaenzt werden.
   * @returns {Wesen}
   */
  function erzeugeWesen(angaben) {
    const w = {
      id: angaben.id === undefined ? naechsteId++ : angaben.id,
      art: angaben.art,
      rolle: angaben.rolle || null,
      team: angaben.team || 'neutral',
      pos: angaben.pos ? { x: angaben.pos.x, y: angaben.pos.y, z: angaben.pos.z } : { x: 0, y: 0, z: 0 },
      hoehe: angaben.hoehe === undefined ? 1.8 : angaben.hoehe,
      leben: erzeugeLeben(angaben.leben === undefined ? 100 : angaben.leben),
      zonenFaktor: Object.assign({ koerper: 1, kopf: 1, schwachstelle: 1 }, angaben.zonenFaktor || {}),
      koerper: [],
    };
    liste.push(w);
    return w;
  }

  /** Traegt ein schon vorhandenes Wesen-Objekt ein (der Spieler aus dem Zustand). */
  function melde(wesen) {
    if (liste.indexOf(wesen) < 0) liste.push(wesen);
    return wesen;
  }

  /**
   * Meldet einen Trefferkoerper fuer ein Wesen an (Kurzform fuer kollision.fuegeQuaderHinzu mit besitzer).
   * @param {Wesen} wesen
   * @param {{ mitte: {x,y,z}, halb: {x,y,z} } | { min: {x,y,z}, max: {x,y,z} }} form
   * @param {{ schicht: number, zone?: string, art?: string, daten?: any }} o  zone Standard 'koerper'
   * @returns {object} Koerper
   */
  function fuegeTrefferkoerperHinzu(wesen, form, o) {
    const k = kollision.fuegeQuaderHinzu(form, {
      schicht: o.schicht, statisch: false, art: o.art || 'treffer', besitzer: wesen,
      zone: o.zone || 'koerper', wandlauf: false, haken: o.haken === undefined ? undefined : o.haken, daten: o.daten,
    });
    wesen.koerper.push(k);
    return k;
  }

  /** Nimmt ein Wesen aus der Liste und meldet alle seine Trefferkoerper ab. */
  function entferne(wesen) {
    const i = liste.indexOf(wesen);
    if (i >= 0) liste.splice(i, 1);
    if (wesen.koerper) {
      for (const k of wesen.koerper) kollision.entferne(k);
      wesen.koerper.length = 0;
    }
  }

  /**
   * Fuegt einem Wesen Schaden zu. EINZIGE Stelle, die Leben abzieht.
   *
   * @param {Wesen} ziel
   * @param {{ menge: number, quelle?: Wesen|null, waffe?: string|null, art?: 'kugel'|'nahkampf'|'explosion'|'sturz'|'umgebung',
   *           zone?: 'koerper'|'kopf'|'schwachstelle', punkt?: {x,y,z}|null, normale?: {x,y,z}|null, richtung?: {x,y,z}|null }} t
   *   menge: Schaden vor dem Zonenfaktor des Ziels. Die Waffe rechnet ihren eigenen Kopftreffer-Faktor
   *          und den Tempo-Bonus vorher selbst ein.
   *   punkt: Trefferpunkt in Weltkoordinaten. normale: Flaechennormale am Treffer. richtung: Flugrichtung des Schusses.
   * @returns {{ schaden: number, getoetet: boolean }}  schaden = wirklich abgezogene Lebenspunkte
   */
  function zufuegen(ziel, t) {
    if (!ziel || !ziel.leben) return { schaden: 0, getoetet: false };
    const leben = ziel.leben;
    if (leben.tot || zustand.zeit < leben.unverwundbarBis) return { schaden: 0, getoetet: false };
    const zone = t.zone || 'koerper';
    const faktor = ziel.zonenFaktor && ziel.zonenFaktor[zone] !== undefined ? ziel.zonenFaktor[zone] : 1;
    let menge = Math.max(0, (t.menge || 0) * faktor);
    if (!(menge > 0)) return { schaden: 0, getoetet: false };
    if (menge > leben.wert) menge = leben.wert;
    leben.wert -= menge;
    leben.letzterSchadenZeit = zustand.zeit;
    const getoetet = leben.wert <= 1e-6;
    if (getoetet) { leben.wert = 0; leben.tot = true; }

    nSchaden.ziel = ziel; nSchaden.quelle = t.quelle || null; nSchaden.menge = menge; nSchaden.zone = zone;
    nSchaden.waffe = t.waffe || null; nSchaden.art = t.art || 'kugel';
    nSchaden.punkt = t.punkt || null; nSchaden.normale = t.normale || null; nSchaden.richtung = t.richtung || null;
    nSchaden.getoetet = getoetet; nSchaden.rest = leben.wert;
    ereignisse.sende(E.SCHADEN_ERLITTEN, nSchaden);

    if (getoetet) {
      nTot.wesen = ziel; nTot.quelle = t.quelle || null; nTot.waffe = t.waffe || null; nTot.zone = zone;
      nTot.art = t.art || 'kugel'; nTot.punkt = t.punkt || null; nTot.richtung = t.richtung || null;
      ereignisse.sende(E.WESEN_TOT, nTot);
    }
    return { schaden: menge, getoetet };
  }

  /**
   * Heilt ein Wesen (nie ueber max, nie Tote).
   * @returns {number} wirklich geheilte Lebenspunkte
   */
  function heile(ziel, menge) {
    if (!ziel || !ziel.leben || ziel.leben.tot || !(menge > 0)) return 0;
    const vorher = ziel.leben.wert;
    ziel.leben.wert = Math.min(ziel.leben.max, vorher + menge);
    const geheilt = ziel.leben.wert - vorher;
    if (geheilt > 0) { nHeil.wesen = ziel; nHeil.menge = geheilt; ereignisse.sende(E.WESEN_GEHEILT, nHeil); }
    return geheilt;
  }

  /** Setzt ein Wesen auf volles Leben zurueck (auch Tote). Optional neues Hoechstleben. Sendet kein Ereignis. */
  function belebe(ziel, max) {
    if (max !== undefined) ziel.leben.max = max;
    ziel.leben.wert = ziel.leben.max;
    ziel.leben.tot = false;
    ziel.leben.unverwundbarBis = 0;
    ziel.leben.letzterSchadenZeit = -1000;
  }

  /** Alle lebenden Wesen einer Art oder eines Teams als neue Liste. filter: { art?, team? } */
  function suche(filter = {}) {
    const aus = [];
    for (const w of liste) {
      if (w.leben.tot) continue;
      if (filter.art && w.art !== filter.art) continue;
      if (filter.team && w.team !== filter.team) continue;
      aus.push(w);
    }
    return aus;
  }

  return {
    /** Alle angemeldeten Wesen (lebende und gerade gestorbene). Nicht veraendern, nur lesen. */
    liste,
    erzeugeWesen, melde, fuegeTrefferkoerperHinzu, entferne, zufuegen, heile, belebe, suche,
  };
}
