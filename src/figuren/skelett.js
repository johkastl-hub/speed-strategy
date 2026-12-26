// Skelettfigur: die erzeugte Figur "Stuermer" aus dem Lager mit Knochen und zehn Bewegungen (Grafikplan 7.8).
// Dieselbe Schnittstelle wie die Quaderfigur (index.js). Gibt es die Datei nicht (Node, ?lager=aus, Datei fehlt),
// liefert erzeugeSkelettFigur null und index.js baut die Quaderfigur.
//
// Aufbau einer Figur (drei Zeichenaufrufe: Figur, Gewehr, Bodenfleck):
//   objekt (Gruppe, gehoert dem Aufrufer: Position, Drehung)
//     dreh (Massstab nach Rolle, Drehung der Beine in Laufrichtung, Treffer-Ruck)
//       halter (Kopie aus lager.klone: Fusspunkt im Ursprung, Blick nach -Z)
//         ... Knochen RightHand > griff > Gewehr (Sparfassung aus dem Lager)
//     fleck (weicher Bodenfleck, folgt der Huefte)
//
// Regeln:
//   - Die Simulation haengt nie am Bild: zonen, muendung und hoehe kommen als Zahlen von index.js (masseVon).
//   - Geometrie, Textur und Bewegungen gehoeren dem Lager und sind geteilt. Eigene Materialien je Rolle sind geteilt.
//   - Koerper (Kopie, Mischer, Gewehr) kommen aus einem Vorrat und gehen beim Entsorgen dorthin zurueck:
//     beim Erscheinen eines Gegners wird nichts geladen und nichts uebersetzt.
//   - Je Bild wird nichts angelegt.

import * as THREE from 'three';
import { KONFIG, PALETTE, daempfe } from '../kern/index.js';
import { lager, eigeneKopie, fleckMaterial } from '../lager/index.js';
import { waehleBewegung, neueWahl, tempoTabelle, istUnten, sturzNach, BEWEGUNGEN, GANG_GRUND } from './gangart.js';

const KENNUNG = 'figur.stuermer', WAFFE = 'waffe.gewehr';
const BEZUG = 1.85;                 // Hoehe der Figur im Lager
const RUMPF = ['Spine02', 'Spine01', 'Spine'];      // von der Huefte nach oben (im meshyrig sitzt Spine02 unten)
const ARM = ['RightShoulder', 'RightArm', 'RightForeArm', 'RightHand'];
const UNTEN = 0, OBEN = 1;
const LEER = Object.freeze({});
const wert = (w, ersatz) => (w === undefined ? ersatz : w);
const klemme = (w, a, b) => (w < a ? a : (w > b ? b : w));

/** Abstimmwerte der Skelettfigur (index.js reicht sie als ABSTIMMUNG.figuren weiter). */
export const SKELETT_WERTE = {
  uebergang: 0.15,            // s, weicher Wechsel zwischen zwei Bewegungen
  // m bis zur Kamera: ab hier die Sparfassung der Figur (5.000 statt 15.000 Dreiecke). Die Grafikprobe schaltete bei
  // 14 m. Im Spiel braucht die Arena allein schon rund 270.000 der 500.000 Dreiecke, mit 13 Gegnern bei 14 m waren es
  // 477.000. Auf Fotos aus 9 m, 6 m und 2,6 m ist zwischen beiden Fassungen kein Unterschied zu sehen, deshalb 9 m.
  fernAb: 9,
  fernZurueck: 8,             // m: erst darunter wieder die volle Fassung
  gewehrFernAb: 5,            // m: ab hier die Sparfassung des Gewehrs (2.500 statt 12.000 Dreiecke), zurueck unter 4 m
  // m waagerecht zwischen Kamera und Figurenachse: Darunter steht die Kamera im Koerper (Gegner haben keine Kollision
  // mit dem Spieler) und die Figur fuellte das ganze Bild mit ihren Flaechen von innen. Dann wird sie kurz nicht
  // gezeichnet, der Bodenfleck bleibt. Wieder sichtbar ab nahZurueck.
  nahWeg: 0.45,
  nahZurueck: 0.6,
  // s im Clip: Hier beginnt eine Sterbebewegung. Der Sturz nach hinten taumelt in der Datei erst 1,5 s lang aufrecht
  // mit ausgebreiteten Armen, bevor die Figur faellt. Im Spiel stand ein Toter deshalb ueber eine Sekunde lang noch
  // da (Foto o_tod_900). Mit dem spaeteren Einstieg faellt er nach rund 0,5 s und liegt nach gut einer Sekunde.
  sturzStart: { sturz_hinten: 0.95, sturz_vorn: 0 },
  trefferDauer: 0.5,          // s, so lange zuckt der Oberkoerper nach einem Treffer
  trefferTempo: 1.5,          // Abspieltempo der Trefferbewegung
  fleckKante: 1.5,            // m, Kantenlaenge des Bodenflecks bei 1,85 m
  vorratMax: 24,              // so viele Koerper bleiben hoechstens im Vorrat liegen
  gewehrVor: 0.245,           // m, Mitte des Gewehrs vor der rechten Hand (Rezept der Grafikprobe)
  gewehrHoch: 0.07,           // m, Mitte des Gewehrs ueber der Linie der Haende
  rueckstoss: 0.035,          // m, so weit schlaegt das Gewehr beim Schuss zurueck
  // Aussehen je Art. ton: Farbe, die das Rot der Ruestung ersetzt (null = Farben der Datei). grau: Anteil Entfaerbung.
  // hell: Helligkeit. gewehr: Laenge des Gewehrs als Faktor (0 = keines). starr: steht still (Zieldummy).
  aussehen: {
    stuermer: { ton: null, grau: 0, hell: 1, gewehr: 1 },
    scharfschuetze: { ton: PALETTE.neonGelb, grau: 0, hell: 0.95, gewehr: 1.5 },
    flankierer: { ton: PALETTE.neonMagenta, grau: 0, hell: 1, gewehr: 0.9 },
    dummy: { ton: null, grau: 1, hell: 1.15, gewehr: 0, starr: true },
    hologramm: { ton: null, grau: 1, hell: 1.5, gewehr: 1, holo: true },
  },
};
const W = (name) => wert(KONFIG.figuren && KONFIG.figuren[name], SKELETT_WERTE[name]);

