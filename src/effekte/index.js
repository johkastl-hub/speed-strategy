// Modul effekte: Muendungsfeuer, Leuchtspuren, Treffer-Teilchen, Spuren an Flaechen, Tempo-Linien, Staub, Schub,
// Flimmern der Truhen, Zerbrechen der Kisten, Bildwackeln. Hoert nur zu und schreibt nichts in den Spielzustand.
//
// Aufbau:
//   becken.js       feste Ringpuffer fuer Teilchen, Spuren, Leuchtspuren, Ringe (reine Daten, auch kopflos)
//   wackeln.js      Bildwackeln als Zahlenmodell
//   darstellung.js  three-Netze, die aus den Becken gefuellt werden (nur Browser)
//   ebene.js        Tempo-Linien, Trefferrahmen, Zeitlupen-Schleier in ctx.dom.effektEbene (nur Browser)
//   index.js        Ereignisse und Zustand in Effekte uebersetzen
//
// Kopflos laufen die Becken mit (sie kosten fast nichts und lassen sich so pruefen), gezeichnet wird nichts.
// Zufall: ein eigener Generator, nie ctx.zufall. So bleibt die Simulation mit und ohne Effekte dieselbe.

import { E, MASKE, klemme01, anteil, erzeugeZufall } from '../kern/index.js';
import { T, hexZuLinear, erzeugeTeilchenbecken, erzeugeSpurenbecken, erzeugeLeuchtspurbecken, erzeugeRingbecken } from './becken.js';
import { erzeugeWackeln } from './wackeln.js';
import { erzeugeDarstellung } from './darstellung.js';
import { erzeugeEbene } from './ebene.js';

/** Eigene Abstimmwerte (ergaenzen KONFIG.effekte). */
export const ABSTIMMUNG = {
  effekte: {
    anteilHart: 0.6,               // Anteil von maxTeilchen fuer kantige Teilchen, der Rest leuchtet weich
    maxRinge: 24,
    spurAusblenden: 2.5,           // s, so lange schrumpft eine Spur am Ende
    spurReichweite: 4.5,           // m, so weit hinter dem Ziel entsteht noch ein Klecks an der Flaeche
    trefferTeilchen: 10,           // je Treffer auf einen Gegner
    abschussTeilchen: 26,          // je Abschuss
    kistenTruemmer: 22,
    leuchtspurBreite: 0.035,       // m
    leuchtspurBreiteGegner: 0.04,  // m, die Spur wird ausserdem 2,2 m vor dem Auge gekappt (darstellung.js)
    leuchtspurDauerGegner: 0.13,   // s, etwas laenger, damit man sieht, woher geschossen wird
    muendungDauer: 0.055,          // s
    tempoLinien: 34,               // Zahl der Linien am Bildrand
    rahmenAbklingen: 1.5,          // 1/s, Trefferrahmen
    truheFlirrenRate: 13,          // Flirr-Teilchen je Sekunde direkt an der Truhe
    truheFunkenRate: 1.6,          // einzelne Funken je Sekunde direkt an der Truhe
    truheHelligkeit: 0.5,          // 0 bis 1, Helligkeit des Flimmerns aus naechster Naehe
  },
};

/**
 * Welches Trefferbild ein Ziel bekommt. Das ist die einzige Stelle, an der die Altersdarstellung entscheidet.
 * @param {{ art: string }} ziel
 * @param {'alle'|'ab18'} alter
 * @returns {'rahmen'|'klecks'|'blut'|'span'|'holo'|'splitter'|'funken'}
 */
export function trefferArt(ziel, alter) {
  const art = ziel ? ziel.art : null;
  if (art === 'spieler') return 'rahmen';
  if (art === 'gegner') return alter === 'ab18' ? 'blut' : 'klecks';
  if (art === 'dummy') return alter === 'ab18' ? 'span' : 'klecks';   // Dummys bluten nie
  if (art === 'lockvogel') return 'holo';
  if (art === 'kiste') return 'splitter';
  return 'funken';
}

const TAU = Math.PI * 2;

