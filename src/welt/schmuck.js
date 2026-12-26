// Schmuck der schoenen Fassung: alles, was nur Bild ist und ueber die Quader der Karte hinausgeht.
// Haeuser aus dem Bausatz hinter den Aussenmauern, Schaufenster, Fensterbaender, Lichterketten mit Laternen,
// Automaten und hohe Leuchtschilder. Nichts hiervon hat Kollision. Darum gilt:
//   was auf Augenhoehe steht, ist hoechstens 0,3 m tief und sitzt flach an einem vorhandenen Kollisionsquader
//   (Spieler und Gegner sind mindestens 0,35 m breit: sie koennen nie hineinlaufen),
//   alles andere haengt ueber Kopfhoehe oder steht ausserhalb der begehbaren Flaeche.
// Die Rezepte stammen aus der Grafikprobe und sind hierher uebertragen.

import * as THREE from 'three';
import { lager, verschmelze, eigeneKopie } from '../lager/index.js';
import { tafel } from './bau.js';
import { lage } from './koerper.js';
import { flicke } from './einbrennen.js';
import { ZEICHENFELD, LADENFELD, PLAKATFELD } from './malerei.js';

/** Bausatzteile, die die Arena verbaut. Sie muessen im Startpaket des Lagers stehen (BAUSATZ_START). */
export const BAUSATZTEILE = ['downtown/Building_Large_2', 'downtown/Building_Medium_2_001'];

const OBEN = [0, 1, 0];
const WARM = '#ffc98a';

/** Punkt vor einer Wand: d Meter davor, u Meter nach rechts, v Meter ueber wy. */
function vorWand(s, wx, wy, wz, d, u = 0, v = 0) { return [wx + s.n[0] * d + s.r[0] * u, wy + v, wz + s.n[2] * d + s.r[2] * u]; }

/**
 * Haeuser aus dem Bausatz, zu einem Netz je Material verschmolzen. Sie stehen hinter den Aussenmauern und ragen
 * darueber hinaus. Die Fenster leuchten in den Neonfarben, die Ziegel werden in die Nachtpalette gezogen.
 * @param {Array<[string, number, number, number]>} liste  Kennung, x, z, Drehung um die Hochachse
 */
function haeuser(ctx, B, liste) {
  B.spaeter.push((gruppe, hilfe) => {
    const L = ctx.lager || lager;
    const roh = new THREE.Group();
    roh.name = 'welt-haeuser';
    const kopien = [];
    for (const [kennung, x, z, dreh] of liste) {
      let haus = null;
      try { haus = L.klone(kennung); } catch { haus = null; }
      if (!haus) continue;
      haus.position.set(x, 0, z); haus.rotation.y = dreh;
      roh.add(haus); kopien.push(haus);
    }
    if (!kopien.length) return;
    const fest = verschmelze(roh);
    fest.name = 'welt-haeuser';
    const fenster = { MI_FakeInterior_1: 0xffd9a0, MI_FakeInterior_2: 0x8fe9ff, MI_FakeInterior_3: 0xff8fe0, MI_FakeInterior_4: 0x5a5a9a };
    let nr = 0;
    fest.traverse((o) => {
      if (!o.isMesh) return;
      const alt = o.material;
      let m;
      if (fenster[alt.name] !== undefined) m = new THREE.MeshBasicMaterial({ map: alt.map || null, color: fenster[alt.name] });
      else {
        m = eigeneKopie(alt);
        m.vertexColors = false;
        if (m.isMeshLambertMaterial) { m.color.setRGB(0.95, 0.9, 1.25); flicke(m); hilfe.brenneEin(o.geometry); }
      }
      m.name = alt.name;
      o.material = m;
      o.name = 'welt-haus-' + alt.name;
      o.userData.ohneSchatten = true;       // stehen ausserhalb der Schattenkarte
      o.matrixAutoUpdate = false; o.updateMatrix();
      hilfe.materialien['haus' + (nr++)] = m;
    });
    gruppe.add(fest);
    for (const k of kopien) L.gibFrei(k);
  });
}