// Faerbt die Farbtextur im Shader um: Rot wird zur Rollenfarbe, dazu Entfaerben, Helligkeit und der Trefferblitz.
// Ein Programm fuer alle Rollen (die Unterschiede sind Uniformen), deshalb wird nur einmal uebersetzt.
const SHADER_KOPF = `
uniform vec3 uTon; uniform float uTonAnteil; uniform float uGrau; uniform float uHell; uniform float uBlitz;
vec3 faerbeFigur( vec3 c ) {
	float spitze = max( c.r, max( c.g, c.b ) );
	float rot = smoothstep( 0.55, 0.8, ( c.r - max( c.g, c.b ) ) / max( c.r, 0.001 ) );
	c = mix( c, uTon * spitze, rot * uTonAnteil );
	c = mix( c, vec3( dot( c, vec3( 0.299, 0.587, 0.114 ) ) ), uGrau );
	return c * uHell;
}
#include <common>`;
const SHADER_FARBE = `
#ifdef USE_MAP
	vec4 sampledDiffuseColor = texture2D( map, vMapUv );
	sampledDiffuseColor.rgb = faerbeFigur( sampledDiffuseColor.rgb );
	diffuseColor *= sampledDiffuseColor;
#endif`;
const SHADER_LEUCHT = `
#ifdef USE_EMISSIVEMAP
	totalEmissiveRadiance *= faerbeFigur( texture2D( emissiveMap, vEmissiveMapUv ).rgb );
#endif
totalEmissiveRadiance += vec3( uBlitz );`;

let werk = null, gescheitert = false, zaehler = 0;
const _q = new THREE.Quaternion(), _qP = new THREE.Quaternion(), _qI = new THREE.Quaternion(), _qF = new THREE.Quaternion();
const _v = new THREE.Vector3(), _a = new THREE.Vector3(), _b = new THREE.Vector3();

function knochenVon(halter) {
  const knochen = {};
  let netz = null;
  halter.traverse((o) => { if (o.isSkinnedMesh && !netz) netz = o; if (o.isBone && !knochen[o.name]) knochen[o.name] = o; });
  return { knochen, netz };
}

