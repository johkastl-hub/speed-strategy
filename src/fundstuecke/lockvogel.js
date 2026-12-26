// Lockvogel: ein Hologramm der Spielfigur, das losrennt und Gegner ablenkt. Ohne three, ohne DOM.
//
// Der Lockvogel ist ein Wesen (art 'lockvogel', team 'spieler') mit einem Trefferkoerper der Schicht SPIELER.
// Gegner lesen zustand.lockvoegel ([{ wesen, pos, bis }]) und schiessen auf ihn.
//
// Laufen:
// - Er startet in Blickrichtung des Spielers (die Wunschrichtung) und bewegt sich ueber kollision.bewege.
// - Trifft er ein Hindernis, laeuft er daran entlang (frontal: zur freieren Seite, danach immer dieselbe Hand).
//   Ist die Wunschrichtung wieder frei, nimmt er sie wieder auf. So umrundet er Kisten und Mauerenden.
// - Muss er dabei umkehren (Ecke, Sackgasse), wird die neue Richtung zur Wunschrichtung.
// - Kommt er trotzdem nicht vom Fleck, steuert er einen sichtbaren Knoten des Wegnetzes an und folgt dem Netz.
// Nach lockvogel.dauer oder wenn er zerstoert wird, verschwindet er.

import { E, SCHICHT, MASKE, vorVektor, winkelUnterschied } from '../kern/index.js';

/** Alle so viele Sekunden wird geprueft, ob er vom Fleck gekommen ist. */
const ANKER_TAKT = 0.5;
/** Weniger als dieser Anteil der moeglichen Strecke gilt als festgefahren. */
const ANKER_ANTEIL = 0.3;
/** Bleibt nach dem Aufprall weniger als dieser Anteil der Richtung entlang der Wand, gilt der Aufprall als frontal. */
const FRONTAL = 0.2;

/**
 * @param {object} ctx
 * @param {{ beiStart?: (l: object) => void, beiEnde?: (l: object) => void }} [haken]  fuer das Bild (Figur holen und abgeben)
 */
