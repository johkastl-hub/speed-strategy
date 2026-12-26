// Modul welt: Arena "Neonstadt bei Nacht" und Trainingsparcours.
// Vertrag: ARCHITEKTUR.md, Abschnitt 10.2. Die Karten selbst stehen in arena.js und parcours.js,
// der Werkzeugkasten (Kollision plus Sammelnetze) in bau.js, Himmel und Stadtkulisse in himmel.js,
// das Wegnetz in wegnetz.js.
//
// Bild: je Stoff ein Sammelnetz mit kachelnder Textur aus dem Lager, dazu Neon, Leuchtzeichen, Lichthoefe, Pflanzen,
// Stadtkulisse und ein Instanznetz fuer die Kisten (bau.js, schmuck.js). Ohne Lager (Node, ?lager=aus) bleibt die
// schlichte Fassung aus farbigen Quadern. Kopflos entstehen nur die Kollisionskoerper, die Kisten-Wesen und die
// Kartendaten. Uebertragen aus der Grafikprobe: koerper.js, einbrennen.js, malerei.js.

import * as THREE from 'three';
import { E, MASKE } from '../kern/index.js';
import { istLagergut, eigeneKopie, lager } from '../lager/index.js';
import { erzeugeBaumeister } from './bau.js';
import { baueArena } from './arena.js';
import { baueParcours } from './parcours.js';
import { baueLicht as stelleLichtAuf } from './himmel.js';
import { waehleSpiegel, leereSpiegel } from './einbrennen.js';

/** Eigene Abstimmwerte im Abschnitt welt (der Kern mischt sie vor erzeuge in KONFIG). */
export const ABSTIMMUNG = {
  welt: {
    arena: { deckenHoehe: 30 },                        // unsichtbare Decke: hoeher fliegt niemand
    parcours: { halbX: 12, zSued: 66, zNord: -68, wandHoehe: 16, deckenHoehe: 26, grubenTiefe: 4, podestHoehe: 6 },
    kiste: { fallBeschleunigung: 28, schadenFarbe: '#ff5a3c' },
    wegnetz: { reichweite: 14, halbBreite: 0.55 },
    nebel: { farbe: '#5a3a9a', dichte: 0.0105 },         // Dunst (FogExp2) wie in der Grafikprobe
    licht: {                                           // fuer NeutralToneMapping und Schatten abgestimmt
      himmel: 2.4, mond: 4.0, gegen: 0.8,
      // Ort des Mondlichts relativ zur Kartenmitte. Im Parcours steiler von Norden, sonst laege die Bahn im Schatten ihrer Waende.
      mondVon: { arena: [-30, 60, -42], parcours: [-8, 60, -42] },
    },
    feldPuls: 2.4,                                     // Pulse je Sekunde der Sprungfelder
    // Schoene Fassung: Staerke des eingebrannten Neonlichts, der Lichthoefe, der Naesse am Boden und Grundhelligkeit
    // der Texturen (je 1 = wie abgestimmt, 0 = aus). himmelDrehung: Drehung des Himmelsbilds um die Hochachse.
    schmuck: { backLicht: 1, hoefe: 1, nass: 1, pegel: 1, himmelDrehung: 2.0, himmelHelligkeit: 1.0 },
  },
};

const KARTEN = { arena: baueArena, parcours: baueParcours };