/** Einmalige Vorbereitung: Bewegungen in zwei Schichten teilen, Lage des Gewehrs in der Hand, Huellkugel. */
function baueWerk(stueck) {
  const teil = {}, amOrt = {};
  for (const c of stueck.eintrag.clips || []) amOrt[c.name] = !!c.amOrt;
  const wurzelSpur = (stueck.wurzelKnochen || 'Hips') + '.position';
  // Bewegungen am Ort stehen genau ueber dem Fusspunkt. Die Kampfhaltung der Datei steht 42 cm daneben: Die Figur
  // stuende sonst neben ihren Trefferzonen. Die Spur des Lagers bleibt unberuehrt, hier entsteht eine eigene.
  const mittig = (spur) => {
    const werte = Float32Array.from(spur.values);
    for (let i = 0; i < werte.length; i += 3) { werte[i] = 0; werte[i + 2] = 0; }
    return new THREE.VectorKeyframeTrack(spur.name, spur.times, werte);
  };
  for (const name of BEWEGUNGEN) {
    const c = stueck.clips[name];
    if (!c) continue;
    teil[name] = [
      new THREE.AnimationClip(name + '|unten', c.duration, c.tracks.filter((t) => istUnten(t.name)).map((t) => (amOrt[name] && t.name === wurzelSpur ? mittig(t) : t))),
      new THREE.AnimationClip(name + '|oben', c.duration, c.tracks.filter((t) => !istUnten(t.name))),
    ];
  }
  if (!teil.stehen) throw new Error('die Bewegung "stehen" fehlt');
  const einmal = {};
  for (const c of stueck.eintrag.clips || []) einmal[c.name] = !!c.einmal;

  const probe = lager.klone(KENNUNG);
  probe.updateMatrixWorld(true);
  const { knochen, netz } = knochenVon(probe);
  const kette = ['Hips'].concat(RUMPF, ARM);
  for (let i = 0; i < kette.length; i++) {
    const b = knochen[kette[i]];
    if (!b || (i > 0 && b.parent !== knochen[kette[i - 1]])) throw new Error('das Skelett hat nicht die erwartete Kette ' + kette.join(' > '));
  }
  if (!netz || !knochen.LeftHand || !knochen.LeftForeArm) throw new Error('Netz oder linke Hand fehlt');
  const hueftEltern = knochen.Hips.parent;
  const w = {
    stueck, teil, einmal, tempoVon: tempoTabelle(stueck.eintrag), material: netz.material,
    geoVoll: netz.geometry, geoFern: null,
    qK: hueftEltern.getWorldQuaternion(new THREE.Quaternion()),      // Drehung ueber der Huefte (fest)
    mK: hueftEltern.matrixWorld.clone(),                              // bringt Knochenorte in den Rahmen der Figur
    kugel: null, gewehr: null, griffQ: new THREE.Quaternion(), griffP: new THREE.Vector3(), griffMass: 1, griffRueck: new THREE.Vector3(),
    materialien: new Map(), vorrat: [], lebend: 0, fleckGeo: null,
  };
  const fern = stueck.fassungen && stueck.fassungen.fern;
  if (fern && fern.geometrien[netz.userData.lagerNetz]) w.geoFern = fern.geometrien[netz.userData.lagerNetz];
  // Huellkugel im Rahmen des Netzes: gross genug fuer jede Bewegung, auch fuer den Sturz (bis 1,3 m neben dem Fusspunkt)
  const mitte = new THREE.Vector3(0, 0.9, 0).applyMatrix4(new THREE.Matrix4().copy(netz.matrixWorld).invert());
  w.kugel = new THREE.Sphere(mitte, 2.6 / netz.matrixWorld.getMaxScaleOnAxis());

  // Gewehr in der Hand (Rezept der Grafikprobe): in der Schusshaltung liegt es auf der Linie von der rechten zur linken Hand.
  const gewehr = lager.hole(WAFFE);
  if (gewehr && gewehr.objekt) {
    const zielClip = stueck.clips[wert(KONFIG.figuren.bewegung && KONFIG.figuren.bewegung.zielClip, GANG_GRUND.zielClip)] || stueck.clips.vor_schiessen;
    const mischer = new THREE.AnimationMixer(probe);
    if (zielClip) { mischer.clipAction(zielClip).play(); mischer.update(0); }
    probe.updateMatrixWorld(true);
    const handOrt = (hand, unterarm, aus) => {
      knochen[hand].getWorldPosition(aus); knochen[unterarm].getWorldPosition(_v);
      return aus.add(_v.subVectors(aus, _v).normalize().multiplyScalar(0.08));
    };
    const pR = handOrt('RightHand', 'RightForeArm', new THREE.Vector3()), pL = handOrt('LeftHand', 'LeftForeArm', new THREE.Vector3());
    const vor = pL.clone().sub(pR).normalize();
    const hoch = new THREE.Vector3(0, 1, 0).addScaledVector(vor, -vor.y).normalize();
    const seit = new THREE.Vector3().crossVectors(hoch, vor.clone().negate());
    const qWelt = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(seit, hoch, vor.clone().negate()));
    const mitteWelt = pR.clone().addScaledVector(vor, W('gewehrVor')).addScaledVector(hoch, W('gewehrHoch'));
    const hand = knochen.RightHand;
    w.griffQ.copy(hand.getWorldQuaternion(new THREE.Quaternion()).invert()).multiply(qWelt);
    w.griffP.copy(hand.worldToLocal(mitteWelt.clone()));
    w.griffMass = 1 / hand.getWorldScale(new THREE.Vector3()).x;
    w.griffRueck.set(0, 0, 1).applyQuaternion(w.griffQ).multiplyScalar(w.griffMass);     // ein Meter nach hinten, im Rahmen der Hand
    const m = gewehr.eintrag.muendung || [0, 0, -(gewehr.eintrag.laenge || 0.74) / 2];
    w.gewehr = { muendung: new THREE.Vector3(m[0], m[1], m[2]), laenge: gewehr.eintrag.laenge || 0.74 };
    mischer.stopAllAction(); mischer.uncacheRoot(probe);
  }
  lager.gibFrei(probe);
  return w;
}

function holeWerk() {
  if (werk || gescheitert) return werk;
  const stueck = lager.hole(KENNUNG);
  if (!stueck || !stueck.skelett || !stueck.objekt) return null;
  try { werk = baueWerk(stueck); } catch (f) {
    gescheitert = true;
    console.error('figuren: Die Skelettfigur laesst sich nicht bauen (' + ((f && f.message) || f) + '). Es bleibt bei den Quaderfiguren.');
  }
  return werk;
}

/** Geteiltes Material einer Art (blitz: die helle Fassung fuer den Trefferblitz). Bleibt bis leereVorrat liegen. */
function materialVon(w, art, blitz) {
  const A = W('aussehen')[art];
  const schluessel = art + (blitz ? '|blitz' : '');
  let m = w.materialien.get(schluessel);
  if (m) return m;
  if (A.holo) {
    m = new THREE.MeshBasicMaterial({
      map: w.material.map, color: PALETTE.hologramm, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      opacity: wert(KONFIG.figuren.hologrammDeckkraft, 0.42), side: w.material.side,
    });
  } else {
    m = eigeneKopie(w.material);
  }
  m.name = 'figur:skelett:' + schluessel;
  const uniformen = {
    uTon: { value: new THREE.Color(A.ton || '#ffffff') }, uTonAnteil: { value: A.ton ? 1 : 0 },
    uGrau: { value: A.grau || 0 }, uHell: { value: wert(A.hell, 1) }, uBlitz: { value: blitz ? 0.5 : 0 },
  };
  m.userData.uniformen = uniformen;
  m.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniformen);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', SHADER_KOPF)
      .replace('#include <map_fragment>', SHADER_FARBE)
      .replace('#include <emissivemap_fragment>', SHADER_LEUCHT);
  };
  m.customProgramCacheKey = () => 'figur-ton';
  w.materialien.set(schluessel, m);
  return m;
}

