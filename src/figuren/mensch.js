// Bauplaene und Geometrie der menschlichen Figuren: Spielfigur nach Charakter-Einstellungen und die drei
// Gegnerrollen. Alles in Metern bei Bezugshoehe 1,8 m, Ursprung am Fusspunkt, Blick nach -Z.
// Ohne DOM. Die Figur besteht aus hoechstens sechs Netzen: Rumpf (mit Kopf), zwei Arme, zwei Beine, Leuchtteile.

import * as THREE from 'three';
import { PALETTE, KONFIG } from '../kern/index.js';
import { Former, mischeFarbe, sichereFarbe } from './bau.js';

/** Bezugshoehe der Bauplaene. */
export const BEZUGSHOEHE = 1.8;
/** Hoehe des Hueftgelenks ueber dem Fusspunkt. */
export const HUEFTE = 0.94;
/** Hoehe des Schultergelenks. */
export const SCHULTER = 1.43;
/** Armhaltung beim Anlegen (rad nach vorn). Ellbogen und Griff sind so gebaut, dass die Waffe dann waagerecht liegt. */
export const ARM_ANLEGEN = 0.9;

const TEIL_STANDARD = { kopf: 'haare', schultern: 'platten', ruecken: 'schal', handschuhe: 'lang', beine: 'schoner' };

function wahl(wert, erlaubt, ersatz) { return erlaubt.indexOf(wert) >= 0 ? wert : ersatz; }

/** Bauplan der Spielfigur aus den Charakter-Einstellungen (fehlende oder unbekannte Werte: Standard). */
export function planSpieler(charakter) {
  const std = KONFIG.charakter.standard;
  const f = (charakter && charakter.farben) || {};
  const t = (charakter && charakter.teile) || {};
  const haupt = sichereFarbe(f.haupt, std.farben.haupt);
  return {
    breite: 1, masse: 1, waffe: 'keine', ellbogen: 0.32, ellbogenLinks: 0.32,
    farben: {
      haupt, zweit: sichereFarbe(f.zweit, std.farben.zweit), akzent: sichereFarbe(f.akzent, std.farben.akzent),
      haut: sichereFarbe(f.haut, std.farben.haut), haare: sichereFarbe(f.haare, std.farben.haare),
      dunkel: PALETTE.spielerDunkel, licht: sichereFarbe(f.akzent, std.farben.akzent),
    },
    kopf: wahl(t.kopf, ['haare', 'zopf', 'kapuze', 'helm', 'visier'], TEIL_STANDARD.kopf),
    schultern: wahl(t.schultern, ['keine', 'platten', 'breit'], TEIL_STANDARD.schultern),
    ruecken: wahl(t.ruecken, ['kein', 'schal', 'rucksack', 'tank'], TEIL_STANDARD.ruecken),
    handschuhe: wahl(t.handschuhe, ['kurz', 'lang'], TEIL_STANDARD.handschuhe),
    beine: wahl(t.beine, ['schlicht', 'schoner', 'stiefel'], TEIL_STANDARD.beine),
  };
}

