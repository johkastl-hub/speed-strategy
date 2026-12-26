// Modul fundstuecke (ARCHITEKTUR.md, Abschnitt 10.6): unsichtbare Truhen, Munitions- und Heilpakete,
// Lockvogel-Hologramm, Verteilung ueber die Plaetze der Welt, Neuverteilung je Welle.
//
// Aufbau des Ordners:
//   index.js       Einstieg: Lebenszyklus, Aufnehmen, Truhen oeffnen, Ereignisse
//   verteilung.js  wer liegt wo und was ist drin (ohne three)
//   lockvogel.js   das Hologramm als Wesen: laufen, ausweichen, verschwinden (ohne three)
//   bilder.js      alles Sichtbare: Pakete, Lichtmarken, offene Truhe, Figur des Lockvogels
//
// Schreibt nur zustand.fundstuecke und zustand.lockvoegel. Kein Ton, keine Teilchen, keine Texte ausser E.HINWEIS.

import { E, abstand } from '../kern/index.js';
import { erzeugeVerteilung } from './verteilung.js';
import { erzeugeLockvoegel } from './lockvogel.js';
import { erzeugeBilder } from './bilder.js';

/** Eigene Abstimmwerte, ergaenzen KONFIG.fundstuecke. */
export const ABSTIMMUNG = {
  fundstuecke: {
    truhe: {
      haltRadius: 9,            // m: eine ungeoeffnete Truhe so nah am Spieler bleibt bei der Neuverteilung liegen
      meidenRadius: 14,         // m: neue Verstecke moeglichst weiter weg vom Spieler
      hinweisDauer: 3.2,        // s, Meldung des Fundes
      hinweisMitBeschreibung: false,  // die Bedienung eines neuen Fluggeraets erklaert das HUD (E.SPIELER_FLUGGERAET mit neu), sonst steht sie doppelt da
    },
    paket: {
      schwebeHoehe: 0.75,       // m ueber dem Fundplatz
      groesse: 1.25,            // Massstab des Bildes
      hoeheOben: 2.2,           // m: so hoch ueber dem Paket darf der Fusspunkt sein (Sprung, Hoverboard)
      hoeheUnten: 1.2,          // m: so tief darunter
      fegenMax: 3,              // m: laengster Weg je Schritt, der als Durchlaufen zaehlt (darueber: versetzt)
    },
    lockvogel: {
      gleichzeitig: 2,          // mehr laufen nie zugleich, der aelteste weicht
      vorlauf: 0.9,             // m, erscheint so weit vor dem Spieler
      halbBreite: 0.35,         // m
      hoehe: 1.8,               // m
      drehRate: 12,             // 1/s, Blick folgt der Laufrichtung
      hinweisPause: 1.5,        // s zwischen zwei Meldungen "kein Lockvogel"
    },
  },
};