export function erzeuge(ctx) {
  const z = ctx.zustand, s = z.spieler, P = ctx.konfig.palette, kollision = ctx.kollision;
  const cfg0 = ctx.konfig.effekte;
  const zf = erzeugeZufall(0x5eed1e);

  // ---- Becken (feste Groesse, in erzeuge angelegt) ----
  const maxHart = Math.max(8, Math.round(cfg0.maxTeilchen * klemme01(cfg0.anteilHart === undefined ? 0.6 : cfg0.anteilHart)));
  const maxWeich = Math.max(8, cfg0.maxTeilchen - maxHart);
  const hart = erzeugeTeilchenbecken(maxHart);
  const weich = erzeugeTeilchenbecken(maxWeich);
  const spuren = erzeugeSpurenbecken(cfg0.maxSpuren);
  const leuchtspuren = erzeugeLeuchtspurbecken(cfg0.maxLeuchtspuren);
  const ringe = erzeugeRingbecken(cfg0.maxRinge || 24);
  const becken = { hart, weich, spuren, leuchtspuren, ringe };
  const wackeln = erzeugeWackeln(() => ctx.konfig.effekte.wackelnMax);

  const zaehler = { schuesse: 0, treffer: 0, kisten: 0, abschuesse: 0, einschlaege: 0, kleckse: 0 };

  /** Was am Bildschirm und an der Kamera haengt. Die Darstellung liest es nur. */
  const lage = {
    rahmen: 0,                 // Trefferrahmen 0 bis 1
    rahmenSockel: 0,           // Dauerrahmen bei wenig Leben
    alter: z.einstellungen.alter,
    spritzer: 0,               // zaehlt Treffer auf den Spieler (die Ebene setzt je Treffer einen Klecks an den Rand)
    blitz: 0,                  // Aufleuchten 0 bis 1
    blitzFarbe: P.neonGelb,
    zeitlupe: 0,               // Schleier 0 bis 1
    zeitlupeAn: false,
    linien: 0,                 // Tempo-Linien 0 bis 1 (geglaettet)
    linienStoss: 0,            // kurzer Zuschlag (Dash, Sprungfeld)
    linienStaerke: 0,          // linien plus Stoss, begrenzt auf 1
    muendung: { rest: 0, dauer: 0.05, x: 0.16, y: -0.13, z: -0.6, groesse: 1, dreh: 0, hell: 1 },
    haken: { aktiv: false, punkt: { x: 0, y: 0, z: 0 } },
  };

  // ---- Farben (linear) ----
  const lin = (hex, mal = 1) => { const a = hexZuLinear(hex, new Float32Array(3)); a[0] *= mal; a[1] *= mal; a[2] *= mal; return a; };
  const F = {
    kleckse: P.kleckse.map((h) => lin(h)),
    blut: lin(P.blut), blutDunkel: lin(P.blutDunkel), blutNebel: lin(P.blut, 0.45),
    funke: lin(P.muendung), funkeGegner: lin(P.leuchtspurGegner),
    spurSpieler: lin(P.leuchtspurSpieler), spurGegner: lin(P.leuchtspurGegner), spurHeiss: lin(P.neonOrange),
    einschlag: lin('#2a2346'), russ: lin('#171327'),   // dunkles Violett statt Schwarz: auf den violetten Waenden ein Brandfleck, kein Loch
    staub: lin(P.wandHell, 0.32), staubHell: lin(P.wandHell, 0.5),
    kiste: lin(P.kiste), kisteDeckel: lin(P.kisteDeckel), kisteRand: lin(P.kisteRand),
    holo: lin(P.hologramm), holoWeich: lin(P.hologramm, 0.6),
    cyan: lin(P.neonCyan), cyanWeich: lin(P.neonCyan, 0.55), magenta: lin(P.neonMagenta), orange: lin(P.neonOrange),
    orangeWeich: lin(P.neonOrange, 0.7), gelb: lin(P.neonGelb), gelbWeich: lin(P.neonGelb, 0.6), gruen: lin(P.neonGruen),
    weiss: lin(P.spielerWeiss), grau: lin(P.gegnerGrau), rot: lin(P.gegnerRot), rotWeich: lin(P.gegnerRot, 0.6),
    schwachstelle: lin(P.schwachstelle), flirren: lin('#bfeaff'), streifen: lin(P.wandlaufStreifen),
  };
  const farbeFlirr = new Float32Array(3);
  const farbeSpur = new Float32Array(3);

  // ---- Vorlagen fuer Teilchenschwaerme (einmal angelegt) ----
  const vorlage = (o) => Object.assign({
    tempoMin: 1, tempoMax: 3, streu: 1, hoch: 0, grMin: 0.05, grMax: 0.1, lebenMin: 0.3, lebenMax: 0.6,
    schwerkraft: 0, widerstand: 0, flags: 0, ende: 0, drehen: 8,
  }, o);
  const V = {
    klecks: vorlage({ tempoMin: 2, tempoMax: 7, streu: 3.6, hoch: 1.6, grMin: 0.05, grMax: 0.115, lebenMin: 0.45, lebenMax: 0.9, schwerkraft: 16, widerstand: 0.6, ende: 0.3, flags: T.KLEBT }),
    klecksZurueck: vorlage({ tempoMin: 1.5, tempoMax: 4, streu: 2.2, hoch: 1.2, grMin: 0.04, grMax: 0.08, lebenMin: 0.3, lebenMax: 0.6, schwerkraft: 16, ende: 0.2 }),
    tropfen: vorlage({ tempoMin: 1, tempoMax: 4, streu: 2.4, hoch: 2.2, grMin: 0.06, grMax: 0.1, lebenMin: 1.6, lebenMax: 2.2, schwerkraft: 18, ende: 1, flags: T.SPUR }),
    blut: vorlage({ tempoMin: 2.5, tempoMax: 9, streu: 3.2, hoch: 1.2, grMin: 0.04, grMax: 0.1, lebenMin: 0.5, lebenMax: 1.0, schwerkraft: 22, widerstand: 0.4, ende: 0.35, flags: T.KLEBT }),
    ausbruch: vorlage({ tempoMin: 0, tempoMax: 0, streu: 7.5, hoch: 3.2, grMin: 0.07, grMax: 0.16, lebenMin: 0.6, lebenMax: 1.2, schwerkraft: 17, widerstand: 0.8, ende: 0.3, flags: T.PRALL }),
    span: vorlage({ tempoMin: 1, tempoMax: 4, streu: 3, hoch: 2, grMin: 0.04, grMax: 0.09, lebenMin: 0.5, lebenMax: 1.0, schwerkraft: 18, ende: 0.6, flags: T.PRALL, drehen: 16 }),
    truemmer: vorlage({ tempoMin: 0, tempoMax: 0, streu: 5.5, hoch: 3.6, grMin: 0.12, grMax: 0.32, lebenMin: 1.0, lebenMax: 1.8, schwerkraft: 20, ende: 0.5, flags: T.PRALL, drehen: 12 }),
    funken: vorlage({ tempoMin: 3, tempoMax: 8, streu: 3.2, hoch: 0.6, grMin: 0.022, grMax: 0.04, lebenMin: 0.14, lebenMax: 0.36, schwerkraft: 13, widerstand: 1.2, ende: 0.4, flags: T.STRECKEN }),
    funkenLang: vorlage({ tempoMin: 4, tempoMax: 11, streu: 2.4, hoch: 1.5, grMin: 0.025, grMax: 0.045, lebenMin: 0.25, lebenMax: 0.55, schwerkraft: 12, widerstand: 0.8, ende: 0.3, flags: T.STRECKEN }),
    aufblitzen: vorlage({ tempoMin: 0, tempoMax: 0, streu: 0, grMin: 0.3, grMax: 0.42, lebenMin: 0.06, lebenMax: 0.09, ende: 1.6 }),
    nebel: vorlage({ tempoMin: 0.5, tempoMax: 2, streu: 1.2, hoch: 0.3, grMin: 0.3, grMax: 0.55, lebenMin: 0.2, lebenMax: 0.34, widerstand: 3, ende: 1.8 }),
    staub: vorlage({ tempoMin: 0, tempoMax: 0, streu: 1.3, hoch: 0.7, grMin: 0.25, grMax: 0.5, lebenMin: 0.35, lebenMax: 0.65, widerstand: 2.6, ende: 2.3 }),
    staubRing: vorlage({ tempoMin: 2.5, tempoMax: 5, streu: 0.5, hoch: 0.5, grMin: 0.3, grMax: 0.55, lebenMin: 0.35, lebenMax: 0.6, widerstand: 4, ende: 2.2 }),
    glitzer: vorlage({ tempoMin: 0, tempoMax: 0, streu: 1.6, hoch: 2.4, grMin: 0.08, grMax: 0.18, lebenMin: 0.5, lebenMax: 1.0, schwerkraft: 2.5, widerstand: 1.2, ende: 0.2 }),
    saeule: vorlage({ tempoMin: 2, tempoMax: 6, streu: 0.5, grMin: 0.12, grMax: 0.26, lebenMin: 0.3, lebenMax: 0.6, widerstand: 1.5, ende: 0.3 }),
    schweif: vorlage({ tempoMin: 2, tempoMax: 7, streu: 0.8, grMin: 0.1, grMax: 0.22, lebenMin: 0.16, lebenMax: 0.32, widerstand: 2, ende: 0.4 }),
    holoWuerfel: vorlage({ tempoMin: 0, tempoMax: 0, streu: 1.8, hoch: 0.8, grMin: 0.04, grMax: 0.09, lebenMin: 0.5, lebenMax: 1.1, schwerkraft: -2.2, widerstand: 1.6, ende: 0.1, drehen: 14 }),
    schub: vorlage({ tempoMin: 7, tempoMax: 10, streu: 1.1, grMin: 0.16, grMax: 0.3, lebenMin: 0.16, lebenMax: 0.3, widerstand: 1.5, ende: 0.35 }),
    schubSanft: vorlage({ tempoMin: 1, tempoMax: 2.2, streu: 0.6, grMin: 0.16, grMax: 0.28, lebenMin: 0.22, lebenMax: 0.42, widerstand: 2, ende: 0.3 }),
    flirren: vorlage({ tempoMin: 0.25, tempoMax: 0.6, streu: 0.06, grMin: 0.07, grMax: 0.16, lebenMin: 0.5, lebenMax: 0.95, ende: 1.5, flags: T.WABERN }),
    truhenFunke: vorlage({ tempoMin: 0.3, tempoMax: 1.1, streu: 0.5, grMin: 0.02, grMax: 0.034, lebenMin: 0.3, lebenMax: 0.55, schwerkraft: 1.5, ende: 0.2, flags: T.STRECKEN }),
  };

  // ---- Arbeitsgroessen (nie neu angelegt) ----
  let ux = 0, uy = 1, uz = 0;                       // Zufallsrichtung
  let rx = 0, ry = 0, rz = 0;                       // normierte Richtung
  const strahlUrsprung = { x: 0, y: 0, z: 0 };
  const strahlRichtung = { x: 0, y: -1, z: 0 };
  const strahlOpt = { maske: MASKE.SICHT, aus: kollision.neuerTreffer() };
  const lokalStandard = { x: 0.16, y: -0.13, z: -0.6 };
  const weltPunkt = { x: 0, y: 0, z: 0 };
  const flirrRest = new Float32Array(16);
  const funkenRest = new Float32Array(16);
  let rutschRest = 0, wandRest = 0, schubRest = 0, schubRest2 = 0;

  function zufallsRichtung() {
    const h = zf() * 2 - 1, w = zf() * TAU, k = Math.sqrt(1 - h * h);
    ux = Math.cos(w) * k; uy = h; uz = Math.sin(w) * k;
  }
  function normiere(x, y, zz) {
    const l = Math.sqrt(x * x + y * y + zz * zz);
    if (l > 1e-6) { rx = x / l; ry = y / l; rz = zz / l; return l; }
    rx = 0; ry = 0; rz = 0; return 0;
  }
  const zwischen = (a, b) => a + (b - a) * zf();
  const haerte = () => (z.einstellungen.alter === 'ab18' ? ctx.konfig.effekte.haerteAb18 : 1);

  /** Hoehe des Bodens unter einem Punkt oder -Infinity. */
  function bodenY(x, y, zz) {
    strahlUrsprung.x = x; strahlUrsprung.y = y + 0.05; strahlUrsprung.z = zz;
    strahlRichtung.x = 0; strahlRichtung.y = -1; strahlRichtung.z = 0;
    const tr = kollision.strahl(strahlUrsprung, strahlRichtung, 14, strahlOpt);
    return tr ? tr.punkt.y : -Infinity;
  }

  /** Schwarm aus n Teilchen nach einer Vorlage. Richtung (dx, dy, dz) mal Tempo plus Streuung. */
  function streue(b, n, x, y, zz, dx, dy, dz, v, f, boden, radius) {
    const rad = radius || 0;
    for (let i = 0; i < n; i++) {
      zufallsRichtung();
      const tempo = zwischen(v.tempoMin, v.tempoMax);
      const st = v.streu * (0.3 + 0.7 * zf());
      const j = b.gib(x + ux * rad, y + uy * rad, zz + uz * rad,
        dx * tempo + ux * st, dy * tempo + uy * st + v.hoch * (0.5 + zf()), dz * tempo + uz * st,
        zwischen(v.lebenMin, v.lebenMax), zwischen(v.grMin, v.grMax), f[0], f[1], f[2]);
      b.schwerkraft[j] = v.schwerkraft; b.widerstand[j] = v.widerstand; b.flags[j] = v.flags;
      b.boden[j] = boden === undefined ? -Infinity : boden; b.endGroesse[j] = v.ende;
      b.dreh[j] = zf() * TAU; b.drehTempo[j] = (zf() - 0.5) * 2 * v.drehen;
    }
  }

  /** Spur an einer Flaeche. */
  function spur(x, y, zz, nx, ny, nz, groesse, f, lebenMal) {
    spuren.gib(x, y, zz, nx, ny, nz, groesse, zf() * TAU, ctx.konfig.effekte.spurLebensdauer * (lebenMal || 1), f[0], f[1], f[2], zf() < 0.5 ? 0 : 1);
  }

  function ring(x, y, zz, nx, ny, nz, dauer, r0, r1, f) {
    ringe.gib(x, y, zz, nx, ny, nz, dauer, r0, r1, f[0], f[1], f[2]);
  }

  // Tropfen, die auf dem Boden aufkommen, hinterlassen einen kleinen Klecks in ihrer Farbe.
  hart.beiLandung = (b, i) => {
    farbeSpur[0] = b.r[i]; farbeSpur[1] = b.g[i]; farbeSpur[2] = b.b[i];
    spur(b.px[i], b.py[i], b.pz[i], 0, 1, 0, b.groesse[i] * zwischen(2.6, 4.2), farbeSpur, 0.6);
    zaehler.kleckse++;
  };

  /** Einschlag einer Kugel in die Welt: Funken, kurzes Aufblitzen, Spur an der Flaeche. */
  function einschlag(p, n, klein, f) {
    zaehler.einschlaege++;
    const nx = n.x, ny = n.y, nz = n.z;
    const x = p.x + nx * 0.03, y = p.y + ny * 0.03, zz = p.z + nz * 0.03;
    streue(hart, klein ? 2 : 5, x, y, zz, nx, ny, nz, V.funken, f, undefined, 0);
    streue(weich, 1, x, y, zz, nx, ny, nz, V.aufblitzen, f, undefined, 0);
    if (!klein) streue(weich, 1, x, y, zz, nx, ny, nz, V.staub, F.staub, undefined, 0);
    spur(p.x, p.y, p.z, nx, ny, nz, klein ? zwischen(0.06, 0.1) : zwischen(0.09, 0.16), F.einschlag, 1);
  }

  /** Klecks oder Blutfleck an der Flaeche hinter dem Ziel. */
  function spurHinterZiel(px, py, pz, dx, dy, dz, f, groesseMal) {
    const weit = ctx.konfig.effekte.spurReichweite;
    strahlUrsprung.x = px; strahlUrsprung.y = py; strahlUrsprung.z = pz;
    strahlRichtung.x = dx; strahlRichtung.y = dy - 0.12; strahlRichtung.z = dz;
    const tr = kollision.strahl(strahlUrsprung, strahlRichtung, weit, strahlOpt);
    if (!tr) return false;
    const nah = 1 - 0.5 * tr.distanz / weit;
    spur(tr.punkt.x, tr.punkt.y, tr.punkt.z, tr.normale.x, tr.normale.y, tr.normale.z, zwischen(0.38, 0.72) * nah * groesseMal, f, 1);
    zaehler.kleckse++;
    return true;
  }

  // ---- Treffer ----
  function trefferAufSpieler(d) {
    const staerke = klemme01(d.menge / 40);
    const h = haerte();
    wackeln.stosse((0.24 + 0.4 * staerke) * h);
    // Stoss von der Seite, aus der der Schuss kommt.
    let seite = 0;
    if (d.richtung) seite = d.richtung.x * Math.cos(s.gier) - d.richtung.z * Math.sin(s.gier);
    wackeln.kick(0.35 * staerke * h, -seite * 0.5 * h, 0);
    lage.rahmen = Math.min(1, lage.rahmen + (0.35 + 0.5 * staerke) * (h > 1 ? 1.25 : 1));
    lage.spritzer++;
  }

  function beiSchaden(d) {
    const ziel = d.ziel;
    if (!ziel) return;
    zaehler.treffer++;
    const alter = z.einstellungen.alter;
    const art = trefferArt(ziel, alter);
    if (art === 'rahmen') { trefferAufSpieler(d); return; }

    const hoehe = ziel.hoehe || 1.8;
    const px = d.punkt ? d.punkt.x : ziel.pos.x, py = d.punkt ? d.punkt.y : ziel.pos.y + hoehe * 0.6, pz = d.punkt ? d.punkt.z : ziel.pos.z;
    if (d.richtung && normiere(d.richtung.x, d.richtung.y, d.richtung.z) > 0) { /* rx, ry, rz gesetzt */ }
    else if (d.quelle && d.quelle.pos && normiere(ziel.pos.x - d.quelle.pos.x, 0, ziel.pos.z - d.quelle.pos.z) > 0) { /* von der Quelle weg */ }
    else { rx = 0; ry = 0; rz = 0; }
    const dx = rx, dy = ry, dz = rz;
    const kopf = d.zone === 'kopf', schwach = d.zone === 'schwachstelle';
    const mengeMal = 0.6 + 0.4 * klemme01(d.menge / 30);
    const grund = ctx.konfig.effekte.trefferTeilchen * mengeMal * (kopf ? 1.4 : 1);

    if (art === 'klecks') {
      const f1 = F.kleckse[Math.floor(zf() * F.kleckse.length)], f2 = F.kleckse[Math.floor(zf() * F.kleckse.length)];
      const n = Math.round(grund);
      const boden = bodenY(px, py, pz);
      streue(hart, n - 3, px, py, pz, dx, dy, dz, V.klecks, f1, boden, 0.05);
      streue(hart, 2, px, py, pz, dx, dy, dz, V.klecks, f2, boden, 0.05);
      streue(hart, 2, px, py, pz, -dx, -dy, -dz, V.klecksZurueck, f1, boden, 0.05);
      if (zf() < 0.6) streue(hart, 1, px, py, pz, dx, dy, dz, V.tropfen, f1, boden, 0.05);
      streue(weich, 1, px, py, pz, 0, 0, 0, V.aufblitzen, f1, undefined, 0);
      if (dx || dz) spurHinterZiel(px, py, pz, dx, dy, dz, f1, kopf ? 1.2 : 1);
    } else if (art === 'blut') {
      const h = ctx.konfig.effekte.haerteAb18;
      const n = Math.round(grund * h);
      const boden = bodenY(px, py, pz);
      streue(hart, Math.ceil(n * 0.6), px, py, pz, dx, dy, dz, V.blut, F.blut, boden, 0.05);
      streue(hart, Math.floor(n * 0.4), px, py, pz, dx, dy, dz, V.blut, F.blutDunkel, boden, 0.05);
      streue(hart, 3, px, py, pz, -dx, -dy, -dz, V.klecksZurueck, F.blut, boden, 0.05);
      streue(hart, 2, px, py, pz, dx, dy, dz, V.tropfen, F.blutDunkel, boden, 0.05);
      streue(weich, 2, px, py, pz, dx, dy, dz, V.nebel, F.blutNebel, undefined, 0.05);
      if (dx || dz) spurHinterZiel(px, py, pz, dx, dy, dz, zf() < 0.5 ? F.blut : F.blutDunkel, kopf ? 1.5 : 1.25);
    } else if (art === 'span') {
      streue(hart, 4, px, py, pz, -dx, -dy, -dz, V.span, F.weiss, bodenY(px, py, pz), 0.05);
      streue(hart, 3, px, py, pz, dx, dy, dz, V.span, F.orange, bodenY(px, py, pz), 0.05);
      streue(weich, 1, px, py, pz, 0, 0, 0, V.aufblitzen, F.funke, undefined, 0);
    } else if (art === 'holo') {
      streue(hart, 5, px, py, pz, dx, dy, dz, V.holoWuerfel, F.holo, undefined, 0.15);
      streue(weich, 4, px, py, pz, dx, dy, dz, V.nebel, F.holoWeich, undefined, 0.1);
    } else if (art === 'splitter') {
      const n = d.normale;
      const nx = n ? n.x : -dx, ny = n ? n.y : 0.4, nz = n ? n.z : -dz;
      const boden = bodenY(px + nx * 0.2, py, pz + nz * 0.2);
      streue(hart, 4, px, py, pz, nx, ny, nz, V.span, F.kisteDeckel, boden, 0.05);
      streue(hart, 2, px, py, pz, nx, ny, nz, V.span, F.kisteRand, boden, 0.05);
      streue(hart, 2, px, py, pz, nx, ny, nz, V.funken, F.funke, undefined, 0);
    } else {
      streue(hart, 5, px, py, pz, -dx, -dy, -dz, V.funken, F.funke, undefined, 0);
    }
    if (schwach) {
      streue(hart, 8, px, py, pz, -dx, -dy, -dz, V.funkenLang, F.schwachstelle, undefined, 0.05);
      streue(weich, 2, px, py, pz, 0, 0, 0, V.aufblitzen, F.schwachstelle, undefined, 0.1);
    }
  }

  function beiTod(d) {
    const w = d.wesen;
    if (!w) return;
    const alter = z.einstellungen.alter;
    if (w === s) {
      wackeln.stosse(0.85 * haerte());
      wackeln.kick(0.8, 0.6, 0.05);
      lage.rahmen = 1;
      return;
    }
    const hoehe = w.hoehe || 1.8;
    const mx = w.pos.x, my = w.pos.y + hoehe * 0.55, mz = w.pos.z;
    const gross = w.rolle === 'endgegner' ? 2.4 : 1;
    const anzahl = ctx.konfig.effekte.abschussTeilchen;
    const art = trefferArt(w, alter);
    const boden = bodenY(mx, w.pos.y + 0.5, mz);
    if (art === 'klecks' || art === 'blut') {
      zaehler.abschuesse++;
      const blut = art === 'blut';
      const n = Math.round(anzahl * gross * (blut ? ctx.konfig.effekte.haerteAb18 : 1) * (w.art === 'dummy' ? 0.5 : 1));
      const f1 = blut ? F.blut : F.kleckse[Math.floor(zf() * F.kleckse.length)];
      const f2 = blut ? F.blutDunkel : F.kleckse[Math.floor(zf() * F.kleckse.length)];
      const f3 = blut ? F.blut : F.kleckse[Math.floor(zf() * F.kleckse.length)];
      streue(hart, Math.ceil(n * 0.5), mx, my, mz, 0, 0, 0, V.ausbruch, f1, boden, 0.3 * gross);
      streue(hart, Math.floor(n * 0.3), mx, my, mz, 0, 0, 0, V.ausbruch, f2, boden, 0.3 * gross);
      streue(hart, Math.floor(n * 0.2), mx, my, mz, 0, 0, 0, V.ausbruch, f3, boden, 0.3 * gross);
      streue(hart, blut ? 4 : 3, mx, my, mz, 0, 0, 0, V.tropfen, f1, boden, 0.3);
      if (blut) streue(weich, 4, mx, my, mz, 0, 0, 0, V.nebel, F.blutNebel, undefined, 0.3);
      else {
        streue(weich, 2, mx, my, mz, 0, 0, 0, V.aufblitzen, f1, undefined, 0.2);
        ring(mx, my, mz, 0, 1, 0, 0.32, 0.3, 2.0 * gross, f1);
      }
      if (boden > -Infinity && w.art !== 'dummy') {
        spur(mx, boden, mz, 0, 1, 0, (blut ? zwischen(1.1, 1.6) : zwischen(0.9, 1.3)) * gross, blut ? F.blutDunkel : f1, 1);
        spur(mx + zwischen(-0.7, 0.7), boden, mz + zwischen(-0.7, 0.7), 0, 1, 0, zwischen(0.35, 0.6) * gross, f2, 1);
        zaehler.kleckse += 2;
      }
      if (d.richtung && normiere(d.richtung.x, d.richtung.y, d.richtung.z) > 0) spurHinterZiel(mx, my, mz, rx, ry, rz, f1, 1.5 * gross);
    } else if (art === 'span') {
      streue(hart, 14, mx, my, mz, 0, 0, 0, V.truemmer, F.weiss, boden, 0.3);
      streue(hart, 8, mx, my, mz, 0, 0, 0, V.span, F.orange, boden, 0.3);
    }
    // Lockvogel und Kiste haben eigene Ereignisse (LOCKVOGEL_ENDE, KISTE_ZERSTOERT).
    if (w.art === 'gegner') {
      const a = Math.hypot(mx - s.pos.x, mz - s.pos.z);
      wackeln.stosse((gross > 1 ? 0.5 : 0.12) * anteil(a, 30, 3));
    }
  }

  function beiKisteZerstoert(d) {
    zaehler.kisten++;
    const p = d.pos, h = d.halb;
    const n = ctx.konfig.effekte.kistenTruemmer;
    const boden = bodenY(p.x, p.y + h.y + 0.2, p.z);
    const rad = Math.max(h.x, h.y, h.z) * 0.7;
    streue(hart, Math.ceil(n * 0.45), p.x, p.y, p.z, 0, 0, 0, V.truemmer, F.kiste, boden, rad);
    streue(hart, Math.ceil(n * 0.3), p.x, p.y, p.z, 0, 0, 0, V.truemmer, F.kisteDeckel, boden, rad);
    streue(hart, Math.ceil(n * 0.25), p.x, p.y, p.z, 0, 0, 0, V.span, F.kisteRand, boden, rad);
    streue(hart, 6, p.x, p.y, p.z, 0, 0, 0, V.funkenLang, F.orange, undefined, rad);
    streue(weich, 6, p.x, p.y, p.z, 0, 0, 0, V.staub, F.staubHell, undefined, rad);
    ring(p.x, p.y - h.y + 0.06, p.z, 0, 1, 0, 0.35, 0.4, 2.2, F.orangeWeich);
    // Spuren, die an der Kiste klebten, wuerden sonst in der Luft haengen.
    spuren.entferneIn(p.x, p.y, p.z, h.x + 0.08, h.y + 0.08, h.z + 0.08);
    const a = Math.hypot(p.x - s.pos.x, p.y - s.pos.y, p.z - s.pos.z);
    wackeln.stosse(0.3 * anteil(a, 16, 2));
  }

  // ---- Schuesse ----
  const SCHUSS_BILD = {
    pistole: { flamme: 0.8, kick: 0.12, ruck: 0, breite: 1, dauer: 1 },
    sturmgewehr: { flamme: 1, kick: 0.08, ruck: 0, breite: 1, dauer: 1 },
    schrotflinte: { flamme: 1.7, kick: 0.5, ruck: 0.16, breite: 0.8, dauer: 0.9 },
    scharfschuetzengewehr: { flamme: 1.5, kick: 0.65, ruck: 0.2, breite: 1.9, dauer: 2.6 },
  };
  const SCHUSS_STANDARD = { flamme: 1, kick: 0.1, ruck: 0, breite: 1, dauer: 1 };

  /** Rechnet einen Weltpunkt in den Kameraraum der Ich-Sicht zurueck (Umkehrung von ctx.sichtpunktZuWelt). */
  function weltZuSichtpunkt(p, aus) {
    const k = Math.tan(s.sichtfeldGrad * Math.PI / 360) / Math.tan(ctx.konfig.render.sichtmodellSichtfeldGrad * Math.PI / 360);
    const cg = Math.cos(s.gier), sg = Math.sin(s.gier), cn = Math.cos(s.nick), sn = Math.sin(s.nick);
    const dx = p.x - s.auge.x, dy = p.y - s.auge.y, dz = p.z - s.auge.z;
    aus.x = (dx * cg - dz * sg) / k;
    aus.y = (dx * sg * sn + dy * cn + dz * cg * sn) / k;
    aus.z = -(dx * -sg * cn + dy * sn + dz * -cg * cn);
    return aus;
  }

  function beiSchuss(d) {
    zaehler.schuesse++;
    const c = ctx.konfig.effekte;
    const bildW = SCHUSS_BILD[d.waffe] || SCHUSS_STANDARD;
    const leise = !!d.leise;

    // Muendung: Der Punkt wird in den Kameraraum zurueckgerechnet, damit das Feuer an der Waffe haften bleibt.
    const m = lage.muendung;
    let sx = d.start.x, sy = d.start.y, sz = d.start.z;
    weltZuSichtpunkt(d.start, m);
    if (!(m.z < -0.15 && m.z > -3 && Math.abs(m.x) < 1.5 && Math.abs(m.y) < 1.5)) {
      // Kein brauchbarer Muendungspunkt (zum Beispiel start = auge): fester Platz rechts unten vor der Kamera.
      m.x = lokalStandard.x; m.y = lokalStandard.y; m.z = lokalStandard.z;
      ctx.sichtpunktZuWelt(lokalStandard, weltPunkt);
      sx = weltPunkt.x; sy = weltPunkt.y; sz = weltPunkt.z;
    }
    m.dauer = c.muendungDauer; m.rest = m.dauer;
    m.groesse = bildW.flamme * (leise ? 0.45 : 1) * zwischen(0.85, 1.15);
    m.hell = leise ? 0.5 : 1;
    m.dreh = zf() * TAU;

    // "Tempo laedt die Waffe auf": Mit Schadensbonus gluehen die Leuchtspuren heisser und breiter.
    const maxFaktor = ctx.konfig.waffen.tempoBonus.maxFaktor;
    const bonus = maxFaktor > 1 ? klemme01(((d.tempoBonus || 1) - 1) / (maxFaktor - 1)) : 0;
    const r = F.spurSpieler[0] + (F.spurHeiss[0] * 1.3 - F.spurSpieler[0]) * bonus;
    const g = F.spurSpieler[1] + (F.spurHeiss[1] * 1.3 - F.spurSpieler[1]) * bonus;
    const b = F.spurSpieler[2] + (F.spurHeiss[2] * 1.3 - F.spurSpieler[2]) * bonus;
    const breite = c.leuchtspurBreite * bildW.breite * (1 + 0.5 * bonus);
    const dauer = c.leuchtspurDauer * bildW.dauer;

    const strahlen = d.strahlen;
    const viele = strahlen.length > 3;
    for (let i = 0; i < strahlen.length; i++) {
      const st = strahlen[i];
      const e = st.ende;
      if (Math.hypot(e.x - sx, e.y - sy, e.z - sz) > 0.6) leuchtspuren.gib(sx, sy, sz, e.x, e.y, e.z, dauer, breite, r, g, b);
      if (st.getroffen && !st.wesen && st.normale) einschlag(e, st.normale, viele, F.funke);
    }
    wackeln.kick(bildW.kick * (leise ? 0.7 : 1), (zf() - 0.5) * bildW.kick * 0.5, 0);
    if (bildW.ruck > 0) wackeln.stosse(bildW.ruck);
  }

  function beiGegnerSchuss(d) {
    const c = ctx.konfig.effekte;
    const scharf = d.rolle === 'scharfschuetze', boss = d.rolle === 'endgegner';
    const f = boss ? F.orange : F.spurGegner;
    leuchtspuren.gib(d.start.x, d.start.y, d.start.z, d.ende.x, d.ende.y, d.ende.z,
      c.leuchtspurDauerGegner * (scharf ? 2 : 1), c.leuchtspurBreiteGegner * (scharf ? 1.7 : (boss ? 1.3 : 1)), f[0], f[1], f[2]);
    // Muendungsblitz am Gegner, damit man sieht, wer schiesst.
    const j = weich.gib(d.start.x, d.start.y, d.start.z, 0, 0, 0, 0.07, scharf ? 0.9 : 0.6, f[0], f[1], f[2]);
    weich.endGroesse[j] = 1.5;
    if (d.weltTreffer && d.normale) einschlag(d.ende, d.normale, false, F.funkeGegner);
    if (!d.getroffen && d.abstandSpieler !== undefined && d.abstandSpieler < 1.2) wackeln.stosse(0.07);
  }

  function beiMesser(d) {
    wackeln.kick(0.25, -0.6, 0);
    if (d.getroffen && d.wesen && d.wesen.pos) {
      wackeln.stosse(0.14);
      const w = d.wesen, h = (w.hoehe || 1.8) * 0.6;
      normiere(s.auge.x - w.pos.x, 0, s.auge.z - w.pos.z);
      streue(weich, 5, w.pos.x + rx * 0.4, w.pos.y + h, w.pos.z + rz * 0.4, rz, 0.3, -rx, V.schweif, F.weiss, undefined, 0.15);
    }
  }

  // ---- Bewegung ----
  function staubStoss(pos, n, tempo) {
    for (let i = 0; i < n; i++) {
      const w = zf() * TAU;
      streue(weich, 1, pos.x, pos.y + 0.08, pos.z, Math.cos(w) * tempo, 0, Math.sin(w) * tempo, V.staubRing, F.staub, undefined, 0.1);
    }
  }

  function beiLandung(d) {
    const ft = d.fallTempo || 0;
    if (ft < 4) return;
    const p = d.pos;
    ring(p.x, p.y + 0.05, p.z, 0, 1, 0, 0.3, 0.3, 0.8 + ft * 0.07, F.staubHell);
    staubStoss(p, Math.min(14, Math.round(3 + ft * 0.45)), 0.25 + ft * 0.03);
    const st = anteil(ft, 8, 32);
    wackeln.stosse(st * 0.55);
    wackeln.kick(-0.5 * st, 0, Math.min(0.05, ft * 0.0018));
  }

  function beiSprung(d) {
    const p = d.pos;
    if (d.art === 'wand') {
      streue(hart, 5, p.x, p.y + 0.3, p.z, 0, 0.3, 0, V.funken, F.streifen, undefined, 0.2);
      staubStoss(p, 3, 0.5);
    } else if (d.art === 'luft') {
      streue(weich, 8, p.x, p.y + 0.05, p.z, 0, -1, 0, V.schweif, F.orangeWeich, undefined, 0.2);
      ring(p.x, p.y + 0.02, p.z, 0, 1, 0, 0.22, 0.2, 1.1, F.orangeWeich);
      wackeln.kick(-0.2, 0, 0.01);
    } else {
      staubStoss(p, 3, 0.4);
    }
  }

  function beiDash(d) {
    const p = d.pos, r = d.richtung;
    lage.linienStoss = 1;
    const dx = r ? r.x : 0, dz = r ? r.z : 0;
    const seite = dx * Math.cos(s.gier) - dz * Math.sin(s.gier);
    wackeln.kick(0, -seite * 0.6, 0);
    wackeln.stosse(0.1);
    ring(p.x, p.y + 1.0, p.z, dx, 0, dz || (dx ? 0 : 1), 0.22, 0.3, 1.5, F.cyanWeich);
    streue(weich, 10, p.x, p.y + 0.9, p.z, -dx, 0, -dz, V.schweif, F.cyanWeich, undefined, 0.45);
  }

  function beiSprungfeld(d) {
    const p = d.pos;
    lage.linienStoss = Math.max(lage.linienStoss, 0.8);
    ring(p.x, p.y + 0.06, p.z, 0, 1, 0, 0.4, 0.5, 2.6, F.cyan);
    streue(weich, 12, p.x, p.y + 0.2, p.z, 0, 1, 0, V.saeule, F.cyanWeich, undefined, 0.6);
    streue(hart, 8, p.x, p.y + 0.2, p.z, 0, 1, 0, V.funkenLang, F.cyan, undefined, 0.6);
    wackeln.stosse(0.2);
    wackeln.kick(-0.3, 0, 0.03);
  }

  function beiWandlaufStart(d) {
    const p = d.pos, n = d.normale;
    const nx = n ? n.x : 0, nz = n ? n.z : 0;
    streue(hart, 6, p.x - nx * 0.38, p.y + 0.25, p.z - nz * 0.38, nx, 0.4, nz, V.funken, F.streifen, undefined, 0.1);
  }

  function beiHakenStart(d) {
    const p = d.punkt;
    lage.haken.aktiv = true;
    lage.haken.punkt.x = p.x; lage.haken.punkt.y = p.y; lage.haken.punkt.z = p.z;
    normiere(s.auge.x - p.x, s.auge.y - p.y, s.auge.z - p.z);
    streue(hart, 7, p.x + rx * 0.05, p.y + ry * 0.05, p.z + rz * 0.05, rx, ry, rz, V.funken, F.cyan, undefined, 0);
    streue(weich, 1, p.x, p.y, p.z, 0, 0, 0, V.aufblitzen, F.cyan, undefined, 0);
  }

  function beiFlugStart(d) {
    const f = d.geraet === 'hoverboard' ? F.cyanWeich : F.orangeWeich;
    streue(weich, 10, s.pos.x, s.pos.y + (d.geraet === 'jetpack' ? 1.0 : 0.1), s.pos.z, 0, -1, 0, V.schweif, f, undefined, 0.3);
    ring(s.pos.x, s.pos.y + 0.05, s.pos.z, 0, 1, 0, 0.25, 0.3, 1.4, f);
  }

  function beiFlugEnde(d) {
    if (d.grund === 'leer') streue(weich, 6, s.pos.x, s.pos.y + 0.6, s.pos.z, 0, -0.4, 0, V.staub, F.staubHell, undefined, 0.3);
  }

  // ---- Fundstuecke, Lockvogel, Gegner ----
  const FUND_FARBE = { munition: 'orange', heilung: 'gruen', fluggeraet: 'cyan', aufsatz: 'magenta', lockvogel: 'holo' };
  const FUND_HEX = { munition: P.neonOrange, heilung: P.neonGruen, fluggeraet: P.neonCyan, aufsatz: P.neonMagenta, lockvogel: P.hologramm };

  function aufleuchten(hex, staerke) {
    if (staerke >= lage.blitz) lage.blitzFarbe = hex;
    lage.blitz = Math.min(1, Math.max(lage.blitz, staerke));
  }

  function beiTruheGeoeffnet(d) {
    const p = d.pos;
    streue(weich, 22, p.x, p.y + 0.5, p.z, 0, 1, 0, V.glitzer, F.gelbWeich, undefined, 0.4);
    streue(weich, 8, p.x, p.y + 0.5, p.z, 0, 1, 0, V.glitzer, F.cyanWeich, undefined, 0.4);
    streue(hart, 10, p.x, p.y + 0.5, p.z, 0, 1, 0, V.funkenLang, F.gelb, undefined, 0.3);
    ring(p.x, p.y + 0.08, p.z, 0, 1, 0, 0.45, 0.3, 2.4, F.gelb);
    ring(p.x, p.y + 0.6, p.z, 0, 1, 0, 0.3, 0.2, 1.3, F.cyanWeich);
    aufleuchten(P.neonGelb, 0.55);
  }

  function beiFundstueck(d) {
    const name = FUND_FARBE[d.typ] || 'gelb';
    const f = F[name] || F.gelb;
    if (d.pos) {
      streue(weich, d.ausTruhe ? 6 : 12, d.pos.x, d.pos.y + 0.6, d.pos.z, 0, 1, 0, V.glitzer, f, undefined, 0.35);
      if (!d.ausTruhe) ring(d.pos.x, d.pos.y + 0.1, d.pos.z, 0, 1, 0, 0.3, 0.2, 1.3, f);
    }
    aufleuchten(FUND_HEX[d.typ] || P.neonGelb, d.ausTruhe ? 0.3 : 0.4);
  }

  function beiLockvogelStart(d) {
    const p = d.pos;
    ring(p.x, p.y + 0.06, p.z, 0, 1, 0, 0.35, 0.2, 1.7, F.holo);
    streue(weich, 14, p.x, p.y + 0.9, p.z, 0, 1, 0, V.saeule, F.holoWeich, undefined, 0.5);
    streue(weich, 2, p.x, p.y + 1.0, p.z, 0, 0, 0, V.aufblitzen, F.holo, undefined, 0.3);
  }

  function beiLockvogelEnde(d) {
    const p = d.pos, zerstoert = d.grund === 'zerstoert';
    streue(hart, zerstoert ? 26 : 18, p.x, p.y + 0.9, p.z, 0, 0, 0, V.holoWuerfel, F.holo, undefined, 0.55);
    streue(weich, 10, p.x, p.y + 0.9, p.z, 0, 1, 0, V.nebel, F.holoWeich, undefined, 0.5);
    if (zerstoert) ring(p.x, p.y + 0.9, p.z, 0, 1, 0, 0.3, 0.3, 1.8, F.holo);
  }

  function beiGegnerErschienen(d) {
    if (!d.pos || d.rolle === 'dummy') return;
    const p = d.pos, gross = d.rolle === 'endgegner' ? 2.6 : 1;
    ring(p.x, p.y + 0.06, p.z, 0, 1, 0, 0.45, 0.3, 1.8 * gross, F.rot);
    streue(weich, Math.round(10 * gross), p.x, p.y + 0.3, p.z, 0, 1, 0, V.saeule, F.rotWeich, undefined, 0.5 * gross);
  }

  function beiBossPhase(d) {
    const w = d.wesen;
    if (!w || !w.pos) return;
    const h = (w.hoehe || 3.8) * 0.6;
    ring(w.pos.x, w.pos.y + h, w.pos.z, 0, 1, 0, 0.5, 0.5, 4.2, F.schwachstelle);
    if (d.schwachstelleOffen) {
      const g = w.gier || 0;
      // Der Ruecken liegt bei gier 0 in +Z.
      streue(hart, 12, w.pos.x + Math.sin(g) * 1.2, w.pos.y + h, w.pos.z + Math.cos(g) * 1.2, Math.sin(g), 0.2, Math.cos(g), V.funkenLang, F.schwachstelle, undefined, 0.3);
    }
    wackeln.stosse(0.22 * anteil(Math.hypot(w.pos.x - s.pos.x, w.pos.z - s.pos.z), 40, 6));
  }

  // ---- Dauereffekte aus dem Zustand (laufen je Bild) ----
  function dauerEffekte(dt) {
    const c = ctx.konfig.effekte;
    if (s.leben.tot) { wackeln.sockel = 0; return; }
    const vx = s.geschw.x, vy = s.geschw.y, vz = s.geschw.z;
    const fx = -Math.sin(s.gier), fz = -Math.cos(s.gier);       // vorn
    const qx = Math.cos(s.gier), qz = -Math.sin(s.gier);        // rechts

    // Rutschen: Staub und Funken an den Fuessen.
    if (s.rutschen.aktiv) {
      rutschRest += (22 + 40 * s.tempoAnteil) * dt;
      while (rutschRest >= 1) {
        rutschRest -= 1;
        const seite = zf() < 0.5 ? -0.32 : 0.32;
        const x = s.pos.x + fx * 0.55 + qx * seite, zz = s.pos.z + fz * 0.55 + qz * seite;
        const j = weich.gib(x, s.pos.y + 0.1, zz, vx * 0.3 + (zf() - 0.5) * 1.6, 0.5 + zf() * 0.9, vz * 0.3 + (zf() - 0.5) * 1.6,
          zwischen(0.35, 0.6), zwischen(0.25, 0.45), F.staub[0], F.staub[1], F.staub[2]);
        weich.widerstand[j] = 2.6; weich.endGroesse[j] = 2.3;
        if (zf() < 0.3) {
          const k = hart.gib(x, s.pos.y + 0.05, zz, vx * 0.55 + (zf() - 0.5) * 3, 1.5 + zf() * 2.5, vz * 0.55 + (zf() - 0.5) * 3,
            zwischen(0.18, 0.4), 0.03, F.orange[0], F.orange[1], F.orange[2]);
          hart.schwerkraft[k] = 13; hart.flags[k] = T.STRECKEN; hart.endGroesse[k] = 0.4;
        }
      }
    } else rutschRest = 0;

    // Wandlauf: Funken, wo die Fuesse die Wand streifen.
    if (s.wandlauf.aktiv) {
      wandRest += 18 * dt;
      const n = s.wandlauf.normale;
      while (wandRest >= 1) {
        wandRest -= 1;
        const k = hart.gib(s.pos.x - n.x * 0.38, s.pos.y + 0.1 + zf() * 0.4, s.pos.z - n.z * 0.38,
          n.x * 1.6 + vx * 0.35 + (zf() - 0.5) * 2, 0.5 + zf() * 2, n.z * 1.6 + vz * 0.35 + (zf() - 0.5) * 2,
          zwischen(0.16, 0.34), 0.028, F.streifen[0], F.streifen[1], F.streifen[2]);
        hart.schwerkraft[k] = 12; hart.flags[k] = T.STRECKEN; hart.endGroesse[k] = 0.4;
      }
    } else wandRest = 0;

    // Fluggeraete: Schub je Geraet.
    const geraet = s.flug.aktiv ? s.flug.gewaehlt : null;
    if (geraet === 'jetpack') {
      wackeln.sockel = 0.17;
      schubRest += 70 * dt;
      while (schubRest >= 1) {
        schubRest -= 1;
        const seite = zf() < 0.5 ? -0.2 : 0.2;
        const f = zf() < 0.7 ? F.orangeWeich : F.gelbWeich;
        const j = weich.gib(s.pos.x - fx * 0.28 + qx * seite, s.pos.y + 1.1, s.pos.z - fz * 0.28 + qz * seite,
          vx * 0.6 + (zf() - 0.5) * 1.2, vy * 0.4 - zwischen(7, 10), vz * 0.6 + (zf() - 0.5) * 1.2,
          zwischen(0.16, 0.3), zwischen(0.18, 0.3), f[0], f[1], f[2]);
        weich.widerstand[j] = 1.5; weich.endGroesse[j] = 0.35;
      }
    } else if (geraet === 'hoverboard') {
      wackeln.sockel = 0.05;
      schubRest += 46 * dt;
      while (schubRest >= 1) {
        schubRest -= 1;
        const w = zf() * TAU, rad = Math.sqrt(zf()) * 0.42;
        const j = weich.gib(s.pos.x + Math.cos(w) * rad, s.pos.y - 0.05, s.pos.z + Math.sin(w) * rad,
          vx * 0.35 + (zf() - 0.5) * 0.6, -zwischen(1, 2.2), vz * 0.35 + (zf() - 0.5) * 0.6,
          zwischen(0.22, 0.42), zwischen(0.16, 0.28), F.cyanWeich[0], F.cyanWeich[1], F.cyanWeich[2]);
        weich.widerstand[j] = 2; weich.endGroesse[j] = 0.3;
      }
      schubRest2 += 12 * s.tempoAnteil * dt;
      while (schubRest2 >= 1) {
        schubRest2 -= 1;
        const seite = zf() < 0.5 ? -0.3 : 0.3;
        const k = hart.gib(s.pos.x - fx * 0.5 + qx * seite, s.pos.y + 0.02, s.pos.z - fz * 0.5 + qz * seite,
          vx * 0.4, 0.2, vz * 0.4, zwischen(0.2, 0.36), 0.03, F.cyan[0], F.cyan[1], F.cyan[2]);
        hart.flags[k] = T.STRECKEN; hart.endGroesse[k] = 0.3;
      }
    } else if (geraet === 'raketenschuhe') {
      wackeln.sockel = 0.1;
      schubRest += 60 * dt;
      while (schubRest >= 1) {
        schubRest -= 1;
        const seite = zf() < 0.5 ? -0.15 : 0.15;
        const f = zf() < 0.6 ? F.orangeWeich : F.magenta;
        const j = weich.gib(s.pos.x + qx * seite, s.pos.y + 0.05, s.pos.z + qz * seite,
          vx * 0.5 + (zf() - 0.5), vy * 0.3 - zwischen(5, 8), vz * 0.5 + (zf() - 0.5),
          zwischen(0.14, 0.26), zwischen(0.14, 0.24), f[0], f[1], f[2]);
        weich.widerstand[j] = 1.5; weich.endGroesse[j] = 0.35;
      }
    } else {
      wackeln.sockel = 0; schubRest = 0; schubRest2 = 0;
    }

    // Unsichtbare Truhen: leichtes Flirren und einzelne Funken, aus der Naehe deutlicher.
    const truhen = z.fundstuecke.truhen;
    const radius = ctx.konfig.fundstuecke.truhe.flimmerRadius;
    for (let i = 0; i < truhen.length && i < flirrRest.length; i++) {
      const t = truhen[i];
      if (!t || t.offen) { flirrRest[i] = 0; funkenRest[i] = 0; continue; }
      const a = Math.hypot(t.pos.x - s.auge.x, t.pos.y + 0.5 - s.auge.y, t.pos.z - s.auge.z);
      if (a >= radius) continue;
      const nah = 1 - a / radius, st = nah * nah;
      const hell = 0.1 + (c.truheHelligkeit - 0.1) * st;
      farbeFlirr[0] = F.flirren[0] * hell; farbeFlirr[1] = F.flirren[1] * hell; farbeFlirr[2] = F.flirren[2] * hell;
      flirrRest[i] += (1.5 + (c.truheFlirrenRate - 1.5) * st) * dt;
      while (flirrRest[i] >= 1) {
        flirrRest[i] -= 1;
        streue(weich, 1, t.pos.x + (zf() - 0.5) * 0.9, t.pos.y + 0.1 + zf() * 0.8, t.pos.z + (zf() - 0.5) * 0.7, 0, 1, 0, V.flirren, farbeFlirr, undefined, 0);
      }
      funkenRest[i] += (0.25 + (c.truheFunkenRate - 0.25) * nah) * dt;
      while (funkenRest[i] >= 1) {
        funkenRest[i] -= 1;
        streue(hart, 1, t.pos.x + (zf() - 0.5) * 0.8, t.pos.y + 0.2 + zf() * 0.7, t.pos.z + (zf() - 0.5) * 0.6, 0, 1, 0, V.truhenFunke, zf() < 0.5 ? F.cyan : F.weiss, undefined, 0);
      }
    }
  }

  /**
   * Schreibt alle Effekte fort. bild ruft das je Bild, Tests rufen es von Hand.
   * @param {number} dtWelt  Sekunden Spielzeit (Echtzeit mal Zeitskala, 0 in der Pause)
   * @param {number} [dtEcht] Sekunden Echtzeit fuer alles, was am Bildschirm haengt (Standard: dtWelt)
   */
  function fortschreiben(dtWelt, dtEcht = dtWelt) {
    const c = ctx.konfig.effekte;
    const imSpiel = z.phase === 'spiel';
    if (imSpiel && dtWelt > 0) dauerEffekte(dtWelt);
    else if (!imSpiel) wackeln.sockel = 0;

    hart.fortschreiben(dtWelt);
    weich.fortschreiben(dtWelt);
    leuchtspuren.fortschreiben(dtWelt);
    ringe.fortschreiben(dtWelt);
    spuren.fortschreiben(dtWelt, c.spurAusblenden);

    const m = lage.muendung;
    if (m.rest > 0) m.rest = Math.max(0, m.rest - dtWelt);

    // Greifhaken: Das Seil folgt dem Zustand der Bewegung.
    if (s.haken.aktiv && !s.leben.tot && imSpiel) {
      lage.haken.aktiv = true;
      lage.haken.punkt.x = s.haken.punkt.x; lage.haken.punkt.y = s.haken.punkt.y; lage.haken.punkt.z = s.haken.punkt.z;
    } else lage.haken.aktiv = false;

    // Bildschirm: Rahmen, Aufleuchten, Schleier, Linien.
    lage.alter = z.einstellungen.alter;
    lage.rahmen = Math.max(0, lage.rahmen - c.rahmenAbklingen * dtEcht);
    lage.blitz = Math.max(0, lage.blitz - 2.4 * dtEcht);
    const lebenAnteil = s.leben.max > 0 ? s.leben.wert / s.leben.max : 1;
    const sockelZiel = (imSpiel && !s.leben.tot && lebenAnteil < 0.3) ? (0.3 - lebenAnteil) / 0.3 * 0.4 : 0;
    lage.rahmenSockel += (sockelZiel - lage.rahmenSockel) * Math.min(1, 4 * dtEcht);
    const lupeZiel = imSpiel ? Math.max(lage.zeitlupeAn ? 1 : 0, klemme01((1 - z.zeitskala) / 0.6)) : (z.phase === 'pause' ? lage.zeitlupe : 0);
    lage.zeitlupe += (lupeZiel - lage.zeitlupe) * Math.min(1, 9 * dtEcht);
    if (lage.zeitlupe < 0.002) lage.zeitlupe = 0;
    const linienZiel = (imSpiel && !s.leben.tot) ? anteil(s.tempoAnteil, c.tempoLinienAb, 1) : 0;
    lage.linien += (linienZiel - lage.linien) * Math.min(1, 7 * dtEcht);
    if (lage.linien < 0.002) lage.linien = 0;
    lage.linienStoss = Math.max(0, lage.linienStoss - 2.6 * dtEcht);
    lage.linienStaerke = Math.min(1, lage.linien + lage.linienStoss * 0.8);

    wackeln.fortschreiben(dtEcht);
  }

  function leereAlles() {
    hart.leere(); weich.leere(); spuren.leere(); leuchtspuren.leere(); ringe.leere();
    wackeln.leere();
    lage.rahmen = 0; lage.rahmenSockel = 0; lage.blitz = 0; lage.zeitlupe = 0; lage.zeitlupeAn = false;
    lage.linien = 0; lage.linienStoss = 0; lage.linienStaerke = 0; lage.muendung.rest = 0; lage.haken.aktiv = false;
    rutschRest = 0; wandRest = 0; schubRest = 0; schubRest2 = 0;
    flirrRest.fill(0); funkenRest.fill(0);
  }

  function kameraAufNull() {
    ctx.kamera.position.set(0, 0, 0);
    ctx.kamera.rotation.set(0, 0, 0);
  }

  // ---- Ereignisse (bleiben fuer die Lebensdauer des Spiels angemeldet) ----
  const an = (name, fn) => ctx.ereignisse.an(name, fn);
  an(E.WAFFE_SCHUSS, beiSchuss);
  an(E.GEGNER_SCHUSS, beiGegnerSchuss);
  an(E.SCHADEN_ERLITTEN, beiSchaden);
  an(E.WESEN_TOT, beiTod);
  an(E.KISTE_ZERSTOERT, beiKisteZerstoert);
  an(E.WAFFE_MESSER, beiMesser);
  an(E.SPIELER_LANDUNG, beiLandung);
  an(E.SPIELER_SPRUNG, beiSprung);
  an(E.SPIELER_DASH, beiDash);
  an(E.SPIELER_SPRUNGFELD, beiSprungfeld);
  an(E.SPIELER_WANDLAUF_START, beiWandlaufStart);
  an(E.SPIELER_RUTSCHEN_START, (d) => { if (d.pos) staubStoss(d.pos, 6, 0.6); });
  an(E.SPIELER_RUTSCHEN_ENDE, () => { rutschRest = 0; });
  an(E.SPIELER_HAKEN_START, beiHakenStart);
  an(E.SPIELER_HAKEN_ENDE, () => { lage.haken.aktiv = false; });
  an(E.SPIELER_FLUG_START, beiFlugStart);
  an(E.SPIELER_FLUG_ENDE, beiFlugEnde);
  an(E.SPIELER_VERSETZT, () => { lage.haken.aktiv = false; lage.linienStoss = 0; rutschRest = 0; wandRest = 0; schubRest = 0; });
  an(E.TRUHE_GEOEFFNET, beiTruheGeoeffnet);
  an(E.FUNDSTUECK_AUFGENOMMEN, beiFundstueck);
  an(E.FUNDSTUECKE_VERTEILT, () => { flirrRest.fill(0); funkenRest.fill(0); });
  an(E.LOCKVOGEL_START, beiLockvogelStart);
  an(E.LOCKVOGEL_ENDE, beiLockvogelEnde);
  an(E.GEGNER_ERSCHIENEN, beiGegnerErschienen);
  an(E.BOSS_PHASE, beiBossPhase);
  an(E.WESEN_GEHEILT, (d) => { if (d.wesen === s) aufleuchten(P.neonGruen, 0.3); });
  an(E.ZEITLUPE_START, () => { lage.zeitlupeAn = true; aufleuchten(P.neonCyan, 0.3); });
  an(E.ZEITLUPE_ENDE, () => { lage.zeitlupeAn = false; });
  an(E.WELT_ENTLADEN, () => { leereAlles(); });
  an(E.RUNDE_START, () => { lage.alter = z.einstellungen.alter; });
  an(E.EINSTELLUNGEN_GEAENDERT, () => { lage.alter = z.einstellungen.alter; });
  an(E.PHASE_GEAENDERT, (d) => {
    if (d.zu === 'menue') { leereAlles(); kameraAufNull(); }
    if (d.zu === 'ende') { lage.zeitlupeAn = false; }
  });

  // ---- Darstellung (nur Browser) ----
  let darstellung = null, ebene = null;
  if (!ctx.kopflos) {
    darstellung = erzeugeDarstellung({ THREE: ctx.THREE, szene: ctx.szene, kamera: ctx.kamera, becken, konfig: ctx.konfig });
    if (ctx.dom && ctx.dom.effektEbene) ebene = erzeugeEbene({ behaelter: ctx.dom.effektEbene, konfig: ctx.konfig });
  }

  return {
    name: 'effekte',
    zaehler,
    becken,
    wackeln,
    lage,
    darstellung,
    fortschreiben,

    starte() {
      leereAlles();
      kameraAufNull();
      for (const k of Object.keys(zaehler)) zaehler[k] = 0;
      lage.alter = z.einstellungen.alter;
      lage.spritzer = 0;
      if (ebene) ebene.leere();
    },

    beende() {
      leereAlles();
      kameraAufNull();
      if (darstellung) darstellung.zeichne(lage, false);
      if (ebene) ebene.leere();
    },

    bild(dtEcht) {
      const dt = Math.min(Math.max(dtEcht, 0), 0.1);
      const phase = z.phase;
      const dtWelt = phase === 'spiel' ? dt * z.zeitskala : (phase === 'ende' ? dt : 0);
      fortschreiben(dtWelt, phase === 'pause' ? 0 : dt);
      // Kamera: nur der lokale Versatz, den Blick selbst schreibt bewegung in das Rig.
      const k = ctx.kamera;
      k.position.set(wackeln.x, wackeln.y, 0);
      k.rotation.set(wackeln.nick, wackeln.gier, wackeln.rollen);
      if (darstellung) darstellung.zeichne(lage, phase !== 'menue');
      if (ebene) ebene.zeichne(dt, lage, phase);
    },
  };
}
