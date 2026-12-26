// Trainingsparcours (Modus Training): eine gerade Bahn ueber den Daechern, 24 m breit, von Sueden (+Z) nach Norden (-Z).
// Sie verlangt der Reihe nach:
//
//   1 Laufen      Startgerade mit zwei Huerden
//   2 Springen    Grube von 6 m (wer faellt, den hebt ein Lichtstreifen zurueck an den Suedrand)
//   3 Rutschen    Mauer mit einem Durchgang von 1,2 m Hoehe
//   4 Wandlauf    Grube von 18 m, an beiden Seiten Wandlauf-Waende
//   5 Sprungfeld  Podest von 6 m Hoehe
//   6 Greifhaken  Schlucht von 22 m, darueber der Hakenbalken, dahinter das Ziel
//
// Es gibt keinen bodenlosen Abgrund: jede Grube hat einen Boden und einen Weg zurueck.

import { baueHimmel } from './himmel.js';
import { schmueckeParcours } from './schmuck.js';

export function baueParcours(ctx, B) {
  const { konfig } = ctx;
  const P = B.P;
  const p = konfig.welt.parcours;
  const X = p.halbX, zS = p.zSued, zN = p.zNord, wh = p.wandHoehe, decke = p.deckenHoehe, tief = p.grubenTiefe, ph = p.podestHoehe;
  const PI = Math.PI;

  // Abschnittsgrenzen entlang Z
  const grube1 = { sued: 31, nord: 25 };
  const rutsch = { sued: 17, nord: 14 };
  const grube2 = { sued: 8, nord: -10 };
  const podest1 = { sued: -20, nord: -36 };
  const podest2 = { sued: -58 };

  // ================================================================================================
  // Boden: Grundplatte auf Grubenhoehe, darauf die Bloecke der Bahn
  // ================================================================================================
  B.fest(-X - 1, -tief - 1, zN - 1, X + 1, -tief, zS + 1, P.wandDunkel, { art: 'boden', unsichtbar: true, wandlauf: false });
  const block = (zNord, zSued, yOben, farbe) => {
    B.fest(-X, -tief, zNord, X, yOben, zSued, farbe || P.wand, { art: 'boden', wandlauf: false, ohne: ['+y'] });
    B.bodenPlatten(-X, zNord, X, zSued, yOben, 4, P.boden, P.bodenHell);
  };
  block(grube1.sued, zS, 0);
  block(grube2.sued, grube1.nord, 0);
  block(podest1.sued, grube2.nord, 0);
  block(podest1.nord, podest1.sued, ph, P.wandHell);
  block(podest2.sued, podest1.nord, 0);
  block(zN, podest2.sued, ph, P.wandHell);
  // Grubenboeden (dunkel, mit Gitterlinien)
  for (const g of [grube1, grube2]) {
    B.bodenPlatten(-X, g.nord, X, g.sued, -tief, 3, P.wandDunkel, '#1b1d30');
    for (let x = -X + 3; x < X; x += 3) B.bodenLinie(x, g.nord, x, g.sued, -tief, 0.06, P.neonMagenta, true);
  }

  // ================================================================================================
  // Seitenwaende, Stirnwaende, Sperren
  // ================================================================================================
  const wandlaufVon = grube2.nord - 2, wandlaufBis = grube2.sued + 2;
  const teile = [
    { von: wandlaufBis, bis: zS + 1, wandlauf: false },
    { von: wandlaufVon, bis: wandlaufBis, wandlauf: true },
    { von: zN - 1, bis: wandlaufVon, wandlauf: false },
  ];
  for (const t of teile) {
    for (const sx of [-1, 1]) {
      const x0 = sx < 0 ? -X - 1 : X, x1 = x0 + 1;
      const k = B.fest(x0, -tief - 1, t.von, x1, wh, t.bis, t.wandlauf ? P.wandlaufWand : P.wand,
        { art: t.wandlauf ? 'wandlauf' : 'wand', wandlauf: t.wandlauf, oben: t.wandlauf ? P.wandlaufStreifen : P.wandHell });
      if (t.wandlauf) B.wandlaufWaende.push(k);
    }
  }
  B.fest(-X, -tief - 1, zS, X, wh, zS + 1, P.wand, { wandlauf: false, oben: P.wandHell });
  B.fest(-X, -tief - 1, zN - 1, X, wh, zN, P.wand, { wandlauf: false, oben: P.wandHell });
  B.sperre(-X - 1, wh, zN - 1, -X, decke, zS + 1);
  B.sperre(X, wh, zN - 1, X + 1, decke, zS + 1);
  B.sperre(-X, wh, zS, X, decke, zS + 1);
  B.sperre(-X, wh, zN - 1, X, decke, zN);
  B.sperre(-X - 1, decke, zN - 1, X + 1, decke + 1, zS + 1);

  // Schmuck der Seitenwaende: Sockel, Leuchtkante, Lampen
  for (const sx of [-1, 1]) {
    const seite = sx < 0 ? '+x' : '-x', x = sx * X;
    const mitteZ = (zS + zN) / 2, laenge = zS - zN;
    B.wandNeon(seite, x, wh - 0.5, mitteZ, laenge, 0.16, sx < 0 ? P.neonCyan : P.neonMagenta, { tiefe: 0.08 });
    for (const [von, bis] of [[grube1.sued, zS], [grube2.sued, grube1.nord], [podest1.sued, grube2.nord - 2]]) {
      B.wandTafel(seite, x, 0.6, (von + bis) / 2, bis - von, 1.2, P.wandDunkel, { tiefe: 0.07 });
      B.wandTafel(seite, x, 1.27, (von + bis) / 2, bis - von, 0.1, P.bodenLinie, { tiefe: 0.1, flach: true });
    }
    for (const z of [58, 48, 36, 21, -15, -28, -47, -63]) B.lampe(seite, x, z < -19 && z > -37 || z < -58 ? ph + 3.2 : 3.4, z, P.neonOrange);
    // Wandlauf-Waende: blau mit orangen Winkeln in Laufrichtung
    B.wandTafel(seite, x, 2.6, (wandlaufVon + wandlaufBis) / 2, wandlaufBis - wandlaufVon, 2.8, '#273466', { tiefe: 0.04 });
    B.wandNeon(seite, x, 4.3, (wandlaufVon + wandlaufBis) / 2, wandlaufBis - wandlaufVon, 0.2, P.wandlaufStreifen);
    B.wandNeon(seite, x, 0.9, (wandlaufVon + wandlaufBis) / 2, wandlaufBis - wandlaufVon, 0.1, P.wandlaufStreifen);
    for (let z = wandlaufBis - 2; z >= wandlaufVon + 1.5; z -= 3) B.wandWinkel(seite, x, 2.6, z, 1.5, -1, P.wandlaufStreifen);
  }

  // Abschnittszeichen: Strichliste an der Ostwand, je Abschnitt ein Strich mehr
  const zeichen = [[1, 54], [2, 34.5], [3, 20], [4, 11], [5, -15], [6, -31]];
  for (const [n, z] of zeichen) {
    B.schild('-x', X, (n === 6 ? ph : 0) + 5.6, z, 3.4, 1.6, [P.neonCyan, P.neonOrange], { muster: 3, anzahl: n });
  }

  // ================================================================================================
  // 1 Laufen: Startgerade, Huerden
  // ================================================================================================
  B.bodenLinie(-3, 61.5, 3, 61.5, 0, 0.2, P.neonCyan, true);
  B.bodenLinie(0, 58, 0, 46, 0, 0.14, P.bodenLinie);
  for (let z = 57; z >= 48; z -= 4.5) B.bodenPfeile(0, z, 0, -1, 1, 0, P.neonCyan, 1.0);
  B.mauer(-X, 0, 43.75, X, 0.9, 44.25, { streifen: P.neonOrange });
  B.mauer(-X, 0, 39.75, X, 0.9, 40.25, { streifen: P.neonOrange });
  B.schild('-z', 0, 4.2, zS, 7, 2.0, [P.neonCyan, P.neonOrange, P.neonMagenta], { muster: 0, flackert: true });

  // ================================================================================================
  // 2 Springen: Grube 1, Rueckweg ueber den Lichtstreifen am Suedrand
  // ================================================================================================
  B.bodenLinie(-X, grube1.sued + 0.25, X, grube1.sued + 0.25, 0, 0.3, P.neonOrange, true);
  B.bodenLinie(-X, grube1.nord - 0.25, X, grube1.nord - 0.25, 0, 0.3, P.neonOrange, true);
  B.sprungfeld(0, -tief, grube1.sued - 2.6, { x: 0, y: 20, z: 3.8 }, { halbX: X - 2, halbZ: 0.8, farbe: P.neonGruen });

  // ================================================================================================
  // 3 Rutschen: Mauer mit niedrigem Durchgang (1,2 m hoch, 8 m breit)
  // ================================================================================================
  B.fest(-X, 0, rutsch.nord, -4, wh, rutsch.sued, P.wandHell, { wandlauf: false, oben: P.metall });
  B.fest(4, 0, rutsch.nord, X, wh, rutsch.sued, P.wandHell, { wandlauf: false, oben: P.metall });
  B.fest(-4, 1.2, rutsch.nord, 4, wh, rutsch.sued, P.wand, { wandlauf: false, unten: true, oben: P.metall });
  B.sperre(-X, wh, rutsch.nord, X, decke, rutsch.sued);
  for (const [seite, z] of [['+z', rutsch.sued], ['-z', rutsch.nord]]) {
    B.wandNeon(seite, 0, 1.3, z, 8.4, 0.14, P.neonCyan);
    B.wandNeon(seite, -4.1, 0.65, z, 0.14, 1.3, P.neonCyan); B.wandNeon(seite, 4.1, 0.65, z, 0.14, 1.3, P.neonCyan);
    B.wandTafel(seite, 0, 2.2, z, 8.6, 1.5, P.wandDunkel, { tiefe: 0.06 });
    for (const x of [-2.6, 0, 2.6]) {                       // Winkel nach unten: hier ducken
      B.N.neon.quader(x - 0.3, 2.2, z + (seite === '+z' ? 0.1 : -0.1), 0.95, 0.16, 0.06, P.neonOrange, { rz: -PI / 4, unten: true, flach: true });
      B.N.neon.quader(x + 0.3, 2.2, z + (seite === '+z' ? 0.1 : -0.1), 0.95, 0.16, 0.06, P.neonOrange, { rz: PI / 4, unten: true, flach: true });
    }
  }
  B.neon(-3.9, 1.12, rutsch.nord + 0.1, 3.9, 1.2, rutsch.sued - 0.1, '#0c3a52');     // schwach leuchtende Decke im Durchgang
  B.bodenPfeile(0, 21.5, 0, -1, 2, 0, P.neonCyan, 1.0);
  B.pflanze(-8, wh, 15.5, 6, 0.6, 2); B.pflanze(8, wh, 15.5, 6, 0.6, 2);

  // ================================================================================================
  // 4 Wandlauf: Grube 2
  // ================================================================================================
  B.bodenLinie(-X, grube2.sued + 0.25, X, grube2.sued + 0.25, 0, 0.3, P.neonOrange, true);
  B.bodenLinie(-X, grube2.nord - 0.25, X, grube2.nord - 0.25, 0, 0.3, P.neonOrange, true);
  B.bodenPfeile(-9.5, 12.5, -0.5, -1, 2, 0, P.wandlaufStreifen, 0.9); B.bodenPfeile(9.5, 12.5, 0.5, -1, 2, 0, P.wandlaufStreifen, 0.9);
  B.sprungfeld(0, -tief, grube2.sued - 2.6, { x: 0, y: 20, z: 3.8 }, { halbX: X - 2, halbZ: 0.8, farbe: P.neonGruen });

  // ================================================================================================
  // 5 Sprungfeld: hinauf aufs Podest
  // ================================================================================================
  B.sprungfeld(0, 0, podest1.sued + 3.5, { x: 0, y: 22, z: -4.6 }, { halbX: 3, halbZ: 0.8 });
  B.bodenPfeile(0, -12.2, 0, -1, 2, 0, P.sprungfeld, 0.9);
  B.wandNeon('+z', 0, ph - 0.3, podest1.sued, 2 * X, 0.2, P.neonCyan);
  B.wandTafel('+z', 0, ph / 2 - 0.4, podest1.sued, 7, ph - 1.6, P.wandDunkel, { tiefe: 0.08 });
  for (let i = 0; i < 3; i++) {                              // Winkel nach oben
    B.N.neon.quader(-0.42, 1.5 + i * 1.25, podest1.sued + 0.12, 1.3, 0.2, 0.06, P.sprungfeld, { rz: PI / 4, unten: true, flach: true });
    B.N.neon.quader(0.42, 1.5 + i * 1.25, podest1.sued + 0.12, 1.3, 0.2, 0.06, P.sprungfeld, { rz: -PI / 4, unten: true, flach: true });
  }
  B.mauer(-X, ph, podest1.sued - 0.4, -4, ph + 1.2, podest1.sued, { streifen: P.neonCyan });
  B.mauer(4, ph, podest1.sued - 0.4, X, ph + 1.2, podest1.sued, { streifen: P.neonCyan });

  // ================================================================================================
  // 6 Greifhaken: Schlucht, Hakenbalken, Zielpodest
  // ================================================================================================
  B.bodenLinie(-X, podest1.nord + 0.25, X, podest1.nord + 0.25, ph, 0.3, P.neonOrange, true);
  B.fest(-X, ph + 6, -62, X, ph + 7, -60, P.metall, { art: 'haken', wandlauf: false, unten: true, oben: P.dach });
  B.neon(-X, ph + 5.9, -60.02, X, ph + 6.0, -59.9, P.neonOrange);
  B.neon(-X, ph + 5.9, -62.1, X, ph + 6.0, -61.98, P.neonOrange);
  for (const x of [-7, 0, 7]) {
    B.neon(x - 0.9, ph + 6.2, -59.98, x + 0.9, ph + 6.8, -59.9, P.neonOrange);          // Hakenmarken
    B.N.schein.viereck([x - 2.4, ph + 4.8, -59.9], [x + 2.4, ph + 4.8, -59.9], [x + 2.4, ph + 8.2, -59.9], [x - 2.4, ph + 8.2, -59.9], [P.neonOrange, P.neonOrange, '#000000', '#000000'], 0.25);
  }
  B.schild('+z', 0, ph + 4.4, zN, 6, 2.4, [P.neonGruen, P.neonCyan, P.neonGelb], { muster: 2 });
  B.wandNeon('+z', 0, ph - 0.3, podest2.sued, 2 * X, 0.2, P.neonGruen);
  B.sprungfeld(0, 0, podest1.nord - 3.5, { x: 0, y: 22, z: 4.6 }, { halbX: X - 2, halbZ: 0.8, farbe: P.neonGruen });
  for (let x = -X + 4; x < X; x += 4) B.bodenLinie(x, podest2.sued, x, podest1.nord, 0, 0.06, P.neonMagenta, true);
  // Ziellinie
  for (let i = 0; i < 12; i++) B.bodenLinie(-X + i * 2 + 0.2, -61.5 - (i % 2) * 0.5, -X + i * 2 + 1.8, -61.5 - (i % 2) * 0.5, ph, 0.5, P.neonGruen, true);
  B.pflanze(-10.5, ph, -66.5, 2, 0.6, 1.4); B.pflanze(10.5, ph, -66.5, 2, 0.6, 1.4);

  // ================================================================================================
  // Kisten, Tore, Dummys, Plaetze
  // ================================================================================================
  for (const k of [[-10.6, 56], [-10.6, 54.6], [-10.6, 56, 1.4], [10.6, 20.5], [10.6, -22.5, ph]]) B.kiste(k[0], k[1], k[2] || 0);

  const tor = (z, y = 0, halbZ = 1) => ({ mitte: { x: 0, y: y + 3, z }, halb: { x: X, y: 3, z: halbZ } });
  const tore = [tor(36), tor(22), tor(11.5), tor(-13), tor(-26, ph)];
  const ziel = tor(-64, ph, 2);
  // Leuchtende Torbogen (nur Bild) an jedem Tor
  for (const t of tore) {
    const y = t.mitte.y - 3, z = t.mitte.z;
    B.neon(-X + 0.02, y, z - 0.08, -X + 0.2, y + 5, z + 0.08, P.neonCyan); B.neon(X - 0.2, y, z - 0.08, X - 0.02, y + 5, z + 0.08, P.neonCyan);
    B.bodenLinie(-X, z, X, z, y, 0.12, P.neonCyan, true);
  }
  const d = (x, z, y = 0) => ({ pos: { x, y, z }, gier: PI });     // Blick nach Sueden, dem Laeufer entgegen
  const dummys = [d(-8, 52), d(9, 34), d(-9, 20), d(9, 11), d(-8, -15), d(8, -30, ph), d(0, -47), d(7, -61, ph)];
  const start = { pos: { x: 0, y: 0, z: 60 }, gier: 0 };

  schmueckeParcours(ctx, B, { halbX: X, zSued: zS, zNord: zN, wandHoehe: wh });
  baueHimmel(B, { halbX: X + 1, halbZ: (zS - zN) / 2 + 1, mitteZ: (zS + zN) / 2, saat: 4242, haeuser: 90 });

  return {
    name: 'parcours',
    grenzen: { min: { x: -X, y: -tief, z: zN }, max: { x: X, y: decke, z: zS } },
    todeshoehe: Math.min(konfig.welt.todeshoehe, -tief - 10),
    spielerStart: { pos: { x: start.pos.x, y: start.pos.y, z: start.pos.z }, gier: start.gier },
    gegnerStarts: [],
    bossStart: null,
    truhenPlaetze: [{ pos: { x: -10.6, y: 0, z: -56.6 } }, { pos: { x: 10.6, y: -tief, z: -8.6 } }],
    fundPlaetze: [
      { pos: { x: 6, y: 0, z: 56 }, typ: 'munition' }, { pos: { x: -6, y: 0, z: 19 }, typ: 'heilung' },
      { pos: { x: -4, y: ph, z: -28 }, typ: 'beliebig' }, { pos: { x: -10.5, y: 0, z: -50 }, typ: 'munition' },
    ],
    sprungfelder: B.sprungfelder,
    wegnetz: { knoten: [] },
    kisten: B.kisten,
    parcours: { start, tore, ziel, dummys },
    wandlaufWaende: B.wandlaufWaende,
    knotenNamen: new Map(),
  };
}
