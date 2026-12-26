// Modul modi: Spielablauf und Regeln (ARCHITEKTUR.md, Abschnitt 10.5). Simulation ohne DOM.
//
//   wertung.js     Punkte, Stilpunkte, Kombo
//   zeitlupe.js    Zeitlupe nach knappem Ausweichen
//   ueberleben.js  Wellen, Pausen, Nachschub, Endgegner, Absturz
//   training.js    Parcours mit Zeit, Toren, Ziel, Zieldummys, Bestzeit
//   geist.js       Geist der Bestzeit (Kuer)
//   profil.js      Erfahrungspunkte, Level, Rekorde, Ergebnis
//
// Schreibt zustand.runde und zustand.profil, speichert "profil" und "geist".
// Ruft als einziges Modul ctx.spiel.beendeRunde und ctx.schleife.setzeZeitskala.

import { E } from '../kern/index.js';
import { erzeugeWertung } from './wertung.js';
import { erzeugeZeitlupe } from './zeitlupe.js';
import { erzeugeUeberleben } from './ueberleben.js';
import { erzeugeTraining } from './training.js';
import { erzeugeGeist } from './geist.js';
import { erzeugeProfil } from './profil.js';

/** Eigene Abstimmwerte des Abschnitts modi (ergaenzen KONFIG.modi, vorhandene Schluessel bleiben). */
export const ABSTIMMUNG = {
  modi: {
    todVerzoegerung: 0.35,        // s Echtzeit zwischen dem Tod des Spielers und dem Rundenende
    wandlaufMinDauer: 0.3,        // s, erst dann zaehlt ein Wandlauf als Stilaktion
    luftAbschussAb: 0.25,         // s in der Luft, ab der ein Abschuss "Aus der Luft" zaehlt
    tempoAbschussAb: 0.7,         // tempoAnteil, ab dem ein Abschuss "Volles Tempo" zaehlt
    stilSperre: {                 // s Spielzeit, in der dieselbe Stilaktion nicht noch einmal zaehlt
      treffer: 0.25, kopftreffer: 0.25, schwachstelle: 0.25,
      // Bewegung: so traegt eine einzelne Taste die Kombo, treibt sie aber nicht im Sekundentakt hoch.
      rutschen: 1.2, dash: 1.5, haken: 1, sprungfeld: 1, wandsprung: 0.3, flug: 3, truhe: 0,
    },
    stil: {
      schwachstelle: { punkte: 35, text: 'Schwachstelle' },   // Treffer in die offene Schwachstelle des Endgegners
    },
    ueberleben: {
      startSchub: 3,              // so viele Gegner erscheinen beim Wellenstart auf einmal
      gleichzeitigJeWelle: 0.5,   // Zuwachs der Hoechstzahl gleichzeitig lebender Gegner je Welle
      startMindestAbstand: 16,    // m, naeher am Spieler erscheint niemand, solange es anders geht
      bossBegleiterJeBoss: 1,     // je weiterer Bosswelle ein Begleiter mehr
    },
    training: {
      zielBonus: 300,             // Punkte fuer das Erreichen des Ziels
      bestzeitBonus: 200,         // Punkte fuer eine neue Bestzeit
      startAbstand: 1.5,          // m vom Start entfernt laeuft die Zeit auch ohne Bewegungstaste (Haken, Rueckstoss)
      geistMaxDauer: 300,         // s, laengere Laeufe werden nicht als Geist gespeichert
    },
  },
};

