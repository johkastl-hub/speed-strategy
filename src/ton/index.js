// Modul ton: alle Toene per WebAudio erzeugt, dazu Musik, die mit Tempo und Kombo schneller und voller wird.
// Hoert nur zu und schreibt nichts in den Spielzustand.
//
//   raum.js       Raumklang und Musiklage als reine Rechnung (auch kopflos)
//   klangwerk.js  die Klaenge selbst (braucht einen AudioContext)
//   musik.js      Schrittfolger der Musik (braucht einen AudioContext)
//   index.js      Ereignisse und Zustand in Klaenge uebersetzen
//
// Der AudioContext entsteht erst bei E.EINGABE_ERSTE_GESTE. Vorher und kopflos bleibt alles stumm:
// Die Klaenge werden dann nur gezaehlt (angefragt), damit sich die Zuordnung pruefen laesst.

import { E, anteil, klemme01 } from '../kern/index.js';
import { raumlage, musikLage } from './raum.js';
import { erzeugeKlangwerk } from './klangwerk.js';
import { erzeugeMusik } from './musik.js';

/** Eigene Abstimmwerte (ergaenzen KONFIG.ton). */
export const ABSTIMMUNG = {
  ton: {
    maxStimmen: 26,            // gleichzeitige Klaenge
    klangLaut: 0.9,            // Grundpegel der Klaenge
    musikLaut: 0.5,            // Grundpegel der Musik (mal einstellungen.musik)
    windLaut: 0.2,             // Fahrtwind bei vollem Tempo
    windAb: 0.3,               // tempoAnteil, ab dem der Fahrtwind einsetzt
    leiseFaktor: 0.4,          // Schuss mit Schalldaempfer
    zeitlupeTonhoehe: 0.6,     // Faktor auf die Tonhoehe bei Zeitskala 0
  },
};

