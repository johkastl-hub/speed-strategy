// Waffenmodell der Ich-Sicht: fuenf Waffen und zwei Arme.
//
// Sturmgewehr, Pistole, Streublaster (die Schrotflinte) und Messer sind erzeugte Modelle aus dem Lager ('waffe.gewehr',
// 'waffe.pistole', 'waffe.schrotflinte', 'waffe.messer', jeweils Sparfassung 'ichsicht' mit rund 15.000 Dreiecken).
// Wo sie im Waffenraum sitzen und wo die Haende greifen, steht in posen.js (LAGER_WAFFEN). Das Scharfschuetzengewehr
// ist im Code gebaut, in der Art des Gewehrs: helle Platten ueber dunklem Kern, orange Akzente, tuerkise
// Leuchtstreifen, gefaste Kanten, gemaltes Sammelbild (malerei.js). Fehlt ein Modell (Node, ?lager=aus, Datei weg),
// steht an seiner Stelle eine im Code gebaute Fassung, deren Muendung an derselben Stelle endet, damit die
// Leuchtspur in beiden Faellen an der sichtbaren Muendung beginnt.
// Arme: kurze Unterarme mit Handschuh in den Charakterfarben, starr an den Griffpunkten.
//
// Licht: MeshLambertMaterial nach dem Rezept des Lagers, beleuchtet von den Lichtern der Welt (haupt.js schaltet sie
// auf die Sicht-Ebene). Die Waffe steht also im selben Licht wie die Gasse, in der der Spieler steht.
// Bewegung beim Laufen, Zielen, Schiessen, Nachladen, Wechseln und beim Messerhieb.
//
// Laeuft ohne DOM auch in Node (dort nur fuer Tests, ohne Sammelbild und ohne Datei). Im Spiel entsteht das Modell
// nur im Browser und haengt als Kind an ctx.kamera, alle Netze auf der Sicht-Ebene (render.sichtEbene).
// Je Bild hoechstens fuenf Zeichenaufrufe: Waffe, Leuchtteile, bewegliches Teil oder Aufsaetze, rechter Arm, linker Arm.

import * as THREE from 'three';
import { lager as gemeinsamesLager, eigeneKopie } from '../lager/index.js';
import { erzeugeBauer } from './bauer.js';
import { maleSammelbild } from './malerei.js';
import { haltungVon, ursprungImSichtraum, LAGER_WAFFEN } from './posen.js';

const KENNUNGEN = ['pistole', 'sturmgewehr', 'schrotflinte', 'scharfschuetzengewehr', 'messer'];
const WEISS = '#ffffff';
/** Sparfassung, in der die Waffen aus dem Lager vor der Kamera haengen. */
const LAGER_FASSUNG = 'ichsicht';
/** Anteil der Farbe, der von selbst leuchtet (wie beim Gewehr aus dem Lager), damit nichts im Schatten absaeuft. */
const EIGENLICHT = 0.16;
/**
 * Die gebaute Ersatzfassung der Schrotflinte wird vor dem Griff (z < 0) auf diesen Anteil gestaucht. So endet sie an
 * der Muendung der Haltung, die zum kurzen Streublaster aus dem Lager gehoert (posen.js).
 */
const SCHROT_STAUCHUNG = 0.395 / 0.666;
/** Tempo, mit dem der Rueckschlag am Modell ansteigt (je Sekunde). 34 heisst: nach 0,03 s sind knapp zwei Drittel da. */
const STOSS_ANSTIEG = 34;

function klemme(w, a, b) { return w < a ? a : (w > b ? b : w); }
function weich(t) { t = klemme(t, 0, 1); return t * t * (3 - 2 * t); }
function rampe(p, a, b) { return weich((p - a) / (b - a)); }
/** 0 vor a, steigt bis b auf 1, bleibt bis c, faellt bis d auf 0. */
function glocke(p, a, b, c, d) { return p < c ? rampe(p, a, b) : 1 - rampe(p, c, d); }
function daempfe(aktuell, ziel, rate, dt) { return ziel + (aktuell - ziel) * Math.exp(-rate * dt); }

function mischeHex(a, b, t) {
  const c = new THREE.Color(a).lerp(new THREE.Color(b), t);
  return '#' + c.getHexString();
}

/** Farben der gebauten Waffen: aus der Palette, etwas zum Ton des erzeugten Gewehrs gezogen (Flieder und Nachtviolett). */
function waffenFarben(P) {
  const H = mischeHex(P.waffeHell, '#c3b4ea', 0.3);
  const D = mischeHex(P.waffeDunkel, '#22123c', 0.55);
  return {
    H, D,
    A: mischeHex(P.waffeAkzent, '#c05a12', 0.2),
    M: mischeHex(H, D, 0.6),               // mittleres Grau
    S: mischeHex(D, '#000000', 0.55),      // fast schwarz (Laufinneres, Fugen)
  };
}

/**
 * Aufsaetze des Sturmgewehrs. Sie passen an das erzeugte Gewehr und an seine gebaute Ersatzfassung, weil beide
 * dieselben Masse haben. Waffenraum: Ursprung am oberen Ende des Griffs, Lauf nach -z.
 */
function baueGewehrAufsaetze(K, L, hat, F, mitMagazin) {
  const { H, D, A, S } = F;
  const beide = (fn) => { fn(1); fn(-1); };
  if (hat('zielfernrohr')) {
    // Vergroesserungsrohr vor dem Leuchtpunktvisier, auf der Schiene des Handschutzes
    K.quader([0, 0.126, -0.315], [0.022, 0.03, 0.022], D);
    K.quader([0, 0.126, -0.235], [0.022, 0.03, 0.022], D);
    K.rohr([0, 0.160], -0.345, -0.212, 0.0215, 12, D);
    K.rohr([0, 0.160], -0.382, -0.345, 0.0215, 12, H, { radiusVorn: 0.028 });
    K.rohr([0, 0.160], -0.290, -0.270, 0.0245, 12, A);
    K.quader([0, 0.187, -0.280], [0.016, 0.012, 0.018], A, { fase: 0.004 });
    K.quader([0.026, 0.160, -0.280], [0.012, 0.016, 0.018], D, { fase: 0.004 });
    L.rohr([0, 0.160], -0.3835, -0.3815, 0.0245, 12, WEISS, { leuchtend: true });
  }
  if (hat('schalldaempfer')) {
    K.rohr([0, 0.073], -0.740, -0.585, 0.0265, 12, D, { fase: 0.005 });
    K.rohr([0, 0.073], -0.612, -0.590, 0.0305, 12, H);
    K.rohr([0, 0.073], -0.7415, -0.7385, 0.012, 10, S, { fase: 0 });
    beide((v) => L.quader([0.0268 * v, 0.073, -0.675], [0.002, 0.006, 0.06], WEISS, { leuchtend: true }));
  }
  if (mitMagazin && hat('magazin')) {
    // Verlaengerung unter dem Magazin, in dessen Schraege
    K.profil([[-0.226, -0.118], [-0.130, -0.142], [-0.146, -0.196], [-0.240, -0.172]], -0.016, 0.016, D, { kachel: 'rillen' });
    K.profil([[-0.243, -0.168], [-0.143, -0.193], [-0.148, -0.208], [-0.248, -0.183]], -0.019, 0.019, A);
  }
}

/**
 * Gebaute Zutaten zu Pistole, Streublaster und Messer aus dem Lager: die Aufsaetze und die leuchtende Schneide des
 * Messers. Die Orte gehoeren zu den Modellen, wie LAGER_WAFFEN (posen.js) sie in den Waffenraum legt.
 */
