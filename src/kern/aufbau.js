// Aufbau des ganzen Spiels ueber den Modulvertrag (ARCHITEKTUR.md). OHNE DOM: laeuft im Browser und kopflos in Node.
// Bekommt die Module als Tabelle gereicht (echte Module oder Stummel), bindet selbst keines ein.
// Aufrufer: src/spiel.js (alle echten Module, fest eingebunden) und src/lader.js (nachgeladen, mit Stummel-Ersatz).

import * as THREE from 'three';
import {
  E, erzeugeEreignisse, KONFIG, wendeAbstimmungAn, erzeugeKollisionswelt, SCHICHT, MASKE, erzeugeSchaden,
  erzeugeZustand, erzeugeSpeicher, erzeugeSchleife, erzeugeEingabe, erzeugeZufall, mischeTief,
} from './index.js';
import { erzeugeZeichner } from './zeichner.js';
import { lager } from '../lager/index.js';

/** Reihenfolge fuer erzeuge, starte, schritt und bild. beende laeuft rueckwaerts. */
export const MODUL_REIHENFOLGE = Object.freeze([
  'welt', 'bewegung', 'waffen', 'gegner', 'fundstuecke', 'modi', 'effekte', 'ton', 'oberflaeche',
]);

/** Welches Modul die ABSTIMMUNG fuer welchen Ordner liefert (figuren gehoert zu gegner, ton zu effekte). */
const ABSTIMM_BESITZER = { figuren: 'gegner', ton: 'effekte' };

const MODI = Object.freeze({ ueberleben: 'arena', training: 'parcours' });

/**
 * Baut das Spiel aus den uebergebenen Modulen auf.
 *
 * @param {Record<string, object>} module  Tabelle der Modul-Namensraeume: welt, bewegung, waffen, figuren, gegner,
 *   fundstuecke, modi, effekte, ton, oberflaeche (jeweils das, was `import * as x from './x/index.js'` liefert)
 * @param {{ kopflos?: boolean, dom?: object|null, renderer?: object|null, fenster?: Window|null,
 *           saat?: number, strengeEreignisse?: boolean, speicherLager?: Storage|null,
 *           nachBild?: (dtEcht: number, alpha: number) => void,
 *           beiFehler?: (eintrag: { text: string, quelle: string, stapel: string, anzahl: number }) => void }} [optionen]
 *   kopflos: true = kein DOM, kein Renderer, kein Ton (Standard: true, wenn es kein document gibt)
 *   dom: { behaelter, leinwand, effektEbene, oberflaeche } (nur Browser)
 *   nachBild: wird nach allen bild-Aufrufen der Module gerufen (haupt.js zeichnet dort)
 * @returns {object} ctx, der gemeinsame Kontext (siehe ARCHITEKTUR.md)
 */