/** Ein Koerper: Kopie der Figur mit eigenem Skelett, Mischer, Gewehr in der Hand und Bodenfleck. */
function baueKoerper(w) {
  const halter = lager.klone(KENNUNG);
  const { knochen, netz } = knochenVon(halter);
  netz.frustumCulled = true;
  netz.boundingSphere = w.kugel;
  const dreh = new THREE.Group();
  dreh.name = 'figur:dreh';
  dreh.add(halter);
  if (!w.fleckGeo) { w.fleckGeo = new THREE.PlaneGeometry(1, 1); w.fleckGeo.rotateX(-Math.PI / 2); }
  const fleck = new THREE.Mesh(w.fleckGeo, fleckMaterial());
  fleck.name = 'figur:fleck';
  fleck.renderOrder = 2;
  const k = {
    halter, dreh, fleck, netz, knochen, mischer: new THREE.AnimationMixer(halter), aktionen: new Map(),
    griff: null, gewehr: null, gewehrMaterial: null, gewehrNetze: [],
    rumpf: RUMPF.map((n) => knochen[n]), arm: ARM.map((n) => knochen[n]),
    roh: RUMPF.map(() => new THREE.Quaternion()), verdreht: RUMPF.map(() => new THREE.Quaternion()),
  };
  if (w.gewehr) {
    const gewehr = lager.klone(WAFFE, 'hand');
    if (gewehr) {
      k.griff = new THREE.Group();
      k.griff.name = 'figur:griff';
      k.griff.add(gewehr);
      knochen.RightHand.add(k.griff);
      k.gewehr = gewehr;
      gewehr.traverse((o) => { if (o.isMesh) { k.gewehrNetze.push(o); o.castShadow = false; } });
      k.gewehrMaterial = k.gewehrNetze.length ? k.gewehrNetze[0].material : null;
    }
  }
  return k;
}

function gibKoerperFrei(w, k) {
  k.mischer.stopAllAction();
  k.mischer.uncacheRoot(k.halter);
  k.netz.material = w.material;                     // Lagergut zurueck, damit gibFrei kein geteiltes Material entsorgt
  for (const n of k.gewehrNetze) n.material = k.gewehrMaterial;
  lager.gibFrei(k.dreh);
}

/**
 * Legt Koerper auf Vorrat, damit beim Erscheinen der Gegner nichts gebaut wird. Ohne Skelettfigur ohne Wirkung.
 * @returns {number} Zahl der Koerper im Vorrat
 */
export function fuelleVorrat(anzahl) {
  const w = holeWerk();
  if (!w) return 0;
  const n = Math.min(anzahl | 0, W('vorratMax'));
  while (w.vorrat.length < n) w.vorrat.push(baueKoerper(w));
  return w.vorrat.length;
}

/** Loest den Vorrat auf (Ende der Runde). Die geteilten Materialien gehen mit, sobald keine Figur mehr lebt. */
export function leereVorrat() {
  const w = werk;
  if (!w) return;
  if (vorab) { const k = beendeVorab(w); if (k) gibKoerperFrei(w, k); }
  w.vorabFertig = false;
  for (const k of w.vorrat) gibKoerperFrei(w, k);
  w.vorrat.length = 0;
  if (w.lebend <= 0) { for (const m of w.materialien.values()) m.dispose(); w.materialien.clear(); }
}

/** Uebersetzt die Shader der Rollenfarben und des Hologramms vorab fuer das Licht der Szene. */
export function waermeVor(renderer, kamera, szene) {
  const w = holeWerk();
  if (!w || !renderer || !kamera || !szene || typeof renderer.compile !== 'function') return 0;
  const k = w.vorrat.pop() || baueKoerper(w);
  let n = 0;
  try {
    // Jede Rolle und ihr Trefferblitz: Alle teilen sich ein Programm, aber jedes Material wird einmal eingerichtet.
    const aussehen = W('aussehen');
    for (const art of Object.keys(aussehen)) {
      for (const blitz of (aussehen[art].holo ? [false] : [false, true])) {
        k.netz.material = art === 'stuermer' && !blitz ? w.material : materialVon(w, art, blitz);
        renderer.compile(k.dreh, kamera, szene);
        n++;
      }
    }
    // Auch der Bodenfleck hat ein eigenes Programm (gemessen: es entstand sonst erst beim ersten Gegner).
    renderer.compile(k.fleck, kamera, szene);
    // Texturen der Figur und beider Gewehrfassungen schon jetzt auf die Grafikkarte legen. Sonst kostet der erste
    // Gegner der Sitzung ein langes Bild (gemessen rund 70 ms statt 25 ms).
    if (typeof renderer.initTexture === 'function') {
      k.netz.material = w.material;
      ladeTexturenHoch(renderer, k.dreh);
      ladeTexturenHoch(renderer, k.fleck);
      if (k.gewehr) {
        lager.setzeFassung(k.gewehr, 'fern'); ladeTexturenHoch(renderer, k.gewehr);
        lager.setzeFassung(k.gewehr, 'hand');
      }
    }
  } catch (f) { console.error('figuren: Vorwaermen gescheitert: ' + ((f && f.message) || f)); }
  k.netz.material = w.material;
  w.vorrat.push(k);
  return n;
}