export function erzeugeLockvoegel(ctx, haken = {}) {
  const { konfig, zustand, kollision, schaden, ereignisse, zufall } = ctx;
  /** Oeffentliche Liste im Zustand. */
  const oeffentlich = zustand.lockvoegel;
  /** Eigene Eintraege mit Laufzustand, gleiche Reihenfolge wie die oeffentliche Liste. */
  const aktive = [];
  const lager = [];

  // Arbeitsobjekte (kein Muell im laufenden Betrieb).
  const erg = kollision.neuesBewegungsergebnis();
  const treffer = kollision.neuerTreffer();
  const mitte = { x: 0, y: 0, z: 0 }, halb = { x: 0, y: 0, z: 0 }, delta = { x: 0, y: 0, z: 0 };
  const von = { x: 0, y: 0, z: 0 }, nach = { x: 0, y: 0, z: 0 }, richt = { x: 0, y: 0, z: 0 };
  const probe = { x: 0, y: 0, z: 0 }, probeHalb = { x: 0, y: 0, z: 0 };
  const optBewege = { maske: MASKE.FEST, stufe: 0, haftung: 0, aus: erg };
  const optStrahl = { maske: MASKE.FEST, aus: treffer };
  const nStart = { wesen: null, pos: null };
  const nEnde = { pos: { x: 0, y: 0, z: 0 }, grund: 'zeit' };

  function neuerEintrag() {
    return {
      wesen: null, eintrag: null, figur: null,
      rx: 0, rz: -1,            // Laufrichtung (waagerecht, Einheitsvektor)
      wx: 0, wz: -1,            // Wunschrichtung
      folgt: false,             // laeuft gerade an einem Hindernis entlang statt in Wunschrichtung
      seite: 1,                 // Ausweichseite: +1 links, -1 rechts
      seiteFest: false,         // die Seite ist gewaehlt und bleibt
      vy: 0, amBoden: false,
      tot: false,               // zerstoert, wird im naechsten Schritt abgeraeumt
      ziel: -1, vor: -1,        // Knoten des Wegnetzes: angesteuert und zuletzt besucht
      ankerX: 0, ankerZ: 0, ankerRest: 0,   // Probe, ob er vom Fleck kommt
      start: 0,                 // zustand.zeit beim Loslassen
      weg: 0,                   // gelaufene Strecke in m
      vorPos: { x: 0, y: 0, z: 0 },   // Fusspunkt vor dem letzten Schritt (fuer das Bild)
    };
  }

  function wegknoten() {
    const welt = ctx.module.welt;
    const daten = welt && welt.daten;
    return daten && daten.wegnetz && Array.isArray(daten.wegnetz.knoten) ? daten.wegnetz.knoten : null;
  }

  /**
   * Laesst einen Lockvogel beim Spieler los. Laufen schon lockvogel.gleichzeitig Stueck, weicht der aelteste.
   * Den Vorrat verwaltet der Aufrufer.
   * @returns {object} eigener Eintrag
   */
  function starte() {
    const s = zustand.spieler;
    const L = konfig.fundstuecke.lockvogel;
    while (aktive.length >= Math.max(1, L.gleichzeitig | 0)) beende(aktive[0], 'zeit');

    halb.x = L.halbBreite; halb.y = L.hoehe / 2; halb.z = L.halbBreite;
    vorVektor(richt, s.gier);
    const rx = richt.x, rz = richt.z;
    // Ein Stueck vor dem Spieler erscheinen, soweit dort Platz ist.
    mitte.x = s.pos.x; mitte.y = s.pos.y + halb.y + 0.01; mitte.z = s.pos.z;
    delta.x = rx * L.vorlauf; delta.y = 0; delta.z = rz * L.vorlauf;
    optBewege.stufe = 0; optBewege.haftung = 0;
    kollision.bewege(mitte, halb, delta, optBewege);

    const wesen = schaden.erzeugeWesen({
      art: 'lockvogel', team: 'spieler', hoehe: L.hoehe, leben: L.leben,
      pos: { x: erg.mitte.x, y: erg.mitte.y - halb.y, z: erg.mitte.z },
    });
    wesen.gier = s.gier;
    schaden.fuegeTrefferkoerperHinzu(wesen, { mitte: erg.mitte, halb }, { schicht: SCHICHT.SPIELER, zone: 'koerper', art: 'lockvogel' });

    const l = lager.pop() || neuerEintrag();
    l.wesen = wesen;
    l.eintrag = { wesen, pos: wesen.pos, bis: zustand.zeit + L.dauer };
    l.figur = null;
    l.rx = rx; l.rz = rz; l.wx = rx; l.wz = rz;
    l.folgt = false; l.seite = zufall() < 0.5 ? 1 : -1; l.seiteFest = false;
    l.vy = 0; l.amBoden = false; l.tot = false; l.ziel = -1; l.vor = -1;
    l.ankerX = wesen.pos.x; l.ankerZ = wesen.pos.z; l.ankerRest = ANKER_TAKT;
    l.start = zustand.zeit; l.weg = 0;
    l.vorPos.x = wesen.pos.x; l.vorPos.y = wesen.pos.y; l.vorPos.z = wesen.pos.z;
    aktive.push(l);
    oeffentlich.push(l.eintrag);

    if (haken.beiStart) haken.beiStart(l);
    nStart.wesen = wesen; nStart.pos = wesen.pos;
    ereignisse.sende(E.LOCKVOGEL_START, nStart);
    return l;
  }

  /** Entfernt einen Lockvogel samt Wesen und Trefferkoerper. still: ohne Ereignis (Rundenende). */
  function beende(l, grund, still = false) {
    const i = aktive.indexOf(l);
    if (i < 0) return;
    aktive.splice(i, 1);
    const j = oeffentlich.indexOf(l.eintrag);
    if (j >= 0) oeffentlich.splice(j, 1);
    const wesen = l.wesen;
    nEnde.pos.x = wesen.pos.x; nEnde.pos.y = wesen.pos.y; nEnde.pos.z = wesen.pos.z;
    nEnde.grund = grund;
    schaden.entferne(wesen);
    if (haken.beiEnde) haken.beiEnde(l);
    l.wesen = null; l.eintrag = null; l.figur = null;
    lager.push(l);
    if (!still) ereignisse.sende(E.LOCKVOGEL_ENDE, nEnde);
  }

  /** Freie Strecke vom Lockvogel aus in eine waagerechte Richtung (hoechstens weit Meter), in halber Koerperhoehe. */
  function freieStrecke(l, dx, dz, weit) {
    const p = l.wesen.pos;
    von.x = p.x; von.y = p.y + l.wesen.hoehe * 0.5; von.z = p.z;
    richt.x = dx; richt.y = 0; richt.z = dz;
    const tr = kollision.strahl(von, richt, weit, optStrahl);
    return tr ? tr.distanz : weit;
  }

  /** Ist der Weg in Wunschrichtung wieder frei (ein Stueck voraus Platz fuer den Koerper, dahinter freie Bahn)? */
  function wunschFrei(l) {
    const w = l.wesen, L = konfig.fundstuecke.lockvogel;
    if (freieStrecke(l, l.wx, l.wz, 2.5) < 2.5) return false;
    // Der Koerper ab Stufenhoehe aufwaerts, 0,6 m voraus: Stufen bis 0,4 m steigt er, die zaehlen nicht.
    const unten = 0.42;
    probeHalb.x = L.halbBreite; probeHalb.y = (w.hoehe - unten) / 2; probeHalb.z = L.halbBreite;
    probe.x = w.pos.x + l.wx * 0.6; probe.y = w.pos.y + unten + probeHalb.y; probe.z = w.pos.z + l.wz * 0.6;
    return kollision.istFrei(probe, probeHalb, MASKE.FEST);
  }

  /** An einem Hindernis: daran entlang weiterlaufen. Trifft er es fast frontal, zur Seite abbiegen. */
  function lenkeAnWand(l, n) {
    const d = l.rx * n.x + l.rz * n.z;
    if (d >= -1e-3) return;
    let tx = l.rx - d * n.x, tz = l.rz - d * n.z;
    let laenge = Math.hypot(tx, tz);
    if (laenge < FRONTAL) {
      const links = freieStrecke(l, -n.z, n.x, 10), rechts = freieStrecke(l, n.z, -n.x, 10);
      if (!l.seiteFest) {
        // Erstes Hindernis: die freiere Seite, bei Gleichstand die ausgeloste.
        if (Math.abs(links - rechts) >= 0.5) l.seite = links > rechts ? 1 : -1;
        l.seiteFest = true;
      } else {
        // Danach dieselbe Hand, ausser dort ist gleich wieder Schluss.
        const eigene = l.seite > 0 ? links : rechts, andere = l.seite > 0 ? rechts : links;
        if (eigene < 1 && andere > eigene) l.seite = -l.seite;
      }
      tx = -n.z * l.seite; tz = n.x * l.seite; laenge = 1;
    }
    l.rx = tx / laenge; l.rz = tz / laenge;
    l.folgt = true;
    // Fuehrt das Ausweichen zurueck, ist das ab jetzt die Richtung (Ecke, Sackgasse).
    if (l.rx * l.wx + l.rz * l.wz < -0.5) { l.wx = l.rx; l.wz = l.rz; l.folgt = false; }
  }

  /** Festgefahren: einen sichtbaren Knoten des Wegnetzes ansteuern, sonst kehrtmachen. */
  function neuerKurs(l, knoten) {
    const pos = l.wesen.pos;
    if (knoten && knoten.length > 0) {
      let best = -1, bestWert = -Infinity;
      von.x = pos.x; von.y = pos.y + 0.6; von.z = pos.z;
      for (let i = 0; i < knoten.length; i++) {
        if (i === l.ziel) continue;
        const k = knoten[i];
        const dx = k.pos.x - pos.x, dz = k.pos.z - pos.z;
        const d = Math.hypot(dx, dz);
        if (d < 1.2 || d > 28 || Math.abs(k.pos.y - pos.y) > 2.5) continue;
        const wert = (dx * l.rx + dz * l.rz) / d - d * 0.05 + zufall() * 0.3;
        if (wert <= bestWert) continue;
        nach.x = k.pos.x; nach.y = k.pos.y + 0.6; nach.z = k.pos.z;
        if (!kollision.sichtlinie(von, nach, MASKE.FEST)) continue;
        best = i; bestWert = wert;
      }
      if (best >= 0) { l.vor = l.ziel; l.ziel = best; l.folgt = false; return; }
    }
    const winkel = l.seite * (Math.PI * 0.5 + zufall() * Math.PI * 0.5);
    const c = Math.cos(winkel), sn = Math.sin(winkel);
    const rx = l.rx * c - l.rz * sn, rz = l.rx * sn + l.rz * c;
    l.rx = rx; l.rz = rz; l.wx = rx; l.wz = rz;
    l.folgt = false; l.seiteFest = false;
    l.ziel = -1;
    l.seite = -l.seite;
  }

  /** Am Knoten angekommen: den Nachbarn waehlen, der am besten zur Laufrichtung passt (nicht zurueck). */
  function waehleNachbar(l, knoten) {
    const k = knoten[l.ziel];
    let best = -1, bestWert = -Infinity;
    const nachbarn = k.nachbarn || [];
    for (let i = 0; i < nachbarn.length; i++) {
      const id = nachbarn[i];
      const n = knoten[id];
      if (!n || id === l.vor || id === l.ziel) continue;
      const dx = n.pos.x - k.pos.x, dz = n.pos.z - k.pos.z;
      const d = Math.hypot(dx, dz) || 1;
      const wert = (dx * l.rx + dz * l.rz) / d + zufall() * 0.5;
      if (wert > bestWert) { bestWert = wert; best = id; }
    }
    if (best < 0 && l.vor >= 0 && knoten[l.vor]) best = l.vor;
    l.vor = l.ziel;
    l.ziel = best;
    if (best < 0) { l.wx = l.rx; l.wz = l.rz; l.folgt = false; }
  }

  function bewegeEinen(l, dt) {
    const L = konfig.fundstuecke.lockvogel;
    const w = l.wesen, pos = w.pos;
    l.vorPos.x = pos.x; l.vorPos.y = pos.y; l.vorPos.z = pos.z;

    const knoten = wegknoten();
    if (l.ziel >= 0) {
      // Kurs auf den Wegknoten halten.
      if (!knoten || !knoten[l.ziel]) { l.ziel = -1; l.wx = l.rx; l.wz = l.rz; }
      else {
        let k = knoten[l.ziel];
        if (Math.hypot(k.pos.x - pos.x, k.pos.z - pos.z) < 0.6) {
          waehleNachbar(l, knoten);
          k = l.ziel >= 0 ? knoten[l.ziel] : null;
        }
        if (k) {
          const dx = k.pos.x - pos.x, dz = k.pos.z - pos.z;
          const d = Math.hypot(dx, dz);
          if (d > 1e-4) { l.rx = dx / d; l.rz = dz / d; }
        }
      }
    } else if (l.folgt && wunschFrei(l)) {
      l.rx = l.wx; l.rz = l.wz; l.folgt = false;
    }

    const g = konfig.gegner.schwerkraft || konfig.bewegung.schwerkraft || 28;
    l.vy -= g * dt;
    if (l.vy < -50) l.vy = -50;
    halb.x = L.halbBreite; halb.y = w.hoehe / 2; halb.z = L.halbBreite;
    mitte.x = pos.x; mitte.y = pos.y + halb.y; mitte.z = pos.z;
    const soll = L.tempo * dt;
    delta.x = l.rx * soll; delta.y = l.vy * dt; delta.z = l.rz * soll;
    optBewege.stufe = l.amBoden ? 0.4 : 0;
    optBewege.haftung = l.amBoden ? 0.3 : 0;
    kollision.bewege(mitte, halb, delta, optBewege);

    pos.x = erg.mitte.x; pos.y = erg.mitte.y - halb.y; pos.z = erg.mitte.z;
    if (erg.boden) { l.vy = 0; l.amBoden = true; } else l.amBoden = false;
    if (erg.decke && l.vy > 0) l.vy = 0;
    if (erg.wand && l.ziel < 0) lenkeAnWand(l, erg.wandNormale);
    l.weg += Math.hypot(erg.bewegt.x, erg.bewegt.z);

    // Kommt er vom Fleck? Gemessen wird der Weg ueber ein halbe Sekunde, Zittern auf der Stelle zaehlt also nicht.
    l.ankerRest -= dt;
    if (l.ankerRest <= 0) {
      const d = Math.hypot(pos.x - l.ankerX, pos.z - l.ankerZ);
      if (d < L.tempo * ANKER_TAKT * ANKER_ANTEIL) neuerKurs(l, knoten);
      l.ankerX = pos.x; l.ankerZ = pos.z; l.ankerRest = ANKER_TAKT;
    }

    // Blick dreht weich in die Laufrichtung.
    const zielGier = Math.atan2(-l.rx, -l.rz);
    w.gier += winkelUnterschied(w.gier, zielGier) * (1 - Math.exp(-L.drehRate * dt));
    if (w.koerper.length > 0) kollision.setzeMitte(w.koerper[0], erg.mitte);

    const welt = ctx.module.welt;
    const tief = welt && welt.daten && Number.isFinite(welt.daten.todeshoehe) ? welt.daten.todeshoehe : konfig.welt.todeshoehe;
    if (pos.y < tief) l.tot = true;
  }

  /** Ein Simulationsschritt fuer alle Lockvoegel. */
  function schritt(dt) {
    for (let i = aktive.length - 1; i >= 0; i--) {
      const l = aktive[i];
      if (l.tot || l.wesen.leben.tot) { beende(l, 'zerstoert'); continue; }
      if (zustand.zeit >= l.eintrag.bis) { beende(l, 'zeit'); continue; }
      if (dt > 0) bewegeEinen(l, dt);
    }
  }

  /** Rundenende: alle weg, ohne Ereignisse. */
  function raeumeAb() {
    while (aktive.length > 0) beende(aktive[aktive.length - 1], 'zeit', true);
    oeffentlich.length = 0;
  }

  // Zerstoert: Trefferkoerper sofort abmelden. Die Listen raeumt der naechste eigene Schritt auf, damit niemandem,
  // der gerade ueber zustand.lockvoegel laeuft (gegner beim Zielen), die Liste unter den Haenden schrumpft.
  ereignisse.an(E.WESEN_TOT, (daten) => {
    const wesen = daten.wesen;
    if (!wesen || wesen.art !== 'lockvogel') return;
    for (const l of aktive) {
      if (l.wesen !== wesen) continue;
      l.tot = true;
      for (const k of wesen.koerper) kollision.entferne(k);
      wesen.koerper.length = 0;
      return;
    }
  });

  return { starte, schritt, raeumeAb, aktive };
}
