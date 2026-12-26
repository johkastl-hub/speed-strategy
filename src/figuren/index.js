// figuren: Bibliothek fuer kantige stilisierte Figuren aus Grundkoerpern (ARCHITEKTUR.md, Abschnitt 10.4).
// Spielfigur nach Charakter-Einstellungen, Gegnerrollen, Endgegner, Zieldummy und die Hologramm-Variante.
// Reine Bibliothek: kein erzeuge(ctx), kein DOM. Laeuft auch kopflos.
//
// Zwei Fassungen jeder Figur (ausser der Spielfigur des Charakter-Editors, die bleibt aus Grundkoerpern):
//   Skelettfigur (skelett.js)  die erzeugte Figur aus dem Lager mit Knochen und Bewegungen. Nur im Browser.
//   Quaderfigur (diese Datei, mensch.js, koloss.js, dummy.js)  in Node, mit ?lager=aus und wenn die Datei fehlt.
// Beide haben dieselbe Schnittstelle und dieselben Zahlen fuer die Simulation (zonen, muendung, hoehe).
//
// Aufbau einer menschlichen Figur (hoechstens sechs Netze, also sechs Zeichenaufrufe):
//   objekt (Gruppe, gehoert dem Aufrufer: Position, Drehung)
//     wurzel (Massstab, Treffer-Ruck, Umfallen)
//       haltung (Wippen beim Laufen)
//         rumpf (Netz, mit Kopf) > armL, armR, leucht
//         beinL, beinR

import * as THREE from 'three';
import { KONFIG, PALETTE, daempfe, mischeZahl } from '../kern/index.js';
import { nimmMaterial, gibMaterial, nimmBauteile, gibBauteile, entsorgeTeile } from './bau.js';
import { baueMensch, planSpieler, planGegner, BEZUGSHOEHE, HUEFTE, SCHULTER, ARM_ANLEGEN } from './mensch.js';
import { erzeugeKoloss } from './koloss.js';
import { erzeugeDummy } from './dummy.js';
import { erzeugeSkelettFigur, fuelleVorrat, leereVorrat, waermeVor, zeichneVorab, skelettStand, hatSkelett, SKELETT_WERTE } from './skelett.js';
import { GANG_GRUND, waehleBewegung, neueWahl, tempoTabelle, sturzNach, istUnten, BEWEGUNGEN } from './gangart.js';

export { fuelleVorrat, leereVorrat, waermeVor, zeichneVorab, skelettStand, hatSkelett, waehleBewegung, neueWahl, tempoTabelle, sturzNach, istUnten, BEWEGUNGEN };

/** Alle Figurenarten. */
export const FIGUR_ARTEN = Object.freeze(['spieler', 'stuermer', 'scharfschuetze', 'flankierer', 'endgegner', 'dummy', 'hologramm']);

/** Abstimmwerte des Abschnitts figuren (der Kern mischt sie in KONFIG). */
export const ABSTIMMUNG = {
  figuren: {
    hologrammDeckkraft: 0.42,   // Deckkraft der Hologramm-Flaechen
    sterbeDauer: 0.55,          // s, so lange faellt eine Quaderfigur um
    bewegung: Object.assign({}, GANG_GRUND),   // Zuordnung von Zustand zu Bewegung der Skelettfigur (gangart.js)
    // Muendung im Anschlag bei 1,85 m Koerperhoehe, relativ zum Fusspunkt (Blick nach -Z). An der Skelettfigur mit
    // dem Gewehr in der Hand gemessen (figur.messeMuendung im Browser) und hier als Zahl festgehalten, damit die
    // Simulation in Node und im Browser dieselbe Muendung hat. Gilt fuer beide Fassungen der Figur.
    muendung: { stuermer: [0.29, 1.44, -0.85], scharfschuetze: [0.27, 1.44, -1.2], flankierer: [0.3, 1.43, -0.76] },
    ...SKELETT_WERTE,
  },
};
const MUENDUNG_BEZUG = 1.85;

const wert = (w, ersatz) => (w === undefined ? ersatz : w);

function bauHolo() {
  return new THREE.MeshBasicMaterial({
    color: PALETTE.hologramm, transparent: true, depthWrite: false,
    opacity: wert(KONFIG.figuren.hologrammDeckkraft, 0.42),
  });
}
function bauHoloHell() {
  return new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, depthWrite: false, opacity: 0.85 });
}

/** Gemessene Muendung der Art aus KONFIG.figuren.muendung, auf die Hoehe umgerechnet. Ohne Eintrag null. */
function muendungVon(art, hoehe) {
  const m = (KONFIG.figuren.muendung || ABSTIMMUNG.figuren.muendung)[art];
  if (!m) return null;
  const f = hoehe / MUENDUNG_BEZUG;
  return { x: m[0] * f, y: m[1] * f, z: m[2] * f };
}