function baueModellAufsaetze(kennung, K, L, hat, F) {
  const { H, D, A, S } = F;
  const beide = (fn) => { fn(1); fn(-1); };
  if (kennung === 'pistole') {
    if (hat('schalldaempfer')) {
      // Die Muendung des Modells ist ein hoher Block: Der Daempfer sitzt an der Stelle, an der die Haltung schiesst.
      K.rohr([0, 0.052], -0.325, -0.190, 0.0195, 12, D, { fase: 0.004 });
      K.rohr([0, 0.052], -0.212, -0.192, 0.0225, 12, H);
      K.rohr([0, 0.052], -0.3265, -0.3235, 0.0095, 10, S, { fase: 0 });
      beide((v) => L.quader([0.0198 * v, 0.052, -0.27], [0.002, 0.005, 0.05], WEISS, { leuchtend: true }));
    }
    if (hat('magazin')) {
      // Verlaengerung unter dem Griffboden des Modells (Boden bei y = -0.108, schraeg nach hinten)
      K.profil([[0.030, -0.104], [0.092, -0.090], [0.108, -0.140], [0.046, -0.154]], -0.016, 0.016, D, { kachel: 'rillen' });
      K.profil([[0.044, -0.152], [0.110, -0.137], [0.114, -0.148], [0.047, -0.164]], -0.019, 0.019, A);
    }
  } else if (kennung === 'schrotflinte') {
    if (hat('magazin')) {
      // Patronenhalter links am Gehaeuse
      K.quader([-0.040, 0.020, -0.045], [0.010, 0.050, 0.110], H, { fase: 0.003 });
      for (let i = 0; i < 3; i++) K.rohr([-0.050, 0.020], -0.085 + i * 0.033, -0.061 + i * 0.033, 0.011, 8, A, { fase: 0.002 });
    }
  } else if (kennung === 'messer') {
    // Leuchtende Schneide entlang der Unterkante der Klinge (wie auf der Vorlage, das Modell selbst hat sie nicht)
    L.profil([[-0.108, -0.037], [-0.298, -0.037], [-0.345, -0.010], [-0.340, -0.004], [-0.294, -0.029], [-0.108, -0.029]], -0.0032, 0.0032, WEISS, { leuchtend: true });
  }
}

/**
 * Baut die Geometrien einer Waffe im Waffenraum (Ursprung am oberen Ende des Griffs, Lauf nach -z).
 * @param {string} kennung
 * @param {string[]} aufsaetze
 * @param {object} P Palette
 * @param {boolean} [nurAufsaetze] die Waffe selbst kommt aus dem Lager, gebaut werden nur die Aufsaetze
 * @returns {{ koerper: THREE.BufferGeometry, licht: THREE.BufferGeometry, teil: THREE.BufferGeometry }}
 */