// Vorabzeichnen: ein Koerper aus dem Vorrat steht drei Bilder lang hinter der Kamera (nie zu sehen, wirft keinen
// Schatten) und wird trotzdem gezeichnet. So liegen die Netze beider Fassungen schon auf der Grafikkarte, und jedes
// Programm ist einmal benutzt, bevor der erste Gegner erscheint. Gemessen: Ohne das kostete der erste Scharfschuetze
// ein Bild von rund 50 ms, weil das Programm der Rollenfarben beim ersten Gebrauch eingerichtet wird (das
// Uebersetzen allein in waermeVor reicht dafuer nicht).
let vorab = null;
function stelleVorab(k, an) {
  const setze = (o) => {
    if (!o.isMesh) return;
    const m = o.userData.vorab;
    if (an) {
      if (!m) o.userData.vorab = { schatten: o.castShadow, sieb: o.frustumCulled };
      o.castShadow = false; o.frustumCulled = false;
    } else if (m) { o.castShadow = m.schatten; o.frustumCulled = m.sieb; delete o.userData.vorab; }
  };
  k.dreh.traverse(setze); setze(k.fleck);
}
function beendeVorab(w) {
  const v = vorab;
  vorab = null;
  if (!v) return null;
  if (v.gruppe.parent) v.gruppe.parent.remove(v.gruppe);
  stelleVorab(v.k, false);
  v.gruppe.remove(v.k.dreh, v.k.fleck);
  if (w.geoFern) v.k.netz.geometry = w.geoVoll;
  if (v.k.gewehr) lager.setzeFassung(v.k.gewehr, 'hand');
  v.k.netz.material = w.material;
  for (const n of v.k.gewehrNetze) n.material = v.k.gewehrMaterial;
  return v.k;
}
/**
 * Je Bild einmal aufrufen, solange true zurueckkommt (drei Bilder je Runde). Ohne Skelettfigur ohne Wirkung.
 * @param {THREE.Scene} szene
 * @param {THREE.Camera} kamera  der Koerper steht 6 m hinter ihr
 * @returns {boolean} true, solange das Vorabzeichnen noch laeuft
 */
export function zeichneVorab(szene, kamera) {
  const w = holeWerk();
  if (!w || !szene || !kamera || !kamera.matrixWorld) return false;
  if (!vorab) {
    if (w.vorabFertig) return false;
    const k = w.vorrat.pop();
    if (!k) return false;
    const gruppe = new THREE.Group();
    gruppe.name = 'figur:vorab';
    k.netz.material = w.material;
    k.dreh.position.set(0, 0, 0); k.dreh.rotation.set(0, 0, 0); k.dreh.scale.setScalar(1);
    k.fleck.position.set(0, 0.03, 0); k.fleck.visible = true;
    gruppe.add(k.dreh, k.fleck);
    vorab = { k, gruppe, schritt: 0 };
    stelleVorab(k, true);
    szene.add(gruppe);
  } else if (vorab.schritt === 1) {
    // zweites Bild: die Sparfassungen, dazu das Programm der Rollenfarben (alle Rollen ausser dem Stuermer teilen es)
    if (w.geoFern) vorab.k.netz.geometry = w.geoFern;
    if (vorab.k.gewehr) lager.setzeFassung(vorab.k.gewehr, 'fern');
    const aussehen = W('aussehen');
    const art = Object.keys(aussehen).find((a) => a !== 'stuermer' && !aussehen[a].holo);
    if (art) vorab.k.netz.material = materialVon(w, art, false);
    stelleVorab(vorab.k, true);
  } else if (vorab.schritt === 2) {
    // drittes Bild: das Hologramm (eigenes Programm, auch am Gewehr)
    const aussehen = W('aussehen');
    const art = Object.keys(aussehen).find((a) => aussehen[a].holo);
    if (art) {
      const m = materialVon(w, art, false);
      vorab.k.netz.material = m;
      for (const n of vorab.k.gewehrNetze) n.material = m;
    }
  } else if (vorab.schritt >= 3) {
    const k = beendeVorab(w);
    if (k) w.vorrat.push(k);
    w.vorabFertig = true;
    return false;
  }
  const e = kamera.matrixWorld.elements;
  vorab.gruppe.position.set(e[12] + e[8] * 6, e[13] + e[9] * 6 - 1, e[14] + e[10] * 6);
  vorab.schritt++;
  return true;
}

/** Legt jede Textur der Netze unter objekt auf die Grafikkarte (einmalig, ohne etwas zu zeichnen). */
function ladeTexturenHoch(renderer, objekt) {
  objekt.traverse((o) => {
    if (!o.isMesh || !o.material) return;
    for (const m of (Array.isArray(o.material) ? o.material : [o.material])) {
      for (const name in m) {
        const wertM = m[name];
        if (wertM && wertM.isTexture && wertM.image) renderer.initTexture(wertM);
      }
    }
  });
}