export function erzeuge(ctx) {
  const { konfig, zustand, eingabe, ereignisse, schaden } = ctx;
  const f = zustand.fundstuecke;
  const s = zustand.spieler;

  const bilder = erzeugeBilder(ctx);
  const verteilung = erzeugeVerteilung(ctx, { beiTruheWeg: (truhe) => bilder.merkeRest(truhe) });
  const lockvoegel = erzeugeLockvoegel(ctx, {
    beiStart: (l) => { l.figur = bilder.nimmFigur(); },
    beiEnde: (l) => { bilder.gibFigur(l.figur); },
  });

  /** Laeuft gerade eine Runde? Ausserhalb reagiert das Modul auf nichts. */
  let laeuft = false;
  /** Fusspunkt des Spielers im vorigen Schritt (fuer das Aufnehmen im Vorbeirasen). */
  const vorher = { x: 0, y: 0, z: 0 };
  let vorherGueltig = false;
  let keinVorratHinweisAb = 0;

  // Wiederverwendete Nutzlasten (Hoerer duerfen sie nicht behalten).
  const nVerteilt = { truhen: 0, pakete: 0 };
  const nTruhe = { id: 0, pos: null, inhalt: null };
  const nHinweis = { text: '', dauer: 0 };
  const nAuf = {
    munition: { typ: 'munition', pos: null, ausTruhe: false, anteil: 0 },
    heilung: { typ: 'heilung', pos: null, ausTruhe: false, menge: 0 },
    fluggeraet: { typ: 'fluggeraet', pos: null, ausTruhe: true, geraet: '' },
    aufsatz: { typ: 'aufsatz', pos: null, ausTruhe: true, aufsatz: '', waffe: null },
    lockvogel: { typ: 'lockvogel', pos: null, ausTruhe: true, anzahl: 0 },
  };
  const nahTruhe = { id: 0, abstand: 0, pos: null };

  function hinweis(text, dauer) {
    nHinweis.text = text;
    nHinweis.dauer = dauer;
    ereignisse.sende(E.HINWEIS, nHinweis);
  }

  function meldeVerteilt() {
    let truhen = 0;
    for (const t of f.truhen) if (!t.offen) truhen++;
    nVerteilt.truhen = truhen;
    nVerteilt.pakete = f.pakete.length;
    ereignisse.sende(E.FUNDSTUECKE_VERTEILT, nVerteilt);
  }

  function raeumeAb() {
    laeuft = false;
    lockvoegel.raeumeAb();
    verteilung.raeumeAb();
    f.truheNah = null;
    f.lockvogelVorrat = 0;
    bilder.zerlege();
    vorherGueltig = false;
  }

  function starte() {
    raeumeAb();
    f.lockvogelVorrat = konfig.fundstuecke.lockvogel.startAnzahl;
    verteilung.verteileTruhen(false);
    verteilung.verteilePakete(false);
    bilder.baue();
    keinVorratHinweisAb = 0;
    laeuft = true;
    meldeVerteilt();
  }

  // ------------------------------------------------------------------------------------------------
  // Pakete
  // ------------------------------------------------------------------------------------------------

  /** Fehlt irgendeiner Waffe Reserve? Sonst bleibt das Munitionspaket liegen. */
  function brauchtMunition() {
    const w = zustand.waffen;
    const daten = konfig.waffen.daten;
    for (let i = 0; i < w.besitz.length; i++) {
      const kennung = w.besitz[i];
      const d = daten[kennung];
      if (!d || !(d.reserveMax > 0)) continue;
      if ((w.reserve[kennung] || 0) < d.reserveMax) return true;
    }
    return false;
  }

  /**
   * Liegt das Paket am Weg des Spielers in diesem Schritt? Geprueft wird die Strecke vom vorigen zum aktuellen
   * Fusspunkt, damit man bei vollem Tempo nichts ueberspringt. Waagerecht zaehlt paket.radius, senkrecht ein
   * grosszuegiges Fenster (Sprung, Hoverboard).
   */
  function amWeg(ziel, P) {
    const bx = s.pos.x, by = s.pos.y, bz = s.pos.z;
    let ax = bx, ay = by, az = bz;
    if (vorherGueltig) {
      const weg = Math.hypot(bx - vorher.x, by - vorher.y, bz - vorher.z);
      if (weg <= P.fegenMax) { ax = vorher.x; ay = vorher.y; az = vorher.z; }
    }
    const abx = bx - ax, abz = bz - az;
    const l2 = abx * abx + abz * abz;
    let u = l2 > 1e-9 ? ((ziel.x - ax) * abx + (ziel.z - az) * abz) / l2 : 1;
    u = u < 0 ? 0 : (u > 1 ? 1 : u);
    const x = ax + abx * u - ziel.x, z = az + abz * u - ziel.z;
    if (x * x + z * z > P.radius * P.radius) return false;
    const y = ay + (by - ay) * u - ziel.y;
    return y <= P.hoeheOben && y >= -P.hoeheUnten;
  }

  function nimmPaketeAuf(zeit) {
    const P = konfig.fundstuecke.paket;
    for (let i = 0; i < f.pakete.length; i++) {
      const p = f.pakete[i];
      if (!p.aktiv || !amWeg(p.pos, P)) continue;
      if (p.typ === 'heilung') {
        // Nur wer verletzt ist, nimmt es auf. Erst heilen, dann melden.
        if (s.leben.wert >= s.leben.max) continue;
        const geheilt = schaden.heile(s, P.heilung);
        if (!(geheilt > 0)) continue;
        p.aktiv = false; p.wiederAb = zeit + P.wiederkehr;
        const n = nAuf.heilung;
        n.pos = p.pos; n.ausTruhe = false; n.menge = geheilt;
        ereignisse.sende(E.FUNDSTUECK_AUFGENOMMEN, n);
      } else {
        if (!brauchtMunition()) continue;
        p.aktiv = false; p.wiederAb = zeit + P.wiederkehr;
        const n = nAuf.munition;
        n.pos = p.pos; n.ausTruhe = false; n.anteil = P.munitionAnteil;
        ereignisse.sende(E.FUNDSTUECK_AUFGENOMMEN, n);
      }
    }
  }

  // ------------------------------------------------------------------------------------------------
  // Truhen
  // ------------------------------------------------------------------------------------------------

  /** Deutscher Text fuer den Fund. hatte: das Fluggeraet war schon im Besitz. */
  function fundText(inhalt, hatte) {
    const T = konfig.fundstuecke.truhe;
    switch (inhalt.typ) {
      case 'fluggeraet': {
        const g = konfig.flug.geraete[inhalt.geraet];
        const name = g && g.name ? g.name : 'Fluggerät';
        if (hatte) return name + ': Energie aufgefüllt';
        return name + ' gefunden' + (T.hinweisMitBeschreibung && g && g.beschreibung ? '. ' + g.beschreibung : '');
      }
      case 'aufsatz': {
        const a = konfig.waffen.aufsaetze[inhalt.aufsatz];
        return (a && a.name ? a.name : 'Aufsatz') + ' gefunden';
      }
      case 'lockvogel':
        return inhalt.anzahl === 1 ? 'Lockvogel gefunden' : inhalt.anzahl + ' Lockvögel gefunden';
      case 'heilung':
        return 'Heilung gefunden';
      default:
        return 'Munition gefunden';
    }
  }

  function oeffne(truhe, zeit) {
    const T = konfig.fundstuecke.truhe;
    const inhalt = verteilung.loeseInhaltAuf(truhe);
    const hatte = inhalt.typ === 'fluggeraet' && !!s.flug.geraete[inhalt.geraet];
    truhe.offen = true;
    truhe.offenSeit = zeit;
    // Die offene Truhe zeigt mit der Vorderseite zum Spieler.
    truhe.gier = Math.atan2(s.pos.x - truhe.pos.x, s.pos.z - truhe.pos.z);

    nTruhe.id = truhe.id; nTruhe.pos = truhe.pos; nTruhe.inhalt = inhalt;
    ereignisse.sende(E.TRUHE_GEOEFFNET, nTruhe);

    let n;
    switch (inhalt.typ) {
      case 'fluggeraet':
        n = nAuf.fluggeraet; n.geraet = inhalt.geraet;
        break;
      case 'aufsatz':
        n = nAuf.aufsatz; n.aufsatz = inhalt.aufsatz; n.waffe = inhalt.waffe === undefined ? null : inhalt.waffe;
        break;
      case 'lockvogel':
        // Der Vorrat ist schon erhoeht, wenn das Ereignis kommt.
        f.lockvogelVorrat = Math.min(konfig.fundstuecke.lockvogel.maxAnzahl, f.lockvogelVorrat + inhalt.anzahl);
        n = nAuf.lockvogel; n.anzahl = inhalt.anzahl;
        break;
      case 'heilung':
        n = nAuf.heilung; n.menge = schaden.heile(s, inhalt.menge);
        break;
      default:
        n = nAuf.munition; n.anteil = inhalt.anteil;
        break;
    }
    n.pos = truhe.pos;
    n.ausTruhe = true;
    ereignisse.sende(E.FUNDSTUECK_AUFGENOMMEN, n);
    hinweis(fundText(inhalt, hatte), T.hinweisDauer);
  }

  function pruefeTruhen(zeit) {
    const T = konfig.fundstuecke.truhe;
    let nah = null, nahAbstand = T.hinweisRadius;
    for (let i = 0; i < f.truhen.length; i++) {
      const t = f.truhen[i];
      if (t.offen) continue;
      const a = abstand(s.pos, t.pos);
      if (a <= nahAbstand) { nahAbstand = a; nah = t; }
    }
    if (!nah) { f.truheNah = null; return; }
    // Nie von selbst: nur aus der Naehe und nur mit der Taste.
    if (nahAbstand <= T.oeffnenRadius && eingabe.ebenGedrueckt('benutzen')) {
      oeffne(nah, zeit);
      f.truheNah = null;
      return;
    }
    nahTruhe.id = nah.id; nahTruhe.abstand = nahAbstand; nahTruhe.pos = nah.pos;
    f.truheNah = nahTruhe;
  }

  // ------------------------------------------------------------------------------------------------
  // Lockvogel
  // ------------------------------------------------------------------------------------------------

  function loeseLockvogelAus(zeit) {
    const L = konfig.fundstuecke.lockvogel;
    if (f.lockvogelVorrat <= 0) {
      if (zeit >= keinVorratHinweisAb) {
        keinVorratHinweisAb = zeit + L.hinweisPause;
        hinweis('Kein Lockvogel im Gepäck', 1.8);
      }
      return;
    }
    f.lockvogelVorrat--;
    lockvoegel.starte();
  }

  // ------------------------------------------------------------------------------------------------
  // Schritt und Bild
  // ------------------------------------------------------------------------------------------------

  function schritt(dt) {
    if (!laeuft) return;
    const zeit = zustand.zeit;

    // Aufgenommene Pakete kehren nach paket.wiederkehr zurueck.
    for (let i = 0; i < f.pakete.length; i++) {
      const p = f.pakete[i];
      if (!p.aktiv && zeit >= p.wiederAb) { p.aktiv = true; p.seit = zeit; }
    }

    if (!s.leben.tot) {
      nimmPaketeAuf(zeit);
      pruefeTruhen(zeit);
      if (eingabe.ebenGedrueckt('lockvogel')) loeseLockvogelAus(zeit);
    } else {
      f.truheNah = null;
    }

    lockvoegel.schritt(dt);

    vorher.x = s.pos.x; vorher.y = s.pos.y; vorher.z = s.pos.z;
    vorherGueltig = true;
  }

  function bild(dtEcht, alpha) {
    bilder.bild(dtEcht, alpha, lockvoegel.aktive);
  }

  // ------------------------------------------------------------------------------------------------
  // Ereignisse (bleiben fuer die Lebensdauer des Spiels angemeldet)
  // ------------------------------------------------------------------------------------------------

  // Neuverteilung je Welle: geoeffnete Truhen verschwinden, ungeoeffnete wandern in neue Verstecke, es wird auf
  // truhe.anzahl aufgefuellt, aufgenommene Pakete liegen wieder aus. Vor der ersten Welle ist die Verteilung des
  // Rundenstarts noch frisch, dann wandert nichts.
  ereignisse.an(E.WELLE_START, (daten) => {
    if (!laeuft) return;
    const welle = daten && Number.isFinite(daten.welle) ? daten.welle : 2;
    verteilung.verteileTruhen(welle > 1);
    verteilung.verteilePakete(true);
    f.truheNah = null;
    meldeVerteilt();
  });

  // Versetzt (Absturz, Neustart am Tor): der Weg dorthin zaehlt nicht als Durchlaufen.
  ereignisse.an(E.SPIELER_VERSETZT, () => { vorherGueltig = false; });

  ereignisse.an(E.CHARAKTER_GEAENDERT, () => { bilder.setzeCharakter(zustand.charakter); });

  return { name: 'fundstuecke', starte, beende: raeumeAb, schritt, bild };
}