function baueWaffe(kennung, aufsaetze, P, nurAufsaetze = false) {
  const K = erzeugeBauer(), L = erzeugeBauer(), T = erzeugeBauer();
  const F = waffenFarben(P);
  const { H, D, A, M, S } = F;
  const hat = (a) => aufsaetze.indexOf(a) >= 0;
  const beide = (fn) => { fn(1); fn(-1); };
  /** Platte mittig auf der Waffe. */
  const platte = (bauer, punkte, breite, hex, o) => bauer.profil(punkte, -breite / 2, breite / 2, hex, o);
  /** Zwei gleiche Platten links und rechts aussen auf der Waffe. */
  const wangen = (bauer, punkte, innen, dicke, hex, o) => { bauer.profil(punkte, innen, innen + dicke, hex, o); bauer.profil(punkte, -innen - dicke, -innen, hex, o); };
  const leuchte = (ort, groesse) => L.quader(ort, groesse, WEISS, { leuchtend: true });
  /** Abzugsbuegel mit Abzug. */
  const abzug = (z, y) => {
    K.quader([0, y - 0.024, z - 0.008], [0.011, 0.005, 0.066], D, { fase: 0.002 });
    K.quader([0, y - 0.011, z - 0.040], [0.011, 0.027, 0.005], D, { fase: 0.002 });
    K.quader([0, y - 0.010, z - 0.004], [0.006, 0.020, 0.005], A, { fase: 0.0015, dreh: [0.35, 0, 0] });
  };

  if (kennung === 'sturmgewehr' && nurAufsaetze) {
    baueGewehrAufsaetze(K, L, hat, F, true);
  } else if (nurAufsaetze) {
    baueModellAufsaetze(kennung, K, L, hat, F);
  } else if (kennung === 'sturmgewehr') {
    // Ersatzfassung mit den Massen des erzeugten Gewehrs
    platte(K, [[-0.47, 0.012], [-0.47, 0.095], [0.0, 0.105], [0.03, 0.09], [0.03, 0.0], [-0.22, 0.0], [-0.24, 0.012]], 0.05, D);           // Kern
    platte(K, [[-0.475, 0.075], [-0.47, 0.113], [-0.30, 0.118], [-0.275, 0.086], [-0.29, 0.075]], 0.066, H, { kachel: 'schlitze' });        // Handschutz oben
    platte(K, [[-0.475, 0.04], [-0.475, 0.072], [-0.25, 0.072], [-0.21, 0.035], [-0.22, 0.012], [-0.40, 0.012], [-0.43, 0.04]], 0.07, H);   // Handschutz unten
    platte(K, [[-0.295, 0.119], [-0.205, 0.119], [-0.235, 0.078], [-0.305, 0.078]], 0.073, A);                                              // Akzentkeil
    platte(K, [[-0.25, 0.06], [-0.19, 0.115], [-0.02, 0.115], [0.02, 0.08], [0.0, 0.05], [-0.20, 0.05]], 0.07, H, { kachel: 'platte' });    // Gehaeuse
    platte(K, [[-0.455, 0.112], [-0.44, 0.137], [-0.39, 0.137], [-0.375, 0.115]], 0.03, D);                                                 // Kornsockel
    K.quader([0, 0.004, -0.335], [0.04, 0.02, 0.19], D, { seite: 'rillen' });                                                               // Schiene unten
    K.rohr([0, 0.073], -0.59, -0.485, 0.029, 12, D, { fase: 0.005 });                                                                       // Muendungsblock
    K.rohr([0, 0.073], -0.502, -0.485, 0.032, 12, H);
    K.rohr([0, 0.073], -0.5915, -0.5885, 0.013, 10, S, { fase: 0 });
    K.quader([0, 0.124, -0.12], [0.03, 0.016, 0.10], D);                                                                                    // Visiersockel
    platte(K, [[-0.195, 0.132], [-0.185, 0.186], [-0.10, 0.19], [-0.06, 0.166], [-0.055, 0.132]], 0.05, D);                                 // Visiergehaeuse
    platte(K, [[0.02, 0.112], [0.15, 0.112], [0.155, -0.03], [0.13, -0.03], [0.075, 0.06], [0.02, 0.06]], 0.05, H);                         // Schaft
    platte(K, [[0.02, 0.03], [0.02, 0.06], [0.075, 0.06], [0.13, -0.03], [0.11, -0.03], [0.06, 0.03]], 0.036, D);
    platte(K, [[0.148, 0.116], [0.162, 0.112], [0.166, -0.032], [0.152, -0.034]], 0.054, A);                                                // Schulterplatte
    platte(K, [[-0.022, 0.0], [0.022, 0.0], [0.062, -0.095], [0.02, -0.108]], 0.034, D, { kachel: 'riffel' });                              // Griff
    platte(K, [[0.016, -0.106], [0.064, -0.092], [0.068, -0.103], [0.02, -0.118]], 0.038, A);
    abzug(-0.045, 0.0);
    K.quader([0, 0.0, -0.145], [0.044, 0.03, 0.085], D);                                                                                    // Magazinschacht
    beide((v) => leuchte([0.0355 * v, 0.08, -0.12], [0.002, 0.008, 0.06]));
    beide((v) => leuchte([0.0355 * v, 0.05, -0.37], [0.002, 0.007, 0.05]));
    beide((v) => leuchte([0.0295 * v, 0.073, -0.545], [0.002, 0.007, 0.035]));
    leuchte([0, 0.158, -0.0565], [0.032, 0.026, 0.003]);
    beide((v) => leuchte([0.0255 * v, 0.16, -0.135], [0.002, 0.028, 0.055]));
    baueGewehrAufsaetze(K, L, hat, F, false);
    const lang = hat('magazin');
    const tief = lang ? 0.06 : 0;
    platte(T, [[-0.185, 0.0], [-0.105, 0.0], [-0.135 - tief * 0.22, -0.135 - tief], [-0.215 - tief * 0.22, -0.115 - tief]], 0.03, D, { kachel: 'rillen' });
    platte(T, [[-0.218 - tief * 0.22, -0.108 - tief], [-0.132 - tief * 0.22, -0.130 - tief], [-0.136 - tief * 0.22, -0.150 - tief], [-0.224 - tief * 0.22, -0.128 - tief]], 0.034, lang ? A : H);
  } else if (kennung === 'pistole') {
    platte(K, [[-0.178, 0.008], [-0.178, 0.031], [0.046, 0.031], [0.051, 0.016], [0.030, -0.002], [-0.086, -0.002], [-0.102, 0.008]], 0.030, D);   // Rahmen
    platte(K, [[-0.192, 0.036], [-0.185, 0.076], [0.038, 0.076], [0.053, 0.060], [0.051, 0.030], [-0.192, 0.030]], 0.036, H);                      // Schlitten
    K.quader([0, 0.054, 0.020], [0.0378, 0.036, 0.042], H, { seite: 'rillen', fase: 0.002 });                                                      // Griffrillen hinten
    K.quader([0, 0.0775, -0.075], [0.015, 0.004, 0.19], D, { oben: 'schiene', fase: 0.0015 });                                                     // Schiene oben
    K.quader([0.0095, 0.071, -0.060], [0.019, 0.012, 0.052], S, { fase: 0.002 });                                                                  // Auswurffenster
    beide((v) => K.quader([0.0186 * v, 0.040, -0.105], [0.002, 0.007, 0.13], A, { fase: 0 }));                                                     // Zierstreifen
    K.quader([0, 0.017, -0.135], [0.026, 0.022, 0.074], D, { seite: 'schlitze', fase: 0.004 });                                                    // Leuchte unter dem Lauf
    K.quader([0, 0.017, -0.1735], [0.020, 0.016, 0.004], M, { fase: 0.001 });
    platte(K, [[-0.022, 0.0], [0.032, 0.0], [0.066, -0.104], [0.014, -0.115]], 0.032, D);                                                          // Griff
    wangen(K, [[-0.012, -0.012], [0.027, -0.010], [0.053, -0.091], [0.017, -0.099]], 0.0152, 0.0034, H, { kachel: 'riffel' });                     // Griffschalen
    platte(K, [[0.010, -0.113], [0.068, -0.101], [0.072, -0.112], [0.013, -0.125]], 0.036, A);                                                     // Griffboden
    abzug(-0.035, 0.0);
    K.rohr([0, 0.052], -0.197, -0.186, 0.0135, 10, M, { fase: 0.002 });                                                                            // Muendung
    K.rohr([0, 0.052], -0.1985, -0.196, 0.0085, 10, S, { fase: 0 });
    beide((v) => K.quader([0.0085 * v, 0.082, 0.030], [0.006, 0.009, 0.011], D, { fase: 0.0015 }));                                                // Kimme
    K.quader([0, 0.081, -0.172], [0.0045, 0.008, 0.010], A, { fase: 0.0015 });                                                                     // Korn
    beide((v) => leuchte([0.0189 * v, 0.059, -0.115], [0.002, 0.007, 0.075]));
    leuchte([0, 0.017, -0.1762], [0.014, 0.010, 0.002]);
    // Rueckseite (das sieht der Spieler beim Zielen): eingelassene Platte mit Hahn, Leuchtpunkte an Kimme und Korn
    K.quader([0, 0.044, 0.0525], [0.020, 0.024, 0.003], D, { fase: 0.001 });
    K.quader([0, 0.047, 0.0545], [0.008, 0.012, 0.004], A, { fase: 0.0015 });
    beide((v) => leuchte([0.0085 * v, 0.0828, 0.0358], [0.0032, 0.0032, 0.0008]));
    leuchte([0, 0.0828, -0.1668], [0.0028, 0.0030, 0.0008]);
    if (hat('schalldaempfer')) {
      K.rohr([0, 0.052], -0.325, -0.192, 0.0185, 12, D, { fase: 0.004 });
      K.rohr([0, 0.052], -0.212, -0.194, 0.021, 12, H);
      K.rohr([0, 0.052], -0.3265, -0.3235, 0.0095, 10, S, { fase: 0 });
      beide((v) => leuchte([0.0188 * v, 0.052, -0.27], [0.002, 0.005, 0.05]));
    }
    const lang = hat('magazin');
    platte(T, [[-0.012, -0.02], [0.022, -0.02], [0.054, -0.108], [0.02, -0.116]], 0.022, D);                                                       // Magazin im Griff
    if (lang) {
      platte(T, [[0.012, -0.124], [0.070, -0.112], [0.086, -0.160], [0.028, -0.172]], 0.030, D, { kachel: 'rillen' });
      platte(T, [[0.026, -0.170], [0.088, -0.157], [0.092, -0.168], [0.029, -0.182]], 0.036, A);
    }
  } else if (kennung === 'schrotflinte') {
    platte(K, [[-0.21, 0.0], [-0.21, 0.088], [0.05, 0.088], [0.085, 0.062], [0.085, 0.02], [0.05, 0.0]], 0.048, D);                                // Gehaeuse
    platte(K, [[-0.235, 0.062], [-0.225, 0.099], [0.02, 0.099], [0.066, 0.072], [0.06, 0.062]], 0.058, H, { kachel: 'platte' });                   // Deckschale
    wangen(K, [[-0.19, 0.012], [-0.19, 0.052], [-0.02, 0.052], [0.0, 0.03], [-0.02, 0.012]], 0.0235, 0.005, H, { kachel: 'schlitze' });            // Seitenschilde
    K.quader([0, 0.001, -0.10], [0.03, 0.006, 0.12], S, { fase: 0.001 });                                                                          // Ladeoeffnung
    K.rohr([0, 0.06], -0.645, -0.2, 0.0205, 12, D);                                                                                                // Lauf
    const magVorn = lang2(hat('magazin'));
    K.rohr([0, 0.021], magVorn, -0.2, 0.0165, 12, M);                                                                                              // Roehrenmagazin
    K.rohr([0, 0.021], magVorn - 0.012, magVorn, 0.0185, 12, A);
    K.quader([0, 0.0845, -0.43], [0.034, 0.008, 0.30], H, { oben: 'schlitze', vorn: { sx: 0.8 }, hinten: { sx: 0.8 } });                           // Hitzeschild
    K.quader([0, 0.041, -0.595], [0.05, 0.078, 0.028], H, { fase: 0.005 });                                                                        // Laufklammer
    K.rohr([0, 0.06], -0.666, -0.64, 0.0255, 12, A, { fase: 0.004 });                                                                              // Muendungsring
    K.rohr([0, 0.06], -0.6675, -0.6645, 0.016, 10, S, { fase: 0 });
    platte(K, [[0.07, 0.070], [0.30, 0.036], [0.305, -0.060], [0.28, -0.065], [0.11, 0.008], [0.07, 0.015]], 0.042, H);                              // Schaft
    platte(K, [[0.10, 0.067], [0.24, 0.046], [0.24, 0.058], [0.10, 0.080]], 0.036, D);                                                             // Wangenauflage
    platte(K, [[0.298, 0.042], [0.316, 0.038], [0.321, -0.063], [0.302, -0.066]], 0.047, A);                                                       // Schulterplatte
    platte(K, [[-0.005, 0.0], [0.05, 0.0], [0.092, -0.085], [0.05, -0.098]], 0.034, D, { kachel: 'riffel' });                                      // Griff
    platte(K, [[0.046, -0.096], [0.094, -0.082], [0.098, -0.093], [0.049, -0.108]], 0.038, A);
    abzug(-0.03, 0.0);
    K.quader([0, 0.095, -0.625], [0.006, 0.018, 0.012], D, { fase: 0.0015 });                                                                      // Kornsockel
    K.quader([0, 0.1075, -0.625], [0.007, 0.007, 0.008], A, { fase: 0.0015 });                                                                     // Korn
    beide((v) => K.quader([0.009 * v, 0.106, 0.03], [0.005, 0.014, 0.012], D, { fase: 0.0015 }));                                                  // Kimme
    beide((v) => leuchte([0.0293 * v, 0.031, -0.10], [0.002, 0.009, 0.10]));
    beide((v) => leuchte([0.009 * v, 0.1095, 0.0363], [0.0032, 0.0034, 0.0008]));                                                                  // Leuchtpunkte der Kimme
    if (hat('magazin')) {
      K.quader([-0.033, 0.045, -0.06], [0.01, 0.05, 0.11], H, { fase: 0.003 });                                                                    // Patronenhalter links
      for (let i = 0; i < 3; i++) K.rohr([-0.043, 0.045], -0.10 + i * 0.033, -0.076 + i * 0.033, 0.011, 8, A, { fase: 0.002 });
    }
    // Bewegliches Teil: Vorderschaft (Pumpe)
    T.quader([0, 0.021, -0.40], [0.054, 0.052, 0.15], H, { seite: 'rillen', fase: 0.007, vorn: { sy: 0.85 }, hinten: { sy: 0.85 } });
    T.quader([0, 0.021, -0.335], [0.058, 0.04, 0.010], A, { fase: 0.002 });
    T.quader([0, 0.021, -0.465], [0.058, 0.04, 0.010], A, { fase: 0.002 });
  } else if (kennung === 'scharfschuetzengewehr') {
    platte(K, [[-0.56, 0.02], [-0.56, 0.075], [0.06, 0.075], [0.09, 0.05], [0.09, 0.01], [0.04, 0.0], [-0.24, 0.0], [-0.26, 0.02]], 0.046, D);     // Kern
    platte(K, [[-0.56, 0.058], [-0.54, 0.091], [-0.06, 0.091], [0.0, 0.078], [0.0, 0.058]], 0.054, H, { kachel: 'platte' });                       // Deckschale
    platte(K, [[-0.565, 0.012], [-0.565, 0.057], [-0.24, 0.057], [-0.22, 0.03], [-0.25, 0.012]], 0.056, H, { kachel: 'schlitze' });                // Vorderschaft
    K.quader([0, 0.007, -0.40], [0.04, 0.012, 0.26], D, { seite: 'rillen' });
    K.rohr([0, 0.05], -0.98, -0.54, 0.0125, 10, D);                                                                                                // Lauf
    K.rohr([0, 0.05], -0.60, -0.56, 0.017, 10, H);
    K.quader([0, 0.05, -1.0], [0.036, 0.032, 0.066], H, { seite: 'schlitze', fase: 0.005 });                                                       // Muendungsbremse
    K.quader([0, 0.05, -0.964], [0.040, 0.036, 0.008], A, { fase: 0.002 });
    K.rohr([0, 0.05], -1.0345, -1.0315, 0.009, 8, S, { fase: 0 });
    platte(K, [[0.07, 0.075], [0.33, 0.075], [0.345, -0.04], [0.31, -0.045], [0.28, 0.01], [0.12, 0.01], [0.07, 0.02]], 0.042, H);                 // Schaft
    platte(K, [[0.14, 0.024], [0.268, 0.024], [0.255, 0.05], [0.14, 0.05]], 0.0435, S, { fase: 0.001 });                                           // Durchbruch
    platte(K, [[0.10, 0.075], [0.26, 0.075], [0.25, 0.093], [0.11, 0.093]], 0.036, D);                                                             // Wangenauflage
    platte(K, [[0.333, 0.081], [0.351, 0.078], [0.361, -0.042], [0.342, -0.047]], 0.047, A);                                                       // Schulterplatte
    platte(K, [[-0.005, 0.0], [0.045, 0.0], [0.085, -0.09], [0.04, -0.10]], 0.034, D, { kachel: 'riffel' });                                       // Griff
    platte(K, [[0.036, -0.098], [0.087, -0.087], [0.091, -0.098], [0.039, -0.110]], 0.038, A);
    abzug(-0.03, 0.0);
    beide((v) => K.quader([0.016 * v, 0.0, -0.46], [0.008, 0.008, 0.17], D, { fase: 0.002 }));                                                     // Zweibein, angeklappt
    K.quader([0, 0.004, -0.548], [0.044, 0.014, 0.016], A, { fase: 0.003 });
    K.quader([0.034, 0.066, 0.03], [0.026, 0.010, 0.010], M, { fase: 0.003 });                                                                     // Kammerstaengel
    K.quader([0.052, 0.056, 0.03], [0.016, 0.024, 0.018], A, { fase: 0.006 });
    // Zielfernrohr (gehoert zur Waffe), mit dem Aufsatz kraeftiger
    const gross = hat('zielfernrohr');
    const zv = gross ? -0.40 : -0.36;
    K.quader([0, 0.104, -0.06], [0.022, 0.03, 0.022], D);
    K.quader([0, 0.104, -0.22], [0.022, 0.03, 0.022], D);
    K.rohr([0, 0.132], -0.30, 0.02, 0.022, 12, D);
    K.rohr([0, 0.132], zv, -0.30, 0.022, 12, H, { radiusVorn: gross ? 0.037 : 0.032 });
    K.rohr([0, 0.132], 0.02, 0.064, 0.027, 12, H, { radiusVorn: 0.022 });
    K.quader([0, 0.162, -0.14], [0.02, 0.016, 0.02], A, { fase: 0.005 });
    K.quader([0.03, 0.132, -0.14], [0.016, 0.02, 0.02], D, { fase: 0.005 });
    if (gross) K.rohr([0, 0.132], -0.335, -0.315, 0.036, 12, A, { radiusVorn: 0.0385 });
    L.rohr([0, 0.132], zv - 0.0015, zv + 0.0005, gross ? 0.033 : 0.028, 12, WEISS, { leuchtend: true });
    K.rohr([0, 0.132], 0.0635, 0.0655, 0.021, 12, mischeHex(S, P.waffeLicht, 0.3), { fase: 0 });                                                  // Okular, dunkles Glas
    beide((v) => leuchte([0.0284 * v, 0.040, -0.36], [0.002, 0.007, 0.22]));
    if (hat('schalldaempfer')) {
      K.rohr([0, 0.05], -1.20, -1.03, 0.024, 12, D, { fase: 0.005 });
      K.rohr([0, 0.05], -1.052, -1.03, 0.0275, 12, H);
      K.rohr([0, 0.05], -1.2015, -1.1985, 0.011, 10, S, { fase: 0 });
    }
    const lang = hat('magazin');
    T.quader([0, lang ? -0.04 : -0.025, -0.10], [0.032, lang ? 0.095 : 0.065, 0.075], D, { seite: 'rillen', fase: 0.004 });
    T.quader([0, lang ? -0.09 : -0.06, -0.10], [0.036, 0.01, 0.08], A, { fase: 0.003 });
  } else if (kennung === 'messer') {
    K.quader([0, 0, 0.0], [0.026, 0.034, 0.115], D, { seite: 'riffel', fase: 0.007 });                                                             // Griff
    for (let i = 0; i < 3; i++) K.quader([0, 0, -0.03 + i * 0.03], [0.029, 0.037, 0.008], A, { fase: 0.002 });
    K.quader([0, 0, 0.066], [0.03, 0.04, 0.016], H, { fase: 0.006, hinten: { sx: 0.7, sy: 0.7 } });                                                // Knauf
    K.quader([0, 0.002, -0.064], [0.016, 0.070, 0.012], H, { fase: 0.004 });                                                                       // Parierstange
    platte(K, [[-0.07, -0.020], [-0.07, 0.024], [-0.205, 0.024], [-0.275, 0.006], [-0.245, -0.012], [-0.11, -0.022]], 0.006, H, { kachel: 'klinge', fase: 0.0018 });   // Klinge
    K.quader([0, 0.0235, -0.138], [0.0085, 0.007, 0.132], D, { fase: 0.002 });                                                                     // Ruecken
    beide((v) => K.quader([0.0032 * v, 0.008, -0.15], [0.0012, 0.006, 0.10], S, { fase: 0 }));                                                     // Hohlkehle
    L.profil([[-0.105, -0.0245], [-0.246, -0.0145], [-0.252, -0.0105], [-0.105, -0.0205]], -0.0038, 0.0038, WEISS, { leuchtend: true });           // leuchtende Schneide
  }
  const fertig = { koerper: K.fertig(), licht: L.fertig(), teil: T.fertig() };
  if (kennung === 'schrotflinte' && !nurAufsaetze) {
    for (const g of [fertig.koerper, fertig.licht, fertig.teil]) {
      const p = g.getAttribute('position');
      for (let i = 0; i < p.count; i++) if (p.getZ(i) < 0) p.setZ(i, p.getZ(i) * SCHROT_STAUCHUNG);
      p.needsUpdate = true;
      g.computeBoundingSphere();
    }
  }
  return fertig;
}