function erzeugeMensch(angaben) {
  const art = angaben.art;
  const rolle = KONFIG.gegner.rollen[art];
  const hoehe = angaben.hoehe || (rolle ? rolle.hoehe : KONFIG.figuren.grundHoehe);
  const k = hoehe / BEZUGSHOEHE;
  const holo = art === 'hologramm';
  const eigen = art === 'spieler' || holo;         // eigene Geometrie je Figur (haengt am Charakter)
  const schluessel = eigen ? null : 'mensch:' + art;
  let teile = eigen ? baueMensch(planSpieler(angaben.charakter)) : nimmBauteile(schluessel, () => baueMensch(planGegner(art)));

  const matNamen = holo ? ['holo', 'holoHell'] : ['fest', 'leucht', 'blitz'];
  const matFest = holo ? nimmMaterial('holo', bauHolo) : nimmMaterial('fest');
  const matLeucht = holo ? nimmMaterial('holoHell', bauHoloHell) : nimmMaterial('leucht');
  const matBlitz = holo ? null : nimmMaterial('blitz');

  const objekt = new THREE.Group();
  objekt.name = 'figur:' + art;
  const wurzel = new THREE.Group();
  wurzel.scale.setScalar(k);
  const haltung = new THREE.Group();
  const rumpf = new THREE.Mesh(teile.rumpf, matFest);
  rumpf.position.set(0, HUEFTE, 0);
  const armL = new THREE.Mesh(teile.armL, matFest), armR = new THREE.Mesh(teile.armR, matFest);
  const beinL = new THREE.Mesh(teile.beinL, matFest), beinR = new THREE.Mesh(teile.beinR, matFest);
  const leucht = new THREE.Mesh(teile.leucht || teile.rumpf, matLeucht);
  rumpf.add(armL, armR, leucht);
  haltung.add(rumpf, beinL, beinR);
  wurzel.add(haltung);
  objekt.add(wurzel);
  const feste = [rumpf, armL, armR, beinL, beinR];

  function ordneAn() {
    rumpf.geometry = teile.rumpf; armL.geometry = teile.armL; armR.geometry = teile.armR;
    beinL.geometry = teile.beinL; beinR.geometry = teile.beinR;
    leucht.visible = !!teile.leucht;
    if (teile.leucht) leucht.geometry = teile.leucht;
    armL.position.set(-teile.schulterX, SCHULTER - HUEFTE, 0);
    armR.position.set(teile.schulterX, SCHULTER - HUEFTE, 0);
    beinL.position.set(-teile.hueftX, HUEFTE, 0);
    beinR.position.set(teile.hueftX, HUEFTE, 0);
  }
  ordneAn();

  const hb = rolle ? rolle.halbBreite : KONFIG.spieler.halbBreite;
  const kopfH = hoehe * KONFIG.gegner.kopfAnteil;
  const hatWaffe = teile.hatWaffe, zweihand = teile.zweihand;

  // Zustand der Animation
  let basis = 'stehen', zeit = 0, phase = 0, lauf = 0, anlegen = 0, kick = 0, ruck = 0, blitz = 0, blitzAn = false;
  let totMix = 0, totSeite = 0;

  const figur = {
    art,
    objekt,
    hoehe,
    /** Trefferzonen relativ zum Fusspunkt (unverdreht), passend zum Bild. */
    zonen: {
      koerper: { mitte: { x: 0, y: (hoehe - kopfH) / 2, z: 0 }, halb: { x: hb, y: (hoehe - kopfH) / 2, z: hb } },
      kopf: { mitte: { x: 0, y: hoehe - kopfH / 2, z: 0 }, halb: { x: 0.17 * k, y: kopfH / 2, z: 0.17 * k } },
    },
    /** Muendung im Anschlag relativ zum Fusspunkt (unverdreht, Blick nach -Z). */
    muendung: muendungVon(art, hoehe) || { x: teile.muendung.x * k, y: teile.muendung.y * k, z: teile.muendung.z * k },
    animation: 'stehen',

    /**
     * Wechselt die Animation: 'stehen' | 'laufen' | 'schiessen' | 'treffer' | 'tot'.
     * 'treffer' ist ein kurzer Blitz mit Ruck ueber der laufenden Animation.
     * 'schiessen' legt an und gibt bei jedem Aufruf einen Rueckstoss (optionen.rueckstoss === false: nur anlegen).
     * 'tot': optionen.seite (-1 bis 1) kippt die Figur beim Fallen etwas zur Seite.
     */
    setzeAnimation(name, optionen) {
      if (name === 'treffer') { blitz = wert(KONFIG.figuren.trefferBlitz, 0.12); ruck = 1; this.animation = 'treffer'; return; }
      if (name === 'tot') { basis = 'tot'; totSeite = (optionen && optionen.seite) || 0; }
      else if (name === 'schiessen') { basis = 'schiessen'; if (!optionen || optionen.rueckstoss !== false) kick = 1; }
      else if (name === 'laufen') basis = 'laufen';
      else { basis = 'stehen'; name = 'stehen'; }
      this.animation = name;
    },

    /** Schreibt die Animation fort. optionen.tempo (m/s) treibt die Beine; ohne Angabe gilt beim Laufen 6 m/s. */
    aktualisiere(dt, optionen) {
      zeit += dt;
      const tot = basis === 'tot';
      let tempo = optionen && optionen.tempo !== undefined ? optionen.tempo : (basis === 'laufen' ? 6 : 0);
      if (basis === 'stehen' || tot) tempo = 0;
      lauf = daempfe(lauf, tempo > 0.4 ? Math.min(1, 0.35 + tempo / 9) : 0, 10, dt);
      phase += dt * (3 + tempo * 0.8);
      anlegen = daempfe(anlegen, basis === 'schiessen' ? 1 : 0, 14, dt);
      kick = daempfe(kick, 0, 16, dt);
      ruck = daempfe(ruck, 0, 12, dt);
      totMix = tot ? Math.min(1, totMix + dt / wert(KONFIG.figuren.sterbeDauer, 0.55)) : 0;

      const schwung = wert(KONFIG.figuren.laufSchwung, 0.9) * lauf;
      const sn = Math.sin(phase);
      beinL.rotation.x = sn * schwung;
      beinR.rotation.x = -sn * schwung;
      haltung.position.y = Math.abs(Math.cos(phase)) * 0.05 * lauf;
      rumpf.rotation.x = -0.2 * lauf * (1 - anlegen) + kick * 0.05;
      rumpf.rotation.y = sn * 0.12 * lauf * (1 - anlegen);
      rumpf.rotation.z = Math.sin(zeit * 1.6) * 0.012 + sn * 0.03 * lauf;

      // Arme: schwingen gegengleich zu den Beinen, mit Waffe ruhiger; im Anschlag liegt die Waffe waagerecht.
      const armSchwung = sn * schwung * (hatWaffe ? 0.3 : 0.85);
      const ruheR = hatWaffe ? 0.3 : 0.05, ruheL = zweihand ? 0.55 : (hatWaffe ? 0.1 : 0.05);
      const zielR = hatWaffe ? ARM_ANLEGEN + kick * 0.18 : 1.25 + kick * 0.15;
      const zielL = zweihand ? ARM_ANLEGEN + 0.2 : (hatWaffe ? 0.25 : ruheL);
      armR.rotation.x = mischeZahl(ruheR + armSchwung, zielR, anlegen);
      armL.rotation.x = mischeZahl(ruheL - armSchwung, zielL, anlegen);
      armL.rotation.y = zweihand ? -0.5 * (0.3 + 0.7 * anlegen) : 0;

      if (tot) {
        const e = 1 - (1 - totMix) * (1 - totMix);
        wurzel.rotation.x = e * 1.5;
        wurzel.rotation.z = totSeite * e * 0.3;
        wurzel.position.y = e * 0.13 * k;
        armL.rotation.z = -e;
        armR.rotation.z = e;
        beinL.rotation.x = e * 0.15;
        beinR.rotation.x = -e * 0.1;
      } else {
        wurzel.rotation.x = ruck * 0.1;
        wurzel.rotation.z = 0;
        wurzel.position.y = 0;
        armL.rotation.z = 0;
        armR.rotation.z = 0;
      }

      if (holo) {
        // Bildstoerung: seltenes kurzes Springen des Bildes (ohne Zufall, damit Laeufe wiederholbar bleiben)
        const g = Math.sin(zeit * 37.1) * Math.sin(zeit * 11.3);
        wurzel.position.x = g > 0.9 ? 0.04 : (g < -0.92 ? -0.03 : 0);
        wurzel.scale.y = k * (g > 0.95 ? 1.03 : 1);
      }

      if (blitz > 0) {
        blitz -= dt;
        if (matBlitz && !blitzAn) { for (const n of feste) n.material = matBlitz; blitzAn = true; }
        if (blitz <= 0) {
          if (blitzAn) { for (const n of feste) n.material = matFest; blitzAn = false; }
          if (this.animation === 'treffer') this.animation = basis;
        }
      }
    },

    /** Farben und Teile neu (wirkt bei 'spieler' und 'hologramm'). */
    setzeCharakter(charakter) {
      if (!eigen) return;
      const alt = teile;
      teile = baueMensch(planSpieler(charakter));
      ordneAn();
      entsorgeTeile(alt);
    },

    /** Gibt Geometrien und Materialien frei. Danach die Figur nicht mehr benutzen. */
    entsorge() {
      if (objekt.parent) objekt.parent.remove(objekt);
      if (eigen) entsorgeTeile(teile); else gibBauteile(schluessel);
      for (const name of matNamen) gibMaterial(name);
    },
  };
  return figur;
}

