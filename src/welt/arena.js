// Arena "Neonstadt bei Nacht" (Modus Ueberleben). Flaeche 84 mal 84 m, Boden bei y = 0, ringsum geschlossen.
//
// Aufteilung (Blick von oben, Norden = -Z, der Spieler startet im Sueden und schaut nach Norden):
//
//   Nordwest: Depot (Dach 4 m, Treppe)      Norden: Gegnertor, Platz des Endgegners     Nordost: Funkturm (Dach 8 m, nur Sprungfeld, Haken, Flug)
//   Westen:   SCHNELLER OFFENER WEG         Mitte: Platz mit Zentrale (Durchgang,       Osten:   SICHERER GEDECKTER WEG
//             Boulevard, lange Wandlauf-           Dach 5 m, Treppe, Sprungfeld),               Gasse, Ladenzeile (Dach 5 m, Treppe),
//             Wand, zwei Schubfelder               Bruecke zur Ladenzeile                       Arkade mit versetzten Mauern
//   Suedwest: Werkstatt (offene Halle)      Sueden: Start hinter der Startmauer          Suedost: Garten mit Bluetenbaum und Hecken
//
// Alle Masse in Metern. Kollision nur ueber den Baumeister (achsenparallele Quader).

import { baueHimmel } from './himmel.js';
import { baueWegnetz } from './wegnetz.js';
import { schmueckeArena } from './schmuck.js';