/** Vorderes Ende des Roehrenmagazins der Schrotflinte (mit Aufsatz laenger). */
function lang2(mitAufsatz) { return mitAufsatz ? -0.64 : -0.58; }

/**
 * Baut einen Arm im Armraum: Faust am Ursprung, Unterarm nach +z (zum Ellbogen), Handruecken nach +x mal seite.
 * Kurzer Unterarm mit Handschuh, ohne Fingerbewegung. Farben: haupt = Aermel, zweit = Handschuh, akzent = Schiene
 * und Knoechel, haut = Haut.
 */
function baueArm(charakter, seite, P) {
  const B = erzeugeBauer({ fase: 0.004 });
  const f = (charakter && charakter.farben) || {};
  const haupt = f.haupt || P.spielerBlau, zweit = f.zweit || P.spielerWeiss, akzent = f.akzent || P.spielerOrange, haut = f.haut || P.haut;
  const lang = !charakter || !charakter.teile || charakter.teile.handschuhe !== 'kurz';
  const fuge = mischeHex(zweit, '#101320', 0.6);
  // Faust: Handruecken hell, Finger etwas dunkler, damit die Hand Form bekommt
  const finger = mischeHex(zweit, P.spielerDunkel || '#2a2f45', 0.16);
  B.quader([0.006 * seite, 0.001, 0.006], [0.058, 0.084, 0.066], zweit, { fase: 0.012, kachel: 'leder' });                                  // Handruecken
  // Finger: vier einzelne Glieder um den Griff (Zeigefinger oben), nach unten etwas kuerzer und schmaler,
  // dahinter ein dunkler Kern, damit zwischen den Fingern keine Luecke bis zum Griff aufgeht
  B.quader([-0.004 * seite, 0, -0.030], [0.050, 0.070, 0.026], fuge, { fase: 0.004 });
  for (let i = 0; i < 4; i++) {
    const y = 0.0295 - i * 0.0197, kurz = i === 3 ? 0.006 : (i === 0 ? 0.002 : 0);
    B.quader([-0.004 * seite, y, -0.035 + kurz / 2], [0.060 - i * 0.002, 0.0182, 0.038 - kurz], finger, { fase: 0.0062, vorn: { sx: 0.86, sy: 0.9 } });
  }
  B.quader([-0.031 * seite, 0.026, -0.010], [0.018, 0.024, 0.052], finger, { fase: 0.007, dreh: [0.12, 0.10 * seite, 0], vorn: { sx: 0.8, sy: 0.8 } });   // Daumen
  B.quader([0.0365 * seite, 0.006, -0.004], [0.008, 0.056, 0.052], akzent, { fase: 0.003, vorn: { sy: 0.8 } });                                         // Knoechelplatte
  B.quader([0.0412 * seite, 0.006, -0.004], [0.002, 0.030, 0.030], fuge, { fase: 0 });
  // Stulpe
  const sl = lang ? 0.15 : 0.05;
  const z0 = 0.034;
  B.rohr([0, 0], z0, z0 + sl, 0.043, 12, zweit, { radiusVorn: 0.037, sx: 0.94, sy: 1.02, fase: 0.003 });
  if (lang) {
    B.quader([0.012 * seite, 0.041, z0 + 0.078], [0.030, 0.012, 0.118], akzent, { fase: 0.004 });                    // Schiene
    B.quader([0.012 * seite, 0.0478, z0 + 0.046], [0.012, 0.002, 0.030], P.waffeLicht, { fase: 0 });
    B.rohr([0, 0], z0 + sl - 0.006, z0 + sl + 0.010, 0.0465, 10, akzent, { sx: 0.94, sy: 1.02, fase: 0.004 });      // Stulpenrand
  } else {
    B.rohr([0, 0], z0 + sl - 0.004, z0 + sl + 0.010, 0.0445, 10, akzent, { sx: 0.94, sy: 1.02, fase: 0.004 });
  }
  // Haut zwischen Handschuh und Aermel
  const h0 = z0 + sl, h1 = 0.28;
  B.rohr([0, 0], h0, h1 + 0.01, 0.040, 10, haut, { radiusVorn: 0.034, sx: 0.94, sy: 1.0, kachel: 'haut', fase: 0 });
  // Aermel
  B.rohr([0, 0], h1, h1 + 0.36, 0.060, 10, haupt, { radiusVorn: 0.046, sx: 0.95, sy: 1.0, kachel: 'stoff', fase: 0.004 });
  B.rohr([0, 0], h1 - 0.006, h1 + 0.016, 0.0485, 10, zweit, { sx: 0.95, sy: 1.0, fase: 0.004 });                    // Saum
  B.quader([0.047 * seite, 0, h1 + 0.18], [0.006, 0.030, 0.28], akzent, { fase: 0.002, hinten: { dx: 0.011 * seite } });   // Streifen aussen
  return B.fertig();
}