/** Bauplaene der Gegnerrollen: Rot und Grau, leuchtendes Visier, je Rolle ein eigener Umriss. */
export function planGegner(art) {
  const P = PALETTE;
  if (art === 'stuermer') {
    // breit und gepanzert, wuchtige Schultern, kurze dicke Flinte
    return {
      breite: 1.3, masse: 1.3, waffe: 'flinte', ellbogen: 1.25, ellbogenLinks: 1.05,
      farben: { haupt: P.gegnerRot, zweit: P.gegnerGrau, akzent: P.gegnerDunkelrot, haut: P.gegnerDunkel, haare: P.gegnerDunkel, dunkel: P.gegnerDunkel, licht: P.gegnerLicht },
      kopf: 'gegnerhelm', visier: 'breit', schultern: 'wuchtig', ruecken: 'kanister', handschuhe: 'lang', beine: 'schoner',
    };
  }
  if (art === 'scharfschuetze') {
    // schlank, Umhang, ein leuchtendes Auge, sehr langes Gewehr
    return {
      breite: 0.9, masse: 0.86, waffe: 'langgewehr', ellbogen: 1.25, ellbogenLinks: 1.05,
      farben: { haupt: P.gegnerDunkelrot, zweit: P.gegnerGrau, akzent: P.gegnerRot, haut: P.gegnerDunkel, haare: P.gegnerDunkel, dunkel: P.gegnerDunkel, licht: P.gegnerLicht },
      kopf: 'gegnerhelm', visier: 'auge', schultern: 'umhang', ruecken: 'antenne', handschuhe: 'kurz', beine: 'stiefel',
    };
  }
  // flankierer: leicht, grau mit roten Streifen, Finne am Helm, flatterndes Tuch, kleine Maschinenpistole
  return {
    breite: 0.92, masse: 0.86, waffe: 'mp', ellbogen: 1.25, ellbogenLinks: 0.6,
    farben: { haupt: P.gegnerGrau, zweit: P.gegnerDunkel, akzent: P.gegnerRot, haut: P.gegnerDunkel, haare: P.gegnerDunkel, dunkel: P.gegnerDunkel, licht: P.gegnerLicht },
    kopf: 'gegnerhelm', visier: 'keil', schultern: 'keine', ruecken: 'schal', handschuhe: 'kurz', beine: 'schlicht',
  };
}

// ------------------------------------------------------------------------------------------------
// Waffen der Gegner. Im Waffenrahmen zeigt -y nach vorn (Laufrichtung der Kugel) und -z nach oben.
// ------------------------------------------------------------------------------------------------

/** Baut die Waffe in den aktuellen Rahmen von arm. Liefert die Muendung als { u (oben), l (vorn) } im Waffenrahmen. */
function baueWaffe(arm, waffe, F) {
  // W(farbe, breite, hoehe, laenge, x, oben, vorn)
  const W = (farbe, b, hoehe, laenge, x, oben, vorn, o) => arm.quader(farbe, b, laenge, hoehe, x, -vorn, -oben, o);
  const grau = PALETTE.metall;
  if (waffe === 'flinte') {
    W(F.dunkel, 0.075, 0.115, 0.42, 0, 0.03, 0.1);
    W(grau, 0.05, 0.05, 0.24, 0, 0.055, 0.42);
    W(F.akzent, 0.055, 0.045, 0.2, 0, -0.005, 0.38);
    W(F.dunkel, 0.055, 0.095, 0.17, 0, 0, -0.18, { unten: [1, 0.7] });
    W(F.haupt, 0.05, 0.13, 0.075, 0, -0.085, 0.14);
    W(F.licht, 0.08, 0.022, 0.11, 0, 0.065, 0.17, { schatten: 1 });
    return { u: 0.055, l: 0.55 };
  }
  if (waffe === 'langgewehr') {
    W(F.dunkel, 0.055, 0.09, 0.5, 0, 0.03, 0.12);
    W(grau, 0.03, 0.03, 0.62, 0, 0.045, 0.68);
    W(F.dunkel, 0.048, 0.048, 0.08, 0, 0.045, 1.0);
    W(grau, 0.045, 0.05, 0.24, 0, 0.11, 0.15);
    W(F.licht, 0.036, 0.036, 0.012, 0, 0.11, 0.276, { schatten: 1 });
    W(F.haupt, 0.045, 0.1, 0.24, 0, 0, -0.24, { unten: [1, 0.75] });
    W(F.dunkel, 0.04, 0.1, 0.05, 0, -0.07, 0.1);
    return { u: 0.045, l: 1.05 };
  }
  if (waffe === 'mp') {
    W(F.dunkel, 0.055, 0.09, 0.26, 0, 0.03, 0.08);
    W(grau, 0.032, 0.032, 0.1, 0, 0.04, 0.26);
    W(F.akzent, 0.042, 0.15, 0.05, 0, -0.085, 0.09);
    W(F.licht, 0.06, 0.018, 0.07, 0, 0.065, 0.1, { schatten: 1 });
    return { u: 0.04, l: 0.32 };
  }
  return null;
}

