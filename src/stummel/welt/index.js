// STUMMEL des Moduls welt. Erfuellt den Vertrag (ARCHITEKTUR.md, Abschnitt "welt") und tut sichtbar wenig:
// Boden, vier Waende, eine Wandlauf-Wand, eine Kiste, ein Sprungfeld. Feste Kopie des Stummels: gehoert dem Kern, wird NICHT ersetzt (Ersatz und Testpartner).

import * as THREE from 'three';
import { E, SCHICHT } from '../../kern/index.js';

/** Kennzeichen des Stummels. Echte Module exportieren das NICHT. */
export const STUMMEL = true;

export function erzeuge(ctx) {
  const { konfig, kollision, schaden, ereignisse, zustand, szene } = ctx;
  const P = konfig.palette;
  let daten = null;
  let gruppe = null;
  /** Alles, was beim Entladen wieder weg muss. */
  let koerper = [];
  let kisten = [];
  const materialien = new Map();

  function material(farbe, leuchtend = false) {
    const schluessel = farbe + (leuchtend ? '!' : '');
    if (!materialien.has(schluessel)) {
      materialien.set(schluessel, leuchtend
        ? new THREE.MeshBasicMaterial({ color: farbe })
        : new THREE.MeshLambertMaterial({ color: farbe }));
    }
    return materialien.get(schluessel);
  }

  /** Fester Quader: Kollision und Bild. min/max in Metern. */
  function quader(min, max, farbe, optionen = {}) {
    const k = kollision.fuegeQuaderHinzu({ min, max }, { schicht: SCHICHT.WELT, art: optionen.art || 'wand', wandlauf: optionen.wandlauf });
    koerper.push(k);
    const netz = new THREE.Mesh(new THREE.BoxGeometry(max.x - min.x, max.y - min.y, max.z - min.z), material(farbe));
    netz.position.set((min.x + max.x) / 2, (min.y + max.y) / 2, (min.z + max.z) / 2);
    gruppe.add(netz);
    return k;
  }

  function kiste(x, z) {
    const kante = konfig.welt.kiste.kante, h = kante / 2;
    const wesen = schaden.erzeugeWesen({ art: 'kiste', team: 'neutral', pos: { x, y: 0, z }, hoehe: kante, leben: konfig.welt.kiste.leben });
    schaden.fuegeTrefferkoerperHinzu(wesen, { mitte: { x, y: h, z }, halb: { x: h, y: h, z: h } }, { schicht: SCHICHT.KISTE, art: 'kiste' });
    const netz = new THREE.Mesh(new THREE.BoxGeometry(kante, kante, kante), material(P.kiste));
    netz.position.set(x, h, z);
    gruppe.add(netz);
    wesen.netz = netz;
    kisten.push(wesen);
    return wesen;
  }

  function sprungfeld(x, z, impuls) {
    const halb = { x: 1.2, y: 0.4, z: 1.2 };
    const mitte = { x, y: 0.4, z };
    const k = kollision.fuegeQuaderHinzu({ mitte, halb }, { schicht: SCHICHT.AUSLOESER, art: 'sprungfeld', daten: { impuls } });
    koerper.push(k);
    const netz = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.06, 2.4), material(P.sprungfeld, true));
    netz.position.set(x, 0.03, z);
    gruppe.add(netz);
    return { pos: { x, y: 0, z }, halb, impuls, koerper: k };
  }

  function licht() {
    gruppe.add(new THREE.HemisphereLight('#cfc8ff', P.himmelUnten, 2.4));
    const sonne = new THREE.DirectionalLight('#ffffff', 1.6);
    sonne.position.set(20, 40, 10);
    gruppe.add(sonne);
    szene.background = new THREE.Color(P.himmelOben);
  }

  function baueArena() {
    const a = konfig.welt.arena, hx = a.halbX, hz = a.halbZ, wh = a.wandHoehe;
    quader({ x: -hx, y: -1, z: -hz }, { x: hx, y: 0, z: hz }, P.boden, { art: 'boden' });
    quader({ x: -hx - 1, y: 0, z: -hz - 1 }, { x: hx + 1, y: wh, z: -hz }, P.wand);
    quader({ x: -hx - 1, y: 0, z: hz }, { x: hx + 1, y: wh, z: hz + 1 }, P.wand);
    quader({ x: -hx - 1, y: 0, z: -hz }, { x: -hx, y: wh, z: hz }, P.wandHell);
    quader({ x: hx, y: 0, z: -hz }, { x: hx + 1, y: wh, z: hz }, P.wandHell);
    quader({ x: 9, y: 0, z: -14 }, { x: 10, y: 6, z: 14 }, P.wandlaufWand, { wandlauf: true });
    kiste(4, -8);
    const feld = sprungfeld(-8, -6, { x: 0, y: 16, z: 0 });
    const knoten = [
      { id: 0, pos: { x: 0, y: 0, z: 20 }, nachbarn: [1, 3], weg: 'mitte', deckung: false },
      { id: 1, pos: { x: -20, y: 0, z: 0 }, nachbarn: [0, 2], weg: 'sicher', deckung: false },
      { id: 2, pos: { x: 0, y: 0, z: -20 }, nachbarn: [1, 3], weg: 'mitte', deckung: false },
      { id: 3, pos: { x: 4, y: 0, z: 0 }, nachbarn: [0, 2], weg: 'schnell', deckung: true },
    ];
    return {
      name: 'arena',
      grenzen: { min: { x: -hx, y: 0, z: -hz }, max: { x: hx, y: wh, z: hz } },
      todeshoehe: konfig.welt.todeshoehe,
      spielerStart: { pos: { x: 0, y: 0, z: 24 }, gier: 0 },
      gegnerStarts: [
        { pos: { x: -14, y: 0, z: -24 }, gier: Math.PI }, { pos: { x: 0, y: 0, z: -28 }, gier: Math.PI },
        { pos: { x: -24, y: 0, z: -10 }, gier: Math.PI },
      ],
      bossStart: { pos: { x: -10, y: 0, z: -26 }, gier: Math.PI },
      truhenPlaetze: [{ pos: { x: -30, y: 0, z: -30 } }, { pos: { x: 30, y: 0, z: 30 } }, { pos: { x: -30, y: 0, z: 30 } }],
      fundPlaetze: [
        { pos: { x: -6, y: 0, z: 12 }, typ: 'heilung' }, { pos: { x: 6, y: 0, z: 12 }, typ: 'munition' },
        { pos: { x: -18, y: 0, z: -18 }, typ: 'beliebig' },
      ],
      sprungfelder: [feld],
      wegnetz: { knoten },
      kisten,
      parcours: null,
    };
  }

  function baueParcours() {
    quader({ x: -12, y: -1, z: -62 }, { x: 12, y: 0, z: 62 }, P.boden, { art: 'boden' });
    quader({ x: -13, y: 0, z: -62 }, { x: -12, y: 8, z: 62 }, P.wandlaufWand, { wandlauf: true });
    quader({ x: 12, y: 0, z: -62 }, { x: 13, y: 8, z: 62 }, P.wand);
    quader({ x: -13, y: 0, z: -63 }, { x: 13, y: 8, z: -62 }, P.wand);
    quader({ x: -13, y: 0, z: 62 }, { x: 13, y: 8, z: 63 }, P.wand);
    quader({ x: -4, y: 0, z: 9 }, { x: 4, y: 0.35, z: 10 }, P.wandHell, { art: 'stufe', wandlauf: false });
    const feld = sprungfeld(0, 0, { x: 0, y: 14, z: -6 });
    const tor = (z) => ({ mitte: { x: 0, y: 3, z }, halb: { x: 12, y: 3, z: 1 } });
    return {
      name: 'parcours',
      grenzen: { min: { x: -12, y: 0, z: -62 }, max: { x: 12, y: 8, z: 62 } },
      todeshoehe: konfig.welt.todeshoehe,
      spielerStart: { pos: { x: 0, y: 0, z: 56 }, gier: 0 },
      gegnerStarts: [],
      bossStart: null,
      truhenPlaetze: [{ pos: { x: 9, y: 0, z: -20 } }],
      fundPlaetze: [{ pos: { x: -6, y: 0, z: 30 }, typ: 'munition' }],
      sprungfelder: [feld],
      wegnetz: { knoten: [] },
      kisten,
      parcours: {
        start: { pos: { x: 0, y: 0, z: 56 }, gier: 0 },
        tore: [tor(40), tor(15), tor(-20)],
        ziel: tor(-52),
        dummys: [
          { pos: { x: -5, y: 0, z: 25 }, gier: 0 }, { pos: { x: 6, y: 0, z: -5 }, gier: 0 },
          { pos: { x: -3, y: 0, z: -35 }, gier: 0 },
        ],
      },
    };
  }

  function entlade() {
    if (!daten) return;
    const name = daten.name;
    for (const k of koerper) kollision.entferne(k);
    koerper = [];
    for (const w of kisten) schaden.entferne(w);
    kisten = [];
    if (gruppe) {
      szene.remove(gruppe);
      gruppe.traverse((o) => { if (o.geometry) o.geometry.dispose(); });
      gruppe = null;
    }
    daten = null;
    zustand.welt.name = null;
    zustand.welt.geladen = false;
    ereignisse.sende(E.WELT_ENTLADEN, { name });
  }

  function lade(name) {
    entlade();
    gruppe = new THREE.Group();
    gruppe.name = 'welt';
    szene.add(gruppe);
    licht();
    if (name === 'arena') daten = baueArena();
    else if (name === 'parcours') daten = baueParcours();
    else throw new Error('Unbekannte Karte "' + name + '"');
    zustand.welt.name = name;
    zustand.welt.geladen = true;
    ereignisse.sende(E.WELT_GELADEN, { name, daten });
  }

  // Kisten gehoeren der Welt: zerbricht eine, verschwinden Kollision und Bild.
  ereignisse.an(E.WESEN_TOT, ({ wesen }) => {
    const i = kisten.indexOf(wesen);
    if (i < 0) return;
    kisten.splice(i, 1);
    const kante = konfig.welt.kiste.kante;
    const pos = { x: wesen.pos.x, y: wesen.pos.y + kante / 2, z: wesen.pos.z };
    if (wesen.netz && gruppe) { gruppe.remove(wesen.netz); wesen.netz.geometry.dispose(); }
    schaden.entferne(wesen);
    ereignisse.sende(E.KISTE_ZERSTOERT, { pos, halb: { x: kante / 2, y: kante / 2, z: kante / 2 }, wesen });
  });

  return {
    name: 'welt',
    lade,
    entlade,
    /** Daten der geladenen Karte oder null. */
    get daten() { return daten; },
    beende() { entlade(); },
  };
}