/** Papierlaterne an einem Seil: leuchtende Kugel mit Hof, ihr Licht wird in Boden und Wand eingebrannt. */
let kugel = null;
function laterne(B, p, farbe, gr = 1.8) {
  if (!kugel) kugel = new THREE.SphereGeometry(1, 8, 6);
  const leucht = B.K('leucht');
  leucht.geometrie(kugel, { matrix: lage(p[0], p[1] - 0.34 * gr, p[2], [0, 0, 0], [0.125 * gr, 0.165 * gr, 0.125 * gr]),
    farbe: (q) => B.HELL(farbe, 0.8 + 0.28 * Math.max(0, Math.min(1, q[1] * 0.5 + 0.5)), 0.35) });
  leucht.quader({ g: [0.11 * gr, 0.05 * gr, 0.11 * gr], m: [p[0], p[1] - 0.16 * gr, p[2]], farbe: [0.05, 0.05, 0.1] });
  B.hof([p[0], p[1] - 0.34 * gr, p[2]], 1.25 * gr, 1.25 * gr, farbe, 0.5);
  B.leuchte([p[0], p[1] - 0.4 * gr, p[2]], null, farbe, 0.5, 6, 1.4);
}

/** Lichterkette von a nach b mit n Laternen, durch = Durchhang in Metern. */
function kette(B, a, b, n, farben, durch = 0.8, gr = 1.8) {
  const auf = (t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t - Math.sin(t * Math.PI) * durch, a[2] + (b[2] - a[2]) * t];
  const pk = [];
  for (let i = 0; i <= 12; i++) pk.push(auf(i / 12));
  B.S.stahl.bau.rohr(pk, { radius: 0.022, teile: 18, seiten: 4, farbe: [0.16, 0.16, 0.24] });
  for (let i = 0; i < n; i++) laterne(B, auf((i + 0.75) / (n + 0.5)), farben[i % farben.length], gr);
}

/** Erleuchtetes Schaufenster flach an der Wand (gemalter Laden), sein Licht faellt auf den Boden davor. */
function schaufenster(B, seite, wx, wy, wz, b, h, nr, farbe) {
  if (!B.gemalt('laeden')) return;
  const s = B.SEITE[seite];
  tafel(B.K('laden'), vorWand(s, wx, wy, wz, 0.1), s.r, OBEN, b, h, LADENFELD(nr % 4), [0.95, 0.95, 0.95]);
  B.leuchte(vorWand(s, wx, wy, wz, 0.9, -b / 2 + 0.3, -0.3), vorWand(s, wx, wy, wz, 0.9, b / 2 - 0.3, -0.3), farbe, 1.0, 6.5, 1.7);
  B.spiegel(vorWand(s, wx, wy, wz, 0.1), [s.r[0] * b / 2, 0, s.r[2] * b / 2], [0, h / 2, 0], farbe, 0.8);
  B.hof(vorWand(s, wx, wy, wz, 0.3), b * 1.5, h * 1.5, farbe, 0.1, 3);
}

/** Band erleuchteter Fenster hoch an einer Wand (Ausschnitt der gemalten Fenstertextur). */
function fensterband(B, seite, wx, wy, wz, b, h, achsen, geschosse, saat) {
  if (!B.gemalt('fenster')) return;
  const s = B.SEITE[seite];
  const u0 = (saat * 5) % (16 - achsen) / 16, v0 = (saat * 7) % (40 - geschosse) / 40;
  tafel(B.K('turm'), vorWand(s, wx, wy, wz, 0.03), s.r, OBEN, b, h, [u0, v0, u0 + achsen / 16, v0 + geschosse / 40], [1.25, 1.25, 1.4]);
}

/**
 * Automat flach an der Wand (0,26 m tief): dunkler Korpus, leuchtende Scheibe, erfundene Zeichen.
 * So flach, dass niemand hineinlaufen kann.
 */
