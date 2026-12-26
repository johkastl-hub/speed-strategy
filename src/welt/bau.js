// Baumeister: Werkzeugkasten fuer beide Karten. Meldet Kollisionskoerper im Kern an und sammelt dazu die Bilder
// in wenigen Sammelnetzen (ein Zeichenaufruf je Material). Kopflos entstehen nur die Kollisionskoerper.
//
// Die Quader bleiben die Kollision, das Bild ist ihre Verkleidung. Jeder feste Quader landet nach seiner Farbe
// (oder nach o.stoff, oder nach einer Stoffzone der Karte) in einem Stoff-Sammler. Jeder Stoff hat eine kachelnde
// Farbtextur aus dem Lager, die Texturkoordinaten liegen in Metern in der Welt (netz.js).
//
// Zwei Fassungen des Bilds:
//   schoen  im Browser mit Lager: Texturen, eingebranntes Neonlicht (einbrennen.js), angedeutete Naesse am Boden,
//           gemalte Leuchtzeichen, Lichthoefe, Pflanzen aus Ballen, Kisten mit gemalter Textur
//   schlicht in Node, mit ?lager=aus oder wenn die Texturen fehlen: dieselben Quader mit Eckenfarben, ohne Datei
//
// Sammelnetze:
//   fest-<stoff>  beleuchtet (Lambert), alles Gebaute, je Stoff ein Netz
//   neon          leuchtend (ohne Licht), Neonflaechen
//   flacker       leuchtend, flackert in bild (eigene Materialfarbe)
//   feld          leuchtend, Sprungfelder, pulsiert in bild
//   schein        leuchtend, durchscheinend und addierend: Lichtsaeulen
//   kulisse       leuchtend, ohne Nebel: Himmel, Boden vor der Stadt
//   zeichen, licht, leucht, turm, laden, laubGruen, laubRosa: nur in der schoenen Fassung (siehe materialFuer)

import * as THREE from 'three';
import { SCHICHT } from '../kern/index.js';
import { lager, erzeugeLichthoefe, lichtMaterial, LICHTFELD } from '../lager/index.js';
import { erzeugeNetzbauer, erzeugeLeerenNetzbauer } from './netz.js';
import { Bau, lage } from './koerper.js';
import { neonlicht, lichtRaster, unterteile, backe, flicke, rauschTextur, gemeinsam, spiegelFlaeche, leereSpiegel } from './einbrennen.js';
import * as Malerei from './malerei.js';

/**
 * Stoffe der festen Bauteile. textur: Kennung im Lager. pegel: Helligkeit der Eckenfarbe ueber der Textur.
 * weiss: wie weit die Palettenfarbe zu Weiss gezogen wird (die Textur bringt die Farbe selbst mit).
 * kante: Kantenlaenge in Metern, auf die grosse Flaechen fuer das eingebrannte Licht geteilt werden.
 * nass: Staerke der angedeuteten Naesse (nur Boeden). stich: Farbstich, an dem man den Bereich erkennt.
 * gemalt: Name einer gemalten Textur der Probe (malerei.js), die statt der Datei genommen wird. kachel: ihre Kachel
 *   in Metern [Breite, Hoehe]. versatz: Verschiebung in Kachelanteilen (bei den Waenden so gewaehlt, dass das unterste
 *   aufgemalte Zeichen ganz hinter dem dunklen Sockel verschwindet und nicht halb herausschaut).
 *   textur bleibt der Ersatz, falls sich die gemalte nicht zeichnen laesst.
 *   Gemalt sind die beiden groessten Flaechen der Karten: die Platten des Platzes (grosse Felder mit Fugen wie auf dem
 *   Zielbild 1_Gasse) und die Betonwaende (Felder mit Fugen und Ankerloechern statt einer glatten leeren Flaeche).
 */
export const STOFFE = {
  boden: { textur: 'textur.asphalt_glatt', pegel: 1.5, weiss: 0.62, kante: 1.4, nass: 0.34, dunkel: 0.6 },
  platten: { gemalt: 'boden', kachel: [8, 8], textur: 'textur.platten_dunkel', pegel: 1.55, weiss: 0.7, kante: 1.4, nass: 0.34, dunkel: 0.6 },
  estrich: { textur: 'textur.beton_platten', pegel: 0.8, weiss: 0.55, kante: 1.4, nass: 0.2, dunkel: 0.65 },
  beton: { gemalt: 'wand', kachel: [6, 4.6], versatz: [0, 0.09], textur: 'textur.beton_glatt', pegel: 1.0, weiss: 0.62, kante: 2.5, stich: [0.9, 0.93, 1.16] },
  putz: { textur: 'textur.putz_hell', pegel: 0.5, weiss: 0.5, kante: 2 },
  stahl: { textur: 'textur.metall_platten', pegel: 0.6, weiss: 0.5, kante: 3 },
  dach: { textur: 'textur.beton_platten', pegel: 0.6, weiss: 0.55, kante: 1.6, nass: 0.2, dunkel: 0.65 },
  metall: { textur: 'textur.riffelblech', pegel: 0.8, weiss: 0.55, kante: 2 },
  paneel: { textur: 'textur.metall_platten', pegel: 0.75, weiss: 0.4, kante: 2, stich: [0.8, 0.95, 1.3] },
  zentrale: { textur: 'textur.wellblech_lack', pegel: 0.7, weiss: 0.6, kante: 2, stich: [0.9, 1.0, 1.1] },
  ziegel: { textur: 'textur.ziegel_grau', pegel: 0.8, weiss: 0.5, kante: 2, stich: [1.0, 0.9, 1.12] },
  ziegelRot: { textur: 'textur.ziegel_rot', pegel: 1.0, weiss: 0.7, kante: 2, stich: [1.12, 0.92, 0.95] },
  blech: { textur: 'textur.metall_lack_orange', pegel: 0.44, weiss: 0.8, kante: 2, stich: [1.0, 0.84, 0.74] },
  saum: { textur: 'textur.putz_hell', pegel: 0.45, weiss: 0.5, kante: 0 },
  hecke: { sammler: 'laubGruen', pegel: 0.5, weiss: 0.75, uvMass: 0.42 },
  glatt: { kante: 0 },
};

/** Groesste Kantenlaenge in Metern, bevor in der Naehe der Leuchten fein geteilt wird. */
export const VORTEILUNG = 8;

/** Gemalte Texturen entstehen einmal je Sitzung und bleiben liegen (wie Lagergut), das spart Zeit bei jedem Laden. */
const GEMALT = new Map();
function gemalt(name) {
  if (GEMALT.has(name)) return GEMALT.get(name);
  let t = null;
  try {
    if (name === 'zeichen') t = Malerei.maleZeichen();
    else if (name === 'fenster') t = Malerei.maleFenster();
    else if (name === 'kiste') t = Malerei.maleKiste();
    else if (name === 'laeden') t = Malerei.maleLaeden();
    else if (name === 'ballenGruen') t = Malerei.maleBallen('gruen');
    else if (name === 'ballenRosa') t = Malerei.maleBallen('rosa');
    else if (name === 'boden') t = Malerei.maleBoden();
    else if (name === 'wand') t = Malerei.maleWand();
    else if (name === 'plakate') t = Malerei.malePlakate();
    else if (name === 'efeu') t = Malerei.maleEfeu();
    // Lambert braucht nur die Farbkarte: Normalen- und Glanzkarte gleich wieder freigeben.
    if (t && t.farbe) { for (const [k, karte] of Object.entries(t)) if (k !== 'farbe' && karte && karte.dispose) karte.dispose(); t = t.farbe; }
    if (t) { t.name = 'welt-gemalt-' + name; t.userData.weltGemalt = true; }
  } catch { t = null; }
  GEMALT.set(name, t);
  return t;
}
/** Gemalte Kacheltextur eines Stoffs: Die Texturkoordinaten liegen in Metern, die Kachelgroesse steckt in repeat. */
function gemalteKachel(def) {
  const t = gemalt(def.gemalt);
  if (t && def.kachel) t.repeat.set(1 / def.kachel[0], 1 / def.kachel[1]);
  if (t && def.versatz) t.offset.set(def.versatz[0], def.versatz[1]);
  return t;
}
/** true fuer Texturen, die die Welt nie entsorgt (gemalte Texturen der Sitzung). */
export function istGemalt(t) { return !!(t && t.userData && t.userData.weltGemalt); }

/** Wandseiten: n = Richtung, in die die Flaeche schaut, r = rechts fuer den, der davor steht. */
export const SEITE = {
  '+x': { n: [1, 0, 0], r: [0, 0, -1] }, '-x': { n: [-1, 0, 0], r: [0, 0, 1] },
  '+z': { n: [0, 0, 1], r: [1, 0, 0] }, '-z': { n: [0, 0, -1], r: [-1, 0, 0] },
};
const OBEN = [0, 1, 0];
const _f = new THREE.Color(), _weiss = new THREE.Color(1, 1, 1), _d = new THREE.Vector3();