// ------------------------------------------------------------------------------------------------
// Koerperbau
// ------------------------------------------------------------------------------------------------

/**
 * Baut die Geometrien einer menschlichen Figur nach Bauplan.
 * @returns {{ rumpf, armL, armR, beinL, beinR, leucht, muendung: {x,y,z}, schulterX: number, hueftX: number, zweihand: boolean, hatWaffe: boolean }}
 *   Geometrien relativ zum jeweiligen Gelenk: Rumpf und Leuchtteile zur Huefte (0, HUEFTE, 0), Arme zur Schulter,
 *   Beine zum Hueftgelenk. muendung: Muendung im Anschlag, relativ zum Fusspunkt, bei Bezugshoehe.
 */
export function baueMensch(plan) {
  const F = Object.assign({}, plan.farben);
  const br = plan.breite, ms = plan.masse;
  F.hose = mischeFarbe(F.haupt, F.dunkel, 0.55);
  F.bauch = mischeFarbe(F.haupt, F.dunkel, 0.72);
  F.akzentDunkel = mischeFarbe(F.akzent, F.dunkel, 0.45);
  const lang = plan.handschuhe === 'lang';
  const schulterX = 0.25 * br, hueftX = 0.105 * (0.8 + 0.2 * br);

  const rumpf = new Former(), leucht = new Former();
  leucht.schatten = 1;
  const R = (farbe, b, h, t, x, y, z, o) => rumpf.quader(farbe, b, h, t, x, y - HUEFTE, z, o);
  const L = (farbe, b, h, t, x, y, z, o) => leucht.quader(farbe, b, h, t, x, y - HUEFTE, z, o);

  // ---- Rumpf ----
  R(F.dunkel, 0.33 * br, 0.17, 0.21 * ms, 0, 0.955, 0, { unten: [0.8, 0.9] });                    // Becken
  R(F.akzent, 0.35 * br, 0.05, 0.225 * ms, 0, 1.045, 0);                                          // Guertel
  R(F.bauch, 0.3 * br, 0.16, 0.19 * ms, 0, 1.14, 0, { oben: [1.15, 1.1] });                       // Bauch
  R(F.haupt, 0.45 * br, 0.27, 0.25 * ms, 0, 1.355, 0, { unten: [0.76, 0.84], oben: [1, 0.9] });   // Brust
  R(F.zweit, 0.3 * br, 0.16, 0.05, 0, 1.375, -0.125 * ms, { unten: [0.7, 1] });                   // Brustplatte
  R(F.akzent, 0.08 * br, 0.16, 0.052, 0, 1.375, -0.127 * ms, { unten: [0.5, 1] });                // Mittelstreifen
  L(F.licht, 0.05, 0.03, 0.02, 0.085 * br, 1.42, -0.155 * ms);                                    // Brustlicht
  R(F.haut, 0.1, 0.08, 0.1, 0, 1.52, 0);                                                          // Hals

  // ---- Kopf ----
  const kopfBasis = () => R(F.haut, 0.185, 0.23, 0.205, 0, 1.665, -0.005, { unten: [0.78, 0.86] });
  const augen = () => {
    R(F.dunkel, 0.034, 0.024, 0.012, -0.045, 1.688, -0.105, { schatten: 1 });
    R(F.dunkel, 0.034, 0.024, 0.012, 0.045, 1.688, -0.105, { schatten: 1 });
  };
  const haarKappe = () => {
    R(F.haare, 0.205, 0.08, 0.225, 0, 1.775, 0.008, { oben: [0.8, 0.82], vz: 0.012 });
    R(F.haare, 0.195, 0.15, 0.05, 0, 1.69, 0.105, { unten: [0.85, 1] });
    R(F.haare, 0.2, 0.05, 0.06, 0.01, 1.752, -0.1, { rx: 0.3, rz: -0.12 });
  };
  const helmSchale = () => {
    R(F.zweit, 0.235, 0.13, 0.255, 0, 1.768, 0.005, { oben: [0.76, 0.8] });
    R(F.dunkel, 0.245, 0.03, 0.262, 0, 1.708, 0.005);
    R(F.zweit, 0.24, 0.13, 0.06, 0, 1.64, 0.105);
    R(F.akzent, 0.04, 0.05, 0.22, 0, 1.845, 0.012, { oben: [1, 0.7] });
  };
  if (plan.kopf === 'gegnerhelm') {
    R(F.haupt, 0.24, 0.27, 0.25, 0, 1.675, 0, { oben: [0.74, 0.8], unten: [0.82, 0.88] });
    R(F.dunkel, 0.2, 0.12, 0.04, 0, 1.662, -0.112);
    R(F.zweit, 0.26, 0.05, 0.27, 0, 1.578, 0);
    if (plan.visier === 'breit') {
      L(F.licht, 0.17, 0.036, 0.02, 0, 1.678, -0.136);
      R(F.akzent, 0.055, 0.07, 0.25, 0, 1.835, 0.005, { oben: [1, 0.6] });           // Kamm
      R(F.zweit, 0.05, 0.1, 0.12, -0.13, 1.64, -0.02);                               // Wangenschutz
      R(F.zweit, 0.05, 0.1, 0.12, 0.13, 1.64, -0.02);
    } else if (plan.visier === 'auge') {
      R(F.zweit, 0.095, 0.095, 0.06, 0.035, 1.678, -0.13);
      L(F.licht, 0.06, 0.06, 0.02, 0.035, 1.678, -0.165);
      R(F.akzent, 0.27, 0.1, 0.2, 0, 1.79, 0.05, { oben: [0.6, 0.7] });              // Kapuzenansatz
    } else {
      L(F.licht, 0.085, 0.028, 0.02, -0.048, 1.682, -0.136, { rz: -0.4 });
      L(F.licht, 0.085, 0.028, 0.02, 0.048, 1.682, -0.136, { rz: 0.4 });
      R(F.akzent, 0.03, 0.15, 0.16, 0, 1.83, 0.08, { rx: 0.5, oben: [1, 0.4] });    // Finne
    }
  } else if (plan.kopf === 'kapuze') {
    kopfBasis(); augen();
    R(F.haupt, 0.245, 0.265, 0.235, 0, 1.685, 0.03, { oben: [0.8, 0.82], unten: [0.95, 0.95] });
    R(F.akzent, 0.2, 0.03, 0.03, 0, 1.805, -0.07);
    R(F.haupt, 0.28, 0.06, 0.22, 0, 1.525, 0.04);
  } else if (plan.kopf === 'helm') {
    kopfBasis(); augen(); helmSchale();
  } else if (plan.kopf === 'visier') {
    kopfBasis(); helmSchale();
    R(F.dunkel, 0.2, 0.075, 0.03, 0, 1.675, -0.108);
    L(F.licht, 0.185, 0.05, 0.02, 0, 1.678, -0.126);
  } else if (plan.kopf === 'zopf') {
    kopfBasis(); augen(); haarKappe();
    R(F.haare, 0.08, 0.3, 0.08, 0, 1.59, 0.185, { rx: -0.32, unten: 0.45 });
    R(F.akzent, 0.09, 0.035, 0.09, 0, 1.722, 0.145, { rx: -0.32 });
  } else {
    kopfBasis(); augen(); haarKappe();
  }

  // ---- Schultern (sitzen am Rumpf) ----
  for (const s of [-1, 1]) {
    if (plan.schultern === 'platten') {
      R(F.zweit, 0.16, 0.06, 0.2, s * 0.275 * br, 1.5, 0, { rz: -s * 0.3, oben: [0.8, 0.85] });
      R(F.akzent, 0.165, 0.02, 0.205, s * 0.283 * br, 1.468, 0, { rz: -s * 0.3 });
    } else if (plan.schultern === 'breit') {
      R(F.zweit, 0.21, 0.1, 0.25, s * 0.3 * br, 1.505, 0, { rz: -s * 0.25, oben: [0.7, 0.8] });
      R(F.akzent, 0.1, 0.025, 0.255, s * 0.29 * br, 1.56, 0, { rz: -s * 0.25 });
    } else if (plan.schultern === 'wuchtig') {
      R(F.haupt, 0.27, 0.16, 0.31, s * 0.3 * br, 1.505, 0, { rz: -s * 0.2, oben: [0.62, 0.78] });
      R(F.zweit, 0.28, 0.045, 0.32, s * 0.31 * br, 1.44, 0, { rz: -s * 0.2 });
      R(F.akzent, 0.09, 0.05, 0.14, s * 0.27 * br, 1.6, 0, { rz: -s * 0.2 });
    }
  }
  if (plan.schultern === 'umhang') {
    R(F.akzent, 0.52 * br, 0.1, 0.3, 0, 1.495, 0.01, { oben: [0.55, 0.7] });
    R(F.haupt, 0.4 * br, 0.5, 0.04, 0, 1.24, 0.165, { rx: -0.14, unten: [1.2, 1] });
    R(F.akzent, 0.44 * br, 0.05, 0.045, 0, 1.0, 0.2, { rx: -0.14 });
  }

  // ---- Ruecken ----
  if (plan.ruecken === 'schal') {
    R(F.akzent, 0.25, 0.075, 0.25, 0, 1.522, 0, { oben: [0.88, 0.9] });
    R(F.akzent, 0.1, 0.36, 0.03, 0.07, 1.36, 0.175, { rx: -0.3, unten: [0.6, 1] });
    R(F.akzentDunkel, 0.07, 0.26, 0.03, -0.035, 1.39, 0.18, { rx: -0.45, unten: [0.6, 1] });
  } else if (plan.ruecken === 'rucksack') {
    R(F.dunkel, 0.27, 0.3, 0.13, 0, 1.32, 0.185 * ms, { oben: [0.9, 0.85] });
    R(F.akzent, 0.2, 0.08, 0.02, 0, 1.4, 0.255 * ms);
    R(F.zweit, 0.29, 0.05, 0.1, 0, 1.2, 0.19 * ms);
  } else if (plan.ruecken === 'tank') {
    R(F.dunkel, 0.26, 0.05, 0.08, 0, 1.47, 0.17);
    for (const s of [-1, 1]) {
      R(F.zweit, 0.1, 0.34, 0.1, s * 0.075, 1.31, 0.185, { oben: 0.75, unten: 0.75 });
      L(F.licht, 0.03, 0.2, 0.02, s * 0.075, 1.31, 0.242);
    }
  } else if (plan.ruecken === 'kanister') {
    R(F.dunkel, 0.3 * br, 0.28, 0.14, 0, 1.33, 0.2 * ms);
    L(F.licht, 0.16, 0.03, 0.02, 0, 1.37, 0.275 * ms);
  } else if (plan.ruecken === 'antenne') {
    R(F.dunkel, 0.16, 0.2, 0.08, 0, 1.38, 0.21);
    R(F.zweit, 0.016, 0.5, 0.016, 0.06, 1.72, 0.22);
    L(F.licht, 0.035, 0.035, 0.035, 0.06, 1.98, 0.22);
  }

  // ---- Arme (Ursprung im Schultergelenk, haengen nach -y) ----
  const griff = Math.PI / 2 - ARM_ANLEGEN - plan.ellbogen;
  let muendungWaffe = null;
  const arm = (s) => {
    const A = new Former();
    const ox = s * 0.02;
    const ellbogen = s > 0 ? plan.ellbogen : plan.ellbogenLinks;
    A.quader(F.haupt, 0.125 * ms, 0.12, 0.135 * ms, 0, -0.02, 0, { oben: 0.8 });
    A.quader(F.haupt, 0.105 * ms, 0.27, 0.115 * ms, ox, -0.15, 0, { unten: 0.85 });
    A.in(ox, -0.28, 0, ellbogen, 0, 0, () => {
      if (lang) {
        A.quader(F.zweit, 0.1 * ms, 0.21, 0.11 * ms, 0, -0.115, 0, { unten: 0.85 });
        A.quader(F.akzent, 0.03, 0.17, 0.05, s * 0.055 * ms, -0.115, 0);                // Schiene
      } else {
        A.quader(F.haut, 0.085 * ms, 0.21, 0.095 * ms, 0, -0.115, 0, { unten: 0.85 });
        A.quader(F.zweit, 0.097 * ms, 0.045, 0.107 * ms, 0, -0.205, 0);                 // Stulpe
      }
      A.quader(lang ? F.zweit : F.dunkel, 0.09 * ms, 0.1, 0.1 * ms, 0, -0.27, 0, { unten: 0.8 });
      if (s > 0 && plan.waffe !== 'keine') {
        A.in(0, -0.28, 0, griff, 0, 0, () => { muendungWaffe = baueWaffe(A, plan.waffe, F); });
      }
    });
    return A.baue();
  };
  const armL = arm(-1), armR = arm(1);

  // ---- Beine (Ursprung im Hueftgelenk) ----
  const bein = () => {
    const B = new Former();
    B.quader(F.hose, 0.155 * ms, 0.46, 0.175 * ms, 0, -0.22, 0, { unten: [0.78, 0.8] });
    B.quader(F.dunkel, 0.12 * ms, 0.4, 0.14 * ms, 0, -0.64, 0.01, { unten: [0.85, 0.9] });
    B.quader(F.zweit, 0.13 * ms, 0.1, 0.27 * ms, 0, -0.89, -0.05, { oben: [0.9, 0.8], vz: 0.03 });
    B.quader(F.akzent, 0.136 * ms, 0.026, 0.276 * ms, 0, -0.927, -0.05);
    if (plan.beine === 'schoner') {
      B.quader(F.zweit, 0.14 * ms, 0.13, 0.05, 0, -0.45, -0.095 * ms, { oben: [0.8, 1], unten: [0.8, 1] });
      B.quader(F.akzent, 0.05, 0.04, 0.02, 0, -0.45, -0.125 * ms);
    } else if (plan.beine === 'stiefel') {
      B.quader(F.zweit, 0.145 * ms, 0.3, 0.165 * ms, 0, -0.7, 0.005, { unten: 0.9 });
      B.quader(F.akzent, 0.15 * ms, 0.03, 0.17 * ms, 0, -0.56, 0.005);
    }
    return B.baue();
  };

  // ---- Muendung im Anschlag (Rechnung wie in der Animation: Schulter, Anlegen, Ellbogen, Griff) ----
  const muendung = { x: schulterX, y: 1.35, z: -0.45 };
  if (muendungWaffe) {
    const m = new THREE.Matrix4().makeTranslation(schulterX, SCHULTER, 0);
    m.multiply(new THREE.Matrix4().makeRotationX(ARM_ANLEGEN));
    m.multiply(new THREE.Matrix4().makeTranslation(0.02, -0.28, 0));
    m.multiply(new THREE.Matrix4().makeRotationX(plan.ellbogen));
    m.multiply(new THREE.Matrix4().makeTranslation(0, -0.28, 0));
    m.multiply(new THREE.Matrix4().makeRotationX(griff));
    const p = new THREE.Vector3(0, -muendungWaffe.l, -muendungWaffe.u).applyMatrix4(m);
    muendung.x = p.x; muendung.y = p.y; muendung.z = p.z;
  }

  return {
    rumpf: rumpf.baue(), armL, armR, beinL: bein(), beinR: bein(), leucht: leucht.baue(),
    muendung, schulterX, hueftX,
    hatWaffe: plan.waffe !== 'keine',
    zweihand: plan.waffe === 'flinte' || plan.waffe === 'langgewehr',
  };
}