function charakterSchluessel(c) {
  if (!c) return '';
  const f = c.farben || {}, t = c.teile || {};
  return [f.haupt, f.zweit, f.akzent, f.haut, t.handschuhe].join('|');
}

/**
 * Material der gebauten Teile: Lambert mit Eckfarben mal Sammelbild, dazu ein Anteil Eigenlicht in der eigenen Farbe
 * (das Rezept des Lagers, dort kommt die Farbe aus der Textur, hier aus Eckfarbe mal Sammelbild).
 */
function koerperMaterial(bild) {
  const m = new THREE.MeshLambertMaterial({ vertexColors: true, fog: false, map: bild || null });
  m.name = 'waffen-koerper';
  m.emissive.setRGB(EIGENLICHT, EIGENLICHT, EIGENLICHT);
  const anker = '#include <emissivemap_fragment>';
  m.onBeforeCompile = (shader) => {
    if (shader.fragmentShader.indexOf(anker) < 0) { m.emissive.setRGB(0, 0, 0); return; }
    shader.fragmentShader = shader.fragmentShader.replace(anker, anker + '\n\ttotalEmissiveRadiance *= diffuseColor.rgb;');
  };
  m.customProgramCacheKey = () => 'waffen-eigenlicht-in-farbe';
  return m;
}

/**
 * Erzeugt das Waffenmodell.
 * @param {{ konfig: object, charakter: object, lager?: object }} teile
 *   lager: das Lager (Vorgabe: das gemeinsame). Liefert es das Gewehr nicht, steht die gebaute Ersatzfassung da.
 */
