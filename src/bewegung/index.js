// Modul bewegung: Spielersteuerung aus der Ich-Sicht (ARCHITEKTUR.md, Abschnitt 10.1).
//
// Laufen, sprinten, springen, ducken, rutschen, Wandlauf, Dash, Greifhaken, Sprungfelder,
// Fluggeraete (Jetpack, Hoverboard, Raketenschuhe) mit gemeinsamer Energie, dazu das Kamera-Gefuehl
// (Sichtfeld weitet sich mit dem Tempo, Neigung im Wandlauf und beim Rutschen).
//
// Grundsaetze:
// - Die Simulation (erzeuge, starte, beende, schritt) laeuft ohne DOM und rechnet nur mit dem uebergebenen dt.
// - Schwung bleibt erhalten: Tempo ueber dem Lauftempo wird am Boden nur langsam abgebaut, in der Luft gar nicht.
//   Lenken dreht die Geschwindigkeit, ohne sie zu bremsen.
// - Bewegt wird nur ueber ctx.kollision.bewege. Die Geschwindigkeit an geblockten Achsen nimmt dieses Modul selbst weg.
// - In schritt und bild entstehen keine neuen Objekte (Ausnahme: kollision.wandNeben des Kerns liefert je Aufruf ein Ergebnis).

import {
  E, SCHICHT, MASKE, blickVektor, vorVektor, rechtsVektor, klemme, klemme01, mischeZahl, daempfe, GRAD,
} from '../kern/index.js';

export { ABSTIMMUNG } from './abstimmung.js';

/** Reihenfolge der Fluggeraete beim Wechseln. */
const GERAETE = ['jetpack', 'hoverboard', 'raketenschuhe'];

const v3 = () => ({ x: 0, y: 0, z: 0 });