export function erzeuge(ctx) {
  const { zustand, konfig, ereignisse } = ctx;
  const R = zustand.runde;
  const s = zustand.spieler;
  const M = konfig.modi;

  /** Gemeinsame Lage aller Teile. aktiv = eine Runde laeuft und modi reagiert auf Ereignisse. */
  const lage = { aktiv: false, modus: null, tot: false, todRest: 0 };

  const profil = erzeugeProfil(ctx);
  const wertung = erzeugeWertung(ctx, lage);
  const zeitlupe = erzeugeZeitlupe(ctx, lage, wertung);
  const geist = erzeugeGeist(ctx);
  const ueberleben = erzeugeUeberleben(ctx, lage, wertung);
  const training = erzeugeTraining(ctx, lage, wertung, geist, schliesseAb);

  profil.richte();

  function setzeRundeZurueck() {
    R.zeit = 0; R.punkte = 0; R.stilpunkte = 0; R.abschuesse = 0; R.kopftreffer = 0;
    R.kombo.zahl = 0; R.kombo.faktor = 1; R.kombo.rest = 0; R.kombo.hoechste = 0;
    R.welle = 0; R.wellenPhase = 'pause'; R.pauseRest = 0; R.gegnerOffen = 0; R.boss = null;
    R.zeitlupe.aktiv = false; R.zeitlupe.rest = 0;
    const t = R.training;
    t.laeuft = false; t.zeit = 0; t.bestzeit = zustand.profil.bestzeit; t.tor = 0; t.tore = 0;
    t.dummysGetroffen = 0; t.dummysGesamt = 0;
    R.ergebnis = null;
  }

  /**
   * Beendet die Runde: Zeitlupe aus, Profil verbuchen und speichern, Ergebnis an den Kern.
   * @param {'tod'|'ziel'|'abbruch'} grund
   * @param {{ zeit: number, neueBestzeit: boolean, strafZeit: number }|null} [trainingsLauf]
   */
  function schliesseAb(grund, trainingsLauf = null) {
    if (!lage.aktiv) return;
    lage.aktiv = false;
    zeitlupe.beende();
    const buchung = profil.verbuche(lage.modus, false);
    ctx.spiel.beendeRunde(profil.ergebnis(lage.modus, grund, buchung, trainingsLauf));
  }

  function starte(info) {
    const modus = (info && info.modus) || zustand.modus;
    setzeRundeZurueck();
    lage.modus = modus; lage.tot = false; lage.todRest = 0;
    lage.aktiv = true;
    wertung.starte();
    zeitlupe.starte();
    if (modus === 'training') training.starte();
    else ueberleben.starte();
  }

  function beende() {
    if (lage.aktiv) {
      // Abbruch ins Menue mitten in der Runde: Erspieltes still gutschreiben, ohne Ereignisse und ohne Ergebnis.
      lage.aktiv = false;
      zeitlupe.beende();
      if (R.punkte > 0) profil.verbuche(lage.modus, true);
    }
    zeitlupe.beende();
    ueberleben.beende();
    training.beende();
    lage.tot = false; lage.todRest = 0;
    R.boss = null;
  }

  function spielerGestorben() {
    if (lage.tot) return;
    lage.tot = true;
    lage.todRest = Math.max(0, Math.min(5, M.todVerzoegerung === undefined ? 0.35 : M.todVerzoegerung));
    if (lage.todRest <= 0) schliesseAb('tod');
  }

  function schritt(dt) {
    if (!lage.aktiv) return;
    if (s.leben.tot) spielerGestorben();
    if (!lage.aktiv) return;
    if (lage.tot) {
      // Kurzer Moment nach dem Tod, gezaehlt in Echtzeit. Wellen, Uhr und Kombo stehen.
      lage.todRest -= ctx.schleife.FEST;
      if (lage.todRest <= 0) schliesseAb('tod');
      return;
    }
    R.zeit += dt;
    wertung.schritt(dt);
    zeitlupe.schritt();
    if (lage.modus === 'training') training.schritt(dt);
    else ueberleben.schritt(dt);
  }

  function bild(dtEcht, alpha) {
    if (lage.modus === 'training' && zustand.phase === 'spiel') training.bild(alpha);
  }

  // ---- Leben und Tod ----
  ereignisse.an(E.WESEN_TOT, (d) => {
    if (!lage.aktiv) return;
    const w = d.wesen;
    if (w === s) { spielerGestorben(); return; }
    if (!w || w.team !== 'gegner') return;
    if (lage.modus === 'training') training.beiDummyTod(w);
    else ueberleben.beiTod(w);
    if (d.quelle === s) wertung.abschuss(d);
  });

  ereignisse.an(E.GEGNER_ENTFERNT, (d) => {
    if (!lage.aktiv || lage.modus === 'training' || !d) return;
    ueberleben.beiEntfernt(d.wesen);
  });

  ereignisse.an(E.SPIELER_ABGESTUERZT, () => {
    if (!lage.aktiv || s.leben.tot) return;
    if (lage.modus === 'training') training.beiAbsturz();
    else ueberleben.beiAbsturz();
  });

  return {
    name: 'modi',
    starte, beende, schritt, bild,
    /** Zugang fuer Tests und Fehlersuche (kein Teil des Vertrags). */
    teile: { wertung, zeitlupe, ueberleben, training, geist, profil, lage },
  };
}