function erzeugeQuaderFigur(angaben) {
  if (angaben.art === 'endgegner') return erzeugeKoloss(angaben);
  if (angaben.art === 'dummy') return erzeugeDummy(angaben);
  return erzeugeMensch(angaben);
}

// Zahlen der Simulation je Art und Hoehe (zonen, muendung, hoehe). Sie kommen aus der Quaderfigur, damit beide
// Fassungen garantiert dieselben haben. Einmal je Art und Hoehe gerechnet, danach nur noch nachgeschlagen.
const masseTabelle = new Map();
function masseVon(angaben) {
  const rolle = KONFIG.gegner.rollen[angaben.art];
  const hoehe = angaben.hoehe || (rolle ? rolle.hoehe : KONFIG.figuren.grundHoehe);
  const schluessel = angaben.art + '|' + hoehe;
  let m = masseTabelle.get(schluessel);
  if (!m) {
    const q = erzeugeQuaderFigur({ art: angaben.art, hoehe });
    m = { hoehe: q.hoehe, zonen: JSON.parse(JSON.stringify(q.zonen)), muendung: { x: q.muendung.x, y: q.muendung.y, z: q.muendung.z } };
    q.entsorge();
    masseTabelle.set(schluessel, m);
  }
  // Jede Figur bekommt eigene Tabellen: Aufrufer duerfen sie behalten und veraendern.
  return { hoehe: m.hoehe, zonen: JSON.parse(JSON.stringify(m.zonen)), muendung: { x: m.muendung.x, y: m.muendung.y, z: m.muendung.z } };
}