function automat(B, seite, wx, wz, farbe, y = 0) {
  const P = B.P, s = B.SEITE[seite];
  const vor = (d, u = 0, v = 0) => vorWand(s, wx, y, wz, d, u, v);
  B.wandTafel(seite, wx, y + 0.98, wz, 1.05, 1.96, P.wandDunkel, { tiefe: 0.26 });
  const leucht = B.K('leucht'), zeichen = B.K('zeichen');
  tafel(leucht, vor(0.265, 0, 1.08), s.r, OBEN, 0.84, 1.08, [0, 0, 1, 1], B.HELL(farbe, 0.42, 0.25));
  for (let i = 0; i < 3; i++) tafel(leucht, vor(0.27, 0, 0.74 + i * 0.3), s.r, OBEN, 0.84, 0.035, [0, 0, 1, 1], [0.02, 0.02, 0.06]);
  for (let i = 0; i < 4; i++) for (let j = 0; j < 3; j++) {
    tafel(leucht, vor(0.268, -0.3 + i * 0.2, 0.86 + j * 0.3), s.r, OBEN, 0.11, 0.2, [0, 0, 1, 1], B.HELL([P.neonOrange, P.neonCyan, P.neonMagenta, P.neonGelb][(i + j * 2) % 4], 0.75, 0.3));
  }
  tafel(leucht, vor(0.265, 0, 0.3), s.r, OBEN, 0.7, 0.2, [0, 0, 1, 1], [0.01, 0.01, 0.03]);
  for (let i = 0; i < 3; i++) tafel(zeichen, vor(0.275, (i - 1) * 0.27, 1.79), s.r, OBEN, 0.24, 0.24, ZEICHENFELD((i * 5 + Math.round(Math.abs(wx + wz))) % 12), B.HELL(farbe, 1));
  B.hof(vor(0.4, 0, 1.2), 2.3, 2.5, farbe, 0.2);
  B.leuchte(vor(0.7, 0, 1.1), null, farbe, 0.9, 5.5, 1.4);
  B.spiegel(vor(0.27, 0, 1.1), [s.r[0] * 0.42, 0, s.r[2] * 0.42], [0, 0.55, 0], farbe, 0.7);
}

// ------------------------------------------------------------------------------------------------
// Gliederung der Waende auf Augenhoehe: Plakate, Warnbaender, Lueftungsgitter, Blechfelder, Rohre, Ranken.
// Alles liegt flach an einem Kollisionsquader (hoechstens 0,2 m tief) und landet in vorhandenen Sammelnetzen.
// ------------------------------------------------------------------------------------------------

/** Plakat der Probe (vier Motive mit erfundenen Zeichen) flach an der Wand. wy = Mitte. */
function plakat(B, seite, wx, wy, wz, nr, b = 1.5) {
  if (!B.gemalt('plakate')) return;
  const s = B.SEITE[seite], h = b * 400 / 512;
  B.wandTafel(seite, wx, wy, wz, b + 0.14, h + 0.14, B.P.wandDunkel, { tiefe: 0.035, flach: true });
  tafel(B.K('plakat'), vorWand(s, wx, wy, wz, 0.045), s.r, OBEN, b, h, PLAKATFELD(nr % 4), [1.15, 1.15, 1.25]);
}

/** Gelb und schwarz gestreiftes Warnband am Fuss einer Wand, von u0 bis u1 entlang der Wand um (wx, wz). */
function warnband(B, seite, wx, wy, wz, laenge, h = 0.34) {
  if (!B.gemalt('plakate')) return;
  const s = B.SEITE[seite], stueck = h * 5.4, n = Math.max(1, Math.round(laenge / stueck)), b = laenge / n;
  for (let i = 0; i < n; i++) tafel(B.K('plakat'), vorWand(s, wx, wy, wz, 0.085, -laenge / 2 + (i + 0.5) * b), s.r, OBEN, b, h, PLAKATFELD(4), [1.0, 1.0, 1.05]);
}

/** Ranken, die von einer Mauerkrone haengen. yOben = Oberkante, b und h = Breite und Laenge der Ranken. */
function efeu(B, seite, wx, yOben, wz, b = 1.8, h = 2.4) {
  if (!B.gemalt('efeu')) return;
  const s = B.SEITE[seite];
  tafel(B.K('efeu'), vorWand(s, wx, yOben - h / 2 + 0.12, wz, 0.06), s.r, OBEN, b, h, [0.01, 0.01, 0.99, 0.99], [0.8, 0.86, 0.8]);
  // Zweite Lage, leicht versetzt und kuerzer: so wirkt der Behang nicht wie ein einzelnes Blatt Papier.
  tafel(B.K('efeu'), vorWand(s, wx, yOben - h * 0.36 + 0.12, wz, 0.11, b * 0.22), [-s.r[0], 0, -s.r[2]], OBEN, b * 0.8, h * 0.72, [0.01, 0.01, 0.99, 0.99], [0.62, 0.7, 0.66]);
}

/** Lueftungsgitter: dunkler Kasten mit hellen Lamellen. */
function lueftung(B, seite, wx, wy, wz, b = 1.3, h = 0.8) {
  const P = B.P;
  B.wandTafel(seite, wx, wy, wz, b, h, P.wandDunkel, { tiefe: 0.07 });
  const n = Math.max(3, Math.round(h / 0.15));
  for (let i = 0; i < n; i++) B.wandTafel(seite, wx, wy - h / 2 + (i + 0.5) * h / n, wz, b - 0.16, h / n * 0.42, P.metall, { tiefe: 0.1, flach: true, hell: 0.9 });
}