/** Zahlen fuer Pruefskripte: Koerper im Vorrat, lebende Figuren, geteilte Materialien. */
export function skelettStand() {
  return werk ? { vorrat: werk.vorrat.length, lebend: werk.lebend, materialien: werk.materialien.size, gewehr: !!werk.gewehr } : null;
}

/** Gibt es fuer diese Art eine Skelettfigur? (Nur im Browser mit geladenem Lager.) */
export function hatSkelett(art) {
  return !!(W('aussehen')[art] && holeWerk());
}

/**
 * Baut die Skelettfigur, oder liefert null (dann nimmt index.js die Quaderfigur).
 * @param {{ art: string, hoehe?: number }} angaben
 * @param {{ hoehe: number, zonen: object, muendung: {x,y,z} }} masse  Zahlen der Simulation, gleich der Quaderfigur
 */
export function erzeugeSkelettFigur(angaben, masse) {
  const art = angaben.art;
  const A = W('aussehen')[art];
  if (!A) return null;
  const w = holeWerk();
  if (!w) return null;
  const k = w.vorrat.pop() || baueKoerper(w);
  w.lebend++;
  const hoehe = masse.hoehe, mass = hoehe / BEZUG;
  const mat = art === 'stuermer' ? w.material : materialVon(w, art, false);
  const matBlitz = A.holo ? null : materialVon(w, art, true);
  const { dreh, fleck, netz, mischer, knochen } = k;

  const objekt = new THREE.Group();
  objekt.name = 'figur:' + art;
  dreh.position.set(0, 0, 0); dreh.rotation.set(0, 0, 0); dreh.scale.setScalar(mass);
  const kante = W('fleckKante') * mass;
  fleck.scale.set(kante, 1, kante); fleck.position.set(0, 0.03, 0);
  fleck.visible = !A.holo;
  objekt.add(dreh, fleck);
  netz.material = mat;
  netz.geometry = w.geoVoll;
  const gewehrLang = A.gewehr || 0;
  if (k.griff) {
    k.griff.visible = gewehrLang > 0;
    k.griff.quaternion.copy(w.griffQ);
    k.griff.scale.set(w.griffMass, w.griffMass, w.griffMass * (gewehrLang || 1));
    // Ein laengeres Gewehr waechst nach vorn: der Kolben bleibt an der Schulter.
    k.griff.position.copy(w.griffP).addScaledVector(w.griffRueck, -(gewehrLang - 1) * w.gewehr.laenge / 2);
    lager.setzeFassung(k.gewehr, 'hand');
    for (const n of k.gewehrNetze) n.material = A.holo ? mat : k.gewehrMaterial;
  }
  const griffOrt = k.griff ? k.griff.position.clone() : null;

  // Zustand der Animation
  const kanaele = [{ name: '', aktion: null, alt: null }, { name: '', aktion: null, alt: null }];
  const lage = { basis: 'stehen', tempo: 0, vor: 1, seit: 0, wach: false, treffer: false, sturz: 'hinten' };
  const wahl = neueWahl();
  const versatz = (zaehler++ * 0.618) % 1;
  let basis = 'stehen', sturz = 'hinten', zeit = 0, lief = 0, gier = 0, zielMix = 0, kick = 0, ruck = 0, blitz = 0, blitzAn = false;
  let trefferRest = 0, fern = false, gewehrFern = false, gedreht = false, gestellt = false, entsorgt = false, imKoerper = false;

  function aktionVon(name, schicht) {
    const clips = w.teil[name] || w.teil.stehen;
    const clip = clips[schicht];
    let a = k.aktionen.get(clip);
    if (!a) { a = mischer.clipAction(clip); k.aktionen.set(clip, a); }
    return a;
  }

  /** Wechselt die Bewegung einer Schicht mit weichem Uebergang. */
  function spiele(schicht, name) {
    const kanal = kanaele[schicht];
    if (kanal.name === name) return;
    const neu = aktionVon(name, schicht), einmal = !!w.einmal[name], alt = kanal.aktion;
    const dauer = neu.getClip().duration;
    let start = 0;
    if (einmal) {
      const ab = W('sturzStart');
      start = Math.min(dauer * 0.9, Math.max(0, (ab && ab[name]) || 0));
    } else {
      if (schicht === OBEN && kanaele[UNTEN].name === name && kanaele[UNTEN].aktion) start = kanaele[UNTEN].aktion.time;
      else if (alt && !w.einmal[kanal.name]) start = alt.time / alt.getClip().duration * dauer;   // Schrittfolge beibehalten
      else start = versatz * dauer;                                                              // kein Gleichschritt
    }
    if (kanal.alt && kanal.alt !== neu && kanal.alt !== alt) kanal.alt.stop();
    neu.reset();
    neu.setLoop(einmal ? THREE.LoopOnce : THREE.LoopRepeat, Infinity);
    neu.clampWhenFinished = einmal;
    neu.time = start;
    neu.play();
    if (alt && alt !== neu) {
      if (lief > 0) neu.crossFadeFrom(alt, W('uebergang'), false); else alt.stop();     // im Stand der Zeit hart wechseln
    }
    kanal.alt = alt; kanal.aktion = neu; kanal.name = name;
  }

  /** Dreht den Oberkoerper gegen die Beine, sodass er (und beim Zielen das Gewehr) in Blickrichtung zeigt. */
  function verdrehe() {
    const rumpf = k.rumpf;
    for (let i = 0; i < 3; i++) {
      const q = rumpf[i].quaternion, v = k.verdreht[i];
      // Der Mischer schreibt nur, wenn sich ein Wert aendert. Hat er nicht geschrieben, gilt der gemerkte Rohwert.
      if (gedreht && q.x === v.x && q.y === v.y && q.z === v.z && q.w === v.w) q.copy(k.roh[i]); else k.roh[i].copy(q);
    }
    gedreht = false;
    let theta = 0, phi = 0;
    if (zielMix > 0.01 && k.griff) {
      _q.copy(w.qK).multiply(knochen.Hips.quaternion);
      for (let i = 0; i < 3; i++) _q.multiply(rumpf[i].quaternion);
      for (let i = 0; i < 4; i++) _q.multiply(k.arm[i].quaternion);
      _q.multiply(w.griffQ);
      _v.set(0, 0, -1).applyQuaternion(_q);
      theta = Math.atan2(-_v.x, -_v.z);
      phi = Math.asin(klemme(_v.y, -1, 1));
    }
    // tau: Drehung um die Hochachse, auf die drei Wirbel verteilt. neigung: bringt den Lauf in die Waagerechte.
    const tau = klemme(-(gier + zielMix * theta), -2.3, 2.3);
    const neigung = klemme(-phi * zielMix, -0.6, 0.6);
    if (Math.abs(tau) < 0.004 && Math.abs(neigung) < 0.004) return;
    const psi = theta + tau;
    _qP.copy(w.qK).multiply(knochen.Hips.quaternion);
    for (let i = 0; i < 3; i++) {
      _qI.copy(_qP).invert();
      _a.set(0, 1, 0).applyQuaternion(_qI);
      _qF.setFromAxisAngle(_a, tau / 3);
      rumpf[i].quaternion.premultiply(_qF);
      if (i === 2 && neigung !== 0) {
        _a.set(Math.cos(psi), 0, -Math.sin(psi)).applyQuaternion(_qI);
        _qF.setFromAxisAngle(_a, neigung);
        rumpf[i].quaternion.premultiply(_qF);
      }
      _qP.multiply(rumpf[i].quaternion);
      k.verdreht[i].copy(rumpf[i].quaternion);
    }
    gedreht = true;
  }

  function setzeFern(an) {
    fern = an;
    if (w.geoFern) netz.geometry = an ? w.geoFern : w.geoVoll;
  }
  function setzeGewehrFern(an) {
    gewehrFern = an;
    if (k.gewehr) lager.setzeFassung(k.gewehr, an ? 'fern' : 'hand');
  }

  const figur = {
    art,
    objekt,
    hoehe,
    zonen: masse.zonen,
    muendung: masse.muendung,
    animation: 'stehen',
    /** Kennzeichen: Diese Figur ist die Skelettfassung aus dem Lager. */
    skelett: true,

    /**
     * Wechselt die Animation: 'stehen' | 'laufen' | 'schiessen' | 'treffer' | 'tot' (wie die Quaderfigur).
     * 'tot': optionen.laengs sagt, wohin der Schuss die Figur treibt (positiv = nach vorn, sie faellt nach vorn),
     * oder optionen.sturz 'vorn' | 'hinten' direkt.
     */
    setzeAnimation(name, optionen) {
      if (name === 'treffer') {
        blitz = wert(KONFIG.figuren.trefferBlitz, 0.12); ruck = 1;
        if (trefferRest <= 0) trefferRest = W('trefferDauer');
        this.animation = 'treffer';
        return;
      }
      if (name === 'tot') {
        if (basis !== 'tot') sturz = optionen && optionen.sturz ? optionen.sturz : sturzNach(optionen && optionen.laengs !== undefined ? optionen.laengs : -1);
        basis = 'tot';
      } else if (name === 'schiessen') { basis = 'schiessen'; if (!optionen || optionen.rueckstoss !== false) kick = 1; }
      else if (name === 'laufen') basis = 'laufen';
      else { basis = 'stehen'; name = 'stehen'; }
      this.animation = name;
    },

    /**
     * Schreibt die Animation fort. optionen: tempo (m/s), vor und seit (Laufrichtung relativ zum Blick, Einheitsvektor,
     * seit = nach rechts), wach (Kampfhaltung statt ruhigem Stand), abstand (m bis zur Kamera, waehlt die Sparfassung),
     * nah (m waagerecht von der Kamera zur Achse der Figur, nur wenn die Kamera auf Koerperhoehe ist: blendet die Figur
     * aus, solange die Kamera in ihr steht).
     */
    aktualisiere(dt, optionen) {
      if (entsorgt) return;
      const o = optionen || LEER;
      zeit += dt;
      const tot = basis === 'tot';
      if (trefferRest > 0) trefferRest -= dt;
      kick = daempfe(kick, 0, 16, dt);
      ruck = daempfe(ruck, 0, 12, dt);

      if (!A.starr || tot || !gestellt) {
        lage.basis = basis;
        lage.tempo = (o.tempo !== undefined ? o.tempo : (basis === 'laufen' ? 6 : 0)) / mass;
        lage.vor = o.vor; lage.seit = o.seit;
        lage.wach = !!o.wach && !A.starr;
        lage.treffer = trefferRest > 0 && !A.starr;
        lage.sturz = sturz;
        waehleBewegung(lage, wahl, w.tempoVon, KONFIG.figuren.bewegung);
        spiele(UNTEN, wahl.unten);
        spiele(OBEN, wahl.oben);
        const unten = kanaele[UNTEN].aktion, oben = kanaele[OBEN].aktion;
        unten.timeScale = wahl.rate;
        oben.timeScale = wahl.oben === wahl.unten ? wahl.rate : (wahl.oben === 'treffer' ? W('trefferTempo') : 1);
        mischer.update(A.starr && !tot ? 0 : dt);
        lief += dt;
        gestellt = true;
        if (!tot) gier = daempfe(gier, wahl.beinGier, 9, dt);
        zielMix = daempfe(zielMix, wahl.zielt ? 1 : 0, 12, dt);
        if (dt === 0 && lief === 0) { gier = wahl.beinGier; zielMix = wahl.zielt ? 1 : 0; }
        if (!A.starr) verdrehe();
      }
      dreh.rotation.y = gier;
      dreh.rotation.x = ruck * 0.07;

      // Bodenfleck unter die Huefte (wichtig, wenn die Figur gestuerzt ist)
      _b.copy(knochen.Hips.position).applyMatrix4(w.mK);
      const c = Math.cos(gier), s = Math.sin(gier);
      fleck.position.x = (_b.x * c + _b.z * s) * mass;
      fleck.position.z = (-_b.x * s + _b.z * c) * mass;

      if (k.griff && kick > 0.001) k.griff.position.copy(griffOrt).addScaledVector(w.griffRueck, kick * W('rueckstoss'));
      else if (k.griff) k.griff.position.copy(griffOrt);

      if (A.holo) {
        // Bildstoerung wie bei der Quaderfigur: seltenes kurzes Springen des Bildes (ohne Zufall)
        const g = Math.sin(zeit * 37.1) * Math.sin(zeit * 11.3);
        dreh.position.x = g > 0.9 ? 0.04 : (g < -0.92 ? -0.03 : 0);
        dreh.scale.y = mass * (g > 0.95 ? 1.03 : 1);
      }

      if (o.abstand !== undefined) {
        const weit = o.abstand / mass > (fern ? W('fernZurueck') : W('fernAb'));
        if (weit !== fern) setzeFern(weit);
        const gewehrWeit = o.abstand / mass > W('gewehrFernAb') - (gewehrFern ? 1 : 0);
        if (gewehrWeit !== gewehrFern) setzeGewehrFern(gewehrWeit);
      }
      if (o.nah !== undefined) {
        const weg = !tot && o.nah < W(imKoerper ? 'nahZurueck' : 'nahWeg') * mass;
        if (weg !== imKoerper) { imKoerper = weg; dreh.visible = !weg; }
      }

      if (blitz > 0) {
        blitz -= dt;
        if (matBlitz && !blitzAn) { netz.material = matBlitz; blitzAn = true; }
        if (blitz <= 0) {
          if (blitzAn) { netz.material = mat; blitzAn = false; }
          if (this.animation === 'treffer') this.animation = basis;
        }
      }
    },

    /** Die Skelettfigur hat keine Charakter-Teile: ohne Wirkung. */
    setzeCharakter() {},

    /**
     * Ort der Gewehrmuendung jetzt, relativ zum Fusspunkt und unverdreht wie figur.muendung (nur fuer Pruefungen:
     * rechnet die Knochen neu durch). Liefert null ohne Gewehr. richtung (wahlweise) bekommt die Richtung des Laufs
     * im selben Rahmen: beim Zielen (0, 0, -1).
     */
    messeMuendung(aus = new THREE.Vector3(), richtung = null) {
      if (!k.griff || !k.griff.visible) return null;
      const dreh0 = objekt.rotation.y, p = objekt.position.clone();
      objekt.rotation.y = 0; objekt.position.set(0, 0, 0);
      objekt.updateMatrixWorld(true);
      aus.copy(w.gewehr.muendung).applyMatrix4(k.gewehr.matrixWorld);
      if (objekt.parent) aus.applyMatrix4(_m.copy(objekt.parent.matrixWorld).invert());
      if (richtung) {
        richtung.set(0, 0, 0).applyMatrix4(k.gewehr.matrixWorld);
        if (objekt.parent) richtung.applyMatrix4(_m);
        richtung.subVectors(aus, richtung).normalize();
      }
      objekt.rotation.y = dreh0; objekt.position.copy(p);
      objekt.updateMatrixWorld(true);
      return aus;
    },

    /** Gibt die Figur zurueck: Der Koerper geht in den Vorrat (oder wird freigegeben, wenn der voll ist). */
    entsorge() {
      if (entsorgt) return;
      entsorgt = true;
      if (objekt.parent) objekt.parent.remove(objekt);
      objekt.remove(dreh, fleck);
      mischer.stopAllAction();
      k.aktionen.forEach((a) => { a.timeScale = 1; });
      netz.material = w.material;
      netz.geometry = w.geoVoll;
      dreh.position.set(0, 0, 0); dreh.rotation.set(0, 0, 0);
      dreh.visible = true;
      w.lebend--;
      if (w.vorrat.length < W('vorratMax')) w.vorrat.push(k); else gibKoerperFrei(w, k);
    },
  };
  return figur;
}
const _m = new THREE.Matrix4();
