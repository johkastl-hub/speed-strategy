// Spielzustand: ein schlichtes Datenobjekt, das alle Module teilen. Ohne three, ohne DOM.
//
// Regeln:
// - Jedes Feld hat genau EINEN Schreiber (Kommentar "S:"). Alle anderen lesen nur.
// - Vektoren sind schlichte Objekte {x, y, z} und werden nie ersetzt, nur beschrieben (pos.x = ...),
//   damit gemerkte Verweise gueltig bleiben.
// - Einheiten: Meter, Sekunden, Bogenmass. Achsen: +X rechts, +Y oben, Blick bei gier 0 nach -Z.

import { erzeugeLeben } from './schaden.js';

function kopie(w) { return JSON.parse(JSON.stringify(w)); }

/**
 * Erzeugt den Anfangszustand.
 * @param {object} konfig KONFIG
 */
export function erzeugeZustand(konfig) {
  const waffen = konfig.waffen;
  const magazin = {}, magazinGroesse = {}, reserve = {}, aufsaetze = {};
  for (const id of waffen.reihenfolge) {
    magazin[id] = waffen.daten[id].magazin;
    magazinGroesse[id] = waffen.daten[id].magazin;
    reserve[id] = waffen.daten[id].reserveStart;
    aufsaetze[id] = [];
  }

  return {
    // ---- Zeit und Ablauf (S: kern) ----
    zeit: 0,                 // Spielzeit in s, laeuft mit der Zeitskala, wird nie zurueckgesetzt
    echtzeit: 0,             // Simulationszeit in s ohne Zeitskala (steht in Pause und Menue)
    tick: 0,                 // Zahl der Simulationsschritte
    zeitskala: 1,            // aktuell wirksame Zeitskala (1 = normal)
    phase: 'menue',          // 'menue' | 'spiel' | 'pause' | 'ende'
    modus: null,             // 'ueberleben' | 'training' | null

    // ---- Einstellungen und Charakter (S: oberflaeche; beim Start vom Kern aus dem Speicher geladen) ----
    einstellungen: kopie(konfig.einstellungen),
    charakter: kopie(konfig.charakter.standard),

    // ---- Profil (S: modi; beim Start vom Kern aus dem Speicher geladen) ----
    profil: {
      ep: 0,                 // Erfahrungspunkte im aktuellen Level
      level: 1,
      rekordWelle: 0,
      rekordPunkte: 0,
      bestzeit: null,        // s, Bestzeit im Training oder null
      runden: 0,
    },

    // ---- Spieler: zugleich ein Wesen (siehe schaden.js) ----
    spieler: {
      // Wesen-Felder
      id: 'spieler', art: 'spieler', rolle: null, team: 'spieler',
      pos: { x: 0, y: 0, z: 0 },          // S: bewegung. Fusspunkt
      hoehe: konfig.spieler.hoehe,        // S: bewegung. aktuelle Hoehe des Quaders (stehend oder geduckt)
      leben: erzeugeLeben(konfig.spieler.lebenMax),   // S: kern (schaden)
      zonenFaktor: { koerper: 1, kopf: 1, schwachstelle: 1 },
      koerper: [],                        // S: bewegung. Trefferkoerper (Schicht SPIELER)
      // Bewegung (S: bewegung)
      geschw: { x: 0, y: 0, z: 0 },       // m/s
      gier: 0,                            // rad, 0 = Blick nach -Z, waechst bei Linksdrehung
      nick: 0,                            // rad, positiv = nach oben
      rollen: 0,                          // rad, Kameraneigung (Wandlauf, Rutschen)
      auge: { x: 0, y: konfig.spieler.augenhoehe, z: 0 },   // Augenpunkt in Weltkoordinaten (Ursprung aller Schuesse)
      blick: { x: 0, y: 0, z: -1 },       // Einheitsvektor der Blickrichtung
      amBoden: true,
      geduckt: false,
      bewegungsart: 'stehen',             // 'stehen'|'laufen'|'sprinten'|'ducken'|'rutschen'|'luft'|'wandlauf'|'dash'|'haken'|'jetpack'|'hoverboard'|'raketenschuhe'
      tempo: 0,                           // m/s waagerecht
      tempoAnteil: 0,                     // 0 bis 1 (tempo durch bewegung.tempoVoll)
      luftZeit: 0,                        // s seit dem letzten Bodenkontakt
      sichtfeldGrad: konfig.einstellungen.sichtfeldGrad,   // aktuelles senkrechtes Sichtfeld der Kamera
      wandlauf: { aktiv: false, seite: null, normale: { x: 0, y: 0, z: 0 } },   // seite: 'links'|'rechts'|null
      rutschen: { aktiv: false },
      dash: { aktiv: false, ladungen: konfig.bewegung.dash.ladungen, zuletzt: -1000 },   // zuletzt: zustand.zeit beim letzten Dash
      haken: { aktiv: false, punkt: { x: 0, y: 0, z: 0 }, bereitAb: 0 },                 // bereitAb: zustand.zeit
      flug: {
        geraete: { jetpack: false, hoverboard: false, raketenschuhe: false },   // Besitz
        gewaehlt: null,                   // 'jetpack'|'hoverboard'|'raketenschuhe'|null
        aktiv: false,                     // gerade im Flug mit dem gewaehlten Geraet
        energie: konfig.flug.energieMax,  // 0 bis flug.energieMax
      },
    },

    // ---- Waffen (S: waffen) ----
    waffen: {
      aktuell: waffen.start,              // Kennung aus waffen.reihenfolge
      besitz: waffen.reihenfolge.slice(),
      magazin,                            // { kennung: Schuss im Magazin }
      magazinGroesse,                     // { kennung: Fassungsvermoegen des Magazins samt Aufsatz }
      reserve,                            // { kennung: Schuss in Reserve }
      aufsaetze,                          // { kennung: ['zielfernrohr', ...] }
      nachladen: { aktiv: false, rest: 0, dauer: 0 },   // s
      wechselRest: 0,                     // s bis die gewechselte Waffe bereit ist
      zielen: 0,                          // 0 bis 1, wie weit angelegt
      zielFaktor: 1,                      // Faktor auf Sichtfeld und Mausweg bei zielen = 1 (kleiner = staerkerer Zoom)
      tempoBonus: 1,                      // aktueller Schadensfaktor aus dem Tempo
      streuung: 0,                        // rad, aktuelle Streuung (fuer das Fadenkreuz)
    },

    // ---- Gegner (S: gegner) ----
    gegner: {
      liste: [],                          // lebende Gegner-Wesen (art 'gegner' oder 'dummy'), mit rolle
      lebend: 0,                          // Zahl lebender Gegner ohne Dummys
    },

    // ---- Lockvoegel und Fundstuecke (S: fundstuecke) ----
    lockvoegel: [],                       // aktive Lockvoegel: [{ wesen, pos: {x,y,z} (= wesen.pos), bis: zustand.zeit }]
    fundstuecke: {
      truhen: [],                         // [{ id, pos: {x,y,z}, offen: boolean, inhalt: {typ, ...} }]
      pakete: [],                         // [{ id, typ: 'munition'|'heilung', pos: {x,y,z}, aktiv: boolean, wiederAb: zustand.zeit }]
      lockvogelVorrat: 0,                 // Lockvoegel im Gepaeck
      truheNah: null,                     // null oder { id, abstand: m, pos: {x,y,z} } der naechsten ungeoeffneten Truhe im Hinweisradius
    },

    // ---- Runde (S: modi) ----
    runde: {
      zeit: 0,                            // s seit Rundenstart (Spielzeit)
      punkte: 0,
      stilpunkte: 0,
      abschuesse: 0,
      kopftreffer: 0,
      kombo: { zahl: 0, faktor: 1, rest: 0, hoechste: 0 },   // rest: s bis die Kombo verfaellt
      welle: 0,                           // aktuelle Wellennummer (0 vor der ersten)
      wellenPhase: 'pause',               // 'pause' | 'kampf' | 'boss'
      pauseRest: 0,                       // s bis zur naechsten Welle
      gegnerOffen: 0,                     // Gegner dieser Welle, die noch leben oder noch kommen
      boss: null,                         // Wesen des Endgegners waehrend einer Bosswelle, sonst null
      zeitlupe: { aktiv: false, rest: 0 },
      training: { laeuft: false, zeit: 0, bestzeit: null, tor: 0, tore: 0, dummysGetroffen: 0, dummysGesamt: 0 },
      ergebnis: null,                     // nach Rundenende: siehe ARCHITEKTUR.md "Ergebnis"
    },

    // ---- Welt (S: welt) ----
    welt: { name: null, geladen: false },
  };
}