// Quaderfiguren vorhalten: Der Koloss bleibt auch im Browser eine Quaderfigur. Seine Materialien entstehen sonst erst,
// wenn er in Welle 5 ins Bild kommt (gemessen: drei neue Shaderprogramme, ein Bild von 150 bis 220 ms), und vergehen
// wieder, wenn er entfernt wird. Deshalb haelt gegner je Runde eine Figur bereit, die nie in der Szene haengt: Sie
// haelt die geteilten Materialien am Leben, und ihre Programme werden einmal fuer das Licht der Szene uebersetzt.
let quaderVorhalt = null;

/**
 * Haelt die Quaderfigur des Kolosses bereit und uebersetzt ihre Shader vorab. In Node (ohne renderer) wird nur
 * gehalten, nichts uebersetzt. Mehrfacher Aufruf ist erlaubt.
 * @returns {number} Zahl der vorab eingerichteten Netze
 */
export function halteQuaderBereit(renderer, kamera, szene) {
  if (!quaderVorhalt) quaderVorhalt = erzeugeQuaderFigur({ art: 'endgegner' });
  if (!renderer || !kamera || !szene || typeof renderer.compile !== 'function') return 0;
  let n = 0;
  quaderVorhalt.objekt.traverse((o) => { if (o.isMesh) n++; });
  renderer.compile(quaderVorhalt.objekt, kamera, szene);
  return n;
}

/** Gibt die vorgehaltene Quaderfigur wieder frei (Ende der Runde). */
export function gibQuaderFrei() {
  if (!quaderVorhalt) return;
  const figur = quaderVorhalt;
  quaderVorhalt = null;
  figur.entsorge();
}

/**
 * Baut eine Figur. Ursprung am Fusspunkt, Blick nach -Z, Hoehe in Metern.
 * Im Browser mit geladenem Lager die Skelettfigur, sonst die Quaderfigur (gleiche Schnittstelle, gleiche Zahlen).
 * @param {{ art: string, charakter?: object, hoehe?: number, quader?: boolean }} angaben
 *   art: eine der FIGUR_ARTEN. charakter: zustand.charakter (fuer 'spieler' und die Quaderfassung von 'hologramm').
 *   hoehe: Standard ist die Rollenhoehe aus KONFIG.gegner.rollen[art].hoehe, sonst figuren.grundHoehe.
 *   quader: true erzwingt die Quaderfigur.
 */
export function erzeugeFigur(angaben) {
  const art = angaben ? angaben.art : undefined;
  if (FIGUR_ARTEN.indexOf(art) < 0) throw new Error('Unbekannte Figurenart "' + art + '". Erlaubt: ' + FIGUR_ARTEN.join(', '));
  if (art !== 'spieler' && !angaben.quader && hatSkelett(art)) {
    const figur = erzeugeSkelettFigur(angaben, masseVon(angaben));
    if (figur) return figur;
  }
  return erzeugeQuaderFigur(angaben);
}