export function erzeugeWaffenmodell({ konfig, charakter, lager = gemeinsamesLager }) {
  const P = konfig.palette;
  const ebene = konfig.render.sichtEbene;

  const wurzel = new THREE.Group();
  wurzel.name = 'waffenmodell';
  const halter = new THREE.Group();
  halter.rotation.order = 'YXZ';
  wurzel.add(halter);

  const sammelbild = maleSammelbild();
  const matKoerper = koerperMaterial(sammelbild);
  const matLicht = new THREE.MeshBasicMaterial({ vertexColors: true, fog: false, toneMapped: false });
  matLicht.name = 'waffen-licht';
  const farbeLicht = new THREE.Color(P.waffeLicht);
  const farbeVoll = new THREE.Color(P.neonGelb || P.waffeAkzent);
  const farbeHeiss = new THREE.Color(P.waffeAkzent);

  function richte(netz) {
    netz.layers.set(ebene);
    netz.frustumCulled = false;
    netz.castShadow = false;
    netz.receiveShadow = false;
    return netz;
  }

  // ---- Erzeugte Waffen aus dem Lager (nur im Browser, sonst bleibt die Liste leer) ----
  /**
   * Je Waffenkennung das Modell aus dem Lager mit eigenen Kopien seiner Materialien (ohne Nebel, Eigenlicht regelbar).
   * @type {Record<string, { objekt: THREE.Object3D, material: THREE.Material[], eigenlicht: THREE.Color, ladung: number }>}
   */
  const lagerWaffen = {};
  const farbeGeladen = new THREE.Color(0.62, 0.42, 0.10);
  for (const k of KENNUNGEN) {
    const ablage = LAGER_WAFFEN[k];
    if (!ablage) continue;
    let objekt = null;
    try {
      objekt = lager && typeof lager.klone === 'function' ? lager.klone(ablage.kennung, LAGER_FASSUNG) : null;
    } catch { objekt = null; }
    if (!objekt) continue;
    const eintrag = (lager.eintrag && lager.eintrag(ablage.kennung)) || {};
    const licht = typeof eintrag.eigenlicht === 'number' ? eintrag.eigenlicht : 0.14;
    const material = [];
    const kopien = new Map();
    objekt.traverse((o) => {
      if (!o.isMesh) return;
      richte(o);
      let m = kopien.get(o.material);
      if (!m) {
        // Lagergut bleibt, wie es ist: eigene Kopie ohne Nebel (die Waffe haengt vor der Kamera).
        m = eigeneKopie(o.material);
        m.fog = false;
        m.name = 'waffen-' + k;
        kopien.set(o.material, m);
        material.push(m);
      }
      o.material = m;
    });
    objekt.name = (k === 'sturmgewehr' ? 'gewehr' : k) + '-aus-dem-lager';
    objekt.position.set(ablage.ort.x, ablage.ort.y, ablage.ort.z);
    lagerWaffen[k] = { objekt, material, eigenlicht: new THREE.Color(licht, licht, licht), ladung: -1 };
  }

  /** @type {Record<string, { gruppe: THREE.Group, koerper: THREE.Mesh, licht: THREE.Mesh, teil: THREE.Mesh, schluessel: string, hatTeil: boolean, ausLager: boolean }>} */
  const waffen = {};
  for (const k of KENNUNGEN) {
    const ausLager = !!lagerWaffen[k];
    const g = baueWaffe(k, [], P, ausLager);
    const gruppe = new THREE.Group();
    gruppe.name = 'waffe-' + k;
    const koerper = richte(new THREE.Mesh(g.koerper, matKoerper));
    const licht = richte(new THREE.Mesh(g.licht, matLicht));
    const teil = richte(new THREE.Mesh(g.teil, matKoerper));
    koerper.name = k + '-koerper'; licht.name = k + '-licht'; teil.name = k + '-teil';
    teil.rotation.order = 'YXZ';
    koerper.visible = g.koerper.getAttribute('position').count > 0;
    licht.visible = g.licht.getAttribute('position').count > 0;
    teil.visible = g.teil.getAttribute('position').count > 0;
    gruppe.add(koerper, licht, teil);
    if (ausLager) gruppe.add(lagerWaffen[k].objekt);
    gruppe.visible = false;
    halter.add(gruppe);
    waffen[k] = { gruppe, koerper, licht, teil, schluessel: '', hatTeil: teil.visible, ausLager };
  }

  const armR = richte(new THREE.Mesh(baueArm(charakter, 1, P), matKoerper));
  const armL = richte(new THREE.Mesh(baueArm(charakter, -1, P), matKoerper));
  // Freier linker Arm (Messer): haengt nicht an der Waffe, sondern direkt im Sichtraum. Teilt die Geometrie mit armL.
  const armFrei = richte(new THREE.Mesh(armL.geometry, matKoerper));
  armR.rotation.order = 'YXZ'; armL.rotation.order = 'YXZ'; armFrei.rotation.order = 'YXZ';
  armR.name = 'arm-rechts'; armL.name = 'arm-links'; armFrei.name = 'arm-links-frei';
  armFrei.visible = false;
  halter.add(armR, armL);
  wurzel.add(armFrei);
  let charSchluessel = charakterSchluessel(charakter);

  // ---- Bewegungszustand (nur Darstellung) ----
  let gezeigt = '';
  let uhr = 0;
  let bobPhase = 0, bobStaerke = 0;
  let sprint = 0, rutsch = 0, luftY = 0, seitNeigung = 0;
  let schwenkG = 0, schwenkN = 0, gierVorher = 0, nickVorher = 0, blickBekannt = false;
  let kickZ = 0, kickDreh = 0, kickSeite = 0, kickWechsel = 1;
  let stossZ = 0, stossDreh = 0, stossSeite = 0;     // Ziel des Rueckschlags, kick* laeuft ihm nach
  let seitSchuss = 10, seitHieb = 10, hiebSeite = 1, hiebTreffer = false;
  let leerZucken = 0;
  let erholung = 8;
  const ort = { x: 0, y: 0, z: 0 };
  const nl = { rx: 0, rz: 0, px: 0, py: 0, teilX: 0, teilY: 0, teilZ: 0, teilSichtbar: true, hand: 0, handX: 0, handY: 0, handZ: 0 };

  function zeige(kennung) {
    if (gezeigt === kennung) return;
    for (const k of KENNUNGEN) waffen[k].gruppe.visible = (k === kennung);
    gezeigt = kennung;
  }

  function setzeArm(netz, p, r, roll, dx, dy, dz) {
    const l = Math.sqrt(r[0] * r[0] + r[1] * r[1] + r[2] * r[2]) || 1;
    netz.position.set(p[0] + dx, p[1] + dy, p[2] + dz);
    netz.rotation.set(Math.asin(klemme(-r[1] / l, -1, 1)), Math.atan2(r[0], r[2]), roll);
  }

  /** Nachlade-Bewegung fuer den Fortschritt p (0 bis 1), schreibt nach nl. */
  function nachladeKurve(kennung, p, hatTeil) {
    nl.rx = 0; nl.rz = 0; nl.px = 0; nl.py = 0; nl.teilX = 0; nl.teilY = 0; nl.teilZ = 0; nl.teilSichtbar = true;
    nl.hand = 0; nl.handX = 0; nl.handY = 0; nl.handZ = 0;
    if (kennung === 'schrotflinte') {
      const kipp = glocke(p, 0, 0.1, 0.84, 0.96);
      nl.rz = -0.32 * kipp; nl.rx = 0.22 * kipp; nl.px = -0.02 * kipp; nl.py = 0.015 * kipp;
      // Patronen einzeln nachschieben, am Ende einmal durchladen.
      nl.hand = glocke(p, 0.04, 0.14, 0.76, 0.86);
      const schub = p > 0.12 && p < 0.78 ? Math.sin((p - 0.12) / 0.66 * Math.PI * 2 * 4) : 0;
      nl.handZ = -0.035 * Math.max(0, schub);
      nl.handY = -0.03 * Math.max(0, -schub);
      nl.teilZ = 0.07 * glocke(p, 0.86, 0.91, 0.93, 0.99);
    } else if (!hatTeil) {
      // Waffe ohne eigenes Magazinteil (das erzeugte Gewehr): Die Waffe kippt, die Hand greift zum Magazin,
      // ein Ruck nach unten und einer nach oben, dann kommt die Waffe zurueck.
      const kipp = glocke(p, 0, 0.14, 0.80, 1);
      nl.rz = -0.50 * kipp; nl.rx = 0.30 * kipp; nl.px = -0.035 * kipp; nl.py = -0.02 * kipp;
      nl.hand = glocke(p, 0.06, 0.18, 0.70, 0.86);
      const raus = glocke(p, 0.20, 0.30, 0.34, 0.44), rein = glocke(p, 0.50, 0.60, 0.62, 0.70);
      nl.handY = -0.07 * raus;
      nl.py += -0.018 * raus + 0.022 * rein;
      nl.rx += 0.05 * rein;
    } else {
      const kipp = glocke(p, 0, 0.12, 0.82, 1);
      nl.rz = -0.42 * kipp; nl.rx = 0.26 * kipp; nl.px = -0.03 * kipp; nl.py = 0.02 * kipp;
      const raus = rampe(p, 0.14, 0.32), rein = rampe(p, 0.44, 0.68);
      const unten = p < 0.38 ? raus * raus : 1 - rein;
      nl.teilY = -0.30 * unten;
      nl.teilZ = 0.03 * unten;
      nl.teilSichtbar = !(p > 0.33 && p < 0.44);
      nl.hand = glocke(p, 0.05, 0.15, 0.72, 0.86);
      nl.handY = nl.teilY;
      nl.handZ = nl.teilZ;
      nl.py += 0.012 * glocke(p, 0.66, 0.70, 0.72, 0.80);          // Magazin rastet ein
    }
  }

  /**
   * Fuehrt das Modell nach. Liest nur den Zustand.
   * @param {number} dtEcht Sekunden Echtzeit seit dem letzten Bild
   * @param {object} zustand
   */
  function aktualisiere(dtEcht, zustand) {
    const s = zustand.spieler, w = zustand.waffen;
    const kennung = w.aktuell;
    const daten = konfig.waffen.daten[kennung];
    const sichtbar = zustand.phase !== 'menue' && !s.leben.tot && !!waffen[kennung];
    if (!sichtbar) { wurzel.visible = false; blickBekannt = false; return; }
    zeige(kennung);
    const W = waffen[kennung];
    const h = haltungVon(kennung);
    // Haende: am Modell aus dem Lager sitzen die Griffe anders als an der gebauten Ersatzfassung.
    const ablage = W.ausLager ? LAGER_WAFFEN[kennung] : null;
    const hRechts = (ablage && ablage.rechts) || h.rechts;
    const hLinks = (ablage && ablage.links) || h.links;
    const hMagazin = (ablage && ablage.magazinHand) || h.magazinHand;

    const dtE = klemme(dtEcht || 0, 0, 0.05);
    const dt = zustand.phase === 'spiel' ? dtE * zustand.zeitskala : 0;
    uhr += dt;
    seitSchuss += dt; seitHieb += dt;

    const zw = weich(w.zielen);
    const fernrohr = w.aufsaetze[kennung] && w.aufsaetze[kennung].indexOf('zielfernrohr') >= 0;
    // Mit eingebautem Zielfernrohr uebernimmt bei voller Anlage die Blende der Oberflaeche.
    wurzel.visible = !(daten && daten.zielfernrohr && zw > 0.9);
    const ruhig = 1 - 0.85 * zw;

    // ---- Grundhaltung ----
    ursprungImSichtraum(kennung, zw, !!fernrohr, ort);
    let px = ort.x, py = ort.y, pz = ort.z;
    let rx = h.dreh.x * (1 - zw), ry = h.dreh.y * (1 - zw), rz = h.dreh.z * (1 - zw);

    // ---- Laufen: Wippen nach Tempo ----
    const laufTempo = konfig.bewegung.laufTempo;
    const laufAnteil = s.amBoden ? klemme(s.tempo / laufTempo, 0, 1.7) : 0;
    bobStaerke = daempfe(bobStaerke, laufAnteil, 9, dt);
    bobPhase += (s.amBoden ? s.tempo : 2) * 1.25 * dt;
    const bs = bobStaerke * ruhig;
    px += Math.cos(bobPhase) * 0.011 * bs;
    py += (-Math.abs(Math.sin(bobPhase)) * 0.014 + 0.006) * bs;
    rz += Math.cos(bobPhase) * 0.022 * bs;
    rx += Math.sin(bobPhase * 2) * 0.012 * bs;

    // ---- Atmen ----
    py += Math.sin(uhr * 1.7) * 0.0022 * ruhig;
    rz += Math.sin(uhr * 1.1) * 0.004 * ruhig;

    // ---- Sprint, Rutschen, Luft, Seitwaertslauf ----
    const sprintZiel = (s.bewegungsart === 'sprinten' && seitSchuss > 0.35 && w.zielen < 0.05 && !w.nachladen.aktiv && kennung !== 'messer') ? 1 : 0;
    sprint = daempfe(sprint, sprintZiel, 10, dt);
    px -= 0.03 * sprint; py -= 0.022 * sprint; pz += 0.02 * sprint;
    ry += 0.42 * sprint; rx -= 0.10 * sprint; rz += 0.16 * sprint;
    rutsch = daempfe(rutsch, (s.rutschen && s.rutschen.aktiv) ? 1 : 0, 10, dt);
    rz += 0.20 * rutsch * ruhig; py += 0.012 * rutsch * ruhig;
    if (s.wandlauf && s.wandlauf.aktiv) rz += (s.wandlauf.seite === 'links' ? -0.10 : 0.10) * ruhig * 0.5;
    luftY = daempfe(luftY, s.amBoden ? 0 : klemme(-s.geschw.y * 0.0032, -0.035, 0.04), 10, dt);
    py += luftY * ruhig; rx += luftY * 1.2 * ruhig;
    const seit = s.geschw.x * Math.cos(s.gier) - s.geschw.z * Math.sin(s.gier);
    seitNeigung = daempfe(seitNeigung, klemme(seit * 0.006, -0.08, 0.08), 8, dt);
    rz -= seitNeigung * ruhig; px -= seitNeigung * 0.12 * ruhig;

    // ---- Nachziehen beim Umsehen ----
    if (blickBekannt && dtE > 1e-4 && zustand.phase === 'spiel') {
      let dG = s.gier - gierVorher;
      dG -= Math.round(dG / (2 * Math.PI)) * 2 * Math.PI;
      const dN = s.nick - nickVorher;
      schwenkG = daempfe(schwenkG, klemme(-dG / dtE * 0.010, -0.07, 0.07), 14, dtE);
      schwenkN = daempfe(schwenkN, klemme(-dN / dtE * 0.010, -0.06, 0.06), 14, dtE);
    } else {
      schwenkG = daempfe(schwenkG, 0, 14, dtE); schwenkN = daempfe(schwenkN, 0, 14, dtE);
    }
    gierVorher = s.gier; nickVorher = s.nick; blickBekannt = true;
    ry += schwenkG * ruhig; px -= schwenkG * 0.22 * ruhig;
    rx += schwenkN * ruhig; py -= schwenkN * 0.18 * ruhig;

    // ---- Rueckschlag ----
    // Der Stoss baut sich in wenigen Hundertstelsekunden auf und klingt dann ab. So steht das Muendungsfeuer
    // (rund 0,05 s) noch an der Muendung und nicht unter einem schon hochgerissenen Lauf.
    stossZ = daempfe(stossZ, 0, erholung * 1.8, dt);
    stossDreh = daempfe(stossDreh, 0, erholung * 1.5, dt);
    stossSeite = daempfe(stossSeite, 0, erholung * 1.5, dt);
    kickZ = daempfe(kickZ, stossZ, STOSS_ANSTIEG, dt);
    kickDreh = daempfe(kickDreh, stossDreh, STOSS_ANSTIEG, dt);
    kickSeite = daempfe(kickSeite, stossSeite, STOSS_ANSTIEG, dt);
    leerZucken = daempfe(leerZucken, 0, 22, dt);
    const ks = 1 - 0.45 * zw;
    pz += kickZ * ks; rx += (kickDreh - leerZucken) * ks; ry += kickSeite * ks; rz += kickSeite * 0.6 * ks;
    py += kickDreh * 0.06 * ks;

    // ---- Wechsel: neue Waffe kommt von unten ----
    const wd = konfig.waffen.wechselDauer || 0.28;
    const wt = klemme(w.wechselRest / wd, 0, 1);
    const heben = wt * wt;
    py -= 0.24 * heben; rx -= 0.75 * heben; rz += 0.28 * heben;

    // ---- Nachladen ----
    let teilX = 0, teilY = 0, teilZ = 0, teilSichtbar = true;
    let hand = 0, handX = 0, handY = 0, handZ = 0;
    if (w.nachladen.aktiv && w.nachladen.dauer > 0) {
      nachladeKurve(kennung, 1 - klemme(w.nachladen.rest / w.nachladen.dauer, 0, 1), W.hatTeil);
      rx += nl.rx; rz += nl.rz; px += nl.px; py += nl.py;
      teilX = nl.teilX; teilY = nl.teilY; teilZ = nl.teilZ; teilSichtbar = nl.teilSichtbar;
      hand = nl.hand; handX = nl.handX; handY = nl.handY; handZ = nl.handZ;
    }

    // ---- Durchladen nach dem Schuss ----
    if (kennung === 'schrotflinte' && !w.nachladen.aktiv) {
      const lade = glocke(seitSchuss, 0.16, 0.28, 0.34, 0.48);
      if (W.hatTeil) teilZ += 0.07 * lade;
      else { pz += 0.022 * lade * ks; rx += 0.05 * lade * ks; rz -= 0.06 * lade * ks; }   // Modell aus einem Stueck: ein Ruck der ganzen Waffe
    } else if (kennung === 'scharfschuetzengewehr' && !w.nachladen.aktiv) {
      const lade = glocke(seitSchuss, 0.22, 0.38, 0.55, 0.80);
      rz -= 0.20 * lade * ks; py -= 0.012 * lade * ks; rx += 0.05 * lade * ks;
    }

    // ---- Messerhieb ----
    if (kennung === 'messer') {
      const a = klemme(seitHieb / 0.30, 0, 1);
      const f = a < 1 ? Math.sin(Math.PI * Math.pow(a, 0.55)) : 0;
      const weit = hiebTreffer ? 1 : 0.88;
      if (hiebSeite > 0) {            // Schnitt von rechts nach links
        px -= 0.27 * f * weit; py += 0.06 * f; pz -= 0.13 * f * weit;
        ry += 1.0 * f; rz += 0.8 * f; rx -= 0.3 * f;
      } else {                        // Stich nach vorn zur Bildmitte
        px -= 0.17 * f * weit; py += 0.10 * f; pz -= 0.26 * f * weit;
        rx -= 0.8 * f; ry += 0.3 * f; rz -= 0.2 * f;
      }
    }

    halter.position.set(px, py, pz);
    halter.rotation.set(rx, ry, rz);

    // ---- Bewegliches Teil ----
    if (W.hatTeil) {
      W.teil.visible = teilSichtbar;
      W.teil.position.set(teilX, teilY, teilZ);
    }

    // ---- Arme ----
    setzeArm(armR, hRechts.p, hRechts.r, hRechts.roll, 0, 0, 0);
    const lp = hLinks.p, mh = hMagazin;
    let lx = lp[0] + (mh[0] - lp[0]) * hand + handX * hand;
    let ly = lp[1] + (mh[1] - lp[1]) * hand + handY * hand;
    let lz = lp[2] + (mh[2] - lp[2]) * hand + handZ * hand;
    if (kennung === 'schrotflinte' && W.hatTeil) lz += teilZ * (1 - hand);          // die Hand faehrt mit der Pumpe
    if (kennung === 'messer') {
      // Freie linke Faust: im Stand tief am Bildrand, beim Laufen schwingt sie gegenlaeufig ins Bild.
      const lauf = klemme(bobStaerke, 0, 1.4);
      armL.visible = false; armFrei.visible = true;
      setzeArm(armFrei, h.links.p, h.links.r, h.links.roll,
        Math.cos(bobPhase) * 0.015 * lauf,
        (Math.abs(Math.cos(bobPhase)) * 0.045 + 0.02) * lauf + luftY * 0.6 + Math.sin(uhr * 1.7) * 0.002,
        Math.cos(bobPhase) * 0.06 * lauf - 0.03 * lauf);
    } else {
      armL.visible = true; armFrei.visible = false;
      setzeArm(armL, hLinks.p, hLinks.r, hLinks.roll + 0.5 * hand, lx - lp[0], ly - lp[1], lz - lp[2]);
    }

    // ---- Leuchten: Tempo laedt die Waffe auf ----
    const tb = konfig.waffen.tempoBonus;
    const ladung = klemme((w.tempoBonus - 1) / Math.max(1e-6, tb.maxFaktor - 1), 0, 1);
    matLicht.color.copy(farbeLicht).lerp(farbeVoll, ladung);
    if (ladung > 0.97) matLicht.color.lerp(farbeHeiss, 0.5 + 0.5 * Math.sin(uhr * 16));
    // Die erzeugten Waffen haben ihre Leuchtstreifen in der Textur: Dort zeigt waermeres Eigenlicht die Ladung.
    const LW = lagerWaffen[kennung];
    if (LW && ladung !== LW.ladung) {
      LW.ladung = ladung;
      for (let i = 0; i < LW.material.length; i++) LW.material[i].emissive.copy(LW.eigenlicht).lerp(farbeGeladen, ladung * ladung);
    }
  }

  return {
    /** Wurzelgruppe, wird an ctx.kamera gehaengt. */
    wurzel,

    /** true, wenn das Sturmgewehr das erzeugte Gewehr aus dem Lager ist (sonst die gebaute Ersatzfassung). */
    gewehrAusLager: !!lagerWaffen.sturmgewehr,

    /** Kennungen der Waffen, deren Modell aus dem Lager kommt (alle anderen sind gebaute Ersatzfassungen). */
    ausLager: Object.keys(lagerWaffen),

    /** true, wenn das gemalte Sammelbild da ist (nur im Browser). */
    gemalt: !!sammelbild,

    aktualisiere,

    /** Rundenstart: Bewegungen zuruecksetzen und die Startwaffe zeigen. */
    setzeZurueck(kennung) {
      bobPhase = 0; bobStaerke = 0; sprint = 0; rutsch = 0; luftY = 0; seitNeigung = 0;
      schwenkG = 0; schwenkN = 0; blickBekannt = false;
      kickZ = 0; kickDreh = 0; kickSeite = 0; leerZucken = 0;
      stossZ = 0; stossDreh = 0; stossSeite = 0;
      seitSchuss = 10; seitHieb = 10;
      if (waffen[kennung]) zeige(kennung);
    },

    /** Ein Schuss ist gefallen: Rueckschlag am Modell. */
    schuss(kennung) {
      const h = haltungVon(kennung);
      const d = konfig.waffen.daten[kennung];
      stossZ = Math.min(0.12, stossZ + h.stoss.z);
      stossDreh = Math.min(0.4, stossDreh + h.stoss.dreh);
      kickWechsel = -kickWechsel;
      stossSeite += kickWechsel * h.stoss.dreh * 0.18;
      erholung = (d && d.rueckstoss && d.rueckstoss.erholung) || 8;
      seitSchuss = 0;
    },

    /** Abzug bei leerem Magazin: kurzes Zucken. */
    leer() { leerZucken = 0.03; },

    /** Messerhieb. seite: +1 oder -1 (wechselt), getroffen: der Hieb sass. */
    hieb(seite, getroffen) { seitHieb = 0; hiebSeite = seite < 0 ? -1 : 1; hiebTreffer = !!getroffen; },

    /** Die Waffe wurde gewechselt. Nichts wird geladen oder gebaut, es wechselt nur die Sichtbarkeit. */
    wechsel(kennung) {
      kickZ = 0; kickDreh = 0; kickSeite = 0; stossZ = 0; stossDreh = 0; stossSeite = 0; seitSchuss = 10; seitHieb = 10;
      if (waffen[kennung]) zeige(kennung);
    },

    /** Nachladen beginnt (die Bewegung selbst folgt aus zustand.waffen.nachladen). */
    nachladen() { kickZ = 0; stossZ = 0; kickDreh *= 0.5; stossDreh *= 0.5; },

    /** Arme und Handschuhe in den Charakterfarben neu bauen (nur wenn sich etwas geaendert hat). */
    setzeCharakter(c) {
      const schluessel = charakterSchluessel(c);
      if (schluessel === charSchluessel) return;
      charSchluessel = schluessel;
      armR.geometry.dispose(); armL.geometry.dispose();
      armR.geometry = baueArm(c, 1, P);
      armL.geometry = baueArm(c, -1, P);
      armFrei.geometry = armL.geometry;
    },

    /** Aufsaetze einer Waffe am Modell zeigen (baut die Geometrie neu, nur bei Aenderung). */
    setzeAufsaetze(kennung, liste) {
      const W = waffen[kennung];
      if (!W) return;
      const schluessel = (liste || []).slice().sort().join(',');
      if (schluessel === W.schluessel) return;
      W.schluessel = schluessel;
      const g = baueWaffe(kennung, liste || [], P, W.ausLager);
      W.koerper.geometry.dispose(); W.licht.geometry.dispose(); W.teil.geometry.dispose();
      W.koerper.geometry = g.koerper; W.licht.geometry = g.licht; W.teil.geometry = g.teil;
      W.koerper.visible = g.koerper.getAttribute('position').count > 0;
      W.licht.visible = g.licht.getAttribute('position').count > 0;
      W.hatTeil = g.teil.getAttribute('position').count > 0;
      W.teil.visible = W.hatTeil;
    },

    /** Zahl der Netze, die gerade gezeichnet wuerden (Zeichenaufrufe). */
    zeichenaufrufe() {
      if (!wurzel.visible) return 0;
      let n = 0;
      wurzel.traverseVisible((o) => { if (o.isMesh) n++; });
      return n;
    },

    /** Kennungen aller gebauten Waffen. */
    kennungen: KENNUNGEN.slice(),

    /** Gibt Geometrien und Materialien frei. Die Waffen aus dem Lager gehen an das Lager zurueck (Lagergut bleibt). */
    entsorge() {
      for (const k of Object.keys(lagerWaffen)) {
        const LW = lagerWaffen[k];
        if (lager && typeof lager.gibFrei === 'function') lager.gibFrei(LW.objekt);
        else { if (LW.objekt.parent) LW.objekt.parent.remove(LW.objekt); for (const m of LW.material) m.dispose(); }
        delete lagerWaffen[k];
      }
      const geometrien = new Set();
      wurzel.traverse((o) => { if (o.isMesh) geometrien.add(o.geometry); });
      for (const g of geometrien) g.dispose();
      matKoerper.dispose(); matLicht.dispose();
      if (sammelbild) sammelbild.dispose();
      if (wurzel.parent) wurzel.parent.remove(wurzel);
    },
  };
}