/** Drei orange lackierte Blechfelder im Sockel (wie an der Mauer des Zielbilds). */
function blechfelder(B, seite, wx, wz, n = 3, b = 0.92, h = 0.78) {
  for (let i = 0; i < n; i++) {
    const u = (i - (n - 1) / 2) * (b + 0.12), s = B.SEITE[seite];
    B.wandTafel(seite, wx + s.r[0] * u, 0.6, wz + s.r[2] * u, b, h, B.P.metall, { tiefe: 0.11, stoff: 'blech', hell: 1.5 });
  }
}

/** Zwei Rohre mit Schellen entlang einer Wand, von u0 bis u1 (Meter entlang der Wand um den Punkt fest). */
let rohrGeo = null;
function rohre(B, seite, wx, wy, wz, laenge) {
  const s = B.SEITE[seite], stahl = B.S.stahl.bau;
  if (!stahl) return;
  if (!rohrGeo) rohrGeo = new THREE.CylinderGeometry(1, 1, 1, 7, 1, true);
  const entlangX = Math.abs(s.r[0]) > 0.5;
  for (const [dy, r, ton] of [[0, 0.055, 0.62], [0.2, 0.038, 0.5]]) {
    const m = vorWand(s, wx, wy + dy, wz, 0.1 + r);
    stahl.geometrie(rohrGeo, { matrix: lage(m[0], m[1], m[2], entlangX ? [0, 0, Math.PI / 2] : [Math.PI / 2, 0, 0], [r, laenge, r]),
      farbe: (p, n) => { const k = ton * (0.75 + 0.45 * Math.max(0, entlangX ? n[0] : -n[2])); return [k, k * 1.06, k * 1.5]; }, massstab: 1 });
  }
  for (let u = -laenge / 2 + 1.5; u < laenge / 2; u += 4) {
    const m = vorWand(s, wx, wy + 0.1, wz, 0, u);
    B.wandTafel(seite, m[0], m[1], m[2], 0.12, 0.42, B.P.wandDunkel, { tiefe: 0.19, flach: true, hell: 1.3 });
  }
}

/** Schachtdeckel (art 'deckel', 0,9 m) oder Gully (art 'gully', 0,65 m) flach auf dem Boden. */
function bodenDeckel(B, art, x, z, y = 0, dreh = 0) {
  if (!B.S.boden.textur) return;
  const g = art === 'deckel' ? 0.9 : 0.65, c = Math.cos(dreh), sn = Math.sin(dreh);
  tafel(B.K(art), [x, y + 0.012, z], [c, 0, -sn], [-sn, 0, -c], g, g, [0, 0, 1, 1], art === 'deckel' ? [0.42, 0.42, 0.54] : [0.17, 0.17, 0.24]);
}

/**
 * Gliedert eine lange Wand: auf jedem freien Platz zwischen Pfeilern und Lampen der Reihe nach ein Plakat, ein
 * Lueftungsgitter, Blechfelder oder ein Warnband. frei(u) entscheidet, ob an der Stelle u etwas haengen darf.
 * @param {(u: number) => number[]} ort  liefert zu u (Meter entlang der Wand) den Punkt [wx, wz] auf der Wand
 */
function gliedereWand(B, seite, ort, plaetze, frei, saat = 0) {
  const folge = ['plakat', 'blech', 'luft', 'warn', 'plakat', 'luft', 'blech', 'leer'];
  plaetze.forEach((u, i) => {
    if (!frei(u)) return;
    const art = folge[(i + saat) % folge.length], p = ort(u);
    if (art === 'plakat') plakat(B, seite, p[0], 2.2, p[1], i + saat);
    else if (art === 'luft') lueftung(B, seite, p[0], 2.3, p[1]);
    else if (art === 'blech') blechfelder(B, seite, p[0], p[1]);
    else if (art === 'warn') { warnband(B, seite, p[0], 1.0, p[1], 3.7); plakat(B, seite, p[0], 2.35, p[1], i + saat + 1, 1.2); }
  });
}