export function erzeuge(ctx) {
  const z = ctx.zustand, s = z.spieler;
  const wert = (name, standard) => { const w = ctx.konfig.ton[name]; return w === undefined ? standard : w; };

  let kontext = null, werk = null, musik = null, bereit = false;
  let startFehler = null;      // falls der Ton nicht starten konnte: der Grund (Pruefung im Browser)
  /** Wie oft welcher Klang verlangt wurde, auch solange der Ton noch stumm ist. */
  const angefragt = Object.create(null);
  /** Lautstaerken der Dauertoene, je Bild aus dem Zustand berechnet. */
  const dauer = { wind: 0, windHoehe: 1, rutschen: 0, rutschHoehe: 1, wandlauf: 0, wandlaufSeite: 0, jetpack: 0, hoverboard: 0, raketenschuhe: 0, haken: 0, truhe: 0, truheSeite: 0, truheId: null };
  const lageMusik = { bpm: 0, staerke: 0, dichte: 0, bass: 0, schlagwerk: 0, flaeche: 0, melodie: 0, boss: false, ruhig: true, verstimmung: 0 };
  const musikEin = { phase: 'menue', modus: null, wellenPhase: 'pause', tempoAnteil: 0, kombo: 0, zeitskala: 1 };
  const raum = { laut: 0, seite: 0, abstand: 0 };
  const optionen = { laut: 1, seite: 0, hoehe: 1, stufe: 0, dauer: 0 };
  const truhenOrt = { x: 0, y: 0, z: 0 };
  let tempoGlatt = 0;
  let kombo = 0;

  // ---- Klang ausloesen ----
  /**
   * @param {string} name   Klang aus dem Klangwerk
   * @param {number} [laut] Faktor
   * @param {{x:number,y:number,z:number}|null} [ort] Ort der Quelle fuer Raumklang, null = beim Hoerer
   * @param {number} [hoehe] Tonhoehenfaktor
   * @param {number} [stufe] Stufe fuer Klaenge, die mit der Zahl steigen
   * @param {number} [laenge] Dauer in s fuer Klaenge, die sich danach richten
   */
  function klang(name, laut = 1, ort = null, hoehe = 1, stufe = 0, laenge = 0) {
    angefragt[name] = (angefragt[name] || 0) + 1;
    if (!werk) return false;
    let seite = 0;
    if (ort) {
      raumlage(s.auge, s.blick, ort, wert('hoerweite', 60), raum);
      if (raum.laut <= 0.003) return false;
      laut *= raum.laut; seite = raum.seite;
    }
    optionen.laut = laut * wert('klangLaut', 0.9); optionen.seite = seite; optionen.hoehe = hoehe; optionen.stufe = stufe; optionen.dauer = laenge;
    return werk.spiele(name, optionen);
  }

  // ---- Ton starten (erst nach der ersten Eingabe) ----
  function wendeLautstaerkeAn() {
    if (!werk) return;
    const e = z.einstellungen;
    werk.setzeLautstaerke(klemme01(e.lautstaerke), klemme01(e.musik) * wert('musikLaut', 0.5));
  }

  function wendePhaseAn() {
    if (!werk) return;
    werk.setzeGedaempft(z.phase === 'pause');
    if (z.phase !== 'spiel') werk.stilleDauertoene();
  }

  /**
   * Legt den AudioContext an oder weckt ihn auf. Ohne Angabe nimmt er den des Browsers.
   * @param {Function} [Klasse] nur fuer Tests: eigener AudioContext
   * @returns {boolean} ob der Ton bereit ist
   */
  function starteTon(Klasse) {
    if (kontext) {
      if (kontext.state === 'suspended' && kontext.resume) { const p = kontext.resume(); if (p && p.catch) p.catch(() => {}); }
      return bereit;
    }
    const K = Klasse || (ctx.kopflos ? null : (globalThis.AudioContext || globalThis.webkitAudioContext || null));
    if (!K) return false;
    try {
      kontext = new K();
      werk = erzeugeKlangwerk(kontext, { maxStimmen: wert('maxStimmen', 26) });
      musik = erzeugeMusik(kontext, werk.musikBus, werk.rauschPuffer);
    } catch (f) {
      // Kein Ton ist kein Grund, das Spiel anzuhalten.
      kontext = null; werk = null; musik = null; bereit = false;
      startFehler = f;
      return false;
    }
    if (kontext.state === 'suspended' && kontext.resume) { const p = kontext.resume(); if (p && p.catch) p.catch(() => {}); }
    bereit = true;
    wendeLautstaerkeAn();
    wendePhaseAn();
    werk.setzeTonhoehe(tonhoeheAus(z.zeitskala));
    musik.starte();
    return true;
  }

  const tonhoeheAus = (skala) => { const t = wert('zeitlupeTonhoehe', 0.6); return t + (1 - t) * klemme01(skala); };

  // ---- Dauertoene aus dem Zustand ----
  /** Berechnet die Lautstaerken der Dauertoene in das Feld dauer (ohne WebAudio, auch kopflos). */
  function berechneDauer() {
    const imSpiel = z.phase === 'spiel' && !s.leben.tot;
    const t = imSpiel ? s.tempoAnteil : 0;
    const wind = imSpiel ? anteil(t, wert('windAb', 0.3), 1) : 0;
    dauer.wind = wind * Math.sqrt(wind) * wert('windLaut', 0.2);
    dauer.windHoehe = 0.8 + 2.2 * t;
    dauer.rutschen = imSpiel && s.rutschen.aktiv ? 0.22 + 0.3 * t : 0;
    dauer.rutschHoehe = 0.8 + 0.6 * t;
    dauer.wandlauf = imSpiel && s.wandlauf.aktiv ? 0.16 : 0;
    dauer.wandlaufSeite = s.wandlauf.seite === 'links' ? -0.55 : (s.wandlauf.seite === 'rechts' ? 0.55 : 0);
    const geraet = imSpiel && s.flug.aktiv ? s.flug.gewaehlt : null;
    dauer.jetpack = geraet === 'jetpack' ? 0.5 : 0;
    dauer.hoverboard = geraet === 'hoverboard' ? 0.3 + 0.2 * t : 0;
    dauer.raketenschuhe = geraet === 'raketenschuhe' ? 0.42 : 0;
    dauer.haken = imSpiel && s.haken.aktiv ? 0.13 : 0;

    // Summen der naechsten ungeoeffneten Truhe: ab truhe.summRadius leise, zur Truhe hin lauter, nach Richtung verschoben.
    dauer.truhe = 0; dauer.truheSeite = 0; dauer.truheId = null;
    if (imSpiel) {
      const truhen = z.fundstuecke.truhen, radius = ctx.konfig.fundstuecke.truhe.summRadius;
      let beste = null, bAbstand = radius;
      for (let i = 0; i < truhen.length; i++) {
        const tr = truhen[i];
        if (!tr || tr.offen) continue;
        const a = Math.hypot(tr.pos.x - s.auge.x, tr.pos.y + 0.5 - s.auge.y, tr.pos.z - s.auge.z);
        if (a < bAbstand) { bAbstand = a; beste = tr; }
      }
      if (beste) {
        truhenOrt.x = beste.pos.x; truhenOrt.y = beste.pos.y + 0.5; truhenOrt.z = beste.pos.z;
        raumlage(s.auge, s.blick, truhenOrt, radius, raum);
        dauer.truhe = (0.06 + 0.94 * raum.laut) * wert('truheSummen', { laut: 0.35 }).laut;
        dauer.truheSeite = raum.seite;
        dauer.truheId = beste.id;
      }
    }
    return dauer;
  }

  /** Berechnet die Musiklage aus dem Zustand (ohne WebAudio, auch kopflos). */
  function berechneMusik(dt) {
    const ziel = z.phase === 'spiel' && !s.leben.tot ? s.tempoAnteil : 0;
    tempoGlatt += (ziel - tempoGlatt) * Math.min(1, 1.6 * dt);
    musikEin.phase = z.phase; musikEin.modus = z.modus; musikEin.wellenPhase = z.runde.wellenPhase;
    musikEin.tempoAnteil = tempoGlatt; musikEin.kombo = z.runde.kombo.zahl; musikEin.zeitskala = z.zeitskala;
    return musikLage(musikEin, ctx.konfig.ton, lageMusik);
  }

  // ---- Ereignisse (bleiben fuer die Lebensdauer des Spiels angemeldet) ----
  const an = (name, fn) => ctx.ereignisse.an(name, fn);
  const ab18 = () => z.einstellungen.alter === 'ab18';

  an(E.EINGABE_ERSTE_GESTE, () => { if (!ctx.kopflos) starteTon(); });
  an(E.EINSTELLUNGEN_GEAENDERT, wendeLautstaerkeAn);
  an(E.PHASE_GEAENDERT, () => { if (kontext) starteTon(); wendePhaseAn(); });
  an(E.ZEITSKALA_GEAENDERT, (d) => { if (werk) werk.setzeTonhoehe(tonhoeheAus(d.ziel)); });
  an(E.WELT_GELADEN, () => { if (werk) werk.stilleDauertoene(); });
  an(E.RUNDE_START, () => { kombo = 0; klang('runde_start'); });
  an(E.RUNDE_ENDE, (d) => {
    const g = d.ergebnis ? d.ergebnis.grund : null;
    if (g === 'tod') klang('runde_ende_tod'); else if (g !== 'ziel') klang('runde_ende');
  });
  an(E.MENUE_KLICK, (d) => {
    if (kontext) starteTon();
    klang(d.art === 'wechsel' ? 'menue_wechsel' : (d.art === 'zurueck' ? 'menue_zurueck' : (d.art === 'start' ? 'menue_start' : 'menue_klick')));
  });

  // Schaden und Tod
  an(E.SCHADEN_ERLITTEN, (d) => {
    const ziel = d.ziel;
    if (!ziel) return;
    const hart = ab18();
    if (ziel === s) {
      klang(hart ? 'spieler_treffer_hart' : 'spieler_treffer', 0.6 + 0.6 * klemme01(d.menge / 40));
      return;
    }
    if (ziel.art === 'kiste') { klang('kiste_treffer', 1, d.punkt || ziel.pos); return; }
    if (d.quelle === s) {
      // Trefferbestaetigung fuer den Spieler: immer gut hoerbar, nicht raeumlich.
      if (!d.getoetet) klang(hart && ziel.art === 'gegner' ? 'treffer_hart' : 'treffer', 0.9, null, 0.9 + 0.2 * klemme01(d.menge / 60));
      if (d.zone === 'kopf') klang('kopftreffer');
      else if (d.zone === 'schwachstelle') klang('schwachstelle');
    } else {
      klang('treffer', 0.7, d.punkt || ziel.pos);
    }
  });
  an(E.WESEN_TOT, (d) => {
    const w = d.wesen;
    if (!w) return;
    if (w === s) { klang('spieler_tot'); return; }
    if (w.art === 'gegner' || w.art === 'dummy') {
      const name = ab18() && w.art === 'gegner' ? 'abschuss_hart' : 'abschuss';
      if (d.quelle === s) klang(name); else klang(name, 0.8, w.pos);
    }
  });
  an(E.WESEN_GEHEILT, (d) => { if (d.wesen === s) klang('heilung'); });
  an(E.KISTE_ZERSTOERT, (d) => { klang('kiste', 1, d.pos); });

  // Bewegung
  an(E.SPIELER_SCHRITT, (d) => { klang('schritt', wert('schrittLaut', 0.25) * (d.sprint ? 1.3 : 1), null, d.sprint ? 1.15 : 1); });
  an(E.SPIELER_SPRUNG, (d) => { klang(d.art === 'wand' ? 'wandsprung' : (d.art === 'luft' ? 'luftsprung' : 'sprung')); });
  an(E.SPIELER_LANDUNG, (d) => { const st = anteil(d.fallTempo || 0, 3, 28); if (st > 0.02) klang('landung', 0.35 + 0.8 * st); });
  an(E.SPIELER_RUTSCHEN_START, () => { klang('rutschen_start'); });
  an(E.SPIELER_RUTSCHEN_ENDE, () => { klang('rutschen_ende'); });
  an(E.SPIELER_WANDLAUF_START, () => { klang('wandlauf_start'); });
  an(E.SPIELER_WANDLAUF_ENDE, () => { klang('wandlauf_ende'); });
  an(E.SPIELER_DASH, () => { klang('dash'); });
  an(E.SPIELER_HAKEN_START, () => { klang('haken_start'); });
  an(E.SPIELER_HAKEN_ENDE, () => { klang('haken_ende'); });
  an(E.SPIELER_HAKEN_FEHL, () => { klang('haken_fehl'); });
  an(E.SPIELER_SPRUNGFELD, () => { klang('sprungfeld'); });
  an(E.SPIELER_FLUG_START, () => { klang('flug_start'); });
  an(E.SPIELER_FLUG_ENDE, (d) => { klang(d.grund === 'leer' ? 'flug_leer' : 'flug_ende'); });
  an(E.SPIELER_FLUGGERAET, (d) => { klang(d.neu ? 'fluggeraet_neu' : 'fluggeraet_wahl'); });

  // Waffen
  an(E.WAFFE_SCHUSS, (d) => {
    if (d.leise) { klang('schuss_leise', wert('leiseFaktor', 0.4) / 0.4); return; }
    const name = 'schuss_' + d.waffe;
    klang(werk && !werk.kennt(name) ? 'schuss_pistole' : name);
  });
  an(E.WAFFE_LEER, () => { klang('leer'); });
  an(E.WAFFE_NACHLADEN, (d) => { klang('nachladen', 1, null, 1, 0, d.dauer || 1); });
  an(E.WAFFE_NACHGELADEN, () => { klang('nachgeladen'); });
  an(E.WAFFE_GEWECHSELT, () => { klang('wechsel'); });
  an(E.WAFFE_MESSER, (d) => { klang(d.getroffen ? 'messer_treffer' : 'messer'); });
  an(E.WAFFE_ZIELEN, (d) => { klang(d.an ? 'zielen_an' : 'zielen_aus'); });
  an(E.WAFFE_AUFSATZ, () => { klang('aufsatz'); });

  // Gegner
  const GEGNER_SCHUSS = { stuermer: 'gegner_stuermer', flankierer: 'gegner_flankierer', scharfschuetze: 'gegner_scharfschuetze', endgegner: 'gegner_endgegner' };
  an(E.GEGNER_ERSCHIENEN, (d) => { if (d.rolle !== 'dummy' && d.pos) klang('gegner_erschienen', d.rolle === 'endgegner' ? 1.4 : 0.8, d.pos); });
  an(E.GEGNER_ALARM, (d) => { if (d.wesen && d.wesen.pos) klang('alarm', 0.9, d.wesen.pos); });
  an(E.GEGNER_ZIELT, (d) => {
    if (!d.wesen || !d.wesen.pos) return;
    if (d.an) {
      const rolle = ctx.konfig.gegner.rollen[d.wesen.rolle];
      // Warnton, der bis zum Schuss ansteigt. Er soll auch aus der Ferne zu hoeren sein.
      raumlage(s.auge, s.blick, d.wesen.pos, wert('hoerweite', 60) * 2.5, raum);
      klang('zielt', 0.35 + 0.65 * raum.laut, null, 1, 0, (rolle && rolle.zielDauer) || 1.2);
    }
  });
  an(E.GEGNER_SCHUSS, (d) => {
    klang(GEGNER_SCHUSS[d.rolle] || 'gegner_stuermer', 1, d.start);
    if (!d.getroffen && d.abstandSpieler !== undefined && d.abstandSpieler < 1.5) klang('vorbei', 0.8);
    else if (d.weltTreffer) klang('einschlag_nah', 1, d.ende);
  });
  an(E.BOSS_PHASE, (d) => { klang(d.schwachstelleOffen ? 'boss_offen' : 'boss_zu', 1, d.wesen && d.wesen.pos ? d.wesen.pos : null); });

  // Wellen, Kombo, Stil, Training
  an(E.WELLE_PAUSE, () => { klang('welle_pause'); });
  an(E.WELLE_START, (d) => { klang(d.boss ? 'welle_boss' : 'welle_start'); });
  an(E.WELLE_GESCHAFFT, () => { klang('welle_geschafft'); });
  an(E.KOMBO_GEAENDERT, (d) => {
    const vorher = kombo;
    kombo = d.zahl || 0;
    // Jede fuenfte Stufe bekommt einen eigenen Akzent, die einzelnen Stufen spielt STIL_AKTION.
    if (kombo > vorher && kombo % 5 === 0) klang('kombo_stufe', 1, null, 1, Math.floor(kombo / 5) * 2);
  });
  an(E.KOMBO_VERLOREN, (d) => { if ((d.zahl || 0) >= 2) klang('kombo_verloren'); });
  an(E.STIL_AKTION, () => { klang('stil', 1, null, 1, Math.min(8, z.runde.kombo.zahl)); });
  an(E.ZEITLUPE_START, () => { klang('zeitlupe_start'); });
  an(E.ZEITLUPE_ENDE, () => { klang('zeitlupe_ende'); });
  an(E.LEVEL_AUFSTIEG, () => { klang('level'); });
  an(E.TRAINING_START, () => { klang('training_start'); });
  an(E.TRAINING_TOR, (d) => { klang('tor', 1, null, 1, d.nummer || 0); });
  an(E.TRAINING_ZIEL, (d) => { klang('ziel'); if (d.neueBestzeit) klang('bestzeit'); });

  // Fundstuecke und Lockvogel
  const FUND = { munition: 'fund_munition', heilung: 'fund_klein', fluggeraet: 'fund_fluggeraet', aufsatz: 'fund_aufsatz', lockvogel: 'fund_lockvogel' };
  an(E.TRUHE_GEOEFFNET, () => { klang('truhe'); });
  an(E.FUNDSTUECK_AUFGENOMMEN, (d) => { klang(FUND[d.typ] || 'fund_klein'); });
  an(E.LOCKVOGEL_START, (d) => { klang('lockvogel_start', 1, d.pos || null); });
  an(E.LOCKVOGEL_ENDE, (d) => { klang('lockvogel_ende', 1, d.pos || null); });

  return {
    name: 'ton',
    /** true, sobald ein AudioContext laeuft. */
    get bereit() { return bereit; },
    /** der AudioContext oder null (kopflos und vor der ersten Eingabe) */
    get kontext() { return kontext; },
    get werk() { return werk; },
    get musik() { return musik; },
    get startFehler() { return startFehler; },
    angefragt,
    dauer,
    musikLage: lageMusik,
    starteTon,
    berechneDauer,
    berechneMusik,
    klang,
    /** Spitzenwert am Ausgang, 0 bis 1 (Pruefung im Browser). */
    pegel() { return werk ? werk.pegel() : 0; },

    starte() {
      kombo = 0; tempoGlatt = 0;
      if (werk) { werk.stilleDauertoene(); werk.setzeTonhoehe(1); wendeLautstaerkeAn(); }
    },

    beende() {
      kombo = 0; tempoGlatt = 0;
      if (werk) { werk.stilleDauertoene(); werk.setzeTonhoehe(1); werk.setzeGedaempft(false); }
    },

    /** Einmal je Bild (nur Browser): Dauertoene und Musik nachfuehren. */
    bild(dtEcht) {
      if (!werk) return;
      const dt = Math.min(Math.max(dtEcht, 0), 0.25);
      const d = berechneDauer(), w = werk.dauer;
      w.wind.setze(d.wind, 0, d.windHoehe);
      w.rutschen.setze(d.rutschen, 0, d.rutschHoehe);
      w.wandlauf.setze(d.wandlauf, d.wandlaufSeite, 1);
      w.jetpack.setze(d.jetpack, 0, 1);
      w.hoverboard.setze(d.hoverboard, 0, 1);
      w.raketenschuhe.setze(d.raketenschuhe, 0, 1);
      w.haken.setze(d.haken, 0, 1);
      w.truhe.setze(d.truhe, d.truheSeite, wert('truheSummen', { frequenz: 96 }).frequenz / 96);
      musik.aktualisiere(berechneMusik(dt), dt);
    },
  };
}
