// Verteilung der Fundstuecke: welche Truhe an welchem Versteck liegt, was sie enthaelt, wo Pakete schweben.
// Ohne three, ohne DOM. Zufall nur ueber ctx.zufall, damit Laeufe wiederholbar sind.
//
// Schreibt zustand.fundstuecke.truhen und zustand.fundstuecke.pakete (Schreiber: fundstuecke).
// Eigene Zusatzfelder an den Eintraegen: platz (Listenplatz in den Kartendaten), seit (zustand.zeit des Erscheinens),
// bei Truhen nach dem Oeffnen offenSeit und gier (fuer das Bild der offenen Truhe).

import { abstand } from '../kern/index.js';

/**
 * @param {object} ctx
 * @param {{ beiTruheWeg?: (truhe: object) => void }} [haken]  beiTruheWeg: eine geoeffnete Truhe verschwindet bei der Neuverteilung
 */
export function erzeugeVerteilung(ctx, haken = {}) {
  const { konfig, zustand, zufall } = ctx;
  const f = zustand.fundstuecke;
  const s = zustand.spieler;
  let naechsteId = 1;
  /** Abgelegte Paket-Objekte zur Wiederverwendung. */
  const paketLager = [];

  function weltDaten() {
    const welt = ctx.module.welt;
    return welt && welt.daten ? welt.daten : null;
  }

  /** Mischt eine Liste an Ort und Stelle (Fisher und Yates) mit dem Spielzufall. */
  function mische(liste) {
    for (let i = liste.length - 1; i > 0; i--) {
      const j = zufall.ganz(0, i);
      const t = liste[i]; liste[i] = liste[j]; liste[j] = t;
    }
    return liste;
  }

  // ------------------------------------------------------------------------------------------------
  // Truheninhalt
  // ------------------------------------------------------------------------------------------------

  /** Steckt das Geraet schon in einer anderen ungeoeffneten Truhe? */
  function geraetVergeben(geraet, ausser) {
    for (const t of f.truhen) {
      if (t !== ausser && !t.offen && t.inhalt.typ === 'fluggeraet' && t.inhalt.geraet === geraet) return true;
    }
    return false;
  }

  /**
   * Waehlt ein Fluggeraet: am liebsten eines, das der Spieler noch nicht hat und das in keiner anderen Truhe liegt.
   * @param {string|undefined} wunsch  Geraet aus dem Eintrag der Konfiguration
   * @param {object|null} ausser      Truhe, die beim Abgleich nicht zaehlt (die eigene)
   */
  function waehleGeraet(wunsch, ausser) {
    const alle = Object.keys(konfig.flug.geraete);
    const besitz = s.flug.geraete;
    if (wunsch && alle.indexOf(wunsch) >= 0 && !besitz[wunsch] && !geraetVergeben(wunsch, ausser)) return wunsch;
    const neu = alle.filter((g) => !besitz[g]);
    const frisch = neu.filter((g) => !geraetVergeben(g, ausser));
    if (frisch.length > 0) return zufall.wahl(frisch);
    if (neu.length > 0) return zufall.wahl(neu);
    if (wunsch && alle.indexOf(wunsch) >= 0) return wunsch;
    return zufall.wahl(alle);
  }

  /** Bringt der Aufsatz noch etwas, gibt es also eine passende Waffe ohne ihn? */
  function aufsatzNuetzlich(aufsatz) {
    const w = zustand.waffen;
    const erlaubt = konfig.waffen.aufsatzErlaubt || {};
    for (const kennung of w.besitz) {
      const passt = erlaubt[kennung];
      if (!passt || passt.indexOf(aufsatz) < 0) continue;
      const hat = w.aufsaetze[kennung];
      if (!hat || hat.indexOf(aufsatz) < 0) return true;
    }
    return false;
  }

  function waehleAufsatz(wunsch) {
    const alle = Object.keys(konfig.waffen.aufsaetze);
    if (wunsch && alle.indexOf(wunsch) >= 0 && aufsatzNuetzlich(wunsch)) return wunsch;
    const gut = alle.filter(aufsatzNuetzlich);
    if (gut.length > 0) return zufall.wahl(gut);
    if (wunsch && alle.indexOf(wunsch) >= 0) return wunsch;
    return zufall.wahl(alle);
  }

  /** Gewicht eines Eintrags aus truhe.inhalte. Was der Spieler schon hat oder was schon versteckt ist, faellt heraus. */
  function gewichtVon(eintrag, bereinigt) {
    let g = eintrag.gewicht === undefined ? 1 : Math.max(0, Number(eintrag.gewicht) || 0);
    if (!bereinigt) return g;
    if (eintrag.typ === 'fluggeraet' && eintrag.geraet && (s.flug.geraete[eintrag.geraet] || geraetVergeben(eintrag.geraet, null))) g = 0;
    if (eintrag.typ === 'lockvogel' && f.lockvogelVorrat >= konfig.fundstuecke.lockvogel.maxAnzahl) g = 0;
    return g;
  }

  function baueInhalt(eintrag) {
    const P = konfig.fundstuecke.paket;
    switch (eintrag.typ) {
      case 'fluggeraet':
        return { typ: 'fluggeraet', ausTruhe: true, geraet: waehleGeraet(eintrag.geraet, null) };
      case 'aufsatz':
        return { typ: 'aufsatz', ausTruhe: true, aufsatz: waehleAufsatz(eintrag.aufsatz), waffe: eintrag.waffe === undefined ? null : eintrag.waffe };
      case 'lockvogel':
        return { typ: 'lockvogel', ausTruhe: true, anzahl: Math.max(1, Math.round(eintrag.anzahl === undefined ? 1 : eintrag.anzahl)) };
      case 'heilung':
        return { typ: 'heilung', ausTruhe: true, menge: eintrag.menge === undefined ? P.heilung : eintrag.menge };
      default:
        return { typ: 'munition', ausTruhe: true, anteil: eintrag.anteil === undefined ? 1 : eintrag.anteil };
    }
  }

  /** Wuerfelt einen Truheninhalt nach den Gewichten in truhe.inhalte. */
  function wuerfleInhalt() {
    const eintraege = konfig.fundstuecke.truhe.inhalte || [];
    for (let durchgang = 0; durchgang < 2; durchgang++) {
      const bereinigt = durchgang === 0;
      let summe = 0;
      for (const e of eintraege) summe += gewichtVon(e, bereinigt);
      if (!(summe > 0)) continue;
      let wurf = zufall() * summe;
      let gewaehlt = null;
      for (const e of eintraege) {
        const g = gewichtVon(e, bereinigt);
        if (g <= 0) continue;
        gewaehlt = e;
        wurf -= g;
        if (wurf < 0) break;
      }
      if (gewaehlt) return baueInhalt(gewaehlt);
    }
    return { typ: 'munition', ausTruhe: true, anteil: 1 };
  }

  /**
   * Passt den Inhalt einer Truhe kurz vor dem Oeffnen an den Stand des Spielers an, damit keine Truhe leer ausgeht:
   * ein Fluggeraet, das er inzwischen hat, wird zu einem fehlenden; ein Aufsatz ohne Nutzen zu einem brauchbaren;
   * Lockvoegel ueber dem Hoechstvorrat werden gekappt oder zu Munition.
   */
  function loeseInhaltAuf(truhe) {
    const inhalt = truhe.inhalt;
    if (inhalt.typ === 'fluggeraet') {
      if (!inhalt.geraet || s.flug.geraete[inhalt.geraet]) inhalt.geraet = waehleGeraet(inhalt.geraet, truhe);
    } else if (inhalt.typ === 'aufsatz') {
      if (!inhalt.aufsatz || !aufsatzNuetzlich(inhalt.aufsatz)) inhalt.aufsatz = waehleAufsatz(inhalt.aufsatz);
      if (inhalt.waffe === undefined) inhalt.waffe = null;
    } else if (inhalt.typ === 'lockvogel') {
      const platz = konfig.fundstuecke.lockvogel.maxAnzahl - f.lockvogelVorrat;
      if (platz <= 0) {
        inhalt.typ = 'munition';
        delete inhalt.anzahl;
        inhalt.anteil = 1;
      } else {
        inhalt.anzahl = Math.min(Math.max(1, inhalt.anzahl || 1), platz);
      }
    }
    return inhalt;
  }

  // ------------------------------------------------------------------------------------------------
  // Truhen
  // ------------------------------------------------------------------------------------------------

  function setzeTruhe(truhe, platz, plaetze) {
    const p = plaetze[platz].pos;
    truhe.platz = platz;
    truhe.pos.x = p.x; truhe.pos.y = p.y; truhe.pos.z = p.z;
    truhe.seit = zustand.zeit;
  }

  /**
   * Verteilt die Truhen.
   * @param {boolean} bewegen  true: ungeoeffnete Truhen wandern an neue Plaetze (Neuverteilung je Welle),
   *   ausser sie liegen so nah am Spieler, dass er sie gerade gefunden hat (truhe.haltRadius).
   */
  function verteileTruhen(bewegen) {
    const daten = weltDaten();
    const plaetze = daten && Array.isArray(daten.truhenPlaetze) ? daten.truhenPlaetze : [];
    const T = konfig.fundstuecke.truhe;

    // Geoeffnete Truhen sind verbraucht und verschwinden.
    for (let i = f.truhen.length - 1; i >= 0; i--) {
      const t = f.truhen[i];
      if (!t.offen && t.platz < plaetze.length) continue;
      f.truhen.splice(i, 1);
      if (t.offen && haken.beiTruheWeg) haken.beiTruheWeg(t);
    }

    const belegt = new Set();
    const alt = new Set();
    const wandern = [];
    for (const t of f.truhen) {
      if (bewegen && abstand(s.pos, t.pos) > T.haltRadius) { wandern.push(t); alt.add(t.platz); } else belegt.add(t.platz);
    }

    // Reihenfolge der freien Plaetze: erst weit weg vom Spieler, dann nahe, zuletzt die eben verlassenen.
    const frei = [];
    for (let i = 0; i < plaetze.length; i++) if (!belegt.has(i)) frei.push(i);
    mische(frei);
    const fern = [], nah = [], zuletzt = [];
    for (const i of frei) {
      if (alt.has(i)) zuletzt.push(i);
      else if (abstand(s.pos, plaetze[i].pos) > T.meidenRadius) fern.push(i);
      else nah.push(i);
    }
    const reihe = fern.concat(nah, zuletzt);

    mische(wandern);
    for (const t of wandern) {
      if (reihe.length === 0) break;
      setzeTruhe(t, reihe.shift(), plaetze);
    }
    while (f.truhen.length < T.anzahl && reihe.length > 0) {
      const truhe = { id: naechsteId++, pos: { x: 0, y: 0, z: 0 }, offen: false, inhalt: null, platz: -1, seit: 0, offenSeit: 0, gier: 0 };
      setzeTruhe(truhe, reihe.shift(), plaetze);
      truhe.inhalt = wuerfleInhalt();
      f.truhen.push(truhe);
    }
  }

  // ------------------------------------------------------------------------------------------------
  // Pakete
  // ------------------------------------------------------------------------------------------------

  function legePaket(platz, typ, plaetze) {
    const p = plaetze[platz].pos;
    const paket = paketLager.pop() || { id: 0, typ: 'munition', pos: { x: 0, y: 0, z: 0 }, aktiv: true, wiederAb: 0, platz: -1, seit: 0 };
    paket.id = naechsteId++;
    paket.typ = typ;
    paket.pos.x = p.x; paket.pos.y = p.y; paket.pos.z = p.z;
    paket.aktiv = true;
    paket.wiederAb = 0;
    paket.platz = platz;
    paket.seit = zustand.zeit;
    f.pakete.push(paket);
  }

  /**
   * Verteilt die Pakete: paket.anzahlMunition und paket.anzahlHeilung Stueck an den Fundplaetzen ihres Typs,
   * Plaetze vom Typ 'beliebig' fuellen auf, was noch fehlt.
   * @param {boolean} behalten  true: Pakete, die gerade sichtbar ausliegen, bleiben, wo sie sind (Neuverteilung je Welle).
   *   Aufgenommene Pakete kommen sofort an einem freien Platz wieder.
   */
  function verteilePakete(behalten) {
    const daten = weltDaten();
    const plaetze = daten && Array.isArray(daten.fundPlaetze) ? daten.fundPlaetze : [];
    const P = konfig.fundstuecke.paket;
    const bedarf = { munition: Math.max(0, P.anzahlMunition | 0), heilung: Math.max(0, P.anzahlHeilung | 0) };
    const belegt = new Set();

    for (let i = f.pakete.length - 1; i >= 0; i--) {
      const p = f.pakete[i];
      if (behalten && p.aktiv && p.platz < plaetze.length && bedarf[p.typ] > 0 && !belegt.has(p.platz)) {
        belegt.add(p.platz);
        bedarf[p.typ]--;
      } else {
        f.pakete.splice(i, 1);
        paketLager.push(p);
      }
    }

    const frei = [];
    for (let i = 0; i < plaetze.length; i++) if (!belegt.has(i)) frei.push(i);
    mische(frei);
    const offen = [];
    for (const i of frei) {
      const typ = plaetze[i].typ;
      if (typ === 'munition' || typ === 'heilung') {
        if (bedarf[typ] > 0) { legePaket(i, typ, plaetze); bedarf[typ]--; }
      } else {
        offen.push(i);
      }
    }
    for (const i of offen) {
      if (bedarf.munition <= 0 && bedarf.heilung <= 0) break;
      let typ;
      if (bedarf.munition === bedarf.heilung) typ = zufall() < 0.5 ? 'munition' : 'heilung';
      else typ = bedarf.munition > bedarf.heilung ? 'munition' : 'heilung';
      legePaket(i, typ, plaetze);
      bedarf[typ]--;
    }
  }

  /** Leert beide Listen (Rundenende). */
  function raeumeAb() {
    for (const p of f.pakete) paketLager.push(p);
    f.pakete.length = 0;
    f.truhen.length = 0;
  }

  return { verteileTruhen, verteilePakete, loeseInhaltAuf, wuerfleInhalt, aufsatzNuetzlich, raeumeAb };
}