/** Schmuck der Arena. Aendert nichts an Kollision, Wegnetz oder Kartendaten. */
export function schmueckeArena(ctx, B, a) {
  if (!B.schoen) return;
  const P = B.P, hx = a.halbX, hz = a.halbZ, PI = Math.PI;

  // Haeuser aus dem Bausatz hinter Nord-, West- und Ostmauer (Front zur Arena).
  haeuser(ctx, B, [
    [BAUSATZTEILE[0], -21, -hz - 1.4, 0],
    [BAUSATZTEILE[1], -hx - 1.4, 8, PI / 2],
    [BAUSATZTEILE[1], hx + 1.4, -24, -PI / 2],
  ]);

  // Ladenzeile: vier erleuchtete Schaufenster zum Platz hin.
  [[-13, P.neonMagenta], [-7, WARM], [7, P.neonCyan], [13, WARM]].forEach(([z, farbe], nr) => schaufenster(B, '-x', 22, 1.5, z, 3.4, 2.0, nr, farbe));

  // Aussenmauern: hohe Leuchtschilder und Fensterbaender, alles weit ueber Kopfhoehe.
  B.schild('+z', -25, 9.2, -hz, 1.9, 5.4, [P.neonMagenta, P.neonCyan]);
  B.schild('+z', 25, 9.6, -hz, 7.4, 1.8, [P.neonCyan, P.neonMagenta, P.neonGelb]);
  B.schild('-z', -21, 9.4, hz, 7.0, 1.7, [P.neonOrange, P.neonGelb, P.neonMagenta]);
  B.schild('-z', 19, 9.2, hz, 1.9, 5.4, [P.neonCyan, P.neonOrange], { flackert: true });
  B.schild('+x', -hx, 10.6, -24, 6.6, 1.7, [P.neonMagenta, P.neonOrange, P.neonCyan]);
  B.schild('+x', -hx, 9.4, 19, 1.9, 5.2, [P.neonOrange, P.neonGelb]);
  B.schild('-x', hx, 9.6, -30, 6.8, 1.7, [P.neonCyan, P.neonGelb, P.neonMagenta], { flackert: true });
  B.schild('-x', hx, 9.0, 16, 1.9, 5.0, [P.neonMagenta, P.neonCyan]);
  let saat = 1;
  for (const u of [-33, -9, 9, 33]) {
    fensterband(B, '+z', u, 10.6, -hz, 9.6, 3.6, 4, 2, saat++);
    fensterband(B, '-z', u, 10.6, hz, 9.6, 3.6, 4, 2, saat++);
    fensterband(B, '+x', -hx, 11.2, u, 9.6, 2.6, 4, 1, saat++);
    fensterband(B, '-x', hx, 10.6, u, 9.6, 3.6, 4, 2, saat++);
  }

  // Lichterketten: ueber der Gasse im Osten, vom Dach der Zentrale zu den Lichtmasten und den Nachbardaechern,
  // dazu eine rote Kette zwischen den Pfeilern vor dem Gegnertor.
  const bunt = [WARM, P.neonMagenta, WARM, P.neonCyan];
  kette(B, [28, 6.3, -7], [34, 4.2, -7], 3, bunt, 0.45);
  kette(B, [28, 6.3, -1], [34, 4.2, -1], 3, [P.neonCyan, WARM, P.neonMagenta], 0.45);
  kette(B, [28, 6.3, 12], [34, 4.2, 12], 3, bunt, 0.45);
  kette(B, [-7, 6.3, 6], [-19.25, 10.1, 21.25], 7, bunt, 1.3);
  kette(B, [7, 6.3, -6], [19.25, 10.1, -21.25], 7, [P.neonCyan, WARM, P.neonMagenta, WARM], 1.3);
  kette(B, [-7, 6.3, -6], [-24.5, 6.2, -14], 6, [WARM, P.neonOrange, WARM, P.neonCyan], 1.0);
  kette(B, [7, 6.3, 6], [22.2, 6.3, 14], 6, bunt, 1.0);
  kette(B, [-14, 6.1, -30], [14, 6.1, -30], 9, [P.gegnerRot, P.neonOrange], 0.9);

  // Aussenmauern auf Augenhoehe: Plakate, Gitter, Blechfelder und Warnbaender auf den freien Plaetzen zwischen Pfeilern
  // (alle 12 m) und Lampen, darueber zwei Rohre. gesperrt: Strecken, an denen schon etwas steht oder haengt.
  const waende = [
    { seite: '+z', ort: (u) => [u, -hz], gesperrt: [[-41, -29], [-7.5, 7.5], [18.4, 21.6], [29, 41]] },      // Depot, Gegnertor, Automat, Funkturm
    { seite: '-z', ort: (u) => [u, hz], gesperrt: [[-12.6, -8.2], [32.4, 35.6]] },                           // Automaten, Gartenlampe
    { seite: '+x', ort: (u) => [-hx, u], gesperrt: [[-41, -29], [19.9, 23.1], [27, 39]] },                   // Depot, Automat, Werkstatt
    { seite: '-x', ort: (u) => [hx, u], gesperrt: [[-41, -29], [-16.6, -13.4], [-10, -7.4], [7.4, 10], [13.4, 16.6], [32.4, 35.6]] },   // Funkturm, Automaten, Arkadenmauern, Gartenlampe
  ];
  const plaetze = [];
  for (let u = -hx + 3; u < hx; u += 6) plaetze.push(u);
  waende.forEach((w, nr) => {
    gliedereWand(B, w.seite, w.ort, plaetze, (u) => !w.gesperrt.some(([a, b]) => u > a && u < b), nr * 3);
    const m = w.ort(0);
    rohre(B, w.seite, m[0], 4.5, m[1], 2 * hx - 0.4);
  });

  // Gebaeude: je ein paar Plakate, Gitter und Ranken an den freien Wandstuecken (von Hand gesetzt).
  plakat(B, '-x', -7, 1.7, -3.15, 2); lueftung(B, '+x', 7, 2.0, -3.15);                 // Zentrale, West und Ost
  efeu(B, '+x', 7, 6.2, -3.6, 1.8, 2.3); efeu(B, '-z', -3.2, 6.2, -6, 1.8, 2.5);         // Ranken von der Dachbruestung
  efeu(B, '-x', -7, 6.2, 3.4, 1.7, 1.6);
  plakat(B, '-z', -3.6, 1.55, 26.4, 0); plakat(B, '-z', 3.6, 1.55, 26.4, 3); lueftung(B, '-z', 0, 1.6, 26.4, 1.5, 0.7);   // Startmauer, Platzseite
  efeu(B, '+z', -4.7, 3.02, 27, 1.9, 1.9); efeu(B, '+z', 5.0, 3.02, 27, 1.5, 1.4);       // Startmauer, Startseite
  warnband(B, '+z', -4.6, 0.42, 27, 3.2); warnband(B, '+z', 4.6, 0.42, 27, 3.2);
  plakat(B, '-z', 23.3, 1.6, -16, 1); lueftung(B, '-z', 26.8, 2.2, -16, 1.0, 0.7);       // Ladenzeile, Nordgiebel
  plakat(B, '+z', 26.6, 1.6, 16, 3);                                                     // Ladenzeile, Suedgiebel
  efeu(B, '-x', 22, 6.2, -2.7, 1.8, 1.7); efeu(B, '+x', 28, 6.2, 2.4, 1.8, 1.7);         // ueber dem Tor der Ladenzeile
  plakat(B, '-z', -32.4, 1.6, -38, 2); efeu(B, '+x', -30, 5.2, -37.0, 1.4, 1.7);         // Depot
  plakat(B, '-z', -33.0, 1.55, 28, 1, 1.3); efeu(B, '-z', -38.3, 3.5, 28, 1.7, 1.8);     // Werkstatt, Nordwand
  lueftung(B, '+x', -31, 1.7, 36.5, 1.1, 0.7);
  plakat(B, '-x', 29.9, 1.6, -34, 0); warnband(B, '+z', 34, 0.42, -29.9, 5.4);           // Funkturm
  for (const x of [-14, 14]) { warnband(B, '+z', x, 0.42, -29, 2.0); warnband(B, '-z', x, 0.42, -31, 2.0); }   // Pfeiler im Norden
  plakat(B, '+z', -2, 1.9, 8, 1, 1.3); warnband(B, '+z', -2, 0.42, 8, 1.8);              // Podest der Treppe an der Zentrale
  plakat(B, '+z', -3, 1.8, -5, 3); lueftung(B, '+z', 2.6, 2.3, -5, 1.4, 0.8);            // Zentrale innen, Nordwand
  plakat(B, '-z', 3, 1.8, 5, 0); blechfelder(B, '-z', -2.6, 5);                           // Zentrale innen, Suedwand
  plakat(B, '+z', -35.5, 1.7, 28.5, 3, 1.3); lueftung(B, '-z', -35.5, 2.1, 37.5, 1.2, 0.7);   // Werkstatt innen
  for (const z of [-21.5, -13, -4.5, 4.5, 13, 21.5]) warnband(B, '-x', 34, 0.42, z, 0.9);   // Pfeiler der Arkade, Gassenseite

  // Schachtdeckel und Gullys auf dem Asphalt (flach, nur Bild).
  for (const [x, z, d] of [[4.6, 33.4, 0], [-35, 3.5, 0.3], [-31.2, -17.5, 0], [30.6, 4.5, 0], [31.2, -13.5, 0.5], [10, -33, 0.2], [-17.5, -33.5, 0], [-17, 31, 0.4], [29.6, 33.2, 0], [-9, 15.5, 0], [11, -9.5, 0.2]]) bodenDeckel(B, 'deckel', x, z, 0, d);
  for (const [x, z] of [[-41.4, 5], [-41.4, -22], [41.4, 26.5], [12, 41.4], [-25, 41.4], [-20, -41.4], [24, -41.4], [33.3, 20], [-23.5, 0], [21.4, -20]]) bodenDeckel(B, 'gully', x, z);

  // Automaten: flach an der Wand, je zwei nebeneinander oder einzeln.
  automat(B, '+x', 28, -11.2, P.neonCyan); automat(B, '+x', 28, -8.9, P.neonMagenta);
  automat(B, '+z', -5.9, 6, P.neonOrange);
  automat(B, '-z', 1.6, -6, P.neonMagenta); automat(B, '-z', 2.8, -6, P.neonCyan);
  automat(B, '+x', -31, 36.5, P.neonOrange);
  automat(B, '-z', -11, hz, P.neonCyan); automat(B, '-z', -9.8, hz, P.neonOrange);
  automat(B, '-x', hx, -15, P.neonMagenta); automat(B, '-x', hx, 15, P.neonCyan);
  automat(B, '+x', -hx, 21.5, P.neonMagenta);
  automat(B, '+z', 20, -hz, P.neonOrange);
}

