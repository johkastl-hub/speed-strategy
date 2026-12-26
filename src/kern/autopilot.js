// Standard-Autopilot: steuert die Spielfigur per Skript-Eingabe und benutzt dabei reihum ALLE Aktionen.
// Dient der automatischen Pruefung (kopflos in Node und im Browser mit ?autopilot=1). Ohne three, ohne DOM.

import { gierZu, nickZu, winkelUnterschied, klemme } from './mathe.js';

/** Wahr genau in dem Schritt, in dem die Zeit eine Vielfache der Periode ueberschreitet. */
export function takt(zeit, dt, periode, versatz = 0) {
  return Math.floor((zeit - versatz) / periode) !== Math.floor((zeit - dt - versatz) / periode);
}

function imFenster(zeit, periode, von, bis) {
  const t = zeit % periode;
  return t >= von && t < bis;
}

function naechsterGegner(zustand) {
  const s = zustand.spieler;
  let bester = null, bAbstand = Infinity;
  for (const w of zustand.gegner.liste) {
    if (!w || !w.leben || w.leben.tot) continue;
    const dx = w.pos.x - s.pos.x, dy = w.pos.y - s.pos.y, dz = w.pos.z - s.pos.z;
    const a = dx * dx + dy * dy + dz * dz;
    if (a < bAbstand) { bAbstand = a; bester = w; }
  }
  return bester;
}

/**
 * Erzeugt einen Autopiloten fuer eingabe.setzeAutopilot(...).
 * Ablauf in Schleifen von 8 Sekunden: 5 s Bewegung (laufen, sprinten, springen, rutschen, Dash, Haken, Fluggeraet),
 * 3 s Kampf (auf den naechsten Gegner zielen und schiessen). Dazwischen Waffenwechsel, Nachladen, Benutzen, Lockvogel.
 * @param {{ kampf?: boolean }} [optionen] kampf false: nie zielen und schiessen
 */
export function standardAutopilot(optionen = {}) {
  const mitKampf = optionen.kampf !== false;
  let stillSeit = 0;
  let drehRest = 0;
  let waffe = 0;
  const zielPunkt = { x: 0, y: 0, z: 0 };

  return function autopilot({ zeit, dt, zustand, eingabe, konfig }) {
    const s = zustand.spieler;
    const e = eingabe;

    // Laufen: fast immer vorwaerts, zeitweise seitlich.
    e.halte('vor', !imFenster(zeit, 23, 21, 22));
    e.halte('zurueck', imFenster(zeit, 23, 21, 21.5));
    e.halte('links', imFenster(zeit, 9, 3, 3.6));
    e.halte('rechts', imFenster(zeit, 9, 6, 6.6));
    e.halte('sprinten', imFenster(zeit, 10, 1.5, 10));

    // Festgefahren: wegdrehen.
    if (s.tempo < 1.5) stillSeit += dt; else stillSeit = 0;
    if (stillSeit > 0.4) { drehRest += 1.9; stillSeit = 0; }
    if (takt(zeit, dt, 3.7)) drehRest += 1.1;

    const ziel = mitKampf ? naechsterGegner(zustand) : null;
    const kampf = !!ziel && imFenster(zeit, 8, 5, 8);
    let feuern = false;
    if (kampf) {
      zielPunkt.x = ziel.pos.x; zielPunkt.y = ziel.pos.y + ziel.hoehe * 0.6; zielPunkt.z = ziel.pos.z;
      const dGier = winkelUnterschied(s.gier, gierZu(s.auge, zielPunkt));
      const dNick = nickZu(s.auge, zielPunkt) - s.nick;
      const grenze = 9 * dt;
      e.blick(klemme(dGier, -grenze, grenze), klemme(dNick, -grenze, grenze));
      feuern = Math.abs(dGier) < 0.06 && Math.abs(dNick) < 0.06;
    } else {
      const grenze = 4 * dt;
      const d = klemme(drehRest, -grenze, grenze);
      drehRest -= d;
      e.blick(d, -s.nick * Math.min(1, 5 * dt));
      feuern = imFenster(zeit, 8, 2, 2.4);       // ab und zu in die Welt schiessen
    }
    e.halte('feuer', feuern);
    e.halte('zielen', kampf && imFenster(zeit, 16, 13, 16));

    // Bewegungskunst.
    if (takt(zeit, dt, 1.9)) e.tippe('springen');
    e.halte('springen', imFenster(zeit, 11, 6, 7.5));            // lange halten: Jetpack und Raketenschuhe
    e.halte('ducken', imFenster(zeit, 4.1, 0.2, 0.9));           // rutschen
    if (takt(zeit, dt, 5.3)) e.tippe('dash');
    e.halte('haken', imFenster(zeit, 7.7, 4, 4.9));
    if (takt(zeit, dt, 12.1)) e.tippe('fluggeraet');
    if (takt(zeit, dt, 17)) e.tippe('fluggeraetWechsel');

    // Waffen und Gegenstaende.
    if (takt(zeit, dt, 6.1)) { waffe = (waffe + 1) % 5; e.tippe('waffe' + (waffe + 1)); }
    if (takt(zeit, dt, 14.3)) e.tippe('waffeNaechste');
    if (takt(zeit, dt, 19.1)) e.tippe('waffeVorige');
    if (takt(zeit, dt, 9.7)) e.tippe('nachladen');
    if (takt(zeit, dt, 1.3)) e.tippe('benutzen');
    if (takt(zeit, dt, 13.3)) e.tippe('lockvogel');
    void konfig;
  };
}