export function baueSpiel(module, optionen = {}) {
  const MODULE = module;
  const figurenModul = module.figuren;
  for (const name of MODUL_REIHENFOLGE.concat(['figuren'])) {
    if (!module[name]) throw new Error('baueSpiel: Modul "' + name + '" fehlt in der Tabelle');
  }
  const kopflos = optionen.kopflos === undefined ? (typeof document === 'undefined') : !!optionen.kopflos;
  const konfig = KONFIG;

  // ---- Fehlerliste ----
  const fehler = [];
  const fehlerIndex = new Map();
  let meldetGerade = false;
  function melde(f, quelle = '') {
    const text = (f && f.message) ? f.message : String(f);
    const schluessel = quelle + '|' + text;
    let eintrag = fehlerIndex.get(schluessel);
    if (eintrag) { eintrag.anzahl++; return eintrag; }
    eintrag = { text, quelle, stapel: (f && f.stack) ? String(f.stack) : '', anzahl: 1 };
    fehlerIndex.set(schluessel, eintrag);
    fehler.push(eintrag);
    if (optionen.beiFehler) { try { optionen.beiFehler(eintrag); } catch { /* egal */ } }
    if (!meldetGerade) {
      meldetGerade = true;
      try { ereignisse.sende(E.FEHLER, { text, quelle }); } finally { meldetGerade = false; }
    }
    return eintrag;
  }

  // ---- Kernteile ----
  const ereignisse = erzeugeEreignisse({
    streng: optionen.strengeEreignisse === undefined ? kopflos : !!optionen.strengeEreignisse,
    beiFehler: (f, name) => melde(f, 'Ereignis ' + name),
  });

  // ---- Abstimmungen der Module in KONFIG mischen ----
  const alleModule = MODULE;
  for (const name of MODUL_REIHENFOLGE.concat(['figuren'])) {
    const abstimmung = alleModule[name].ABSTIMMUNG;
    if (!abstimmung) continue;
    try { wendeAbstimmungAn(ABSTIMM_BESITZER[name] || name, abstimmung, konfig); } catch (f) { melde(f, name + '.ABSTIMMUNG'); }
  }

  const zustand = erzeugeZustand(konfig);
  const speicher = erzeugeSpeicher({ kopflos, lager: optionen.speicherLager || null });
  const kollision = erzeugeKollisionswelt();
  const schaden = erzeugeSchaden({ ereignisse, zustand, kollision });
  const zufall = erzeugeZufall(optionen.saat === undefined ? konfig.kern.saat : optionen.saat);
  const dom = kopflos ? null : (optionen.dom || null);
  const fenster = kopflos ? null : (optionen.fenster || (typeof window !== 'undefined' ? window : null));
  const eingabe = erzeugeEingabe({ konfig, zustand, ereignisse, kopflos, element: dom ? dom.leinwand : null, fenster });

  // Gespeichertes laden (Schreiber bleiben oberflaeche und modi).
  const gespEinstellungen = speicher.lies('einstellungen', null);
  if (gespEinstellungen && typeof gespEinstellungen === 'object') mischeTief(zustand.einstellungen, gespEinstellungen);
  const gespCharakter = speicher.lies('charakter', null);
  if (gespCharakter && typeof gespCharakter === 'object') mischeTief(zustand.charakter, gespCharakter);
  const gespProfil = speicher.lies('profil', null);
  if (gespProfil && typeof gespProfil === 'object') mischeTief(zustand.profil, gespProfil);
  zustand.spieler.sichtfeldGrad = zustand.einstellungen.sichtfeldGrad;
  schaden.melde(zustand.spieler);

  // ---- Szene und Kamera (three-Objekte gibt es auch kopflos, nur keinen Renderer) ----
  const szene = new THREE.Scene();
  const kameraRig = new THREE.Group();
  kameraRig.name = 'kameraRig';
  kameraRig.rotation.order = 'YXZ';
  const kamera = new THREE.PerspectiveCamera(zustand.einstellungen.sichtfeldGrad, 16 / 9, konfig.render.nah, konfig.render.fern);
  kamera.name = 'kamera';
  kameraRig.add(kamera);
  szene.add(kameraRig);
  kameraRig.position.set(0, konfig.spieler.augenhoehe, 0);

  /** @type {any} */
  const ctx = {
    kopflos,
    THREE,
    konfig,
    E,
    SCHICHT,
    MASKE,
    ereignisse,
    zustand,
    eingabe,
    kollision,
    schaden,
    speicher,
    zufall,
    szene,
    kamera,
    kameraRig,
    renderer: kopflos ? null : (optionen.renderer || null),
    /** Zeichenschicht: Qualitaetsstufe, Pixelbudget, die eine Schattenkarte. Kopflos wirkungslos, siehe zeichner.js. */
    zeichner: null,
    /** Das Lager (src/lager): Modelle und Texturen. Kopflos nie geladen, hole() und klone() liefern dann null. */
    lager,
    dom,
    module: {},
    schleife: null,
    spiel: null,
    fehler,
    melde,
  };

  ctx.zeichner = erzeugeZeichner({ renderer: ctx.renderer, konfig, zustand, ereignisse });

  /**
   * Rechnet einen Punkt des Waffenmodells (Kameraraum der Ich-Sicht: +x rechts, +y oben, -z nach vorn, Meter,
   * gezeichnet mit dem festen Sichtfeld render.sichtmodellSichtfeldGrad) in den Weltpunkt um, der im Hauptbild
   * an derselben Stelle erscheint. Damit beginnen Leuchtspuren und Muendungsfeuer genau an der sichtbaren Muendung.
   * Rechnet aus dem Zustand (auge, gier, nick, sichtfeldGrad), laeuft also auch kopflos. Die Kameraneigung bleibt aussen vor.
   * @param {{x:number,y:number,z:number}} lokal
   * @param {{x:number,y:number,z:number}} [aus]
   * @returns {{x:number,y:number,z:number}}
   */
  ctx.sichtpunktZuWelt = function sichtpunktZuWelt(lokal, aus = { x: 0, y: 0, z: 0 }) {
    const s = zustand.spieler;
    const k = Math.tan(s.sichtfeldGrad * Math.PI / 360) / Math.tan(konfig.render.sichtmodellSichtfeldGrad * Math.PI / 360);
    const cg = Math.cos(s.gier), sg = Math.sin(s.gier), cn = Math.cos(s.nick), sn = Math.sin(s.nick);
    // rechts = (cg, 0, -sg); vorn = (-sg*cn, sn, -cg*cn); oben = rechts x vorn
    const ox = -sg * -sn, oy = cn, oz = -cg * -sn;   // oben = (sg*sn, cn, cg*sn)
    const x = lokal.x * k, y = lokal.y * k, t = -lokal.z;
    aus.x = s.auge.x + cg * x + ox * y + (-sg * cn) * t;
    aus.y = s.auge.y + oy * y + sn * t;
    aus.z = s.auge.z + (-sg) * x + oz * y + (-cg * cn) * t;
    return aus;
  };

  // ---- Module erzeugen ----
  ctx.module.figuren = figurenModul;
  const geordnet = [];
  for (const name of MODUL_REIHENFOLGE) {
    let modul;
    try {
      modul = MODULE[name].erzeuge(ctx);
      if (!modul || typeof modul !== 'object') throw new Error('erzeuge(ctx) von "' + name + '" liefert kein Objekt');
    } catch (f) {
      melde(f, name + '.erzeuge');
      modul = {};
    }
    if (!modul.name) modul.name = name;
    // Kennzeichen fuer Tests und Fehlersuche: laeuft hier der Stummel oder das echte Modul?
    modul.stummel = !!MODULE[name].STUMMEL;
    ctx.module[name] = modul;
    geordnet.push(modul);
  }

  function rufe(modul, methode, a, b) {
    if (typeof modul[methode] !== 'function') return;
    try { modul[methode](a, b); } catch (f) { melde(f, modul.name + '.' + methode); }
  }

  // ---- Schleife ----
  function schritt(dt) {
    eingabe.laufeAutopilot(dt);
    eingabe.schrittBeginn();
    for (let i = 0; i < geordnet.length; i++) rufe(geordnet[i], 'schritt', dt);
  }
  function bild(dtEcht, alpha) {
    for (let i = 0; i < geordnet.length; i++) rufe(geordnet[i], 'bild', dtEcht, alpha);
    if (optionen.nachBild) optionen.nachBild(dtEcht, alpha);
  }
  ctx.schleife = erzeugeSchleife({ zustand, ereignisse, konfig, schritt, bild: kopflos ? undefined : bild });

  // ---- Spielablauf ----
  function setzePhase(zu) {
    const von = zustand.phase;
    if (von === zu) return;
    zustand.phase = zu;
    if (zu !== 'spiel') eingabe.loeseZeiger();
    ereignisse.sende(E.PHASE_GEAENDERT, { von, zu });
  }

  ctx.spiel = {
    /** Kennungen der Spielmodi und ihre Karten: { ueberleben: 'arena', training: 'parcours' } */
    MODI,

    /**
     * Startet eine Runde: laedt die Karte, ruft starte({ modus, karte }) aller Module in MODUL_REIHENFOLGE,
     * setzt die Phase 'spiel' und sendet E.RUNDE_START. Laeuft schon eine Runde, wird sie vorher beendet.
     * @param {'ueberleben'|'training'} modus
     */
    starte(modus) {
      const karte = MODI[modus];
      if (!karte) throw new Error('Unbekannter Modus "' + modus + '". Erlaubt: ' + Object.keys(MODI).join(', '));
      if (zustand.phase !== 'menue') ctx.spiel.zumMenue();
      zustand.modus = modus;
      ctx.schleife.setzeZeitskalaZurueck();
      eingabe.lasseAlles();
      rufe(ctx.module.welt, 'lade', karte);
      schaden.belebe(zustand.spieler, konfig.spieler.lebenMax);
      const info = { modus, karte };
      for (let i = 0; i < geordnet.length; i++) rufe(geordnet[i], 'starte', info);
      setzePhase('spiel');
      ereignisse.sende(E.RUNDE_START, { modus });
    },

    /**
     * Beendet die Runde mit einem Ergebnis: Phase 'ende', E.RUNDE_ENDE. NUR modi ruft das auf.
     * @param {object} ergebnis siehe ARCHITEKTUR.md "Ergebnis"
     */
    beendeRunde(ergebnis) {
      if (zustand.phase !== 'spiel' && zustand.phase !== 'pause') return;
      zustand.runde.ergebnis = ergebnis || null;
      ctx.schleife.setzeZeitskalaZurueck();
      setzePhase('ende');
      ereignisse.sende(E.RUNDE_ENDE, { ergebnis: zustand.runde.ergebnis });
    },

    /** Zurueck ins Hauptmenue: ruft beende() aller Module in umgekehrter Reihenfolge, Phase 'menue'. */
    zumMenue() {
      if (zustand.phase === 'menue') return;
      for (let i = geordnet.length - 1; i >= 0; i--) rufe(geordnet[i], 'beende');
      zustand.modus = null;
      ctx.schleife.setzeZeitskalaZurueck();
      eingabe.lasseAlles();
      setzePhase('menue');
    },

    /** Startet denselben Modus neu. */
    neustart() {
      const modus = zustand.modus;
      if (!modus) return;
      ctx.spiel.zumMenue();
      ctx.spiel.starte(modus);
    },

    /** Pause an (true) oder aus (false). Wirkt nur zwischen den Phasen 'spiel' und 'pause'. */
    pausiere(an = true) {
      if (an && zustand.phase === 'spiel') setzePhase('pause');
      else if (!an && zustand.phase === 'pause') setzePhase('spiel');
    },
  };

  return ctx;
}