/**
 * Viereck mit Texturfeld in einen Bau-Sammler: Mitte m, Richtung nach rechts r und nach oben u (Einheitsvektoren),
 * Breite b, Hoehe h, feld = [u0, v0, u1, v1], farbe = lineare Dreiergruppe.
 */
export function tafel(bau, m, r, u, b, h, feld, farbe) {
  const hb = b / 2, hh = h / 2;
  const p = (sr, su) => [m[0] + r[0] * hb * sr + u[0] * hh * su, m[1] + r[1] * hb * sr + u[1] * hh * su, m[2] + r[2] * hb * sr + u[2] * hh * su];
  bau.viereck(p(-1, -1), p(1, -1), p(1, 1), p(-1, 1), { uv: [[feld[0], feld[1]], [feld[2], feld[1]], [feld[2], feld[3]], [feld[0], feld[3]]], farbe });
}

export function erzeugeBaumeister(ctx, optionen = {}) {
  const { kollision, schaden, konfig } = ctx;
  const P = konfig.palette;
  const mitBild = optionen.mitBild !== false;
  const L = ctx.lager || lager;
  const A = Object.assign({ backLicht: 1, hoefe: 1, nass: 1, pegel: 1 }, konfig.welt.schmuck || {});
  const holeTextur = (kennung) => { try { return L.textur(kennung) || null; } catch { return null; } };
  /** Schoene Fassung: nur im Browser (Zeichenflaeche vorhanden) und nur, wenn das Lager die Texturen hat. */
  const schoen = mitBild && typeof document !== 'undefined' && !!holeTextur('textur.asphalt_glatt');
  const neu = (o) => (mitBild ? erzeugeNetzbauer(o) : erzeugeLeerenNetzbauer());

  const N = {
    neon: neu({ normalen: false, schattierung: false }),
    flacker: neu({ normalen: false, schattierung: false }),
    feld: neu({ normalen: false, schattierung: false }),
    schein: neu({ normalen: false, schattierung: false }),
    kulisse: neu({ normalen: false, schattierung: true }),
  };

  // ---- Bau-Sammler (koerper.js): je Name ein Netz ----
  const sammler = {};
  /** Liefert den Bau-Sammler mit diesem Namen (legt ihn beim ersten Mal an). Nur mit Bild. */
  function K(name) { return sammler[name] || (sammler[name] = new Bau('welt-' + name)); }

  // ---- Stoffe: Palettenfarbe -> Stoff, je Stoff ein Netzbauer, der in seinen Bau-Sammler schreibt ----
  const NACH_FARBE = new Map([
    [P.boden, 'boden'], [P.bodenHell, 'boden'], [P.wand, 'beton'], [P.wandHell, 'putz'], [P.wandDunkel, 'stahl'],
    [P.dach, 'dach'], [P.metall, 'metall'], [P.wandlaufWand, 'paneel'], ['#273466', 'paneel'], [P.pflanze, 'hecke'],
  ]);
  const tonFuer = (def) => (c) => {
    const m = Math.max(c.r, c.g, c.b, 1e-4), w = def.weiss === undefined ? 0.5 : def.weiss;
    const k = def.pegel * A.pegel * Math.min(1.5, Math.max(0.62, Math.pow(m / 0.1, 0.35)));
    const s = def.stich || [1, 1, 1];
    c.setRGB((c.r / m * (1 - w) + w) * k * s[0], (c.g / m * (1 - w) + w) * k * s[1], (c.b / m * (1 - w) + w) * k * s[2]);
  };
  const S = {};
  for (const [name, def] of Object.entries(STOFFE)) {
    const s = { name, def, textur: null, bau: null, nb: erzeugeLeerenNetzbauer(), sammler: def.sammler || ('fest-' + name) };
    if (mitBild) {
      s.textur = schoen ? ((def.gemalt ? gemalteKachel(def) : null) || (def.textur ? holeTextur(def.textur) : (def.sammler ? gemalt('ballenGruen') : null))) : null;
      // Fehlt die schoene Fassung, bleibt der Stoff bei seinen Eckenfarben (und die Hecke ein gruener Quader).
      if (def.sammler && !s.textur) s.sammler = 'fest-' + name;
      s.bau = K(s.sammler);
      s.nb = erzeugeNetzbauer({ normalen: true, schattierung: true, tonUnten: 2.2, ziel: s.bau, ton: s.textur ? tonFuer(def) : null, uvMass: s.textur && def.uvMass ? def.uvMass : 1 });
    }
    S[name] = s;
  }
  /** Stoffzonen der Karte: in diesem Rechteck wird aus dem Stoff "von" der Stoff "nach" (Bereiche unterscheidbar). */
  const zonen = [];
  function stoffZonen(liste) { for (const z of liste) zonen.push(z); }
  function stoffVon(farbe, stoff, mx, mz) {
    if (stoff && S[stoff]) return S[stoff];
    const s = NACH_FARBE.get(farbe) || 'glatt';
    for (const z of zonen) if (z.von === s && mx >= z.x0 && mx <= z.x1 && mz >= z.z0 && mz <= z.z1) return S[z.nach];
    return S[s];
  }
  const SEITEN_OHNE_DECKEL = ['+x', '-x', '+z', '-z', '-y'];
  /** Verteiler mit der Schnittstelle eines Netzbauers: waehlt je Quader den Stoff. */
  N.fest = {
    leer: !mitBild,
    kasten(x0, y0, z0, x1, y1, z1, farbe, o = {}) {
      if (!mitBild) return;
      const mx = (x0 + x1) / 2, mz = (z0 + z1) / 2;
      const a = stoffVon(farbe, o.stoff, mx, mz), b = o.oben ? stoffVon(o.oben, o.stoffOben, mx, mz) : a;
      if (a === b) { a.nb.kasten(x0, y0, z0, x1, y1, z1, farbe, o); return; }
      const ohneDeckel = o.ohne && o.ohne.indexOf('+y') >= 0;
      a.nb.kasten(x0, y0, z0, x1, y1, z1, farbe, Object.assign({}, o, { oben: undefined, ohne: (o.ohne || []).concat(['+y']) }));
      if (!ohneDeckel) b.nb.kasten(x0, y0, z0, x1, y1, z1, o.oben, Object.assign({}, o, { oben: undefined, unten: false, ohne: SEITEN_OHNE_DECKEL }));
    },
    quader(mx, my, mz, gx, gy, gz, farbe, o = {}) { if (mitBild) stoffVon(farbe, o.stoff, mx, mz).nb.quader(mx, my, mz, gx, gy, gz, farbe, o); },
    viereck(a, b, c, d, farben, hell, stoff) { if (mitBild) stoffVon(Array.isArray(farben) ? farben[0] : farben, stoff, a[0], a[2]).nb.viereck(a, b, c, d, farben, hell); },
    dreieck(a, b, c, farben, hell, stoff) { if (mitBild) stoffVon(Array.isArray(farben) ? farben[0] : farben, stoff, a[0], a[2]).nb.dreieck(a, b, c, farben, hell); },
    balken(x0, z0, x1, z1, y, breite, hoehe, farbe, o = {}) { if (mitBild) stoffVon(farbe, o.stoff, (x0 + x1) / 2, (z0 + z1) / 2).nb.balken(x0, z0, x1, z1, y, breite, hoehe, farbe, o); },
    baue: () => null,
  };

  // ---- Licht der schoenen Fassung: Leuchten zum Einbrennen, Lichthoefe, Spiegelflaechen ----
  /** Leuchten (neonlicht), deren Licht beim Abschluss in die festen Netze eingebrannt wird. */
  const lampen = [];
  const hoefe = schoen ? erzeugeLichthoefe({ name: 'welt-hoefe', renderOrder: 7 }) : null;
  /** Lichthoefe, die in bild flackern: { nr, staerke }. */
  const flackerHoefe = [];
  /** Arbeiten nach dem Bau der Netze (Bausatzteile, Requisiten): (gruppe, hilfe) => void. */
  const spaeter = [];
  /** Lineare Dreiergruppe einer Farbe mal Faktor (so erwarten die Bau-Sammler ihre Eckenfarben). */
  const FL = (farbe, k = 1) => { _f.set(farbe); return [_f.r * k, _f.g * k, _f.b * k]; };
  /** Dasselbe, vorher zu Weiss gezogen (heller Kern einer Leuchte). */
  const HELL = (farbe, k = 1, w = 0.45) => { _f.set(farbe).lerp(_weiss, w); return [_f.r * k, _f.g * k, _f.b * k]; };
  /** Leuchte zum Einbrennen: Punkt (bis = null) oder Roehre. */
  function leuchte(von, bis, farbe, staerke = 1, reichweite = 7, kern = 1.5) {
    if (schoen) lampen.push(neonlicht({ von, bis, farbe, staerke: staerke * A.backLicht, reichweite, kern, schatten: false }));
  }
  /** Lichthof (dreht sich zur Kamera). feld: 0 rund, 2 laenglich, 3 weich. Liefert seine Nummer oder -1. */
  function hof(p, b, h, farbe, staerke = 0.4, feld = 0, flackert = false) {
    if (!hoefe) return -1;
    const nr = hoefe.fuege(p, b, h, farbe, staerke * A.hoefe, feld);
    if (flackert && nr >= 0) flackerHoefe.push({ nr, staerke: staerke * A.hoefe });
    return nr;
  }
  /** Leuchtflaeche, die sich im nassen Boden spiegelt. */
  function spiegel(mitte, halbU, halbV, farbe, staerke = 1) { if (schoen) spiegelFlaeche(mitte, halbU, halbV, farbe, staerke); }
  /** Leuchtroehre entlang der laengsten Kante eines Neonquaders. */
  function roehre(x0, y0, z0, x1, y1, z1, farbe, staerke = 0.5) {
    const dx = x1 - x0, dy = y1 - y0, dz = z1 - z0, l = Math.max(dx, dy, dz);
    if (!schoen || l < 0.6) return;
    const mx = (x0 + x1) / 2, my = (y0 + y1) / 2, mz = (z0 + z1) / 2, e = l / 2 - 0.1;
    if (l === dx) leuchte([mx - e, my, mz], [mx + e, my, mz], farbe, staerke, 5.5, 1.3);
    else if (l === dz) leuchte([mx, my, mz - e], [mx, my, mz + e], farbe, staerke, 5.5, 1.3);
    else leuchte([mx, my - e, mz], [mx, my + e, mz], farbe, staerke, 5.5, 1.3);
  }

  /** Alle festen Koerper und Ausloeser dieser Karte. */
  const koerper = [];
  /** Lebende Kisten (Wesen). Dieselbe Liste steht in daten.kisten. */
  const kisten = [];
  /** Alle je gebauten Kisten in der Reihenfolge ihrer Instanznummer. */
  const alleKisten = [];
  const sprungfelder = [];
  const wandlaufWaende = [];

  // ------------------------------------------------------------------------------------------------
  // Feste Bauteile
  // ------------------------------------------------------------------------------------------------

  /**
   * Fester Quader: Kollision (Schicht WELT) und Bild.
   * @param {object} [o] { art, wandlauf, haken, oben, unsichtbar, nurKollision, hell, verlauf, unten, ohne }
   * @returns {object} Kollisionskoerper
   */
  function fest(x0, y0, z0, x1, y1, z1, farbe, o = {}) {
    const k = kollision.fuegeQuaderHinzu(
      { min: { x: x0, y: y0, z: z0 }, max: { x: x1, y: y1, z: z1 } },
      { schicht: o.schicht || SCHICHT.WELT, statisch: true, art: o.art || 'wand', wandlauf: o.wandlauf, haken: o.haken });
    koerper.push(k);
    if (!o.unsichtbar) {
      N.fest.kasten(x0, y0, z0, x1, y1, z1, farbe, o);
      if (schoen && !o.ohneSaum && y1 - y0 >= 1.2 && x1 - x0 >= 0.3 && z1 - z0 >= 0.3 && (!o.art || SAUM_ARTEN.indexOf(o.art) >= 0)) saum(x0, y0, z0, x1, y1, z1);
    }
    return k;
  }

  /**
   * Sockel und Abschlussleiste rund um einen festen Quader (nur Bild, wenige Zentimeter vor der Flaeche): So liest man
   * den Quader als gebautes Stueck Mauer und nicht als Bauklotz.
   */
  const SAUM_ARTEN = ['wand', 'deckung', 'podest', 'wandlauf'];
  function saum(x0, y0, z0, x1, y1, z1) {
    const a = 0.035, b = 0.05;
    N.fest.kasten(x0 - a, y0, z0 - a, x1 + a, y0 + 0.24, z1 + a, P.wandDunkel, { stoff: 'saum', ohne: ['+y', '-y'], flach: true, hell: 0.8 });
    N.fest.kasten(x0 - a, y0 + 0.24, z0 - a, x1 + a, y0 + 0.24, z1 + a, P.wandDunkel, { stoff: 'saum', ohne: ['+x', '-x', '+z', '-z', '-y'], hell: 1.2 });
    const krone = { stoff: 'saum', ohne: ['-y'], hell: 1.1 }, ya = y1 - 0.16, yb = y1 + 0.02, w = 0.3;
    // Schmale Mauern und Pfeiler bekommen einen Deckel. Bei breiten Koerpern (Hausdaecher, Podeste) laege der helle
    // Deckel sonst als kahle Platte ueber dem ganzen begehbaren Dach: dort nur ein Rand, die Dachflaeche bleibt zu sehen.
    if (Math.min(x1 - x0, z1 - z0) <= 1.6) { N.fest.kasten(x0 - b, ya, z0 - b, x1 + b, yb, z1 + b, P.wandHell, krone); return; }
    N.fest.kasten(x0 - b, ya, z0 - b, x1 + b, yb, z0 + w, P.wandHell, krone);
    N.fest.kasten(x0 - b, ya, z1 - w, x1 + b, yb, z1 + b, P.wandHell, krone);
    N.fest.kasten(x0 - b, ya, z0 + w, x0 + w, yb, z1 - w, P.wandHell, krone);
    N.fest.kasten(x1 - w, ya, z0 + w, x1 + b, yb, z1 - w, P.wandHell, krone);
  }

  /**
   * Unsichtbare Sperre (haelt Flieger in der Karte): fest, kein Wandlauf, kein Hakenziel.
   * Eigene Schicht SPERRE: Schuesse und Sichtlinien gehen hindurch, sonst haengen Einschlaege mitten im Himmel.
   */
  function sperre(x0, y0, z0, x1, y1, z1) {
    return fest(x0, y0, z0, x1, y1, z1, null, { schicht: SCHICHT.SPERRE, art: 'sperre', wandlauf: false, haken: false, unsichtbar: true });
  }

  /** Nur Bild, beleuchtet. */
  function deko(x0, y0, z0, x1, y1, z1, farbe, o) { N.fest.kasten(x0, y0, z0, x1, y1, z1, farbe, o); }
  /** Nur Bild, leuchtend. */
  function neon(x0, y0, z0, x1, y1, z1, farbe, o) {
    N.neon.kasten(x0, y0, z0, x1, y1, z1, farbe, Object.assign({ unten: true }, o));
    if (!(o && o.ohneLicht)) roehre(x0, y0, z0, x1, y1, z1, farbe);
  }
  /** Nur Bild, leuchtend und flackernd. */
  function flacker(x0, y0, z0, x1, y1, z1, farbe, o) {
    N.flacker.kasten(x0, y0, z0, x1, y1, z1, farbe, Object.assign({ unten: true }, o));
    if (!(o && o.ohneLicht)) roehre(x0, y0, z0, x1, y1, z1, farbe, 0.35);
  }

  /**
   * Treppe aus vollen Stufen. Der Grundriss ist das Rechteck x0..x1, z0..z1, sie steigt in richtung.
   * @param {{ x0: number, x1: number, z0: number, z1: number, yUnten: number, yOben: number,
   *           richtung: '+x'|'-x'|'+z'|'-z', farbe?: string, kante?: string }} a
   * @returns {{ stufen: number, steigung: number }}
   */
  function treppe(a) {
    const hoehe = a.yOben - a.yUnten;
    const stufeMax = Math.min(konfig.welt.stufeMax, 0.34);
    const n = Math.max(1, Math.ceil(hoehe / stufeMax - 1e-6));
    const steigung = hoehe / n;
    const entlangX = a.richtung === '+x' || a.richtung === '-x';
    const von = entlangX ? a.x0 : a.z0, bis = entlangX ? a.x1 : a.z1;
    const lauf = (bis - von) / n;
    const vorwaerts = a.richtung === '+x' || a.richtung === '+z';
    for (let i = 0; i < n; i++) {
      // Stufe i (0 = unterste) liegt am Anfang der Steigrichtung.
      const s0 = vorwaerts ? von + lauf * i : bis - lauf * (i + 1);
      const s1 = s0 + lauf;
      const oben = a.yUnten + steigung * (i + 1);
      const farbe = a.farbe || P.metall;
      const o = { art: 'stufe', wandlauf: false, oben: i % 3 === 0 ? (a.kante || P.bodenLinie) : P.wandHell };
      if (entlangX) fest(s0, a.yUnten, a.z0, s1, oben, a.z1, farbe, o);
      else fest(a.x0, a.yUnten, s0, a.x1, oben, s1, farbe, o);
    }
    return { stufen: n, steigung };
  }

  /**
   * Bruestung oder niedrige Deckungsmauer mit heller Kappe und Leuchtstreifen.
   */
  function mauer(x0, y0, z0, x1, y1, z1, o = {}) {
    const k = fest(x0, y0, z0, x1, y1, z1, o.farbe || P.wandHell, { art: 'deckung', oben: o.oben || P.metall, wandlauf: o.wandlauf === undefined ? false : o.wandlauf });
    // Farbiger Streifen knapp unter der Kante auf den langen Seiten.
    const streifen = o.streifen === undefined ? P.neonOrange : o.streifen;
    if (streifen) {
      const lx = x1 - x0, lz = z1 - z0, d = 0.03, h = 0.12, yo = y1 - 0.14;
      if (lx >= lz) {
        neon(x0 + 0.1, yo - h, z0 - d, x1 - 0.1, yo, z0, streifen);
        neon(x0 + 0.1, yo - h, z1, x1 - 0.1, yo, z1 + d, streifen);
      } else {
        neon(x0 - d, yo - h, z0 + 0.1, x0, yo, z1 - 0.1, streifen);
        neon(x1, yo - h, z0 + 0.1, x1 + d, yo, z1 - 0.1, streifen);
      }
    }
    return k;
  }

  // ------------------------------------------------------------------------------------------------
  // Kisten
  // ------------------------------------------------------------------------------------------------

  /** Zerstoerbare Kiste mit dem Fusspunkt (x, y, z). */
  function kiste(x, z, y = 0) {
    const kante = konfig.welt.kiste.kante, h = kante / 2;
    const wesen = schaden.erzeugeWesen({ art: 'kiste', team: 'neutral', pos: { x, y, z }, hoehe: kante, leben: konfig.welt.kiste.leben });
    schaden.fuegeTrefferkoerperHinzu(wesen, { mitte: { x, y: y + h, z }, halb: { x: h, y: h, z: h } }, { schicht: SCHICHT.KISTE, art: 'kiste' });
    wesen.weltNummer = alleKisten.length;
    wesen.faellt = false;
    wesen.fallTempo = 0;
    kisten.push(wesen);
    alleKisten.push(wesen);
    return wesen;
  }

  /** Geometrie einer Kiste (Ursprung am Fusspunkt): dunkler Koerper, heller Deckel, orange Ecken, kleines Licht. */
  function kistenGeometrie() {
    const kante = konfig.welt.kiste.kante, h = kante / 2;
    if (schoen && gemalt('kiste')) {
      // Schoene Fassung: Quader mit Fase, gemalte Textur (links die Seite, rechts der Deckel).
      const b = new Bau('welt-kiste');
      const ton = 0.62 * A.pegel;
      b.quader({ g: [kante, kante, kante], fuss: [0, 0, 0], fase: 0.035, farbe: [ton, ton, ton * 1.12], faseHell: 1.3, unten: 0.8,
        uv: { feld: { seite: [0.004, 0.004, 0.496, 0.996], oben: [0.504, 0.004, 0.996, 0.996] } } });
      const netz = b.netz(null, { schatten: false });
      return netz.geometry;
    }
    const nb = erzeugeNetzbauer({ normalen: true, schattierung: true });
    const e = 0.03;
    nb.kasten(-h, 0, -h, h, kante, h, P.kiste, { oben: P.kisteDeckel, unten: true });
    // Eckwinkel in Orange (wie auf der Stilvorlage): acht kleine Winkel aus je drei Leisten.
    const l = kante * 0.3, d = 0.07;
    for (const sx of [-1, 1]) for (const sy of [0, 1]) for (const sz of [-1, 1]) {
      const x = sx * h, z = sz * h, y = sy * kante;
      const xa = sx > 0 ? x - l : x, xb = sx > 0 ? x : x + l;
      const za = sz > 0 ? z - l : z, zb = sz > 0 ? z : z + l;
      const ya = sy > 0 ? y - l : y, yb = sy > 0 ? y : y + l;
      const xd0 = sx > 0 ? x - d : x - e, xd1 = sx > 0 ? x + e : x + d;
      const zd0 = sz > 0 ? z - d : z - e, zd1 = sz > 0 ? z + e : z + d;
      const yd0 = sy > 0 ? y - d : y - e, yd1 = sy > 0 ? y + e : y + d;
      nb.kasten(xa - (sx < 0 ? e : 0), yd0, zd0, xb + (sx > 0 ? e : 0), yd1, zd1, P.kisteRand, { unten: true, flach: true });
      nb.kasten(xd0, yd0, za - (sz < 0 ? e : 0), xd1, yd1, zb + (sz > 0 ? e : 0), P.kisteRand, { unten: true, flach: true });
      nb.kasten(xd0, ya - (sy < 0 ? e : 0), zd0, xd1, yb + (sy > 0 ? e : 0), zd1, P.kisteRand, { unten: true, flach: true });
    }
    // Querband und Lichtleiste auf zwei Seiten.
    nb.kasten(-h - e, kante * 0.44, -h * 0.62, h + e, kante * 0.56, h * 0.62, P.wandDunkel, { unten: true, flach: true });
    nb.kasten(-h * 0.62, kante * 0.44, -h - e, h * 0.62, kante * 0.56, h + e, P.wandDunkel, { unten: true, flach: true });
    nb.kasten(-h * 0.2, kante * 0.47, h + e, h * 0.2, kante * 0.53, h + 2 * e, P.neonCyan, { unten: true, flach: true, hell: 1.6 });
    nb.kasten(-h * 0.2, kante * 0.47, -h - 2 * e, h * 0.2, kante * 0.53, -h - e, P.neonCyan, { unten: true, flach: true, hell: 1.6 });
    return nb.baue();
  }

  // ------------------------------------------------------------------------------------------------
  // Sprungfelder
  // ------------------------------------------------------------------------------------------------

  /**
   * Sprungfeld mit dem Mittelpunkt der Trittflaeche (x, y, z).
   * @param {{x:number,y:number,z:number}} impuls m/s
   * @param {{ halbX?: number, halbZ?: number, farbe?: string }} [o]
   */
  function sprungfeld(x, y, z, impuls, o = {}) {
    const halb = { x: o.halbX || 1.2, y: 0.4, z: o.halbZ || 1.2 };
    const imp = { x: impuls.x, y: impuls.y, z: impuls.z };
    const k = kollision.fuegeQuaderHinzu({ mitte: { x, y: y + 0.4, z }, halb },
      { schicht: SCHICHT.AUSLOESER, statisch: true, art: 'sprungfeld', wandlauf: false, haken: false, daten: { impuls: imp } });
    koerper.push(k);
    const feld = { pos: { x, y, z }, halb, impuls: imp, koerper: k };
    sprungfelder.push(feld);
    zeichneSprungfeld(feld, o.farbe || P.sprungfeld);
    return feld;
  }

  function zeichneSprungfeld(feld, farbe) {
    if (!mitBild) return;
    const { x, y, z } = feld.pos, hx = feld.halb.x, hz = feld.halb.z;
    const y0 = y + 0.02;
    // Dunkle Platte, leuchtender Rahmen.
    N.fest.kasten(x - hx, y, z - hz, x + hx, y0, z + hz, P.wandDunkel, { flach: true });
    const r = 0.12, hh = 0.05;
    N.feld.kasten(x - hx, y0, z - hz, x + hx, y0 + hh, z - hz + r, farbe);
    N.feld.kasten(x - hx, y0, z + hz - r, x + hx, y0 + hh, z + hz, farbe);
    N.feld.kasten(x - hx, y0, z - hz + r, x - hx + r, y0 + hh, z + hz - r, farbe);
    N.feld.kasten(x + hx - r, y0, z - hz + r, x + hx, y0 + hh, z + hz - r, farbe);
    // Winkel in Stossrichtung (ohne Seitenschub: nach -Z wie auf der Vorlage). Breite Felder bekommen mehrere Saetze.
    const ix = feld.impuls.x, iz = feld.impuls.z;
    const l = Math.hypot(ix, iz);
    const dx = l > 0.5 ? ix / l : 0, dz = l > 0.5 ? iz / l : -1;
    const qx = -dz, qz = dx;                         // quer zur Stossrichtung
    const entlangX = Math.abs(dx) > Math.abs(dz);
    const quer = entlangX ? hz : hx, laengs = entlangX ? hx : hz;
    const saetze = Math.max(1, Math.round(quer / 1.6));
    const b = Math.min(0.62, quer / saetze * 0.55);
    const anzahl = laengs >= 1.1 ? 3 : 2;
    const abstand = Math.min(0.5, laengs * 0.5);
    for (let s = 0; s < saetze; s++) {
      const versatz = saetze === 1 ? 0 : -quer + (2 * s + 1) * quer / saetze;
      const mx = x + qx * versatz, mz = z + qz * versatz;
      for (let i = 0; i < anzahl; i++) {
        const t = (i - (anzahl - 1) / 2) * abstand;
        const sx = mx + dx * (t + 0.18), sz = mz + dz * (t + 0.18);       // Spitze
        const ax = sx - dx * 0.34, az = sz - dz * 0.34;
        N.feld.balken(sx, sz, ax + qx * b, az + qz * b, y0, 0.13, hh, farbe);
        N.feld.balken(sx, sz, ax - qx * b, az - qz * b, y0, 0.13, hh, farbe);
      }
    }
    // Lichthof: schwache Flaeche und vier aufsteigende Lichtwaende.
    // In der schoenen Fassung nur ein niedriger Schimmer ueber dem Rahmen: ein hoher Vorhang wirkt wie ein glaeserner Quader.
    const hoch = schoen ? Math.min(0.75, 0.35 + feld.impuls.y * 0.02) : Math.min(3.2, 0.9 + feld.impuls.y * 0.1);
    const dunkel = '#000000';
    // In der schoenen Fassung traegt das eingebrannte Licht den Schein, der Vorhang darf duenner sein.
    const vorhang = schoen ? 0.07 : 0.3;
    if (!schoen) N.schein.viereck([x - hx, y0 + 0.01, z + hz], [x + hx, y0 + 0.01, z + hz], [x + hx, y0 + 0.01, z - hz], [x - hx, y0 + 0.01, z - hz], farbe, 0.16);
    const wand = (ax, az, bx, bz) => N.schein.viereck([ax, y0, az], [bx, y0, bz], [bx, y0 + hoch, bz], [ax, y0 + hoch, az], [farbe, farbe, dunkel, dunkel], vorhang);
    wand(x - hx, z + hz, x + hx, z + hz); wand(x + hx, z - hz, x - hx, z - hz);
    wand(x + hx, z + hz, x + hx, z - hz); wand(x - hx, z - hz, x - hx, z + hz);
    if (schoen) {
      // Vier Eckkloetze in Orange wie auf dem Zielbild: Das Feld liest sich als gebautes Geraet, nicht als Lichtfleck.
      const e = 0.2, eh = 0.13;
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
        const cx = x + sx * (hx - e / 2), cz = z + sz * (hz - e / 2);
        N.feld.kasten(cx - e / 2, y0, cz - e / 2, cx + e / 2, y0 + eh, cz + e / 2, P.neonOrange);
      }
      leuchte([x, y + 0.7, z], null, farbe, 1.3, 6.5, 1.5);
      hof([x, y + 0.7, z], Math.max(hx, hz) * 3.4, 2.2, farbe, 0.26, 0);
      tafel(K('licht'), [x, y0 + 0.03, z], [1, 0, 0], [0, 0, -1], hx * 5, hz * 5, LICHTFELD(3), FL(farbe, 0.3));
    }
  }

  // ------------------------------------------------------------------------------------------------
  // Schmuck (nur Bild)
  // ------------------------------------------------------------------------------------------------

  /** Kleiner Zufall nur fuer Schmuck (nie ctx.zufall: das Bild darf die Simulation nicht verschieben). */
  let saat = 977;
  function zufall() {
    saat = (saat + 0x6D2B79F5) >>> 0;
    let t = saat;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }
  const zw = (a, b) => a + (b - a) * zufall();

  /**
   * Punkt auf einer Wandflaeche: seite = Richtung, in die die Flaeche schaut ('+x', '-x', '+z', '-z').
   * Liefert Quader-Ecken fuer ein Rechteck der Breite b (entlang der Wand) und Hoehe h, das t Meter vorsteht.
   */
  function wandRechteck(seite, wx, wy, wz, b, h, t) {
    const hb = b / 2, hh = h / 2;
    switch (seite) {
      case '+x': return [wx, wy - hh, wz - hb, wx + t, wy + hh, wz + hb];
      case '-x': return [wx - t, wy - hh, wz - hb, wx, wy + hh, wz + hb];
      case '+z': return [wx - hb, wy - hh, wz, wx + hb, wy + hh, wz + t];
      default: return [wx - hb, wy - hh, wz - t, wx + hb, wy + hh, wz];
    }
  }

  /** Leuchtendes Rechteck auf einer Wand. (wx, wy, wz) = Mitte auf der Wandflaeche. */
  function wandNeon(seite, wx, wy, wz, b, h, farbe, o = {}) {
    const r = wandRechteck(seite, wx, wy, wz, b, h, o.tiefe || 0.05);
    (o.flackert ? flacker : neon)(r[0], r[1], r[2], r[3], r[4], r[5], farbe, Object.assign({}, o, { ohneLicht: true }));
    if (!schoen || o.ohneLicht) return;
    // Die Leuchte sitzt ein Stueck vor der Wand, damit auch die Wand selbst Licht bekommt.
    const s = SEITE[seite], vor = (d) => [wx + s.n[0] * d, wy, wz + s.n[2] * d];
    if (b >= h) {
      const e = Math.max(0, b / 2 - 0.1), m = vor(0.3);
      if (b >= 0.6) leuchte([m[0] - s.r[0] * e, m[1], m[2] - s.r[2] * e], [m[0] + s.r[0] * e, m[1], m[2] + s.r[2] * e], farbe, 0.55, 5.5, 1.3);
      if (b >= 2 && b <= 7 && !o.ohneHof) hof(vor(0.15), b * 1.15, Math.max(0.9, h * 4), farbe, 0.16, 2, !!o.flackert);
    } else {
      const e = Math.max(0, h / 2 - 0.1), m = vor(0.3);
      if (h >= 0.6) leuchte([m[0], m[1] - e, m[2]], [m[0], m[1] + e, m[2]], farbe, 0.55, 5.5, 1.3);
      if (h >= 2 && h <= 7 && !o.ohneHof) hof(vor(0.15), Math.max(0.9, b * 4), h * 1.1, farbe, 0.16, 0, !!o.flackert);
    }
  }

  /** Beleuchtetes Rechteck auf einer Wand (Tafeln, Blenden). */
  function wandTafel(seite, wx, wy, wz, b, h, farbe, o = {}) {
    const r = wandRechteck(seite, wx, wy, wz, b, h, o.tiefe || 0.08);
    deko(r[0], r[1], r[2], r[3], r[4], r[5], farbe, Object.assign({ unten: true }, o));
  }

  /** Lichthof vor einer Wand: durchscheinendes Viereck, in der Mitte hell, nach aussen dunkel. */
  function wandSchein(seite, wx, wy, wz, b, h, farbe, staerke = 0.35) {
    if (!mitBild) return;
    if (schoen) {
      const s = SEITE[seite];
      tafel(K('licht'), [wx + s.n[0] * 0.04, wy, wz + s.n[2] * 0.04], s.r, OBEN, b, h, LICHTFELD(3), FL(farbe, staerke * 1.1));
      return;
    }
    // Weicher runder Lichtfleck: Faecher aus drei Ringen, nach aussen quadratisch dunkler, am Rand schwarz.
    const t = 0.09, hb = b / 2, hh = h / 2, teile = 12;
    const quer = seite === '+x' || seite === '-x';
    const tiefe = (quer ? wx : wz) + (seite === '+x' || seite === '+z' ? t : -t);
    const ort = (u, v) => (quer ? [tiefe, wy + v, wz + u] : [wx + u, wy + v, tiefe]);
    const radien = [0.36, 0.68, 1], kraft = [staerke * 0.55, staerke * 0.14, 0];
    const m = ort(0, 0);
    let alt = null;
    for (let i = 0; i <= teile; i++) {
      const w = i / teile * Math.PI * 2, c = Math.cos(w), sn = Math.sin(w);
      const ring = radien.map((r) => ort(c * hb * r, sn * hh * r));
      if (alt) {
        N.schein.dreieck(m, alt[0], ring[0], farbe, [staerke, kraft[0], kraft[0]]);
        for (let r = 0; r < 2; r++) N.schein.viereck(alt[r], alt[r + 1], ring[r + 1], ring[r], farbe, [kraft[r], kraft[r + 1], kraft[r + 1], kraft[r]]);
      }
      alt = ring;
    }
  }

  /**
   * Leuchtender Winkel auf einer Wand (Laufrichtung an der Wandlauf-Wand).
   * @param {number} richtung +1: Spitze zeigt entlang der Wandachse nach plus (Z bei X-Waenden, X bei Z-Waenden), -1: nach minus
   */
  function wandWinkel(seite, wx, wy, wz, groesse, richtung, farbe, netzName = 'neon') {
    if (!mitBild) return;
    const nb = N[netzName], L = groesse, d = 0.06, dicke = groesse * 0.22, k = Math.SQRT1_2;
    const aus = seite === '+x' || seite === '+z' ? 1 : -1;
    for (const oben of [1, -1]) {
      const laengs = -richtung * (L / 2) * k, hoch = oben * (L / 2 - dicke * 0.25) * k;
      if (seite === '+x' || seite === '-x') {
        nb.quader(wx + aus * (d / 2 + 0.02), wy + hoch, wz + laengs, d, dicke, L, farbe, { rx: oben * richtung * Math.PI / 4, unten: true, flach: true });
      } else {
        nb.quader(wx + laengs, wy + hoch, wz + aus * (d / 2 + 0.02), L, dicke, d, farbe, { rz: -oben * richtung * Math.PI / 4, unten: true, flach: true });
      }
    }
  }

  /** Orange Wandlampe wie auf der Vorlage: kleiner Leuchtkasten mit Lichthof. */
  function lampe(seite, wx, wy, wz, farbe = P.neonOrange, breite = 1.1) {
    wandTafel(seite, wx, wy, wz, breite + 0.3, 0.5, P.wandDunkel, { tiefe: 0.1 });
    wandNeon(seite, wx, wy, wz, breite, 0.26, farbe, { tiefe: 0.16, hell: 1.25, ohneLicht: true });
    if (!schoen) { wandSchein(seite, wx, wy - 0.5, wz, breite * 3.2, 3.2, farbe, 0.3); return; }
    // Lichtfall an der Wand (oben schmal, unten breit), Hof an der Leuchte, Leuchte zum Einbrennen.
    const s = SEITE[seite];
    tafel(K('licht'), [wx + s.n[0] * 0.03, wy - 1.5, wz + s.n[2] * 0.03], s.r, OBEN, breite * 3.4, 3.6, LICHTFELD(1), FL(farbe, 0.5));
    hof([wx + s.n[0] * 0.25, wy, wz + s.n[2] * 0.25], 1.9, 1.5, farbe, 0.4, 0);
    leuchte([wx + s.n[0] * 0.45, wy - 0.1, wz + s.n[2] * 0.45], null, farbe, 1.2, 7.5, 1.7);
  }

  /**
   * Neonschild aus Balken (frei erfundene Zeichen, keine Schrift).
   * @param {'+x'|'-x'|'+z'|'-z'} seite  @param {number} b Breite  @param {number} h Hoehe
   * @param {string[]} farben  @param {{ flackert?: boolean, muster?: number }} [o]
   */
  function schild(seite, wx, wy, wz, b, h, farben, o = {}) {
    wandTafel(seite, wx, wy, wz, b + 0.4, h + 0.4, P.wandDunkel, { tiefe: 0.12, flach: true });
    if (schoen && (o.muster || 0) !== 3 && gemalt('zeichen')) { leuchtSchild(seite, wx, wy, wz, b, h, farben, o); return; }
    const t = 0.18;
    const stueck = (u, v, bu, hv, farbe, flackert) => {
      // u, v: Versatz in der Schildebene (u entlang der Wand, v nach oben), Anteile -0.5 bis 0.5.
      const cu = u * b, cv = v * h;
      let x = wx, z = wz;
      if (seite === '+x' || seite === '-x') z += cu; else x += cu;
      const r = wandRechteck(seite, x, wy + cv, z, bu * b, hv * h, t);
      (flackert ? flacker : neon)(r[0], r[1], r[2], r[3], r[4], r[5], farbe, { hell: 1.2 });
    };
    const f = farben, fl = !!o.flackert;
    const muster = o.muster || 0;
    if (muster === 0) {            // Rahmen mit drei Balken
      stueck(0, 0.44, 1, 0.08, f[0], false); stueck(0, -0.44, 1, 0.08, f[0], false);
      stueck(-0.46, 0, 0.06, 0.8, f[0], false); stueck(0.46, 0, 0.06, 0.8, f[0], false);
      stueck(-0.2, 0.1, 0.34, 0.12, f[1 % f.length], fl); stueck(0.12, -0.12, 0.5, 0.12, f[2 % f.length], fl);
      stueck(-0.28, -0.14, 0.12, 0.3, f[1 % f.length], fl);
    } else if (muster === 1) {     // senkrechte Zeichenreihe
      for (let i = 0; i < 4; i++) {
        const v = 0.36 - i * 0.24;
        stueck(0, v + 0.07, 0.7, 0.05, f[i % f.length], fl && i % 2 === 0);
        stueck(i % 2 ? -0.22 : 0.22, v, 0.14, 0.18, f[i % f.length], fl && i % 2 === 0);
        stueck(0, v - 0.07, 0.42, 0.05, f[(i + 1) % f.length], false);
      }
    } else if (muster === 2) {     // Pfeil aus Stufen
      for (let i = 0; i < 5; i++) stueck(-0.36 + i * 0.18, 0, 0.1, 0.84 - i * 0.16, f[i % f.length], fl && i === 4);
    } else {                       // Strichliste (Abschnittsnummern im Parcours)
      const n = o.anzahl || 3;
      for (let i = 0; i < n; i++) stueck((i - (n - 1) / 2) * (0.8 / Math.max(n, 3)), 0, 0.09, 0.7, f[0], false);
      stueck(0, -0.46, 0.9, 0.05, f[1 % f.length], fl);
    }
    wandSchein(seite, wx, wy, wz, b + 1.8, h + 1.6, f[0], 0.24);
  }

  /**
   * Leuchtschild der schoenen Fassung: erfundene Zeichen aus der gemalten Zeichenkarte (keine Schrift, keine Marke),
   * dazu Leuchtleisten, Lichthof, Licht auf Wand und Boden und ein Spiegelbild im nassen Boden.
   */
  function leuchtSchild(seite, wx, wy, wz, b, h, farben, o = {}) {
    const s = SEITE[seite], zb = K('zeichen'), Z = Malerei.ZEICHENFELD;
    const vor = (d, u = 0, v = 0) => [wx + s.n[0] * d + s.r[0] * u, wy + v, wz + s.n[2] * d + s.r[2] * u];
    const quer = b >= h;
    const g = (quer ? h : b) * 0.82;
    const n = Math.max(1, Math.floor((quer ? b : h) * 0.96 / (g * 1.04)));
    for (let i = 0; i < n; i++) {
      const t = (i - (n - 1) / 2) * g * 1.04;
      tafel(zb, quer ? vor(0.15, t, 0) : vor(0.15, 0, -t), s.r, OBEN, g, g, Z(Math.floor(zufall() * 12)), HELL(farben[i % farben.length], 1.0));
    }
    const f0 = farben[0];
    if (quer) for (const dy of [-1, 1]) tafel(zb, vor(0.15, 0, dy * (h / 2 + 0.1)), s.r, OBEN, b * 1.14, 0.3, Z(14), FL(f0, 0.8));
    else for (const dq of [-1, 1]) tafel(zb, vor(0.15, dq * (b / 2 + 0.1), 0), OBEN, [-s.r[0], 0, -s.r[2]], h * 1.14, 0.3, Z(14), FL(f0, 0.8));
    hof(vor(0.3), b + 2.6, h + 2.0, f0, 0.3, quer ? 2 : 0, !!o.flackert);
    tafel(K('licht'), vor(0.03), s.r, OBEN, b + 3, h + 2.6, LICHTFELD(3), FL(f0, 0.2));
    if (quer) leuchte(vor(0.5, -b / 2 + 0.2, 0), vor(0.5, b / 2 - 0.2, 0), f0, 1.3, 8.5, 1.9);
    else leuchte(vor(0.5, 0, -h / 2 + 0.2), vor(0.5, 0, h / 2 - 0.2), f0, 1.3, 8.5, 1.9);
    spiegel(vor(0.15), [s.r[0] * b / 2, 0, s.r[2] * b / 2], [0, h / 2, 0], f0, 0.9);
  }

  /**
   * Ballen aus einer verbeulten Kugel (Busch, Bluetenkrone): oben hell, unten dunkel, gemalte Blatttextur.
   * @param {'gruen'|'rosa'} art  @param {number[]} c Mitte  @param {number} r Radius  @param {number} [flach] Stauchung
   */
  function ballen(art, c, r, flach = 0.74, fein = 1) {
    if (!schoen) return;
    const rosa = art === 'rosa';
    const bau = K(rosa ? 'laubRosa' : 'laubGruen');
    const k = 0.62 * A.pegel;
    const hell = rosa ? [1.5 * k, 1.36 * k, 1.45 * k] : [1.2 * k, 1.25 * k, 1.1 * k], tief = rosa ? [0.4 * k, 0.24 * k, 0.52 * k] : [0.24 * k, 0.34 * k, 0.33 * k];
    const ph = [zufall() * 6, zufall() * 6, zufall() * 6];
    const geo = new THREE.IcosahedronGeometry(1, fein);
    const pos = geo.attributes.position, nor = geo.attributes.normal;
    for (let i = 0; i < pos.count; i++) {
      _d.fromBufferAttribute(pos, i).normalize();
      const beule = 1 + 0.13 * Math.sin(_d.x * 4.1 + ph[0]) * Math.cos(_d.y * 3.7 + ph[1]) + 0.08 * Math.sin(_d.z * 6.3 + ph[2] + _d.x * 2);
      pos.setXYZ(i, _d.x * beule, _d.y * beule, _d.z * beule);
      nor.setXYZ(i, _d.x, _d.y, _d.z);
    }
    // Textur je Dreieck von der Seite her aufgelegt, auf die es am meisten zeigt: keine Naht, kein Pol.
    const achse = [];
    for (let i = 0; i < pos.count; i += 3) {
      const x = Math.abs(pos.getX(i) + pos.getX(i + 1) + pos.getX(i + 2)), y = Math.abs(pos.getY(i) + pos.getY(i + 1) + pos.getY(i + 2)), z = Math.abs(pos.getZ(i) + pos.getZ(i + 1) + pos.getZ(i + 2));
      achse.push(y > x && y > z ? 1 : (x > z ? 0 : 2));
    }
    const um = r * 0.42;
    const uvVon = (p, nn, i) => { const a = achse[Math.floor(i / 3)]; return a === 1 ? [p[0] * um + ph[0], p[2] * um + ph[1]] : a === 0 ? [p[2] * um + ph[1], p[1] * um * flach + ph[2]] : [p[0] * um + ph[2], p[1] * um * flach + ph[0]]; };
    const dreh = zufall() * 6, ton = 0.9 + zufall() * 0.2;
    const farbe = (p, nn) => {
      let t = Math.max(0, Math.min(1, (nn[1] * 0.6 + nn[0] * 0.3) * 0.66 + 0.5)); t = t * t * (3 - 2 * t);
      return [(tief[0] + (hell[0] - tief[0]) * t) * ton, (tief[1] + (hell[1] - tief[1]) * t) * ton, (tief[2] + (hell[2] - tief[2]) * t) * ton];
    };
    bau.geometrie(geo, { matrix: lage(c[0], c[1], c[2], [0, dreh, 0], [r, r * flach, r]), uvVon, farbe });
    geo.dispose();
  }

  /** Gruener Bewuchs als Farbtupfer: Ballen mit Blatttextur (schlicht: ein Haufen kleiner verdrehter Quader). */
  function pflanze(x, y, z, breite = 1.4, hoehe = 0.6, tiefe = 0.7) {
    if (!mitBild) return;
    if (schoen) {
      const n = Math.max(2, Math.round((breite + tiefe) * 1.25));
      for (let i = 0; i < n; i++) {
        const r = zw(0.3, 0.48) * Math.min(1.25, 0.8 + hoehe * 0.6);
        ballen('gruen', [x + zw(-breite / 2, breite / 2), y + r * 0.45 + zw(0, hoehe * 0.4), z + zw(-tiefe / 2, tiefe / 2)], r);
        if (zufall() < 0.28) ballen('rosa', [x + zw(-breite / 2, breite / 2), y + r * 0.8 + zw(0, hoehe * 0.4), z + zw(-tiefe / 2, tiefe / 2)], r * 0.42);
      }
      return;
    }
    const n = Math.max(4, Math.round(breite * 4));
    for (let i = 0; i < n; i++) {
      const g = zw(0.22, 0.46);
      N.fest.quader(x + zw(-breite / 2, breite / 2), y + zw(0, hoehe), z + zw(-tiefe / 2, tiefe / 2), g * 1.5, g, g * 1.3,
        zufall() < 0.18 ? P.bluete : P.pflanze, { rx: zw(-0.5, 0.5), ry: zw(0, 3.1), rz: zw(-0.5, 0.5), unten: true, hell: zw(0.75, 1.2), verlauf: 0.8 });
    }
  }

  /** Bluetenbaum: Stamm mit Kollision, Krone nur Bild. */
  function baum(x, z, y = 0, hoehe = 6.5) {
    fest(x - 0.4, y, z - 0.4, x + 0.4, y + hoehe * 0.5, z + 0.4, '#3a2a3c', { art: 'baum', wandlauf: false, unsichtbar: schoen });
    if (!mitBild) return;
    if (schoen) {
      // Schoene Fassung: gewachsener Stamm (liegt ganz im Kollisionsquader), Aeste, Krone aus Bluetenballen.
      const g = S.glatt.bau, rinde = (t) => FL('#6a4a5c', 0.95 - t * 0.3);
      // Der Stamm fuellt den Kollisionsquader (0,8 m Kante, halbe Baumhoehe) fast aus: kein unsichtbarer Rand, an dem man haengen bleibt.
      g.rohr([[x, y, z], [x + 0.03, y + hoehe * 0.22, z - 0.02], [x - 0.04, y + hoehe * 0.42, z + 0.03], [x + 0.05, y + hoehe * 0.62, z]], { radius: (t) => 0.4 - t * 0.16 + (t < 0.12 ? (0.12 - t) * 0.9 : 0), teile: 10, seiten: 9, farbe: rinde });
      for (let i = 0; i < 6; i++) {
        const w = i / 6 * Math.PI * 2 + zw(-0.3, 0.3), r = zw(1.3, 2.3), yo = y + hoehe * zw(0.7, 0.92);
        g.rohr([[x, y + hoehe * zw(0.48, 0.6), z], [x + Math.cos(w) * r * 0.5, yo - 0.5, z + Math.sin(w) * r * 0.5], [x + Math.cos(w) * r, yo, z + Math.sin(w) * r]], { radius: (t) => 0.15 - t * 0.09, teile: 5, seiten: 5, farbe: rinde });
        ballen('rosa', [x + Math.cos(w) * r, yo + 0.2, z + Math.sin(w) * r], zw(1.0, 1.4), 0.74, 2);
      }
      for (let i = 0; i < 13; i++) {
        const w = zw(0, Math.PI * 2), r = zw(0, 2.7);
        ballen('rosa', [x + Math.cos(w) * r, y + hoehe * zw(0.74, 1.04) - r * 0.2, z + Math.sin(w) * r], zw(0.85, 1.5), 0.74, 2);
      }
      hof([x, y + hoehe * 0.85, z], 9, 6, P.bluete, 0.1, 3);
      return;
    }
    N.fest.quader(x + 0.5, y + hoehe * 0.55, z + 0.2, 0.3, 2.2, 0.3, '#3a2a3c', { rz: -0.6, unten: true });
    N.fest.quader(x - 0.6, y + hoehe * 0.55, z - 0.3, 0.3, 2.4, 0.3, '#3a2a3c', { rz: 0.7, rx: 0.3, unten: true });
    for (let i = 0; i < 26; i++) {
      const w = zw(0, Math.PI * 2), r = zw(0.2, 2.9), g = zw(1.0, 2.0);
      N.fest.quader(x + Math.cos(w) * r, y + hoehe * zw(0.6, 1.0) - r * 0.18, z + Math.sin(w) * r, g * 1.3, g * 0.8, g * 1.2,
        zufall() < 0.25 ? '#ff9ee0' : P.bluete, { rx: zw(-0.4, 0.4), ry: zw(0, 3.1), rz: zw(-0.4, 0.4), unten: true, hell: zw(0.7, 1.15), verlauf: 0.7 });
    }
  }

  /** Bodenplatten als flaches Schachbrett in zwei Toenen (nur Deckflaechen). */
  function bodenPlatten(x0, z0, x1, z1, y, groesse, farbeA, farbeB) {
    if (!mitBild) return;
    if (schoen) {
      // Schoene Fassung: die Textur bringt die Fugen selbst mit. Je Feld entscheidet die Stoffzone der Karte.
      const nx = Math.max(1, Math.round((x1 - x0) / groesse)), nz = Math.max(1, Math.round((z1 - z0) / groesse));
      const gx = (x1 - x0) / nx, gz = (z1 - z0) / nz;
      for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) {
        const ax = x0 + gx * i, az = z0 + gz * j;
        stoffVon(farbeA, null, ax + gx / 2, az + gz / 2).nb.viereck([ax, y, az + gz], [ax + gx, y, az + gz], [ax + gx, y, az], [ax, y, az], farbeA, zw(0.95, 1.05));
      }
      return;
    }
    const nx = Math.max(1, Math.round((x1 - x0) / groesse)), nz = Math.max(1, Math.round((z1 - z0) / groesse));
    const gx = (x1 - x0) / nx, gz = (z1 - z0) / nz;
    for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) {
      const ax = x0 + gx * i, az = z0 + gz * j;
      N.fest.viereck([ax, y, az + gz], [ax + gx, y, az + gz], [ax + gx, y, az], [ax, y, az], (i + j) % 2 ? farbeA : farbeB, zw(0.9, 1.12) * 1.12);
    }
  }

  /** Flache Linie am Boden. */
  function bodenLinie(x0, z0, x1, z1, y, breite, farbe, leuchtend = false) {
    (leuchtend ? N.neon : N.fest).balken(x0, z0, x1, z1, y + 0.012, breite, 0.022, farbe, { flach: true });
  }

  /** Winkelpfeile am Boden (Richtung dx, dz), n Stueck hintereinander. */
  function bodenPfeile(x, z, dx, dz, n, y, farbe, groesse = 0.9, leuchtend = true) {
    const l = Math.hypot(dx, dz); dx /= l; dz /= l;
    const qx = -dz, qz = dx;
    const netz = leuchtend ? N.neon : N.fest;
    for (let i = 0; i < n; i++) {
      const sx = x + dx * i * groesse * 1.5, sz = z + dz * i * groesse * 1.5;
      const ax = sx - dx * groesse * 0.7, az = sz - dz * groesse * 0.7;
      netz.balken(sx, sz, ax + qx * groesse, az + qz * groesse, y + 0.012, groesse * 0.22, 0.022, farbe, { flach: true });
      netz.balken(sx, sz, ax - qx * groesse, az - qz * groesse, y + 0.012, groesse * 0.22, 0.022, farbe, { flach: true });
    }
  }

  // ------------------------------------------------------------------------------------------------
  // Abschluss: Netze bauen
  // ------------------------------------------------------------------------------------------------

  /**
   * Baut aus allem Gesammelten die Netze und haengt sie in die Gruppe.
   * @returns {{ materialien: object, kistenNetz: THREE.InstancedMesh|null }}
   */
  function fertig(gruppe) {
    const materialien = {};
    let kistenNetz = null;
    if (!mitBild) return { materialien, kistenNetz };
    const fuege = (name, geometrie, material) => {
      if (!geometrie) { material.dispose(); return null; }
      const netz = new THREE.Mesh(geometrie, material);
      netz.name = 'welt-' + name;
      netz.matrixAutoUpdate = false;
      materialien[name] = material;
      gruppe.add(netz);
      return netz;
    };
    const leuchtet = (o = {}) => new THREE.MeshBasicMaterial(Object.assign({ vertexColors: true, toneMapped: !schoen }, o));
    const kulisse = fuege('kulisse', N.kulisse.baue(), new THREE.MeshBasicMaterial({ vertexColors: true, fog: false }));
    if (kulisse) { kulisse.frustumCulled = false; kulisse.renderOrder = -10; }
    fuege('neon', N.neon.baue(), leuchtet());
    fuege('flacker', N.flacker.baue(), leuchtet());
    fuege('feld', N.feld.baue(), leuchtet());
    const schein = fuege('schein', N.schein.baue(), new THREE.MeshBasicMaterial({
      vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false }));
    if (schein) schein.renderOrder = 5;

    // Bau-Sammler: je Name ein Netz. In der schoenen Fassung wird vorher das Neonlicht eingebrannt.
    const raster = schoen ? lichtRaster(lampen, 4) : null;
    const nah = raster ? (x, y, z) => raster.bei(x, z).length > 0 : null;
    if (schoen && !gemeinsam.uPfuetze.value) gemeinsam.uPfuetze.value = rauschTextur(256, 7);
    for (const [name, bau] of Object.entries(sammler)) {
      if (!bau.ecken) continue;
      const r = materialFuer(name);
      const licht = schoen && r.backen ? { lichter: lampen, raster, kante: r.kante || 0, nah } : null;
      // Erst grob teilen (hoechstens VORTEILUNG Meter je Kante), dann fein in der Naehe der Leuchten: Die feine Teilung
      // fragt nur an der Kantenmitte nach Licht und liefe an einer Leuchte mitten in einer grossen Wand sonst vorbei.
      if (licht && licht.kante > 0) unterteile(bau, VORTEILUNG);
      const wirft = !!r.backen && r.wirft !== false;
      const netz = bau.netz(r.material, { licht, schatten: wirft, empfang: !!r.backen });
      netz.name = 'welt-' + name;
      // himmel.js schaltet fuer alle Lambert-Netze das Werfen ein: Flache Aufkleber und Ranken nimmt das Kennzeichen aus.
      if (!wirft) netz.userData.ohneSchatten = true;
      if (r.renderOrder) netz.renderOrder = r.renderOrder;
      materialien[name] = r.material;
      gruppe.add(netz);
    }
    let hofNetz = null;
    if (hoefe && hoefe.anzahl > 0) { hofNetz = hoefe.baue(); gruppe.add(hofNetz); }
    const hilfe = { materialien, lampen, raster, schoen, brenneEin };
    for (const arbeit of spaeter) arbeit(gruppe, hilfe);

    if (alleKisten.length > 0) {
      const material = new THREE.MeshLambertMaterial({ vertexColors: true, map: schoen ? gemalt('kiste') : null });
      kistenNetz = new THREE.InstancedMesh(kistenGeometrie(), material, alleKisten.length);
      kistenNetz.name = 'welt-kisten';
      kistenNetz.frustumCulled = false;
      materialien.kisten = material;
      const m = new THREE.Matrix4(), weiss = new THREE.Color(1, 1, 1);
      for (const w of alleKisten) {
        m.makeTranslation(w.pos.x, w.pos.y, w.pos.z);
        kistenNetz.setMatrixAt(w.weltNummer, m);
        kistenNetz.setColorAt(w.weltNummer, weiss);
      }
      kistenNetz.instanceMatrix.needsUpdate = true;
      gruppe.add(kistenNetz);
    }
    return { materialien, kistenNetz, schoen, hoefe: hofNetz ? hoefe : null, flackerHoefe, entsorge };
  }

  /** Material und Rezept eines Bau-Sammlers. backen: Neonlicht einbrennen, Schatten werfen und empfangen. */
  function materialFuer(name) {
    const lambert = (textur, nass, dunkel) => {
      const m = new THREE.MeshLambertMaterial({ vertexColors: true, map: textur || null });
      if (schoen) flicke(m, nass > 0 ? { nass, pfuetzenDunkel: dunkel || 0.55 } : {});
      return m;
    };
    if (name.startsWith('fest-')) {
      const s = S[name.slice(5)];
      return { material: lambert(s.textur, (s.def.nass || 0) * A.nass, s.def.dunkel), kante: s.def.kante || 0, backen: true };
    }
    if (name === 'laubGruen') return { material: lambert(gemalt('ballenGruen'), 0), kante: 0, backen: true };
    if (name === 'laubRosa') return { material: lambert(gemalt('ballenRosa'), 0), kante: 0, backen: true };
    // Flach an Wand und Boden: Plakate und Warnbaender, Ranken (Ausschnitt ueber alphaTest), Schachtdeckel und Gullys.
    if (name === 'plakat') {
      const m = lambert(gemalt('plakate'), 0);
      m.polygonOffset = true; m.polygonOffsetFactor = -1; m.polygonOffsetUnits = -1;
      return { material: m, kante: 0, backen: true, wirft: false };
    }
    if (name === 'efeu') {
      const m = lambert(gemalt('efeu'), 0);
      m.alphaTest = 0.5; m.side = THREE.DoubleSide;
      return { material: m, kante: 0, backen: true, wirft: false };
    }
    if (name === 'deckel' || name === 'gully') {
      const m = lambert(holeTextur(name === 'deckel' ? 'abziehbild.kanaldeckel' : 'abziehbild.gully'), 0);
      m.transparent = true; m.depthWrite = false; m.polygonOffset = true; m.polygonOffsetFactor = -2; m.polygonOffsetUnits = -2;
      return { renderOrder: 1, material: m, kante: 0, backen: true, wirft: false };
    }
    if (name === 'zeichen') {
      return { renderOrder: 5, material: new THREE.MeshBasicMaterial({ vertexColors: true, map: gemalt('zeichen'), blending: THREE.AdditiveBlending,
        transparent: true, depthWrite: false, toneMapped: false, fog: false, side: THREE.DoubleSide }) };
    }
    if (name === 'licht') {
      const m = lichtMaterial();
      m.polygonOffset = true; m.polygonOffsetFactor = -3; m.polygonOffsetUnits = -3;
      return { renderOrder: 3, material: m };
    }
    if (name === 'turm') return { material: new THREE.MeshBasicMaterial({ vertexColors: true, map: gemalt('fenster') }) };
    if (name === 'laden') return { material: new THREE.MeshBasicMaterial({ vertexColors: true, map: gemalt('laeden'), toneMapped: false }) };
    return { material: new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false }) };   // leucht und alles Weitere
  }

  /** Brennt das Neonlicht in eine fertige Geometrie in Weltlage ein (Attribut aLicht), fuer Bausatzteile. */
  function brenneEin(geometrie) {
    const p = geometrie.attributes.position, n = geometrie.attributes.normal;
    geometrie.setAttribute('aLicht', new THREE.BufferAttribute(backe(p.array, n.array, lampen, [], lichtRaster(lampen, 4)), 3));
  }

  /** Raeumt ab, was nicht an der Gruppe haengt: Lichthoefe und die angemeldeten Spiegelflaechen. */
  function entsorge() {
    if (hoefe) hoefe.entsorge();
    if (schoen) leereSpiegel();
  }

  return {
    schoen, himmelDa: schoen && !!holeTextur('himmel.wolken_violett'), S, K, SEITE, FL, HELL, tafel, leuchte, hof, spiegel, ballen, stoffZonen, spaeter, lampen, gemalt,
    P, N, mitBild, koerper, kisten, alleKisten, sprungfelder, wandlaufWaende,
    fest, sperre, deko, neon, flacker, treppe, mauer, kiste, sprungfeld,
    wandNeon, wandTafel, wandSchein, wandWinkel, lampe, schild, pflanze, baum, bodenPlatten, bodenLinie, bodenPfeile,
    zufall, zw, fertig,
  };
}