export function erzeuge(ctx) {
  const { konfig, zustand, eingabe, kollision, schaden, ereignisse } = ctx;
  const s = zustand.spieler;
  const g = s.geschw;
  const S = konfig.spieler;
  // Abschnitte der Konfiguration: die Objekte bleiben dieselben, die Werte werden bei jedem Gebrauch gelesen.
  const B = konfig.bewegung, F = konfig.flug, K = konfig.kamera;

  // ---- Arbeitsobjekte (einmal angelegt, immer wiederverwendet) ----
  const halb = { x: S.halbBreite, y: S.hoehe / 2, z: S.halbBreite };
  const mitte = v3(), delta = v3(), vor = v3(), rechts = v3();
  const achse = { x: 0, y: 0 };
  const blick = { gier: 0, nick: 0 };
  const augeVorher = v3();
  const ergebnis = kollision.neuesBewegungsergebnis();
  const bewegeOpt = { maske: MASKE.FEST, aus: ergebnis, stufe: 0, haftung: 0 };
  const treffer = kollision.neuerTreffer();
  const strahlOpt = { maske: MASKE.FEST, aus: treffer };
  const wandOpt = { abstand: 0.4, maske: MASKE.FEST };
  const leer = {};
  const UNTEN = { x: 0, y: -1, z: 0 };
  const strahlStart = v3();
  const bereichMin = v3(), bereichMax = v3();
  const gefunden = [];
  const pruefMitte = v3(), pruefHalb = v3();
  const wandT = { x: 0, z: 0 };      // Laufrichtung entlang der Wand
  const dashR = v3();                // Richtung des laufenden Dashs

  // ---- Nutzlasten der Ereignisse (wiederverwendet, gelten nur waehrend des Aufrufs) ----
  const nSprung = { art: 'boden', pos: s.pos };
  const nLandung = { fallTempo: 0, pos: s.pos };
  const nSchritt = { pos: s.pos, sprint: false };
  const nRutschStart = { pos: s.pos, tempo: 0 };
  const nRutschEnde = { dauer: 0, strecke: 0 };
  const nWandStart = { seite: 'links', normale: s.wandlauf.normale, pos: s.pos };
  const nWandEnde = { dauer: 0, strecke: 0, absprung: false };
  const nDash = { richtung: dashR, pos: s.pos };
  const nHakenStart = { punkt: s.haken.punkt, koerper: null };
  const nHakenEnde = { dauer: 0 };
  const nHakenFehl = {};
  const nFeld = { pos: s.pos, impuls: null };
  const nFlugStart = { geraet: '' };
  const nFlugEnde = { geraet: '', grund: 'aus' };
  const nGeraet = { geraet: '', neu: false };
  const nAbsturz = { pos: s.pos };
  const nVersetzt = { pos: s.pos };
  const nHinweis = { text: '', dauer: 1.5 };

  // ---- Innerer Zustand ----
  let koyote = 0;                    // s, in denen ein Bodensprung noch gelingt
  let puffer = 0;                    // s, die ein Sprungwunsch vorgemerkt bleibt
  let sprungSteigt = false;          // Bodensprung im Steigen (fruehes Loslassen kuerzt ihn)
  let sprungZeit = 0;
  let sprungDiesenSchritt = false;
  let sprint = false;
  let augenhoehe = S.augenhoehe;     // geglaettete Augenhoehe ueber dem Fusspunkt
  let stufenGlatt = 0;               // Ausgleich fuer Stufen (Auge folgt weich)
  let landeZiel = 0, landeDruck = 0; // nur Darstellung: Einsinken nach der Landung (m/s Fallgeschwindigkeit)
  let fovPlus = 0;                   // Grad Zuschlag aus dem Tempo
  let rutschZeit = 0, rutschStrecke = 0, rutschSperre = 0, rutschSchubAb = 0;
  let wandZeit = 0, wandStrecke = 0, wandKoerper = null, wandLoslass = 0, wandEntlang = 0;
  let wandLetzte = null, wandSperreBis = 0;
  let wandBudgetKoerper = null, wandBudgetRest = 0;
  let wandKoyote = 0;
  let dashRest = 0, dashTempo = 0, dashVorTempo = 0, dashLade = 0, dashAmBoden = false;
  let hakenZeit = 0, hakenKoerper = null;
  let feldLetztes = null, feldSperre = 0;
  let schrittStrecke = 0;
  let flugGeraet = null;             // Geraet, das gerade fliegt
  let letzteNutzung = -1000;         // zustand.zeit des letzten Energieverbrauchs
  let luftSprungFrei = true;         // zweiter Sprung der Raketenschuhe
  let stossRest = 0;
  let abgestuerztGemeldet = false;
  let totAbgeraeumt = false;

  // Trefferkoerper des Spielers (Schicht SPIELER, nicht fest). Gehoert zur Grundlinie.
  const koerper = schaden.fuegeTrefferkoerperHinzu(s,
    { mitte: { x: 0, y: S.hoehe / 2, z: 0 }, halb }, { schicht: SCHICHT.SPIELER, zone: 'koerper' });

  // ------------------------------------------------------------------------------------------------
  // Kleine Helfer
  // ------------------------------------------------------------------------------------------------

  function setzeHoehe(geduckt) {
    s.geduckt = geduckt;
    s.hoehe = geduckt ? S.hoeheGeduckt : S.hoehe;
    halb.y = s.hoehe / 2;
  }

  function setzeMitte() {
    mitte.x = s.pos.x; mitte.y = s.pos.y + s.hoehe / 2; mitte.z = s.pos.z;
  }

  /** Ist ueber dem Fusspunkt Platz fuer die stehende Figur? */
  function kannStehen() {
    pruefHalb.x = S.halbBreite - 0.03; pruefHalb.z = S.halbBreite - 0.03; pruefHalb.y = (S.hoehe - 0.12) / 2;
    pruefMitte.x = s.pos.x; pruefMitte.z = s.pos.z; pruefMitte.y = s.pos.y + 0.12 + pruefHalb.y;
    return kollision.istFrei(pruefMitte, pruefHalb, MASKE.FEST, leer);
  }

  /** Liegt direkt unter den Fuessen fester Boden? (nur nach dem Versetzen gebraucht) */
  function stehtAufBoden() {
    pruefHalb.x = S.halbBreite - 0.03; pruefHalb.z = S.halbBreite - 0.03; pruefHalb.y = 0.1;
    pruefMitte.x = s.pos.x; pruefMitte.z = s.pos.z; pruefMitte.y = s.pos.y;
    return !kollision.istFrei(pruefMitte, pruefHalb, MASKE.FEST, leer);
  }

  function weltDaten() {
    const welt = ctx.module.welt;
    return welt ? welt.daten : null;
  }

  function laufBonus() {
    const d = konfig.waffen.daten[zustand.waffen.aktuell];
    return d && d.laufBonus > 0 ? d.laufBonus : 1;
  }

  function zoomFaktor() {
    return mischeZahl(1, zustand.waffen.zielFaktor, klemme01(zustand.waffen.zielen));
  }

  function rechneSichtfeld() {
    const zielen = klemme01(zustand.waffen.zielen);
    s.sichtfeldGrad = Math.min(K.sichtfeldMaxGrad,
      zustand.einstellungen.sichtfeldGrad * zoomFaktor() + fovPlus * (1 - zielen));
  }

  function hinweis(text, dauer) {
    nHinweis.text = text; nHinweis.dauer = dauer;
    ereignisse.sende(E.HINWEIS, nHinweis);
  }

  /** Auge, Blickvektor, Tempo und Trefferkoerper aus pos, gier und nick ableiten. */
  function schreibeAbgeleitetes() {
    s.auge.x = s.pos.x; s.auge.y = s.pos.y + augenhoehe + stufenGlatt; s.auge.z = s.pos.z;
    blickVektor(s.blick, s.gier, s.nick);
    s.tempo = Math.hypot(g.x, g.z);
    s.tempoAnteil = klemme01(s.tempo / B.tempoVoll);
    setzeMitte();
    kollision.setzeQuader(koerper, mitte, halb);
  }

  function wendeBlickAn() {
    eingabe.nimmBlick(blick);
    if (blick.gier === 0 && blick.nick === 0) return;
    const zoom = zoomFaktor();
    const grenze = K.nickGrenzeGrad * GRAD;
    s.gier += blick.gier * zoom;
    s.nick = klemme(s.nick + blick.nick * zoom, -grenze, grenze);
    blickVektor(s.blick, s.gier, s.nick);
  }

  /** Schub der Fluggeraete klingt unter der Decke der Karte aus (niemand fliegt aus der Arena). */
  function deckenFaktor() {
    const welt = weltDaten();
    if (!welt || !welt.grenzen) return 1;
    return klemme01((welt.grenzen.max.y + F.deckeUeberGrenze - s.pos.y) / F.deckeWeich);
  }

  // ------------------------------------------------------------------------------------------------
  // Zustandswechsel mit Ereignissen
  // ------------------------------------------------------------------------------------------------

  function beginneRutschen(tempo) {
    const R = B.rutschen;
    s.rutschen.aktiv = true;
    setzeHoehe(true);
    rutschZeit = 0; rutschStrecke = 0;
    if (zustand.zeit >= rutschSchubAb && tempo < R.maxTempo && tempo > 0.01) {
      const neu = Math.min(R.maxTempo, tempo + R.startSchub);
      g.x *= neu / tempo; g.z *= neu / tempo;
      rutschSchubAb = zustand.zeit + R.schubSperre;
    }
    nRutschStart.tempo = Math.hypot(g.x, g.z);
    ereignisse.sende(E.SPIELER_RUTSCHEN_START, nRutschStart);
  }

  function beendeRutschen() {
    if (!s.rutschen.aktiv) return;
    s.rutschen.aktiv = false;
    rutschSperre = B.rutschen.abklingzeit;
    nRutschEnde.dauer = rutschZeit; nRutschEnde.strecke = rutschStrecke;
    ereignisse.sende(E.SPIELER_RUTSCHEN_ENDE, nRutschEnde);
  }

  function beendeWandlauf(absprung) {
    if (!s.wandlauf.aktiv) return;
    s.wandlauf.aktiv = false;
    s.wandlauf.seite = null;
    wandLetzte = wandKoerper;
    wandSperreBis = zustand.zeit + B.wandlauf.sperreGleicheWand;
    wandKoyote = absprung ? 0 : B.wandlauf.koyote;
    nWandEnde.dauer = wandZeit; nWandEnde.strecke = wandStrecke; nWandEnde.absprung = absprung;
    ereignisse.sende(E.SPIELER_WANDLAUF_ENDE, nWandEnde);
  }

  function beendeDash() {
    if (!s.dash.aktiv) return;
    s.dash.aktiv = false;
    const ende = Math.max(B.dash.tempo * B.dash.endTempoAnteil, dashVorTempo);
    g.x = dashR.x * ende; g.z = dashR.z * ende;
  }

  function beendeHaken(mitSprung) {
    if (!s.haken.aktiv) return;
    s.haken.aktiv = false;
    s.haken.bereitAb = zustand.zeit + B.haken.abklingzeit;
    if (mitSprung) {
      let hoch = B.haken.endSprung;
      // Kantenhilfe: liegt die Oberkante des gegriffenen Koerpers knapp ueber den Fuessen, traegt der Schwung bis hinauf.
      if (hakenKoerper) {
        const fehlt = hakenKoerper.max.y - s.pos.y;
        if (fehlt > 0 && fehlt <= B.haken.kantenHilfe) hoch = Math.max(hoch, Math.sqrt(2 * B.schwerkraft * (fehlt + 0.35)));
      }
      if (g.y < hoch) g.y = hoch;
    }
    hakenKoerper = null;
    nHakenEnde.dauer = hakenZeit;
    ereignisse.sende(E.SPIELER_HAKEN_ENDE, nHakenEnde);
  }

  function flugStart(geraet) {
    if (s.flug.aktiv) return;
    s.flug.aktiv = true;
    flugGeraet = geraet;
    nFlugStart.geraet = geraet;
    ereignisse.sende(E.SPIELER_FLUG_START, nFlugStart);
  }

  function flugEnde(grund) {
    if (!s.flug.aktiv) return;
    s.flug.aktiv = false;
    nFlugEnde.geraet = flugGeraet; nFlugEnde.grund = grund;
    flugGeraet = null;
    stossRest = 0;
    ereignisse.sende(E.SPIELER_FLUG_ENDE, nFlugEnde);
    if (grund === 'leer') hinweis('Energie leer', 1.5);
  }

  function verbrauche(menge) {
    s.flug.energie -= menge;
    letzteNutzung = zustand.zeit;
    if (s.flug.energie <= 0) { s.flug.energie = 0; flugEnde('leer'); }
  }

  /** Bricht alles ab, was gerade laeuft (Versetzen, Rundenwechsel, Tod). Sendet die Ende-Ereignisse. */
  function brichAllesAb() {
    beendeRutschen();
    beendeWandlauf(false);
    wandKoyote = 0;
    s.dash.aktiv = false;
    beendeHaken(false);
    flugEnde('aus');
    puffer = 0; koyote = 0; sprungSteigt = false; stossRest = 0;
  }

  // ------------------------------------------------------------------------------------------------
  // Laufen am Boden und Lenken in der Luft
  // ------------------------------------------------------------------------------------------------

  /** Boden: unter dem Zieltempo zackig beschleunigen, darueber den Schwung halten und nur lenken. */
  function bodenBewegung(dt, wx, wz, wl, ziel) {
    const tempo = Math.hypot(g.x, g.z);
    if (wl > 0) {
      if (tempo > ziel + 0.5 && (g.x * wx + g.z * wz) > -0.3 * tempo) {
        const neu = Math.max(ziel, tempo - ((tempo - ziel) * B.schwungReibung + B.schwungAbbau) * dt);
        let rx = g.x / tempo + wx * B.schwungLenkung * dt, rz = g.z / tempo + wz * B.schwungLenkung * dt;
        const rl = Math.hypot(rx, rz);
        if (rl > 1e-6) { rx /= rl; rz /= rl; g.x = rx * neu; g.z = rz * neu; }
      } else {
        const dx = wx * ziel - g.x, dz = wz * ziel - g.z;
        const dl = Math.hypot(dx, dz), a = B.bodenBeschleunigung * dt;
        if (dl <= a) { g.x = wx * ziel; g.z = wz * ziel; } else { g.x += dx / dl * a; g.z += dz / dl * a; }
      }
    } else if (tempo > 0) {
      const ab = Math.max(tempo, B.stopTempo) * B.bodenReibung * dt;
      const f = Math.max(0, tempo - ab) / tempo;
      g.x *= f; g.z *= f;
    }
  }

  /**
   * Luft: Eingabe beschleunigt in Wunschrichtung, das Tempo waechst dabei aber nie ueber das vorhandene
   * (oder das Zieltempo) hinaus. So dreht Lenken den Schwung, ohne ihn zu bremsen. Nur Gegenlenken bremst.
   */
  function luftBewegung(dt, wx, wz, wl, beschleunigung, ziel) {
    if (wl <= 0) return;
    const vorher = Math.hypot(g.x, g.z);
    g.x += wx * beschleunigung * dt; g.z += wz * beschleunigung * dt;
    const grenze = Math.max(vorher, ziel);
    const nachher = Math.hypot(g.x, g.z);
    if (nachher > grenze) { const f = grenze / nachher; g.x *= f; g.z *= f; }
  }

  // ------------------------------------------------------------------------------------------------
  // Springen
  // ------------------------------------------------------------------------------------------------

  /** Bodensprung (auch in der Koyote-Zeit). Aus dem Rutschen bleibt das Tempo, dazu ein kleiner Zuschlag. */
  function springe() {
    if (s.geduckt && !kannStehen()) return false;      // unter einer niedrigen Decke geht es nicht hoch
    if (s.rutschen.aktiv) {
      const R = B.rutschen;
      beendeRutschen();
      const tempo = Math.hypot(g.x, g.z);
      if (tempo > 0.1 && tempo < R.maxTempo) {
        const neu = Math.min(R.maxTempo, tempo + R.sprungBonus);
        g.x *= neu / tempo; g.z *= neu / tempo;
      }
    }
    if (s.geduckt) setzeHoehe(false);
    if (g.y < B.sprungTempo) g.y = B.sprungTempo;
    puffer = 0; koyote = 0;
    s.amBoden = false;
    sprungSteigt = true; sprungZeit = 0; sprungDiesenSchritt = true;
    nSprung.art = 'boden';
    ereignisse.sende(E.SPIELER_SPRUNG, nSprung);
    return true;
  }

  /** Absprung von der Wand weg: das Tempo entlang der Wand bleibt, dazu Schub zur Seite und nach oben. */
  function wandSprung() {
    const W = B.wandlauf, n = s.wandlauf.normale;
    const dn = g.x * n.x + g.z * n.z;
    g.x += n.x * (W.absprungSeit - dn); g.z += n.z * (W.absprungSeit - dn);
    if (g.y < W.absprungHoch) g.y = W.absprungHoch;
    puffer = 0;
    sprungSteigt = false; sprungDiesenSchritt = true; luftSprungFrei = true;
    beendeWandlauf(true);
    wandKoyote = 0;
    nSprung.art = 'wand';
    ereignisse.sende(E.SPIELER_SPRUNG, nSprung);
  }

  // ------------------------------------------------------------------------------------------------
  // Rutschen
  // ------------------------------------------------------------------------------------------------

  function rutschSchritt(dt, wx, wz, wl, duckenHalt) {
    const R = B.rutschen;
    let tempo = Math.hypot(g.x, g.z);
    if (tempo > 1e-3) {
      let rx = g.x / tempo, rz = g.z / tempo;
      if (wl > 0) {
        rx += wx * R.lenkung * dt; rz += wz * R.lenkung * dt;
        const rl = Math.hypot(rx, rz);
        if (rl > 1e-6) { rx /= rl; rz /= rl; }
      }
      tempo *= Math.exp(-R.reibung * dt);
      g.x = rx * tempo; g.z = rz * tempo;
    }
    rutschZeit += dt;
    if (tempo < R.endTempo || rutschZeit >= R.maxDauer || (!duckenHalt && rutschZeit >= R.minDauer)) beendeRutschen();
  }

  // ------------------------------------------------------------------------------------------------
  // Wandlauf
  // ------------------------------------------------------------------------------------------------

  /** Nach dem Bewegen in der Luft: beginnt hier ein Wandlauf? */
  function pruefeWandlaufBeginn(wx, wz, wl, duckenHalt) {
    const W = B.wandlauf;
    if (s.amBoden || s.geduckt || duckenHalt) return;
    const tempo = Math.hypot(g.x, g.z);
    if (tempo < W.minTempo) return;
    setzeMitte();
    wandOpt.abstand = W.wandAbstand;
    const w = kollision.wandNeben(mitte, halb, wandOpt);
    if (!w) return;
    if (w.koerper === wandLetzte && zustand.zeit < wandSperreBis) return;
    if (w.koerper === wandBudgetKoerper && wandBudgetRest < W.minRest) return;
    const n = w.normale;
    if (wl > 0 && wx * n.x + wz * n.z > 0.6) return;            // der Spieler lenkt von der Wand weg
    if (g.x * n.x + g.z * n.z > 1.5) return;                   // er entfernt sich schon
    let tx = -n.z, tz = n.x;
    let entlang = g.x * tx + g.z * tz;
    if (entlang < 0) { tx = -tx; tz = -tz; entlang = -entlang; }
    if (entlang < W.minTempo * 0.7) return;                    // frontal gegen die Wand ist kein Wandlauf
    // Hoehe ueber dem Boden
    strahlStart.x = s.pos.x; strahlStart.y = s.pos.y + 0.2; strahlStart.z = s.pos.z;
    if (kollision.strahl(strahlStart, UNTEN, W.minHoeheUeberBoden + 0.2, strahlOpt)) return;

    s.wandlauf.aktiv = true;
    s.wandlauf.normale.x = n.x; s.wandlauf.normale.y = 0; s.wandlauf.normale.z = n.z;
    wandT.x = tx; wandT.z = tz;
    // Rechts von der Laufrichtung (tx, tz) liegt (-tz, tx). Die Wand liegt bei -normale.
    s.wandlauf.seite = (-n.x * -tz + -n.z * tx) > 0 ? 'rechts' : 'links';
    wandKoerper = w.koerper;
    wandZeit = 0; wandStrecke = 0; wandLoslass = 0;
    if (wandBudgetKoerper !== w.koerper) { wandBudgetKoerper = w.koerper; wandBudgetRest = W.maxDauer; }
    if (g.y < 0) g.y *= W.fallFaktorStart; else if (g.y > W.maxSteigTempo) g.y = W.maxSteigTempo;
    sprungSteigt = false; luftSprungFrei = true; wandKoyote = 0;
    if (s.flug.aktiv) flugEnde('aus');
    nWandStart.seite = s.wandlauf.seite;
    ereignisse.sende(E.SPIELER_WANDLAUF_START, nWandStart);
  }

  /** Ein Schritt an der Wand. Liefert false, wenn der Wandlauf in diesem Schritt endet. */
  function wandlaufSchritt(dt, wx, wz, wl, duckenNeu) {
    const W = B.wandlauf, n = s.wandlauf.normale;
    if (puffer > 0) { wandSprung(); return false; }
    if (duckenNeu) {                                             // fallen lassen
      g.x += n.x * 2; g.z += n.z * 2;
      beendeWandlauf(false); wandKoyote = 0;
      return false;
    }
    setzeMitte();
    wandOpt.abstand = W.wandAbstand + 0.15;
    const w = kollision.wandNeben(mitte, halb, wandOpt);
    if (!w || w.normale.x !== n.x || w.normale.z !== n.z) { beendeWandlauf(false); return false; }
    wandKoerper = w.koerper;
    wandZeit += dt; wandBudgetRest -= dt;
    if (wandBudgetRest <= 0) { beendeWandlauf(false); return false; }
    if (wl > 0 && wx * n.x + wz * n.z > 0.7) {
      wandLoslass += dt;
      if (wandLoslass >= W.loslassZeit) { beendeWandlauf(false); return false; }
    } else {
      wandLoslass = 0;
    }
    let entlang = g.x * wandT.x + g.z * wandT.z;
    if (entlang < W.tempo) entlang = Math.min(W.tempo, entlang + W.beschleunigung * dt);
    else entlang = Math.max(W.tempo, entlang - W.abbau * dt);
    if (wl > 0 && wx * wandT.x + wz * wandT.z < -0.6) {          // gegen die Laufrichtung: abbremsen
      entlang -= (W.beschleunigung + 25) * dt;
      if (entlang < 2) { beendeWandlauf(false); return false; }
    }
    wandEntlang = entlang;
    const haft = w.abstand > 0.02 ? W.haftTempo : 0.2;
    g.x = wandT.x * entlang - n.x * haft; g.z = wandT.z * entlang - n.z * haft;
    // Senkrecht: erst klingt das Steigen ab, im letzten Teil sinkt man langsam (stark gesenkte Schwerkraft).
    const verbraucht = 1 - wandBudgetRest / W.maxDauer;
    const sink = B.schwerkraft * W.schwerkraftFaktor * klemme01((verbraucht - W.sinkAb) / (1 - W.sinkAb));
    g.y = daempfe(g.y, -sink, W.steigDaempfung, dt);
    return true;
  }

  // ------------------------------------------------------------------------------------------------
  // Dash
  // ------------------------------------------------------------------------------------------------

  function starteDash(wx, wz, wl) {
    const D = B.dash;
    s.dash.ladungen--;
    s.dash.aktiv = true;
    s.dash.zuletzt = zustand.zeit;
    dashRest = D.dauer;
    if (wl > 0) { dashR.x = wx; dashR.z = wz; } else { dashR.x = vor.x; dashR.z = vor.z; }
    dashR.y = 0;
    dashVorTempo = Math.max(0, g.x * dashR.x + g.z * dashR.z);
    dashTempo = Math.max(D.tempo, dashVorTempo);
    dashAmBoden = s.amBoden;
    beendeRutschen();
    beendeWandlauf(false);
    wandKoyote = 0;
    if (s.geduckt && kannStehen()) setzeHoehe(false);
    sprungSteigt = false;
    ereignisse.sende(E.SPIELER_DASH, nDash);
  }

  function ladeDash(dt) {
    const D = B.dash;
    if (s.dash.ladungen >= D.ladungen) { dashLade = 0; return; }
    dashLade += dt;
    if (dashLade >= D.aufladezeit) { s.dash.ladungen++; dashLade = 0; }
  }

  // ------------------------------------------------------------------------------------------------
  // Greifhaken
  // ------------------------------------------------------------------------------------------------

  function wirfHaken() {
    const H = B.haken;
    const tr = kollision.strahl(s.auge, s.blick, H.reichweite, strahlOpt);
    if (!tr || !tr.koerper || tr.koerper.haken !== true || tr.distanz < H.minAbstand) {
      s.haken.bereitAb = zustand.zeit + H.fehlSperre;
      ereignisse.sende(E.SPIELER_HAKEN_FEHL, nHakenFehl);
      return;
    }
    s.haken.aktiv = true;
    s.haken.punkt.x = tr.punkt.x; s.haken.punkt.y = tr.punkt.y; s.haken.punkt.z = tr.punkt.z;
    hakenKoerper = tr.koerper;
    hakenZeit = 0;
    beendeRutschen();
    beendeWandlauf(false);
    wandKoyote = 0;
    if (s.geduckt && kannStehen()) setzeHoehe(false);
    if (s.amBoden) {                                             // loest vom Boden
      s.amBoden = false; koyote = 0;
      if (g.y < 2.5) g.y = 2.5;
    }
    sprungSteigt = false; luftSprungFrei = true;
    nHakenStart.koerper = tr.koerper;
    ereignisse.sende(E.SPIELER_HAKEN_START, nHakenStart);
    nHakenStart.koerper = null;
  }

  /** Zug zum Hakenpunkt. Liefert false, wenn der Haken in diesem Schritt loest. */
  function hakenSchritt(dt, wx, wz, wl) {
    const H = B.haken, p = s.haken.punkt;
    if (!hakenKoerper || !hakenKoerper.aktiv) { beendeHaken(false); return false; }
    const zx = p.x - s.pos.x, zy = p.y - (s.pos.y + s.hoehe * 0.6), zz = p.z - s.pos.z;
    const dist = Math.sqrt(zx * zx + zy * zy + zz * zz);
    hakenZeit += dt;
    if (dist < H.loeseAbstand) { beendeHaken(true); return false; }
    if (hakenZeit >= H.maxDauer) { beendeHaken(false); return false; }
    const rx = zx / dist, ry = zy / dist, rz = zz / dist;
    g.x += rx * H.zug * dt; g.y += ry * H.zug * dt; g.z += rz * H.zug * dt;
    // Tempo quer zum Seil klingt ab, das Tempo zum Ziel bleibt.
    const entlang = g.x * rx + g.y * ry + g.z * rz;
    const f = Math.exp(-H.querDaempfung * dt);
    g.x = rx * entlang + (g.x - rx * entlang) * f;
    g.y = ry * entlang + (g.y - ry * entlang) * f;
    g.z = rz * entlang + (g.z - rz * entlang) * f;
    luftBewegung(dt, wx, wz, wl, B.luftBeschleunigung * 0.5, B.sprintTempo);
    const tempo = Math.sqrt(g.x * g.x + g.y * g.y + g.z * g.z);
    if (tempo > H.maxTempo) { const k = H.maxTempo / tempo; g.x *= k; g.y *= k; g.z *= k; }
    return true;
  }

  // ------------------------------------------------------------------------------------------------
  // Fluggeraete
  // ------------------------------------------------------------------------------------------------

  function ladeEnergie(dt) {
    if (s.flug.aktiv || s.flug.energie >= F.energieMax) return;
    if (zustand.zeit - letzteNutzung < F.aufladeVerzoegerung) return;
    s.flug.energie = Math.min(F.energieMax, s.flug.energie + F.aufladung * dt);
  }

  function wechsleGeraet() {
    const i = GERAETE.indexOf(s.flug.gewaehlt);
    for (let n = 1; n <= GERAETE.length; n++) {
      const k = GERAETE[(i + n + GERAETE.length) % GERAETE.length];
      if (!s.flug.geraete[k] || k === s.flug.gewaehlt) continue;
      flugEnde('aus');
      s.flug.gewaehlt = k;
      nGeraet.geraet = k; nGeraet.neu = false;
      ereignisse.sende(E.SPIELER_FLUGGERAET, nGeraet);
      return;
    }
  }

  function schalteBoard() {
    if (s.flug.gewaehlt !== 'hoverboard') {
      if (s.flug.geraete.hoverboard) {
        const taste = konfig.eingabe.tasten.fluggeraetWechsel[0];
        hinweis('Erst mit ' + (konfig.eingabe.tastenNamen[taste] || taste) + ' das Hoverboard wählen', 2);
      }
      return;
    }
    if (s.flug.aktiv && flugGeraet === 'hoverboard') { flugEnde('aus'); return; }
    if (s.flug.energie < F.mindestStart) { hinweis('Energie leer', 1.5); return; }
    if (s.geduckt && !s.rutschen.aktiv && !kannStehen()) return;   // unter einer niedrigen Decke passt das Brett nicht
    beendeRutschen();
    beendeWandlauf(false);
    wandKoyote = 0;
    if (s.geduckt && kannStehen()) setzeHoehe(false);
    flugStart('hoverboard');
    s.amBoden = false; koyote = 0; sprungSteigt = false;
  }

  /** Hoehe des Fusspunkts ueber dem Boden unter (pos + dx, dz), Infinity ohne Boden in Reichweite. */
  function bodenAbstand(dx, dz, reichweite) {
    strahlStart.x = s.pos.x + dx; strahlStart.y = s.pos.y + 0.6; strahlStart.z = s.pos.z + dz;
    const tr = kollision.strahl(strahlStart, UNTEN, reichweite + 0.6, strahlOpt);
    return tr ? tr.distanz - 0.6 : Infinity;
  }

  /** Ein Schritt auf dem Hoverboard. Liefert false, wenn die Energie in diesem Schritt ausgeht. */
  function boardSchritt(dt, wx, wz, wl, springenHalt, duckenHalt) {
    const G = F.geraete.hoverboard;
    verbrauche(G.verbrauch * dt);
    if (!s.flug.aktiv) return false;
    const tempo = Math.hypot(g.x, g.z);
    if (wl > 0) {
      if (tempo > G.tempo + 0.5 && g.x * wx + g.z * wz > 0) {
        const neu = Math.max(G.tempo, tempo - (tempo - G.tempo) * G.abbau * dt);
        let rx = g.x / tempo + wx * G.lenkung * dt, rz = g.z / tempo + wz * G.lenkung * dt;
        const rl = Math.hypot(rx, rz);
        if (rl > 1e-6) { g.x = rx / rl * neu; g.z = rz / rl * neu; }
      } else {
        const dx = wx * G.tempo - g.x, dz = wz * G.tempo - g.z;
        const dl = Math.hypot(dx, dz), a = G.beschleunigung * dt;
        if (dl <= a) { g.x = wx * G.tempo; g.z = wz * G.tempo; } else { g.x += dx / dl * a; g.z += dz / dl * a; }
      }
    } else {
      const f = Math.exp(-G.bremse * dt);
      g.x *= f; g.z *= f;
    }
    // Hoehe: ohne Eingabe haelt das Brett die Hoehe, Springen steigt, Ducken sinkt bis zur Schwebehoehe.
    // Dicht ueber dem Boden zieht es das Brett auf die Schwebehoehe. Hindernisse voraus heben es rechtzeitig.
    const reichweite = G.schwebeHoehe + 2.5;
    let ueber = bodenAbstand(0, 0, reichweite);
    if (tempo > 1) {
      let voraus = bodenAbstand(g.x * G.vorausZeit * 0.4, g.z * G.vorausZeit * 0.4, reichweite);
      if (voraus < ueber) ueber = voraus;
      voraus = bodenAbstand(g.x * G.vorausZeit, g.z * G.vorausZeit, reichweite);
      if (voraus < ueber) ueber = voraus;
    }
    const feder = ueber < Infinity ? klemme((G.schwebeHoehe - ueber) * G.federRate, -G.steigTempo, G.federMax) : -Infinity;
    let zielVy = 0;
    if (springenHalt) zielVy = Math.max(G.steigTempo * deckenFaktor(), feder);
    else if (duckenHalt) zielVy = Math.max(-G.steigTempo, feder);
    else if (ueber < G.schwebeHoehe + G.bodenNah) zielVy = feder;
    g.y = daempfe(g.y, zielVy, G.vertikalRate, dt);
    return true;
  }

  /** Jetpack und Raketenschuhe in der Luft. Liefert zusaetzliche Beschleunigung zur Seite in m/s2. */
  function flugInLuft(dt, springenHalt, springenNeu) {
    const wahl = s.flug.gewaehlt;
    if (wahl === 'jetpack') {
      const J = F.geraete.jetpack;
      const will = springenHalt && s.luftZeit >= F.startVerzoegerung && !sprungDiesenSchritt;
      if (will && !s.flug.aktiv && s.flug.energie >= F.mindestStart) flugStart('jetpack');
      if (s.flug.aktiv && flugGeraet === 'jetpack') {
        if (!will) { flugEnde('aus'); return 0; }
        const schub = J.schub * (g.y < 0 ? J.fallHilfe : 1) * deckenFaktor();
        if (g.y < J.maxSteigTempo) g.y = Math.min(J.maxSteigTempo, g.y + schub * dt);
        verbrauche(J.verbrauch * dt);
        return J.seitSchub;
      }
    } else if (wahl === 'raketenschuhe') {
      const R = F.geraete.raketenschuhe;
      if (springenNeu && !sprungDiesenSchritt && luftSprungFrei && s.flug.energie >= R.stossKosten) {
        if (g.y < R.stossTempo) g.y = R.stossTempo;
        luftSprungFrei = false;
        puffer = 0; sprungSteigt = false; sprungDiesenSchritt = true;
        nSprung.art = 'luft';
        ereignisse.sende(E.SPIELER_SPRUNG, nSprung);
        flugStart('raketenschuhe');
        stossRest = R.stossDauer;
        verbrauche(R.stossKosten);
      }
      const fliegt = s.flug.aktiv && flugGeraet === 'raketenschuhe';
      const gleiten = springenHalt && g.y < 0 && s.luftZeit >= F.startVerzoegerung
        && (fliegt ? s.flug.energie > 0 : s.flug.energie >= F.mindestStart);
      if (gleiten) {
        flugStart('raketenschuhe');
        // Ueber dem Gleittempo bremst der Schub den Fall, darunter haelt er das Gleittempo
        // (die Schwerkraft dieses Schritts kommt gleich danach dazu und wird hier vorweggenommen).
        if (g.y < -R.gleitFallTempo) g.y = daempfe(g.y, -R.gleitFallTempo, R.gleitRate, dt) + B.schwerkraft * dt;
        else g.y = Math.max(g.y + R.gleitSchub * dt, -R.gleitFallTempo + B.schwerkraft * dt);
        verbrauche(R.verbrauch * dt);
      } else if (fliegt && stossRest <= 0) {
        flugEnde('aus');
      }
      stossRest -= dt;
    }
    return 0;
  }

  // ------------------------------------------------------------------------------------------------
  // Boden und Luft
  // ------------------------------------------------------------------------------------------------

  function bodenSchritt(dt, wx, wz, wl, bonus, duckenHalt) {
    if (s.rutschen.aktiv) {
      rutschSchritt(dt, wx, wz, wl, duckenHalt);
    } else if (duckenHalt && !s.geduckt) {
      const tempo = Math.hypot(g.x, g.z);
      if (rutschSperre <= 0 && tempo >= B.rutschen.minTempo) beginneRutschen(tempo);
      else setzeHoehe(true);
    } else if (!duckenHalt && s.geduckt && kannStehen()) {
      setzeHoehe(false);
    }
    if (puffer > 0 && koyote > 0 && springe()) return;
    if (!s.rutschen.aktiv) {
      const ziel = s.geduckt ? B.duckTempo : (sprint ? B.sprintTempo : B.laufTempo) * bonus;
      bodenBewegung(dt, wx, wz, wl, ziel);
    }
  }

  function luftSchritt(dt, wx, wz, wl, bonus, springenHalt, springenNeu) {
    if (s.geduckt && kannStehen()) setzeHoehe(false);
    if (puffer > 0 && koyote > 0) springe();
    else if (puffer > 0 && wandKoyote > 0) wandSprung();
    // Kurzer Sprung: fruehes Loslassen kuerzt den Bodensprung.
    sprungZeit += dt;
    if (sprungSteigt) {
      if (g.y <= 0) sprungSteigt = false;
      else if (!springenHalt && sprungZeit >= B.sprungMinZeit) { g.y *= B.sprungAbbruch; sprungSteigt = false; }
    }
    const seitSchub = flugInLuft(dt, springenHalt, springenNeu);
    const ziel = (sprint || seitSchub > 0 ? B.sprintTempo : B.laufTempo) * bonus;
    luftBewegung(dt, wx, wz, wl, B.luftBeschleunigung + seitSchub, ziel);
  }

  // ------------------------------------------------------------------------------------------------
  // Nach dem Bewegen
  // ------------------------------------------------------------------------------------------------

  function pruefeSprungfelder() {
    bereichMin.x = s.pos.x - halb.x; bereichMin.y = s.pos.y; bereichMin.z = s.pos.z - halb.z;
    bereichMax.x = s.pos.x + halb.x; bereichMax.y = s.pos.y + s.hoehe; bereichMax.z = s.pos.z + halb.z;
    kollision.ueberlappend(bereichMin, bereichMax, SCHICHT.AUSLOESER, gefunden);
    for (let i = 0; i < gefunden.length; i++) {
      const k = gefunden[i];
      if (k.art !== 'sprungfeld') continue;
      if (k === feldLetztes && feldSperre > 0) continue;
      const impuls = (k.daten && k.daten.impuls) || B.sprungfeld.standardImpuls;
      g.x += impuls.x; g.y = impuls.y; g.z += impuls.z;
      s.amBoden = false; koyote = 0;
      sprungSteigt = false; luftSprungFrei = true;
      s.dash.aktiv = false;
      beendeRutschen();
      beendeWandlauf(false);
      wandKoyote = 0;
      feldLetztes = k; feldSperre = B.sprungfeld.sperre;
      nFeld.impuls = impuls;
      ereignisse.sende(E.SPIELER_SPRUNGFELD, nFeld);
      nFeld.impuls = null;
      break;
    }
    gefunden.length = 0;
  }

  /** Sicherheitsnetz fuer Flieger: knapp ausserhalb der Kartengrenzen steht eine unsichtbare Wand. */
  function halteInGrenzen() {
    const welt = weltDaten();
    if (!welt || !welt.grenzen) return;
    const min = welt.grenzen.min, max = welt.grenzen.max, r = F.randZugabe;
    if (s.pos.x < min.x - r) { s.pos.x = min.x - r; if (g.x < 0) g.x = 0; }
    else if (s.pos.x > max.x + r) { s.pos.x = max.x + r; if (g.x > 0) g.x = 0; }
    if (s.pos.z < min.z - r) { s.pos.z = min.z - r; if (g.z < 0) g.z = 0; }
    else if (s.pos.z > max.z + r) { s.pos.z = max.z + r; if (g.z > 0) g.z = 0; }
  }

  function pruefeAbsturz() {
    const welt = weltDaten();
    if (!welt || abgestuerztGemeldet || !(s.pos.y < welt.todeshoehe)) return;
    abgestuerztGemeldet = true;
    ereignisse.sende(E.SPIELER_ABGESTUERZT, nAbsturz);   // modi entscheidet die Folge (und versetzt meist)
  }

  /** Bewegt den Quader und nimmt die Geschwindigkeit an geblockten Achsen weg. */
  function bewege(dt, stufe, haftung) {
    setzeMitte();
    delta.x = g.x * dt; delta.y = g.y * dt; delta.z = g.z * dt;
    bewegeOpt.stufe = stufe; bewegeOpt.haftung = haftung;
    kollision.bewege(mitte, halb, delta, bewegeOpt);
    s.pos.x = ergebnis.mitte.x; s.pos.y = ergebnis.mitte.y - s.hoehe / 2; s.pos.z = ergebnis.mitte.z;
    if (ergebnis.boden && g.y < 0) g.y = 0;
    if (ergebnis.decke && g.y > 0) g.y = 0;
    if (ergebnis.wand) {
      const n = ergebnis.wandNormale;
      const hinein = g.x * n.x + g.z * n.z;
      if (hinein < 0) { g.x -= n.x * hinein; g.z -= n.z * hinein; }
    }
  }

  function schreibeKamera(dt, boardAn, tot) {
    const augeZiel = tot ? K.todAugenhoehe : (s.geduckt ? S.augenhoeheGeduckt : S.augenhoehe);
    augenhoehe = daempfe(augenhoehe, augeZiel, B.augenRate, dt);
    let neigung = 0;
    if (tot) neigung = K.todNeigungGrad * GRAD;
    else if (s.wandlauf.aktiv) neigung = (s.wandlauf.seite === 'rechts' ? 1 : -1) * B.wandlauf.neigungGrad * GRAD;
    else if (s.rutschen.aktiv) neigung = K.rutschNeigungGrad * GRAD;
    else if (boardAn) neigung = -achse.x * K.boardNeigungGrad * GRAD;
    else if (s.amBoden) neigung = -achse.x * K.seitNeigungGrad * GRAD;
    s.rollen = daempfe(s.rollen, neigung, K.neigungRate, dt);
    const a = klemme01(Math.hypot(g.x, g.z) / B.tempoVoll);
    const plus = K.sichtfeldTempoPlusGrad * a * (0.5 + 0.5 * a) + (s.dash.aktiv ? K.sichtfeldDashPlusGrad : 0);
    fovPlus = daempfe(fovPlus, plus, K.sichtfeldRate, dt);
    rechneSichtfeld();
  }

  // ------------------------------------------------------------------------------------------------
  // Lebenszyklus
  // ------------------------------------------------------------------------------------------------

  function setzePosition(pos, gier, nick) {
    brichAllesAb();
    s.pos.x = pos.x; s.pos.y = pos.y; s.pos.z = pos.z;
    g.x = 0; g.y = 0; g.z = 0;
    if (gier !== undefined) s.gier = gier;
    if (nick !== undefined) {
      const grenze = K.nickGrenzeGrad * GRAD;
      s.nick = klemme(nick, -grenze, grenze);
    }
    setzeHoehe(false);
    if (!kannStehen()) setzeHoehe(true);
    augenhoehe = s.geduckt ? S.augenhoeheGeduckt : S.augenhoehe;
    stufenGlatt = 0; landeZiel = 0; landeDruck = 0;
    s.amBoden = stehtAufBoden();
    s.luftZeit = 0;
    s.bewegungsart = s.amBoden ? (s.geduckt ? 'ducken' : 'stehen') : 'luft';
    luftSprungFrei = true;
    wandLetzte = null; wandBudgetKoerper = null;
    feldLetztes = null; feldSperre = 0;
    schrittStrecke = 0;
    abgestuerztGemeldet = false;
    schreibeAbgeleitetes();
    augeVorher.x = s.auge.x; augeVorher.y = s.auge.y; augeVorher.z = s.auge.z;
    ereignisse.sende(E.SPIELER_VERSETZT, nVersetzt);
  }

  function starte() {
    brichAllesAb();
    s.rollen = 0;
    s.wandlauf.aktiv = false; s.wandlauf.seite = null;
    s.wandlauf.normale.x = 0; s.wandlauf.normale.y = 0; s.wandlauf.normale.z = 0;
    s.rutschen.aktiv = false;
    s.dash.aktiv = false; s.dash.ladungen = B.dash.ladungen; s.dash.zuletzt = -1000;
    s.haken.aktiv = false; s.haken.bereitAb = 0;
    s.haken.punkt.x = 0; s.haken.punkt.y = 0; s.haken.punkt.z = 0;
    for (let i = 0; i < GERAETE.length; i++) s.flug.geraete[GERAETE[i]] = false;
    s.flug.gewaehlt = null; s.flug.aktiv = false; s.flug.energie = F.energieMax;
    flugGeraet = null; letzteNutzung = -1000;
    dashLade = 0; dashRest = 0;
    rutschSperre = 0; rutschSchubAb = 0;
    wandSperreBis = 0; wandBudgetRest = 0;
    fovPlus = 0; sprint = false;
    totAbgeraeumt = false;
    rechneSichtfeld();
    const welt = weltDaten();
    const start = welt && welt.spielerStart ? welt.spielerStart : null;
    if (start) setzePosition(start.pos, start.gier, 0);
    else setzePosition(s.pos, s.gier, 0);
  }

  function beende() {
    brichAllesAb();
    g.x = 0; g.y = 0; g.z = 0;
    s.rollen = 0;
    fovPlus = 0;
    rechneSichtfeld();
    schreibeAbgeleitetes();
    augeVorher.x = s.auge.x; augeVorher.y = s.auge.y; augeVorher.z = s.auge.z;
  }

  /** Toter Spieler: keine Eingabe, die Figur rutscht aus und faellt. */
  function schrittTot(dt) {
    if (!totAbgeraeumt) { totAbgeraeumt = true; brichAllesAb(); }
    achse.x = 0; achse.y = 0;
    if (s.amBoden) bodenBewegung(dt, 0, 0, 0, 0);
    g.y = Math.max(-B.fallTempoMax, g.y - B.schwerkraft * dt);
    const warAmBoden = s.amBoden;
    bewege(dt, warAmBoden ? B.stufenHoehe : 0, warAmBoden ? B.bodenHaftung : 0);
    s.amBoden = ergebnis.boden;
    s.luftZeit = s.amBoden ? 0 : s.luftZeit + dt;
    stufenGlatt = daempfe(stufenGlatt, 0, B.stufenGlaettung, dt);
    s.bewegungsart = s.amBoden ? 'stehen' : 'luft';
    schreibeKamera(dt, false, true);
    schreibeAbgeleitetes();
    pruefeAbsturz();
  }

  function schritt(dt) {
    if (!(dt > 0)) return;
    augeVorher.x = s.auge.x; augeVorher.y = s.auge.y; augeVorher.z = s.auge.z;
    if (s.leben.tot) { schrittTot(dt); return; }
    totAbgeraeumt = false;
    sprungDiesenSchritt = false;
    wendeBlickAn();

    // ---- Eingabe ----
    eingabe.achse(achse);
    vorVektor(vor, s.gier); rechtsVektor(rechts, s.gier);
    let wx = vor.x * achse.y + rechts.x * achse.x, wz = vor.z * achse.y + rechts.z * achse.x;
    const wl = Math.hypot(wx, wz);
    if (wl > 0) { wx /= wl; wz /= wl; }
    const springenHalt = eingabe.gedrueckt('springen'), springenNeu = eingabe.ebenGedrueckt('springen');
    const duckenHalt = eingabe.gedrueckt('ducken'), duckenNeu = eingabe.ebenGedrueckt('ducken');
    const bonus = laufBonus();
    sprint = eingabe.gedrueckt('sprinten') && achse.y > 0 && !s.geduckt;

    // ---- Zeitgeber ----
    koyote = s.amBoden ? B.koyoteZeit : koyote - dt;
    puffer = springenNeu ? B.sprungPuffer : puffer - dt;
    rutschSperre -= dt; feldSperre -= dt; wandKoyote -= dt;
    ladeDash(dt);
    ladeEnergie(dt);

    // ---- Geraete, Haken, Dash ----
    if (eingabe.ebenGedrueckt('fluggeraetWechsel')) wechsleGeraet();
    if (eingabe.ebenGedrueckt('fluggeraet')) schalteBoard();
    if (s.haken.aktiv) {
      if (!eingabe.gedrueckt('haken')) beendeHaken(false);
    } else if (eingabe.ebenGedrueckt('haken') && zustand.zeit >= s.haken.bereitAb) {
      wirfHaken();
    }
    if (s.dash.aktiv && dashRest <= 0) beendeDash();
    if (eingabe.ebenGedrueckt('dash') && !s.dash.aktiv && s.dash.ladungen > 0) starteDash(wx, wz, wl);

    // ---- Bewegungsart dieses Schritts: Geschwindigkeit fortschreiben ----
    // 0 Boden, 1 Luft, 2 Dash, 3 Haken, 4 Hoverboard, 5 Wandlauf
    let modus;
    if (s.dash.aktiv) {
      g.x = dashR.x * dashTempo; g.z = dashR.z * dashTempo;
      g.y = dashAmBoden ? -1 : 0;
      dashRest -= dt;
      modus = 2;
    } else if (s.haken.aktiv && hakenSchritt(dt, wx, wz, wl)) {
      g.y -= B.schwerkraft * B.haken.schwerkraftFaktor * dt;
      modus = 3;
    } else if (s.flug.aktiv && flugGeraet === 'hoverboard' && boardSchritt(dt, wx, wz, wl, springenHalt, duckenHalt)) {
      modus = 4;
    } else if (s.wandlauf.aktiv && wandlaufSchritt(dt, wx, wz, wl, duckenNeu)) {
      modus = 5;
    } else if (s.amBoden) {
      bodenSchritt(dt, wx, wz, wl, bonus, duckenHalt);
      g.y -= B.schwerkraft * dt;
      modus = s.amBoden ? 0 : 1;
    } else {
      luftSchritt(dt, wx, wz, wl, bonus, springenHalt, springenNeu);
      g.y -= B.schwerkraft * dt;
      modus = 1;
    }
    if (g.y < -B.fallTempoMax) g.y = -B.fallTempoMax;

    // ---- Bewegen ueber den Kollisionskern ----
    const warAmBoden = s.amBoden;
    const yVorher = s.pos.y;
    const fallTempo = -g.y;
    const amBodenModus = modus === 0 || (modus === 2 && dashAmBoden);
    bewege(dt,
      amBodenModus ? B.stufenHoehe : (modus === 1 && g.y <= 2 ? B.luftStufe : 0),
      amBodenModus && g.y <= 0 ? B.bodenHaftung : 0);
    const bewegt = Math.hypot(ergebnis.bewegt.x, ergebnis.bewegt.z);
    s.amBoden = modus === 4 ? false : ergebnis.boden;
    if (modus === 2 && dashAmBoden && !s.amBoden) dashAmBoden = false;   // ueber die Kante hinaus: waagerecht weiter

    if (s.amBoden && !warAmBoden) {
      luftSprungFrei = true; sprungSteigt = false;
      wandLetzte = null; wandBudgetKoerper = null; wandKoyote = 0;
      if (s.flug.aktiv && flugGeraet !== 'hoverboard') flugEnde('landung');
      if (fallTempo > B.landeTempoMin) {
        if (fallTempo > landeZiel) landeZiel = fallTempo;
        nLandung.fallTempo = fallTempo;
        ereignisse.sende(E.SPIELER_LANDUNG, nLandung);
      }
    }
    s.luftZeit = s.amBoden ? 0 : s.luftZeit + dt;

    // ---- Folgen der Bewegung ----
    if (s.rutschen.aktiv) {
      if (s.amBoden) rutschStrecke += bewegt; else beendeRutschen();
    }
    if (modus === 5 && s.wandlauf.aktiv) {
      wandStrecke += bewegt;
      const ist = ergebnis.bewegt.x * wandT.x + ergebnis.bewegt.z * wandT.z;
      if (s.amBoden || ist < wandEntlang * dt * 0.3) beendeWandlauf(false);   // gelandet oder vor einem Hindernis
    } else if (modus === 1) {
      pruefeWandlaufBeginn(wx, wz, wl, duckenHalt);
    }

    // Stufen: der Fusspunkt springt, das Auge folgt weich.
    if (ergebnis.gestiegen > 0) stufenGlatt -= ergebnis.gestiegen;
    else if (warAmBoden && s.amBoden && yVorher - s.pos.y > 0.04) stufenGlatt += yVorher - s.pos.y;
    stufenGlatt = klemme(daempfe(stufenGlatt, 0, B.stufenGlaettung, dt), -0.5, 0.5);

    if (modus !== 4) pruefeSprungfelder();
    halteInGrenzen();

    // Schritte am Boden
    if (modus === 0 && s.amBoden && !s.rutschen.aktiv) {
      schrittStrecke += bewegt;
      if (schrittStrecke >= B.schrittWeite) {
        schrittStrecke = schrittStrecke >= 2 * B.schrittWeite ? 0 : schrittStrecke - B.schrittWeite;
        nSchritt.sprint = sprint;
        ereignisse.sende(E.SPIELER_SCHRITT, nSchritt);
      }
    }

    // ---- Zustand fuer die anderen Module ----
    const boardAn = s.flug.aktiv && flugGeraet === 'hoverboard';
    const tempo = Math.hypot(g.x, g.z);
    if (s.dash.aktiv) s.bewegungsart = 'dash';
    else if (s.haken.aktiv) s.bewegungsart = 'haken';
    else if (boardAn) s.bewegungsart = 'hoverboard';
    else if (s.wandlauf.aktiv) s.bewegungsart = 'wandlauf';
    else if (s.flug.aktiv) s.bewegungsart = flugGeraet;
    else if (!s.amBoden) s.bewegungsart = 'luft';
    else if (s.rutschen.aktiv) s.bewegungsart = 'rutschen';
    else if (s.geduckt) s.bewegungsart = 'ducken';
    else if (tempo > 0.5) s.bewegungsart = sprint ? 'sprinten' : 'laufen';
    else s.bewegungsart = 'stehen';

    schreibeKamera(dt, boardAn, false);
    schreibeAbgeleitetes();
    pruefeAbsturz();
  }

  function bild(dtEcht, alpha) {
    if (zustand.phase === 'spiel' && !s.leben.tot) wendeBlickAn();
    // Einsinken nach der Landung: nur Darstellung, die Schuesse kommen weiter aus spieler.auge.
    landeZiel = daempfe(landeZiel, 0, K.landeRate, dtEcht);
    landeDruck = daempfe(landeDruck, landeZiel, 30, dtEcht);
    if (landeDruck < 0.01 && landeZiel < 0.01) { landeDruck = 0; landeZiel = 0; }
    const tiefe = Math.min(K.landeTiefeMax, landeDruck * K.landeTiefe);
    const nicken = Math.min(K.landeNickenMax, landeDruck * K.landeNicken / 10);
    const a = klemme01(alpha);
    const rig = ctx.kameraRig, kamera = ctx.kamera;
    rig.position.set(
      mischeZahl(augeVorher.x, s.auge.x, a),
      mischeZahl(augeVorher.y, s.auge.y, a) - tiefe,
      mischeZahl(augeVorher.z, s.auge.z, a));
    rig.rotation.set(s.nick - nicken, s.gier, s.rollen);
    if (Math.abs(kamera.fov - s.sichtfeldGrad) > 0.01) { kamera.fov = s.sichtfeldGrad; kamera.updateProjectionMatrix(); }
  }

  // ------------------------------------------------------------------------------------------------
  // Hoerer
  // ------------------------------------------------------------------------------------------------

  // Fluggeraet aus einer Truhe: Besitz setzen, waehlen, Energie fuellen.
  ereignisse.an(E.FUNDSTUECK_AUFGENOMMEN, (d) => {
    if (!d || d.typ !== 'fluggeraet' || GERAETE.indexOf(d.geraet) < 0) return;
    const geraet = d.geraet;
    const neu = !s.flug.geraete[geraet];
    if (s.flug.aktiv && flugGeraet !== geraet) flugEnde('aus');
    s.flug.geraete[geraet] = true;
    s.flug.gewaehlt = geraet;
    s.flug.energie = F.energieMax;
    nGeraet.geraet = geraet; nGeraet.neu = neu;
    ereignisse.sende(E.SPIELER_FLUGGERAET, nGeraet);
  });

  // Stirbt der Spieler, endet sofort alles, was laeuft (Flug, Haken, Rutschen, Wandlauf). modi beendet die Runde
  // oft im selben Aufruf, danach liefe kein Schritt mehr, der die Ende-Ereignisse senden koennte.
  ereignisse.an(E.WESEN_TOT, (d) => {
    if (!d || d.wesen !== s) return;
    totAbgeraeumt = true;
    brichAllesAb();
  });

  // Neues Grundsichtfeld sofort uebernehmen (auch im Menue, wo keine Schritte laufen).
  ereignisse.an(E.EINSTELLUNGEN_GEAENDERT, () => { rechneSichtfeld(); });

  return {
    name: 'bewegung',
    starte, beende, schritt, bild,
    setzePosition,
    /** Addiert einen Geschwindigkeitsimpuls in m/s. Bei v.y > 0 gilt der Spieler als in der Luft. */
    gibImpuls(v) {
      g.x += v.x; g.y += v.y; g.z += v.z;
      if (v.y > 0) {
        s.amBoden = false; koyote = 0; sprungSteigt = false;
        beendeRutschen();
      }
    },
    /** Dreht den Blick sofort um die Winkel in rad (Rueckstoss). nick bleibt begrenzt. */
    stossBlick(dGier, dNick) {
      const grenze = K.nickGrenzeGrad * GRAD;
      s.gier += dGier;
      s.nick = klemme(s.nick + dNick, -grenze, grenze);
      blickVektor(s.blick, s.gier, s.nick);
    },
  };
}