export function baueArena(ctx, B) {
  const { konfig } = ctx;
  const P = B.P;
  const A = konfig.welt.arena;
  const hx = A.halbX, hz = A.halbZ, wh = A.wandHoehe, decke = A.deckenHoehe;
  const PI = Math.PI;

  // ================================================================================================
  // Boden, Aussenmauern, Sperren
  // ================================================================================================
  B.fest(-hx - 1, -1, -hz - 1, hx + 1, 0, hz + 1, P.boden, { art: 'boden', unsichtbar: true, wandlauf: false });
  // Stoffzonen (nur Bild): an Material und Farbstich erkennt man, wo man ist. Die Kollision bleibt unberuehrt.
  B.stoffZonen([
    { von: 'metall', nach: 'zentrale', x0: -7.5, x1: 7.5, z0: -6.5, z1: 6.5 },        // Zentrale: blaues Blech
    { von: 'putz', nach: 'ziegel', x0: 21.5, x1: 28.5, z0: -16.5, z1: 16.5 },          // Ladenzeile: grauer Ziegel
    { von: 'beton', nach: 'ziegelRot', x0: -40.5, x1: -29.5, z0: -38.5, z1: -29.5 },   // Depot: roter Ziegel
    { von: 'metall', nach: 'blech', x0: -40.5, x1: -30.5, z0: 27.5, z1: 38.5 },        // Werkstatt: orange lackiertes Blech
    { von: 'boden', nach: 'platten', x0: -18, x1: 18, z0: -24, z1: 24 },               // Platz um die Zentrale: dunkle Platten
    { von: 'boden', nach: 'estrich', x0: 36, x1: 42, z0: -24, z1: 24 },                // Arkade: Estrich
  ]);
  B.bodenPlatten(-hx, -hz, hx, hz, 0, 6, P.boden, P.bodenHell);

  B.fest(-hx - 1, 0, -hz - 1, hx + 1, wh, -hz, P.wand, { oben: P.wandHell });   // Norden
  B.fest(-hx - 1, 0, hz, hx + 1, wh, hz + 1, P.wand, { oben: P.wandHell });     // Sueden
  B.fest(-hx - 1, 0, -hz, -hx, wh, hz, P.wand, { oben: P.wandHell });           // Westen
  B.fest(hx, 0, -hz, hx + 1, wh, hz, P.wand, { oben: P.wandHell });             // Osten
  // Unsichtbare Sperren ueber den Mauern und eine Decke: auch mit Jetpack verlaesst niemand die Karte.
  B.sperre(-hx - 1, wh, -hz - 1, hx + 1, decke, -hz);
  B.sperre(-hx - 1, wh, hz, hx + 1, decke, hz + 1);
  B.sperre(-hx - 1, wh, -hz, -hx, decke, hz);
  B.sperre(hx, wh, -hz, hx + 1, decke, hz);
  B.sperre(-hx - 1, decke, -hz - 1, hx + 1, decke + 1, hz + 1);

  // Schmuck der Aussenmauern: dunkler Sockel, orange Linie, Pfeiler, Lampen, Leuchtkante oben.
  const raender = [
    { seite: '+z', fest: -hz, von: -hx, bis: hx, farbe: P.neonMagenta },
    { seite: '-z', fest: hz, von: -hx, bis: hx, farbe: P.neonCyan },
    { seite: '+x', fest: -hx, von: -hz, bis: hz, farbe: P.neonCyan },
    { seite: '-x', fest: hx, von: -hz, bis: hz, farbe: P.neonMagenta },
  ];
  for (const r of raender) {
    const laengsX = r.seite === '+z' || r.seite === '-z';
    const ort = (u) => (laengsX ? [u, r.fest] : [r.fest, u]);
    const m = ort((r.von + r.bis) / 2), l = r.bis - r.von;
    B.wandTafel(r.seite, m[0], 0.6, m[1], l, 1.2, P.wandDunkel, { tiefe: 0.07 });
    B.wandTafel(r.seite, m[0], 1.27, m[1], l, 0.1, P.bodenLinie, { tiefe: 0.1, flach: true });
    B.wandNeon(r.seite, m[0], wh - 0.45, m[1], l, 0.16, r.farbe, { tiefe: 0.08 });
    B.wandTafel(r.seite, m[0], wh - 1.4, m[1], l, 1.2, P.wandDunkel, { tiefe: 0.12 });
    for (let u = r.von + 6; u < r.bis; u += 12) {
      const p = ort(u);
      B.wandTafel(r.seite, p[0], wh / 2, p[1], 0.9, wh, P.wandHell, { tiefe: 0.28 });
      const q = ort(u + 6);
      if (u + 6 < r.bis) B.lampe(r.seite, q[0], 3.3, q[1], P.neonOrange);
    }
  }

  // ================================================================================================
  // Mitte: die Zentrale (hohl, Durchgang von West nach Ost, Dach 5 m)
  // ================================================================================================
  const zf = P.metall;
  B.fest(-7, 0, -6, 7, 4.4, -5, zf);                                   // Nordwand
  B.fest(-7, 0, 5, 7, 4.4, 6, zf);                                     // Suedwand
  for (const x0 of [-7, 6]) {
    B.fest(x0, 0, -5, x0 + 1, 4.4, -1.3, zf);
    B.fest(x0, 0, 1.3, x0 + 1, 4.4, 5, zf);
    B.fest(x0, 2.7, -1.3, x0 + 1, 4.4, 1.3, P.wandDunkel, { unten: true });   // Sturz ueber der Tuer
  }
  B.fest(-7, 4.4, -6, 7, 5, 6, P.dach, { art: 'dach', unten: true, oben: P.dach });
  // Tuerrahmen und Innenlicht
  for (const sx of [-1, 1]) {
    const x = sx * 7, seite = sx < 0 ? '-x' : '+x';
    B.wandNeon(seite, x, 2.78, 0, 2.8, 0.12, P.neonCyan);
    B.wandNeon(seite, x, 1.35, -1.38, 0.12, 2.7, P.neonCyan);
    B.wandNeon(seite, x, 1.35, 1.38, 0.12, 2.7, P.neonCyan);
    B.schild(seite, x, 3.6, 3.4, 2.4, 1.0, [P.neonCyan, P.neonOrange, P.neonMagenta], { muster: 0, flackert: sx > 0 });
  }
  B.neon(-5.8, 4.3, -0.1, 5.8, 4.38, 0.1, P.neonCyan);                   // Lichtband an der Decke innen
  B.neon(-5.9, 0.02, -4.9, 5.9, 0.06, -4.8, P.neonMagenta);
  B.neon(-5.9, 0.02, 4.8, 5.9, 0.06, 4.9, P.neonMagenta);
  B.lampe('+z', 4, 3.4, 8, P.neonCyan); B.lampe('+z', -5, 3.0, 6, P.neonOrange);
  B.schild('-z', 3.5, 3.0, -6, 4.2, 1.5, [P.neonMagenta, P.neonCyan, P.neonGelb], { muster: 2 });
  B.lampe('-z', -4.5, 3.0, -6, P.neonOrange);
  // Bruestung auf dem Dach (Luecken: Norden fuer das Sprungfeld, Osten fuer die Bruecke, Sueden fuer die Treppe)
  B.mauer(-7, 5, -6, -2, 6.2, -5.6); B.mauer(2, 5, -6, 7, 6.2, -5.6);
  B.mauer(-7, 5, -5.6, -6.6, 6.2, 6);
  B.mauer(6.6, 5, -5.6, 7, 6.2, -1.5); B.mauer(6.6, 5, 1.5, 7, 6.2, 5.6);
  B.mauer(-7 + 0.4, 5, 5.6, -3, 6.2, 6); B.mauer(-1, 5, 5.6, 7, 6.2, 6);
  // Treppe an der Suedseite: steigt von Ost nach West, Podest am Dach
  B.treppe({ x0: -1, x1: 6.5, z0: 6, z1: 8, yUnten: 0, yOben: 5, richtung: '-x', farbe: P.metall });
  B.fest(-3, 0, 6, -1, 5, 8, P.metall, { art: 'podest', oben: P.dach });
  // Sprungfeld im Norden: traegt aufs Dach
  B.sprungfeld(0, 0, -10, { x: 0, y: 20, z: 5.6 }, { halbX: 1.0, halbZ: 1.0 });
  B.bodenPfeile(0, -13.4, 0, 1, 2, 0, P.sprungfeld, 0.7);

  // Bruecke vom Dach der Zentrale zur Ladenzeile
  B.fest(7, 4.5, -1.5, 22, 5, 1.5, P.dach, { art: 'bruecke', unten: true, oben: P.metall });
  B.mauer(7, 5, -1.5, 22, 5.6, -1.2, { streifen: P.neonCyan });
  B.mauer(7, 5, 1.2, 22, 5.6, 1.5, { streifen: P.neonCyan });
  B.neon(7, 4.42, -1.5, 22, 4.5, -1.38, P.neonCyan);
  B.neon(7, 4.42, 1.38, 22, 4.5, 1.5, P.neonCyan);

  // ================================================================================================
  // Osten: Ladenzeile (Dach 5 m), Tor zur Gasse, Treppe in der Gasse
  // ================================================================================================
  const lf = P.wandHell;
  B.fest(22, 0, -16, 28, 5, -4, lf, { oben: P.dach });
  B.fest(22, 0, 4, 28, 5, 16, lf, { oben: P.dach });
  B.fest(22, 4.4, -4, 28, 5, 4, P.dach, { art: 'dach', unten: true, oben: P.dach });          // Dach ueber dem Tor
  B.mauer(22, 5, -16, 22.4, 6.2, -1.5, { streifen: P.neonMagenta }); B.mauer(22, 5, 1.5, 22.4, 6.2, 16, { streifen: P.neonMagenta });
  B.mauer(27.6, 5, -16, 28, 6.2, 6, { streifen: P.neonMagenta }); B.mauer(27.6, 5, 8, 28, 6.2, 16, { streifen: P.neonMagenta });
  B.mauer(22.4, 5, -16, 27.6, 6.2, -15.6, { streifen: P.neonMagenta }); B.mauer(22.4, 5, 15.6, 27.6, 6.2, 16, { streifen: P.neonMagenta });
  B.treppe({ x0: 28, x1: 30, z0: 8, z1: 15.5, yUnten: 0, yOben: 5, richtung: '-z', farbe: P.metall, kante: P.neonMagenta });
  B.fest(28, 0, 6, 30, 5, 8, P.metall, { art: 'podest', oben: P.dach });
  // Schaufenster, Markisen, Schilder zur Platzseite
  for (const z of [-13, -7, 7, 13]) {
    B.wandTafel('-x', 22, 1.5, z, 3.6, 2.2, P.wandDunkel, { tiefe: 0.08 });
    B.wandNeon('-x', 22, 1.5, z, 3.0, 1.6, z < 0 ? '#3a1d6e' : '#12355e', { tiefe: 0.12 });
    B.wandNeon('-x', 22, 0.62, z, 3.0, 0.08, z < 0 ? P.neonMagenta : P.neonCyan, { tiefe: 0.16 });
    B.deko(20.9, 2.9, z - 2.1, 22, 3.05, z + 2.1, z < 0 ? P.neonMagenta : P.neonCyan, { unten: true, hell: 0.7 });
  }
  B.schild('-x', 22, 3.9, -10, 6.5, 1.3, [P.neonMagenta, P.neonCyan, P.neonGelb], { muster: 0, flackert: true });
  B.schild('-x', 22, 3.9, 10, 6.5, 1.3, [P.neonCyan, P.neonOrange, P.neonMagenta], { muster: 2 });
  B.schild('+x', 28, 3.6, -10, 1.6, 2.6, [P.neonOrange, P.neonMagenta], { muster: 1, flackert: true });
  B.wandNeon('-x', 22, 4.32, 0, 8, 0.12, P.neonMagenta);
  B.wandNeon('+x', 28, 4.32, 0, 8, 0.12, P.neonMagenta);
  B.lampe('+x', 28, 3.0, -6, P.neonOrange); B.lampe('+x', 28, 3.0, -14, P.neonOrange);
  B.lampe('+z', 25, 3.0, 16, P.neonOrange); B.lampe('-z', 25, 3.0, -16, P.neonOrange);

  // Arkade an der Ostmauer: Dach auf Pfeilern, darunter versetzte Mauern
  B.fest(34, 3.4, -22, 42, 4, 22, P.dach, { art: 'dach', unten: true, oben: P.dach });
  for (const z of [-21.5, -13, -4.5, 4.5, 13, 21.5]) {
    B.fest(34, 0, z - 0.5, 35, 3.4, z + 0.5, P.metall, { wandlauf: false });
    B.neon(33.97, 2.6, z - 0.3, 34.0, 2.72, z + 0.3, P.neonCyan);
  }
  B.neon(34, 3.3, -22, 34.1, 3.4, 22, P.neonCyan);
  B.neon(35.2, 3.3, -21.6, 41.6, 3.36, -21.4, P.neonMagenta); B.neon(35.2, 3.3, 21.4, 41.6, 3.36, 21.6, P.neonMagenta);
  B.mauer(38, 0, -8.8, 42, 2.6, -8.2, { streifen: P.neonCyan });
  B.mauer(35, 0, -0.3, 39, 2.6, 0.3, { streifen: P.neonCyan });
  B.mauer(38, 0, 8.2, 42, 2.6, 8.8, { streifen: P.neonCyan });
  B.pflanze(38, 4.0, -21.2, 5, 0.5, 0.8); B.pflanze(40, 4.0, 21.2, 3, 0.5, 0.8); B.pflanze(34.5, 4.0, 2, 0.8, 0.5, 5);
  // Sprungfeld in der Gasse: traegt auf das Arkadendach
  B.sprungfeld(31.2, 0, -17.3, { x: 3.8, y: 19, z: 0 }, { halbX: 1.0, halbZ: 1.0 });

  // ================================================================================================
  // Nordost: Funkturm (Dach 8 m, keine Treppe), Sprungfeld am Fuss
  // ================================================================================================
  B.fest(30, 0, -38, 38, 8, -30, P.wandDunkel, { oben: P.dach });
  B.wandTafel('+z', 34, 4, -30, 5.5, 8, P.wand, { tiefe: 0.1 });
  B.wandTafel('-x', 30, 4, -34, 5.5, 8, P.wand, { tiefe: 0.1 });
  B.wandNeon('+z', 34, 7.6, -30, 8, 0.14, P.neonMagenta); B.wandNeon('-x', 30, 7.6, -34, 8, 0.14, P.neonMagenta);
  B.wandNeon('+x', 38, 7.6, -34, 8, 0.14, P.neonMagenta); B.wandNeon('-z', 34, 7.6, -38, 8, 0.14, P.neonMagenta);
  // Die Schilder sitzen auf den Blenden (0,1 m vor der Wand), nicht dahinter: sonst sieht man nur ihren Lichthof.
  B.schild('+z', 34, 4.3, -29.9, 2.0, 4.6, [P.neonMagenta, P.neonCyan], { muster: 1, flackert: true });
  B.schild('-x', 29.9, 4.6, -34, 3.4, 2.2, [P.neonOrange, P.neonGelb, P.neonMagenta], { muster: 0 });
  B.deko(33.7, 8, -34.3, 34.3, 15, -33.7, P.metall);                        // Antenne
  B.neon(33.6, 15, -34.4, 34.4, 15.5, -33.6, P.gegnerRot);
  B.deko(32.2, 11, -34.1, 35.8, 11.2, -33.9, P.metall, { unten: true });
  B.sprungfeld(26.8, 0, -34, { x: 3.3, y: 26, z: 0 }, { halbX: 1.0, halbZ: 1.0 });

  // ================================================================================================
  // Nordwest: Depot (Dach 4 m, Treppe an der Suedseite)
  // ================================================================================================
  B.fest(-40, 0, -38, -30, 4, -30, P.wand, { oben: P.dach });
  B.treppe({ x0: -38, x1: -32, z0: -30, z1: -28, yUnten: 0, yOben: 4, richtung: '-x', farbe: P.metall });
  B.fest(-40, 0, -30, -38, 4, -28, P.metall, { art: 'podest', oben: P.dach });
  B.mauer(-30.4, 4, -38, -30, 5.2, -30); B.mauer(-38, 4, -30.4, -30.4, 5.2, -30);
  B.wandTafel('+x', -30, 1.6, -34, 4.4, 3.0, P.wandDunkel, { tiefe: 0.1 });      // Rolltor
  for (let i = 0; i < 5; i++) B.wandTafel('+x', -30, 0.4 + i * 0.6, -34, 4.2, 0.08, P.metall, { tiefe: 0.14, flach: true });
  B.wandNeon('+x', -30, 3.3, -34, 4.4, 0.12, P.neonOrange);
  B.schild('+x', -30, 2.3, -31.2, 0.9, 1.8, [P.neonOrange, P.neonGelb], { muster: 1 });
  B.lampe('-z', -35, 2.9, -38, P.neonOrange);
  B.pflanze(-39, 4.0, -37, 1.6, 0.5, 1.6);

  // ================================================================================================
  // Westen: schneller offener Weg mit der langen Wandlauf-Wand
  // ================================================================================================
  const ww = B.fest(-25, 0, -16, -24, 6, 16, P.wandlaufWand, { art: 'wandlauf', wandlauf: true, oben: P.wandlaufStreifen });
  B.wandlaufWaende.push(ww);
  for (const seite of ['-x', '+x']) {
    const x = seite === '-x' ? -25 : -24;
    B.wandNeon(seite, x, 5.72, 0, 32, 0.2, P.wandlaufStreifen);
    B.wandNeon(seite, x, 0.5, 0, 32, 0.1, P.wandlaufStreifen);
    B.wandTafel(seite, x, 3.0, 0, 32, 2.6, '#273466', { tiefe: 0.04 });
    for (let z = -13.5; z <= 13.6; z += 3) B.wandWinkel(seite, x, 3.0, z, 1.5, seite === '-x' ? -1 : 1, P.wandlaufStreifen);
  }
  B.deko(-25.15, 0, -16.3, -23.85, 6.3, -16, P.wandlaufStreifen); B.deko(-25.15, 0, 16, -23.85, 6.3, 16.3, P.wandlaufStreifen);
  // Schubfelder: nach Norden an der Westseite der Wand entlang, nach Sueden zurueck
  B.sprungfeld(-27.2, 0, 20, { x: 0, y: 9, z: -15 });
  B.sprungfeld(-27.2, 0, -20, { x: 0, y: 9, z: 15 });
  // Bodenzeichen des schnellen Wegs
  B.bodenLinie(-29, -26, -29, 26, 0, 0.16, P.bodenLinie); B.bodenLinie(-37, -26, -37, 26, 0, 0.16, P.bodenLinie);
  for (let z = 14; z >= -14; z -= 7) B.bodenPfeile(-33, z, 0, -1, 2, 0, P.neonCyan, 0.8);
  // Sims an der Westmauer (Versteck, nur mit Haken, Flug oder Wandsprung zu erreichen)
  B.fest(-42, 7.4, -10, -40, 8, 10, P.dach, { art: 'sims', unten: true, oben: P.metall });
  B.neon(-40.05, 7.4, -10, -40, 7.52, 10, P.neonCyan);
  B.pflanze(-41.3, 8.0, -8.6, 1.0, 0.5, 2.2); B.pflanze(-41.3, 8.0, 8.4, 1.0, 0.5, 2.6);

  // ================================================================================================
  // Suedwest: Werkstatt (offene Halle, Tor nach Osten, Dach 3,5 m)
  // ================================================================================================
  const wf = P.metall;
  B.fest(-40, 0, 28, -39.5, 3, 38, wf);
  B.fest(-39.5, 0, 28, -31, 3, 28.5, wf);
  B.fest(-39.5, 0, 37.5, -31, 3, 38, wf);
  B.fest(-31.5, 0, 28.5, -31, 3, 30.5, wf); B.fest(-31.5, 0, 35.5, -31, 3, 37.5, wf);
  B.fest(-40, 3, 28, -31, 3.5, 38, P.dach, { art: 'dach', unten: true, oben: P.dach });
  B.wandNeon('+x', -31, 2.9, 33, 5.2, 0.14, P.neonOrange);
  B.neon(-39.4, 2.9, 32.9, -31.6, 2.98, 33.1, P.neonOrange);
  B.schild('+x', -31, 2.0, 29.5, 1.4, 1.2, [P.neonOrange, P.neonCyan], { muster: 3, anzahl: 3 });
  B.lampe('-z', -35.5, 2.3, 28, P.neonCyan);
  B.bodenLinie(-31, 30.5, -27, 30.5, 0, 0.14, P.bodenLinie); B.bodenLinie(-31, 35.5, -27, 35.5, 0, 0.14, P.bodenLinie);
  B.pflanze(-39, 3.5, 29, 1.4, 0.5, 1.4);
  // Sprungfeld vor der Nordwand: traegt aufs Hallendach
  B.sprungfeld(-35.5, 0, 25, { x: 0, y: 18, z: 4.5 }, { halbX: 1.0, halbZ: 1.0 });

  // ================================================================================================
  // Suedost: Garten mit Bluetenbaum und Hecken
  // ================================================================================================
  const hecke = (x0, z0, x1, z1) => {
    B.fest(x0, 0, z0, x1, 0.5, z1, P.wandHell, { art: 'deckung', wandlauf: false });
    B.fest(x0 + 0.08, 0.5, z0 + 0.08, x1 - 0.08, 1.3, z1 - 0.08, P.pflanze, { art: 'deckung', wandlauf: false, oben: '#63d45c' });
    B.pflanze((x0 + x1) / 2, 1.25, (z0 + z1) / 2, Math.max(0.5, x1 - x0 - 0.4), 0.25, Math.max(0.5, z1 - z0 - 0.4));
  };
  hecke(26, 26, 34, 26.8);
  hecke(26, 30, 26.8, 39);
  hecke(26.8, 38.2, 38, 39);
  B.fest(32.5, 0, 32.5, 35.5, 0.35, 35.5, P.wandHell, { art: 'stufe', wandlauf: false, oben: '#3e5a3a' });
  B.baum(34, 34, 0.35, 6.6);
  B.pflanze(34, 0.35, 34, 2.4, 0.25, 2.4);
  B.neon(32.5, 0.02, 32.42, 35.5, 0.1, 32.5, P.bluete); B.neon(32.5, 0.02, 35.5, 35.5, 0.1, 35.58, P.bluete);
  B.lampe('-z', 34, 3.0, 42, P.bluete); B.lampe('-x', 42, 3.0, 34, P.bluete);

  // ================================================================================================
  // Sueden: Startmauer
  // ================================================================================================
  B.fest(-7, 0, 26.4, 7, 3, 27, P.wandHell, { oben: P.metall, wandlauf: false });
  B.mauer(-7, 0, 27, -6.4, 1.3, 29.5); B.mauer(6.4, 0, 27, 7, 1.3, 29.5);
  B.schild('+z', 0, 1.7, 27, 5.0, 1.5, [P.neonCyan, P.neonOrange, P.neonCyan], { muster: 2 });
  B.wandNeon('-z', 0, 2.8, 26.4, 14, 0.12, P.neonOrange);
  B.bodenPfeile(-9.5, 31, -1, -0.6, 2, 0, P.neonCyan, 0.7); B.bodenPfeile(9.5, 31, 1, -0.6, 2, 0, P.neonOrange, 0.7);
  B.neon(-2, 0.012, 32, 2, 0.034, 32.14, P.neonCyan); B.neon(-2, 0.012, 35.86, 2, 0.034, 36, P.neonCyan);
  B.neon(-2, 0.012, 32.14, -1.86, 0.034, 35.86, P.neonCyan); B.neon(1.86, 0.012, 32.14, 2, 0.034, 35.86, P.neonCyan);

  // ================================================================================================
  // Platz: Deckungsmauern, Pfeiler, Leuchtmasten
  // ================================================================================================
  B.mauer(-17, 0, -13, -12, 2.4, -12.4); B.mauer(-17, 0, -12.4, -16.4, 1.3, -9);
  B.mauer(12, 0, 12.4, 17, 2.4, 13); B.mauer(16.4, 0, 9, 17, 1.3, 12.4);
  B.mauer(-18, 0, 12.4, -13, 1.3, 13);
  B.mauer(13, 0, -13, 18, 1.3, -12.4);
  B.mauer(-10, 0, -20, -5, 1.3, -19.4); B.mauer(5, 0, -20, 10, 2.4, -19.4);
  B.mauer(-14, 0, 19.4, -9, 2.4, 20); B.mauer(9, 0, 19.4, 14, 1.3, 20);
  B.pflanze(-14.5, 2.4, -12.7, 3.5, 0.4, 0.5); B.pflanze(14.5, 2.4, 12.7, 3.5, 0.4, 0.5); B.pflanze(7.5, 2.4, -19.7, 3, 0.4, 0.5);
  // Pfeiler im Norden (Deckung fuer beide Seiten)
  for (const x of [-14, 14]) {
    B.fest(x - 1, 0, -31, x + 1, 6, -29, P.metall, { wandlauf: false, oben: P.dach });
    B.neon(x - 1.04, 4.6, -31.04, x + 1.04, 4.8, -28.96, P.gegnerRot);
    B.neon(x - 1.04, 1.2, -31.04, x + 1.04, 1.3, -28.96, P.neonOrange);
  }
  // Leuchtmasten: hohe Ziele fuer den Greifhaken
  for (const m of [{ x: -19.25, z: 21.25, farbe: P.neonCyan }, { x: 19.25, z: -21.25, farbe: P.neonMagenta }]) {
    B.fest(m.x - 0.75, 0, m.z - 0.75, m.x + 0.75, 11, m.z + 0.75, P.wandDunkel, { wandlauf: false, oben: P.metall });
    B.fest(m.x - 2.2, 10.2, m.z - 2.2, m.x + 2.2, 10.8, m.z + 2.2, P.dach, { art: 'dach', unten: true, wandlauf: false });
    for (const y of [3, 6, 9]) B.neon(m.x - 0.8, y, m.z - 0.8, m.x + 0.8, y + 0.16, m.z + 0.8, m.farbe);
    B.neon(m.x - 2.25, 10.2, m.z - 2.25, m.x + 2.25, 10.32, m.z + 2.25, m.farbe);
  }
  // Gegnertor an der Nordmauer (nur Bild): hier kommen die Wellen her
  B.wandTafel('+z', 0, 3.4, -hz, 11, 6.8, P.wandDunkel, { tiefe: 0.35 });
  B.wandNeon('+z', 0, 6.7, -hz, 11, 0.22, P.gegnerRot, { tiefe: 0.42 });
  B.wandNeon('+z', -5.4, 3.4, -hz, 0.22, 6.8, P.gegnerRot, { tiefe: 0.42 });
  B.wandNeon('+z', 5.4, 3.4, -hz, 0.22, 6.8, P.gegnerRot, { tiefe: 0.42 });
  for (let i = -2; i <= 2; i++) B.wandNeon('+z', i * 2, 3.0, -hz, 0.12, 5.2, P.gegnerDunkelrot, { tiefe: 0.4, flackert: i % 2 === 0, hell: 1.6 });
  B.wandSchein('+z', 0, 3.4, -hz, 22, 12, P.gegnerRot, 0.3);
  // Bodenzeichen: Ring um den Platz des Endgegners, Linien des Platzes
  B.bodenLinie(-3.5, -36.5, 3.5, -36.5, 0, 0.14, P.gegnerRot, true); B.bodenLinie(-3.5, -29.5, 3.5, -29.5, 0, 0.14, P.gegnerRot, true);
  B.bodenLinie(-3.5, -36.5, -3.5, -29.5, 0, 0.14, P.gegnerRot, true); B.bodenLinie(3.5, -36.5, 3.5, -29.5, 0, 0.14, P.gegnerRot, true);
  B.bodenLinie(-22, -22, 20, -22, 0, 0.14, P.bodenLinie); B.bodenLinie(-22, 22, 20, 22, 0, 0.14, P.bodenLinie);
  B.bodenLinie(-22, -22, -22, 22, 0, 0.14, P.bodenLinie); B.bodenLinie(20, -22, 20, 22, 0, 0.14, P.bodenLinie);
  // Zeichen des sicheren Wegs in der Gasse
  for (let z = 18; z >= -18; z -= 9) B.bodenPfeile(32, z, 0, -1, 1, 0, P.neonMagenta, 0.6);

  // ================================================================================================
  // Kisten (zerstoerbar). Sie stehen neben den Laufwegen der Gegner, nie darauf.
  // ================================================================================================
  const kisten = [
    [-11.2, -11.6], [11.2, 11.6],                       // Verlaengerung der Platzmauern
    [-8.2, 19.7], [-8.2, 19.7, 1.4], [14.8, 19.7],      // Suedplatz, eine gestapelt
    [-4.2, -19.7], [4.2, -19.7],                        // Nordplatz
    [18, 3.5], [18, -3.5],                              // vor dem Tor der Ladenzeile
    [33.2, 4.5], [33.2, -4.5],                          // Gasse, an den Pfeilern
    [41.2, -6.9], [35.8, 1.1], [41.2, 9.6],             // Arkade
    [-41.2, 14], [-41.2, -14], [-41.2, -15.5],          // Boulevard, an der Westmauer
    [-38.7, 29.3], [-37.2, 29.3], [-38.7, 29.3, 1.4],   // Werkstatt
    [-6, -30.5], [6, -30.5],                            // Norden
    [31, 27.9],                                         // Garten
    [23.3, -14.8, 5], [5.5, -4.5, 5],                   // Daecher
  ];
  for (const k of kisten) B.kiste(k[0], k[1], k[2] || 0);

  // ================================================================================================
  // Startpunkte, Verstecke, Fundplaetze
  // ================================================================================================
  const spielerStart = { pos: { x: 0, y: 0, z: 34 }, gier: 0 };
  const g = (x, z, y = 0) => ({ pos: { x, y, z }, gier: PI });          // Blick nach Sueden, zur Mitte
  const gegnerStarts = [
    g(-22, -36), g(-10, -38), g(10, -38), g(22, -36), g(-18, -27), g(18, -27),
    g(-36, -22), g(-36, -6), g(38.5, -26), g(31, -23), g(-35, -34, 4),
  ];
  const bossStart = { pos: { x: 0, y: 0, z: -33 }, gier: PI };
  const t = (x, z, y = 0) => ({ pos: { x, y, z } });
  const truhenPlaetze = [
    t(-36, -40),          // Gasse hinter dem Depot
    t(34, -34, 8),        // Dach des Funkturms
    t(-41, 0, 8),         // Sims an der Westmauer
    t(-24.5, 0, 6),       // oben auf der Wandlauf-Wand
    t(4.6, -3.6),         // Ecke im Durchgang der Zentrale
    t(38.5, -20, 4),      // Arkadendach, Nordende
    t(-38.6, 36.5),       // hinterste Ecke der Werkstatt
    t(38.6, 40.5),        // Garten, hinter der Hecke
    t(25.5, 14, 5),       // Dach der Ladenzeile, Suedende
    t(40.5, -40.5),       // Winkel hinter dem Funkturm
    t(-5.6, -4.4, 5),     // Dach der Zentrale, hinter der Bruestung
    t(-41, 33),           // Spalt zwischen Werkstatt und Westmauer
  ];
  const f = (x, z, typ, y = 0) => ({ pos: { x, y, z }, typ });
  const fundPlaetze = [
    f(38.5, -4, 'heilung'), f(38.5, 13, 'heilung'), f(0, 0, 'heilung'), f(-35, 32, 'heilung'), f(-20, -34, 'heilung'),
    f(-33, 5, 'munition'), f(0, -24, 'munition'), f(0, 21, 'munition'), f(31, -10, 'munition'), f(20, 30, 'munition'),
    f(0, 3, 'beliebig', 5), f(25, 10, 'beliebig', 5), f(-36, -33, 'beliebig', 4), f(36.5, 30, 'beliebig'),
    f(-12, 0, 'beliebig'), f(14.5, 0, 'beliebig', 5),
  ];

  // ================================================================================================
  // Wegnetz. weg: schnell = Westen, sicher = Osten, mitte = Platz, Norden, Sueden, dach = Daecher.
  // ================================================================================================
  const K = [];
  const k = (name, x, z, weg, deckung = false, y = 0) => K.push({ name, x, y, z, weg, deckung });
  // Westen: schneller Weg
  k('w_halle', -37.6, 33.5, 'schnell', true); k('w_tor', -29.5, 33, 'schnell'); k('w_sued', -28, 26, 'schnell');
  k('w5', -33, 21, 'schnell'); k('w4', -33, 10.5, 'schnell'); k('w3', -33, 0, 'schnell'); k('w2', -33, -10.5, 'schnell'); k('w1', -33, -21, 'schnell');
  k('w_nord', -28, -26.5, 'schnell'); k('d_fuss', -31.4, -29, 'schnell'); k('w_spalt', -41, -27, 'schnell');
  k('hinter1', -41, -40, 'schnell', true); k('hinter2', -34, -40, 'schnell', true); k('hinter3', -27, -40, 'schnell');
  k('pass_n', -24.5, -20.5, 'schnell'); k('pass_s', -24.5, 20.5, 'schnell');
  // Norden
  k('n1', -22, -34, 'mitte'); k('n2', -11, -37, 'mitte'); k('n3', 0, -33, 'mitte'); k('n4', 11, -37, 'mitte'); k('n5', 22, -34, 'mitte');
  k('n6', 26, -26, 'mitte'); k('pn1', -14, -32.4, 'mitte', true); k('pn2', 14, -32.4, 'mitte', true);
  k('np1', -19, -24, 'mitte'); k('np2', -7.5, -21.4, 'mitte', true); k('np3', 7.5, -21.4, 'mitte', true); k('np4', 19, -24.5, 'mitte');
  // Platz
  k('cw1n', -14.5, -14.4, 'mitte', true); k('cw1s', -14.5, -10.9, 'mitte', true);
  k('cw6n', 15.5, -14.4, 'mitte', true); k('cw6s', 15.5, -10.9, 'mitte', true);
  k('p_nn', 0, -24.5, 'mitte'); k('p_n', 0, -15, 'mitte'); k('p_nwn', -8, -13.5, 'mitte'); k('p_nen', 8, -13.5, 'mitte');
  k('p_nw', -11, -4, 'mitte'); k('p_ne', 11, -6, 'mitte');
  k('ww_n', -21, -12, 'mitte'); k('p_w', -19, 0, 'mitte'); k('ww_s', -21, 12, 'mitte');
  k('t_w', -9.6, 0, 'mitte'); k('t_m', 0, 0, 'mitte'); k('t_ecke', 3.2, 3.4, 'mitte', true); k('t_e', 9.6, 0, 'mitte'); k('p_e', 15, 0, 'mitte');
  k('cw5', -15.5, 11, 'mitte', true); k('p_sw', -10, 9.5, 'mitte'); k('p_s', 0, 13, 'mitte'); k('z_fuss', 7.1, 7, 'mitte');
  k('cw3', 14.5, 10.9, 'mitte', true); k('sw_a', -11.5, 18, 'mitte', true); k('sw_b', 11.5, 18, 'mitte', true); k('p_se', 18.5, 16, 'mitte');
  // Sueden
  k('s_m', 0, 24.9, 'mitte', true); k('s_mw', -9.5, 25, 'mitte'); k('s_me', 9.5, 25, 'mitte'); k('s_start', 0, 33, 'mitte'); k('s_w', -10, 30, 'mitte'); k('s_e', 10, 30, 'mitte');
  k('s_ww', -20, 30, 'mitte'); k('s_ee', 19, 30, 'mitte'); k('s_ow', -18, 23.5, 'mitte'); k('s_oe', 19, 22, 'mitte');
  // Osten: sicherer Weg
  k('tor_w', 20.5, 0, 'sicher'); k('tor_m', 25, 2.6, 'sicher', true);
  k('a1', 31, 20, 'sicher'); k('l_fuss', 29, 16.1, 'sicher'); k('a2', 32, 10, 'sicher'); k('a3', 31, 0, 'sicher');
  k('a4', 32, -10, 'sicher'); k('a5', 31, -21.5, 'sicher');
  k('e1', 38.5, 17, 'sicher'); k('e2', 36.5, 8.5, 'sicher'); k('e3', 40.2, 6.7, 'sicher', true); k('e4', 40.5, 0, 'sicher');
  k('e5', 37, -1.9, 'sicher', true); k('e6', 36.5, -8.5, 'sicher'); k('e7', 40.2, -10.3, 'sicher', true); k('e8', 38.5, -17, 'sicher');
  k('e9', 38.5, -25.5, 'sicher'); k('ne1', 40, -34, 'sicher', true); k('ne2', 40, -40, 'sicher', true); k('ne3', 34, -40, 'sicher', true);
  k('ne4', 27.5, -40, 'sicher');
  k('g_tor', 26.4, 28.4, 'sicher', true); k('g1', 31, 30.6, 'sicher', true); k('g2', 38.5, 33, 'sicher'); k('g3', 38.5, 25, 'sicher');
  // Daecher
  k('d_podest', -37.9, -29, 'dach', false, 4); k('d_ecke', -39, -29, 'dach', false, 4); k('d_west', -39, -32.5, 'dach', false, 4);
  k('d_dach', -35, -34, 'dach', false, 4); k('d_rand', -32, -32, 'dach', true, 4);
  k('z_podest', -0.9, 7, 'dach', false, 5); k('z_ecke', -2, 7, 'dach', false, 5); k('z_s', -2, 3.5, 'dach', false, 5); k('z_n', -3.5, -3.8, 'dach', true, 5); k('z_e', 4.5, 0, 'dach', false, 5);
  k('b_m', 14.5, 0, 'dach', false, 5);
  k('l_m', 25, 0, 'dach', false, 5); k('l_s', 25, 7, 'dach', false, 5); k('l_podest', 29, 8.1, 'dach', false, 5); k('l_ecke', 29, 7, 'dach', false, 5);
  k('l_ss', 25, 13.6, 'dach', true, 5); k('l_n', 25, -8, 'dach', false, 5); k('l_nn', 25.6, -13.6, 'dach', true, 5);
  const wegnetz = baueWegnetz(ctx, K, [['d_fuss', 'd_podest'], ['z_fuss', 'z_podest'], ['l_fuss', 'l_podest']], konfig.welt.wegnetz);

  schmueckeArena(ctx, B, { halbX: hx, halbZ: hz });
  baueHimmel(B, { halbX: hx + 1, halbZ: hz + 1, saat: 20261, haeuser: 84 });

  return {
    name: 'arena',
    grenzen: { min: { x: -hx, y: 0, z: -hz }, max: { x: hx, y: decke, z: hz } },
    todeshoehe: konfig.welt.todeshoehe,
    spielerStart,
    gegnerStarts,
    bossStart,
    truhenPlaetze,
    fundPlaetze,
    sprungfelder: B.sprungfelder,
    wegnetz: { knoten: wegnetz.knoten },
    kisten: B.kisten,
    parcours: null,
    // Eigene Zusatzangaben (nicht im Vertrag verlangt, nur lesen):
    wandlaufWaende: B.wandlaufWaende,
    knotenNamen: wegnetz.namen,
  };
}