/** Schmuck des Parcours: bewusst wenig. Lichterketten hoch ueber der Bahn und Leuchtschilder oben an den Waenden. */
export function schmueckeParcours(ctx, B, a) {
  if (!B.schoen) return;
  const P = B.P, X = a.halbX, h = a.wandHoehe;
  const farben = [WARM, P.neonCyan, WARM, P.neonOrange];
  const spanne = a.zSued - a.zNord;
  for (let i = 0; i < 6; i++) {
    // Ketten nur ueber dem suedlichen Teil: im Norden schwingt man am Haken durch die Hoehe.
    if (i < 4) kette(B, [-X, h - 3.2, a.zSued - (a.zSued + 10) * (i + 0.5) / 4], [X, h - 3.2, a.zSued - (a.zSued + 10) * (i + 0.5) / 4], 6, i % 2 ? farben : [P.neonMagenta, WARM, P.neonCyan, WARM], 1.2);
    const z = a.zSued - spanne * (i + 0.5) / 6;
    const seite = i % 2 ? '+x' : '-x';
    B.schild(seite, i % 2 ? -X : X, h - 5.4, z + spanne / 12, 6.4, 1.6, [[P.neonCyan, P.neonOrange], [P.neonMagenta, P.neonGelb], [P.neonOrange, P.neonCyan]][i % 3]);
  }
  // Seitenwaende auf Augenhoehe: wenige Plakate, Gitter und Blechfelder, nur wo der Boden auf Hoehe 0 liegt und
  // nichts anderes haengt. Die Wandlauf-Strecke bleibt frei. Dazu Rohre ueber der Startgeraden.
  [['+x', -X], ['-x', X]].forEach(([seite, x], nr) => {
    gliedereWand(B, seite, (u) => [x, u], [62, 52, 33.5, 12, -17.5], () => true, nr * 2 + 1);
    rohre(B, seite, x, 5.0, (a.zSued + 19) / 2, a.zSued - 19 - 0.4);
  });
  for (const [x, z, d] of [[3.5, 55, 0], [-5, 35, 0.3], [4, -14, 0]]) bodenDeckel(B, 'deckel', x, z, 0, d);
  for (const [x, z] of [[-11.4, 50], [11.4, 34], [-11.4, 20]]) bodenDeckel(B, 'gully', x, z);
}