export function erzeuge(ctx) {
  const { konfig, kollision, schaden, ereignisse, zustand, szene } = ctx;
  const P = konfig.palette;

  let daten = null;
  let gruppe = null;
  /** Baumeister der geladenen Karte (Koerper, Kisten, Sprungfelder). */
  let bau = null;
  let materialien = {};
  let kistenNetz = null;
  /** Abschluss des Baumeisters: Lichthoefe, flackernde Hoefe, entsorge(). */
  let abschluss = null;
  /** Eigene Kopie des Himmelsbilds (mit eigener Abbildung), wird beim Entladen entsorgt. */
  let himmelsBild = null;
  let fallende = [];
  let uhr = 0;

  // Arbeitsobjekte (kein Muell in schritt und bild)
  const matrix = new THREE.Matrix4();
  const farbe = new THREE.Color();
  const farbeVoll = new THREE.Color(1, 1, 1);
  const farbeSchaden = new THREE.Color();
  const mitte = { x: 0, y: 0, z: 0 }, halb = { x: 0, y: 0, z: 0 }, delta = { x: 0, y: 0, z: 0 };
  const ergebnis = kollision.neuesBewegungsergebnis();
  const nZerstoert = { pos: { x: 0, y: 0, z: 0 }, halb: { x: 0, y: 0, z: 0 }, wesen: null };

  /** Licht, Himmelslicht und Nebel: stellt himmel.js auf und meldet das Schattenlicht beim Kern an (ctx.zeichner). */
  let licht = null;
  function baueLicht(grenzen, name) {
    licht = stelleLichtAuf(ctx, gruppe, grenzen, konfig.welt.licht.mondVon[name]);
  }

  function holeHimmel() {
    try { return (ctx.lager || lager).textur('himmel.wolken_violett') || null; } catch { return null; }
  }

  function entlade() {
    if (!daten) return;
    const name = daten.name;
    for (const k of bau.koerper) kollision.entferne(k);
    for (const w of bau.alleKisten) schaden.entferne(w);     // lebende und schon zerstoerte, mehrfach ist erlaubt
    bau.kisten.length = 0;
    if (gruppe) {
      szene.remove(gruppe);
      gruppe.traverse((o) => {
        // Lagergut (geteilte Geometrien aus dem Lager) bleibt liegen, nur Eigenes wird entsorgt.
        if (o.geometry && !istLagergut(o.geometry)) o.geometry.dispose();
        if (o.isInstancedMesh) o.dispose();
      });
      for (const m of Object.values(materialien)) if (!istLagergut(m)) m.dispose();
    }
    if (abschluss && abschluss.entsorge) abschluss.entsorge();
    if (himmelsBild) himmelsBild.dispose();
    abschluss = null; himmelsBild = null;
    gruppe = null; bau = null; materialien = {}; kistenNetz = null; fallende = []; licht = null;
    ctx.zeichner.meldeSchattenlicht(null);
    szene.background = null;
    szene.backgroundIntensity = 1;
    szene.fog = null;
    daten = null;
    zustand.welt.name = null;
    zustand.welt.geladen = false;
    ereignisse.sende(E.WELT_ENTLADEN, { name });
  }

  function lade(name) {
    entlade();
    const baueKarte = KARTEN[name];
    if (!baueKarte) throw new Error('Unbekannte Karte "' + name + '". Erlaubt: ' + Object.keys(KARTEN).join(', '));
    gruppe = new THREE.Group();
    gruppe.name = 'welt';
    bau = erzeugeBaumeister(ctx, { mitBild: !ctx.kopflos });
    let neu;
    try {
      neu = baueKarte(ctx, bau);
      const fertig = bau.fertig(gruppe);
      abschluss = fertig;
      materialien = fertig.materialien;
      kistenNetz = fertig.kistenNetz;
      baueLicht(neu.grenzen, name);
    } catch (fehler) {
      // Halb gebaute Karte wieder abraeumen, damit nichts zurueckbleibt.
      for (const k of bau.koerper) kollision.entferne(k);
      for (const w of bau.alleKisten) schaden.entferne(w);
      if (abschluss && abschluss.entsorge) abschluss.entsorge();
      // Scheitert der Bau vor dem Abschluss, sind schon Spiegelflaechen angemeldet und Geometrien gebaut: auch die abraeumen.
      leereSpiegel();
      gruppe.traverse((o) => { if (o.geometry && !istLagergut(o.geometry)) o.geometry.dispose(); if (o.material && o.material.dispose && !istLagergut(o.material)) o.material.dispose(); });
      gruppe = null; bau = null; materialien = {}; kistenNetz = null; licht = null; abschluss = null;
      ctx.zeichner.meldeSchattenlicht(null);
      throw fehler;
    }
    szene.add(gruppe);
    szene.background = new THREE.Color(P.himmelOben);
    // Schoene Fassung: Nachthimmel aus dem Lager als Rundbild. Die Kopie teilt sich das Bild mit dem Lager.
    const himmel = bau.himmelDa ? holeHimmel() : null;
    if (himmel) {
      himmelsBild = eigeneKopie(himmel);
      himmelsBild.mapping = THREE.EquirectangularReflectionMapping;
      himmelsBild.needsUpdate = true;
      szene.background = himmelsBild;
      if (szene.backgroundRotation) szene.backgroundRotation.set(0, konfig.welt.schmuck.himmelDrehung, 0);
      szene.backgroundIntensity = konfig.welt.schmuck.himmelHelligkeit;
    }
    szene.fog = licht.nebel;
    farbeSchaden.set(konfig.welt.kiste.schadenFarbe);
    fallende = [];
    uhr = 0;
    daten = neu;
    zustand.welt.name = name;
    zustand.welt.geladen = true;
    ereignisse.sende(E.WELT_GELADEN, { name, daten });
  }

  function setzeKistenBild(wesen, sichtbar) {
    if (!kistenNetz) return;
    if (sichtbar) matrix.makeTranslation(wesen.pos.x, wesen.pos.y, wesen.pos.z);
    else matrix.makeScale(0, 0, 0);
    kistenNetz.setMatrixAt(wesen.weltNummer, matrix);
    kistenNetz.instanceMatrix.needsUpdate = true;
  }

  // ---- Kisten: Schaden faerbt sie, beim Tod verschwinden Kollision und Bild, Kisten darueber fallen nach ----
  ereignisse.an(E.SCHADEN_ERLITTEN, (d) => {
    const w = d.ziel;
    if (!kistenNetz || !bau || !w || w.art !== 'kiste' || bau.alleKisten[w.weltNummer] !== w || d.getoetet) return;
    const rest = w.leben.max > 0 ? w.leben.wert / w.leben.max : 0;
    farbe.copy(farbeSchaden).lerp(farbeVoll, 0.35 + 0.65 * rest);
    kistenNetz.setColorAt(w.weltNummer, farbe);
    if (kistenNetz.instanceColor) kistenNetz.instanceColor.needsUpdate = true;
  });

  ereignisse.an(E.WESEN_TOT, (d) => {
    const wesen = d.wesen;
    if (!bau || !wesen || wesen.art !== 'kiste') return;
    const i = bau.kisten.indexOf(wesen);
    if (i < 0) return;
    bau.kisten.splice(i, 1);
    const kante = wesen.hoehe, h = kante / 2;
    const x = wesen.pos.x, y = wesen.pos.y, z = wesen.pos.z;
    schaden.entferne(wesen);
    setzeKistenBild(wesen, false);
    const f = fallende.indexOf(wesen);
    if (f >= 0) fallende.splice(f, 1);
    // Was auf dieser Kiste stand, faellt nach.
    for (const o of bau.kisten) {
      if (o.faellt) continue;
      if (Math.abs(o.pos.x - x) < kante && Math.abs(o.pos.z - z) < kante && o.pos.y > y + 0.01 && o.pos.y < y + kante + 0.3) weckeKiste(o);
    }
    nZerstoert.pos.x = x; nZerstoert.pos.y = y + h; nZerstoert.pos.z = z;
    nZerstoert.halb.x = h; nZerstoert.halb.y = h; nZerstoert.halb.z = h;
    nZerstoert.wesen = wesen;
    ereignisse.sende(E.KISTE_ZERSTOERT, nZerstoert);
    nZerstoert.wesen = null;
  });

  /** Laesst eine Kiste fallen, samt allem, was auf ihr steht. */
  function weckeKiste(kiste) {
    if (kiste.faellt) return;
    kiste.faellt = true;
    kiste.fallTempo = 0;
    fallende.push(kiste);
    const kante = kiste.hoehe;
    for (const o of bau.kisten) {
      if (o.faellt) continue;
      if (Math.abs(o.pos.x - kiste.pos.x) < kante && Math.abs(o.pos.z - kiste.pos.z) < kante
        && o.pos.y > kiste.pos.y + 0.01 && o.pos.y < kiste.pos.y + kante + 0.3) weckeKiste(o);
    }
    // Untere zuerst bewegen, damit die oberen auf ihnen landen.
    fallende.sort((a, b) => a.pos.y - b.pos.y);
  }

  function schritt(dt) {
    if (!daten || fallende.length === 0) return;
    const g = konfig.welt.kiste.fallBeschleunigung;
    for (let i = fallende.length - 1; i >= 0; i--) {
      const w = fallende[i];
      const k = w.koerper[0];
      if (!k || w.leben.tot) { w.faellt = false; fallende.splice(i, 1); }
    }
    for (let i = 0; i < fallende.length; i++) {
      const w = fallende[i];
      const k = w.koerper[0];
      const h = w.hoehe / 2;
      w.fallTempo = Math.min(60, w.fallTempo + g * dt);
      mitte.x = w.pos.x; mitte.y = w.pos.y + h; mitte.z = w.pos.z;
      halb.x = h - 0.01; halb.y = h; halb.z = h - 0.01;
      delta.x = 0; delta.y = -w.fallTempo * dt; delta.z = 0;
      kollision.bewege(mitte, halb, delta, { maske: MASKE.FEST, ignoriere: k, aus: ergebnis });
      w.pos.y = ergebnis.mitte.y - h;
      mitte.y = ergebnis.mitte.y;
      kollision.setzeMitte(k, mitte);
      setzeKistenBild(w, true);
      if (ergebnis.boden) { w.faellt = false; w.fallTempo = 0; }
    }
    for (let i = fallende.length - 1; i >= 0; i--) if (!fallende[i].faellt) fallende.splice(i, 1);
  }

  function bild(dtEcht) {
    if (!daten) return;
    uhr += dtEcht;
    // Sprungfelder pulsieren, einzelne Neonzeichen flackern.
    const feld = materialien.feld;
    if (feld) {
      const puls = 0.78 + 0.22 * Math.sin(uhr * konfig.welt.feldPuls * Math.PI * 2);
      feld.color.setScalar(puls);
    }
    const flacker = materialien.flacker;
    if (flacker) {
      const t = uhr * 9;
      const aus = Math.sin(t * 1.3) * Math.sin(t * 0.37 + 1.7) > 0.86 || Math.sin(uhr * 0.9) > 0.985;
      flacker.color.setScalar(aus ? 0.25 : 0.92 + 0.08 * Math.sin(t * 2.1));
    }
    const schein = materialien.schein;
    if (schein) schein.color.setScalar(0.9 + 0.1 * Math.sin(uhr * 1.7));
    // Schoene Fassung: Lichthoefe zur Kamera drehen, flackernde Hoefe dimmen, Spiegelbilder fuer den nassen Boden waehlen.
    if (abschluss && abschluss.hoefe && ctx.kamera) {
      if (flacker) for (const h of abschluss.flackerHoefe) abschluss.hoefe.setzeStaerke(h.nr, h.staerke * flacker.color.r);
      abschluss.hoefe.richte(ctx.kamera);
      waehleSpiegel(ctx.kamera);
    }
  }

  return {
    name: 'welt',
    lade,
    entlade,
    /** Kartendaten der geladenen Karte oder null. */
    get daten() { return daten; },
    /** Die Gruppe mit allem Sichtbaren der Karte (nur lesen) oder null. */
    get gruppe() { return gruppe; },
    beende() { entlade(); },
    schritt,
    bild,
  };
}
