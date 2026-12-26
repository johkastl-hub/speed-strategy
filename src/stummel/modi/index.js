// STUMMEL des Moduls modi. Erfuellt den Vertrag (ARCHITEKTUR.md, Abschnitt "modi") und tut sichtbar wenig:
// Ueberleben mit Wellen aus zwei stehenden Gegnern, Training mit Toren, Ziel und Zeit, Punkte je Abschuss,
// einfache Kombo, Tod und Rundenende. Keine Zeitlupe, kein Geist. Feste Kopie des Stummels: gehoert dem Kern, wird NICHT ersetzt (Ersatz und Testpartner).

import { E, punktImQuader, epFuerLevel } from '../../kern/index.js';

/** Kennzeichen des Stummels. Echte Module exportieren das NICHT. */
export const STUMMEL = true;

export function erzeuge(ctx) {
  const { konfig, zustand, ereignisse, schaden, speicher } = ctx;
  const M = konfig.modi;
  const R = zustand.runde;
  const s = zustand.spieler;
  const mitte = { x: 0, y: 0, z: 0 };
  let aktiv = false;

  function setzeRundeZurueck() {
    R.zeit = 0; R.punkte = 0; R.stilpunkte = 0; R.abschuesse = 0; R.kopftreffer = 0;
    R.kombo.zahl = 0; R.kombo.faktor = 1; R.kombo.rest = 0; R.kombo.hoechste = 0;
    R.welle = 0; R.wellenPhase = 'pause'; R.pauseRest = 0; R.gegnerOffen = 0; R.boss = null;
    R.zeitlupe.aktiv = false; R.zeitlupe.rest = 0;
    const t = R.training;
    t.laeuft = false; t.zeit = 0; t.bestzeit = zustand.profil.bestzeit; t.tor = 0; t.tore = 0; t.dummysGetroffen = 0; t.dummysGesamt = 0;
    R.ergebnis = null;
  }

  function gibPunkte(basis) {
    const plus = Math.round(basis * R.kombo.faktor);
    R.punkte += plus;
    ereignisse.sende(E.PUNKTE_GEAENDERT, { punkte: R.punkte, plus });
  }

  function stil(art) {
    const a = M.stil[art];
    R.kombo.zahl++;
    R.kombo.hoechste = Math.max(R.kombo.hoechste, R.kombo.zahl);
    R.kombo.faktor = 1 + M.kombo.faktorJeStufe * Math.min(R.kombo.zahl, M.kombo.maxStufen);
    R.kombo.rest = M.kombo.fenster;
    R.stilpunkte += a.punkte;
    ereignisse.sende(E.STIL_AKTION, { art, punkte: a.punkte, text: a.text });
    ereignisse.sende(E.KOMBO_GEAENDERT, { zahl: R.kombo.zahl, faktor: R.kombo.faktor });
    gibPunkte(a.punkte);
  }

  function beende(grund) {
    if (!aktiv) return;
    aktiv = false;
    const profil = zustand.profil;
    const t = R.training;
    let neueBestzeit = false;
    if (zustand.modus === 'training' && grund === 'ziel') {
      if (profil.bestzeit === null || t.zeit < profil.bestzeit) { profil.bestzeit = t.zeit; neueBestzeit = true; }
      ereignisse.sende(E.TRAINING_ZIEL, { zeit: t.zeit, bestzeit: profil.bestzeit, neueBestzeit });
    }
    const epErhalten = Math.round(R.punkte * M.ep.jePunkt);
    const levelVorher = profil.level;
    profil.ep += epErhalten;
    while (profil.ep >= epFuerLevel(profil.level, konfig)) {
      profil.ep -= epFuerLevel(profil.level, konfig);
      profil.level++;
      ereignisse.sende(E.LEVEL_AUFSTIEG, { level: profil.level });
    }
    if (epErhalten > 0) ereignisse.sende(E.EP_ERHALTEN, { menge: epErhalten, ep: profil.ep, level: profil.level });
    profil.runden++;
    profil.rekordWelle = Math.max(profil.rekordWelle, R.welle);
    profil.rekordPunkte = Math.max(profil.rekordPunkte, R.punkte);
    speicher.schreibe('profil', profil);
    ctx.spiel.beendeRunde({
      modus: zustand.modus, grund, punkte: R.punkte, stilpunkte: R.stilpunkte, welle: R.welle,
      abschuesse: R.abschuesse, kopftreffer: R.kopftreffer, hoechsteKombo: R.kombo.hoechste, zeit: R.zeit,
      trainingZeit: zustand.modus === 'training' ? t.zeit : null, bestzeit: profil.bestzeit, neueBestzeit,
      epErhalten, level: profil.level, levelAufstieg: profil.level > levelVorher,
    });
  }

  function starteWelle() {
    const welt = ctx.module.welt.daten;
    R.welle++;
    const boss = R.welle % M.ueberleben.bossJede === 0;
    R.wellenPhase = boss ? 'boss' : 'kampf';
    const anzahl = 2;
    for (let i = 0; i < anzahl; i++) {
      const start = welt.gegnerStarts[i % welt.gegnerStarts.length];
      ctx.module.gegner.spawne('stuermer', start.pos, { gier: start.gier, welle: R.welle });
    }
    R.gegnerOffen = anzahl;
    if (boss && welt.bossStart) {
      R.boss = ctx.module.gegner.spawne('endgegner', welt.bossStart.pos, { gier: welt.bossStart.gier, welle: R.welle });
      R.gegnerOffen++;
    }
    ereignisse.sende(E.WELLE_START, { welle: R.welle, boss, anzahl: R.gegnerOffen });
  }

  function starte({ modus }) {
    setzeRundeZurueck();
    aktiv = true;
    if (modus === 'ueberleben') {
      R.pauseRest = M.ueberleben.erstePause;
      ereignisse.sende(E.WELLE_PAUSE, { welle: 1, dauer: R.pauseRest });
    } else {
      const p = ctx.module.welt.daten.parcours;
      const t = R.training;
      t.tore = p.tore.length; t.dummysGesamt = p.dummys.length; t.laeuft = true;
      for (const d of p.dummys) ctx.module.gegner.spawne('dummy', d.pos, { gier: d.gier });
      ereignisse.sende(E.TRAINING_START, {});
    }
  }

  function schritt(dt) {
    if (!aktiv) return;
    R.zeit += dt;
    if (R.kombo.zahl > 0) {
      R.kombo.rest -= dt;
      if (R.kombo.rest <= 0) {
        const zahl = R.kombo.zahl;
        R.kombo.zahl = 0; R.kombo.faktor = 1; R.kombo.rest = 0;
        ereignisse.sende(E.KOMBO_VERLOREN, { zahl });
        ereignisse.sende(E.KOMBO_GEAENDERT, { zahl: 0, faktor: 1 });
      }
    }
    if (zustand.modus === 'ueberleben') {
      if (R.wellenPhase === 'pause') {
        R.pauseRest -= dt;
        if (R.pauseRest <= 0) { R.pauseRest = 0; starteWelle(); }
      } else if (R.gegnerOffen <= 0) {
        const bonus = M.ueberleben.wellenBonus * R.welle;
        gibPunkte(bonus);
        ereignisse.sende(E.WELLE_GESCHAFFT, { welle: R.welle, bonus });
        schaden.heile(s, M.ueberleben.heilungNachWelle);
        R.boss = null;
        R.wellenPhase = 'pause';
        R.pauseRest = M.ueberleben.wellenPause;
        ereignisse.sende(E.WELLE_PAUSE, { welle: R.welle + 1, dauer: R.pauseRest });
      }
    } else if (zustand.modus === 'training') {
      const t = R.training, p = ctx.module.welt.daten.parcours;
      if (t.laeuft) {
        t.zeit += dt;
        mitte.x = s.pos.x; mitte.y = s.pos.y + s.hoehe / 2; mitte.z = s.pos.z;
        if (t.tor < p.tore.length) {
          const tor = p.tore[t.tor];
          if (punktImQuader(mitte, tor.mitte, tor.halb)) {
            t.tor++;
            ereignisse.sende(E.TRAINING_TOR, { nummer: t.tor, gesamt: p.tore.length, zeit: t.zeit });
          }
        } else if (punktImQuader(mitte, p.ziel.mitte, p.ziel.halb)) {
          t.laeuft = false;
          t.zeit += (t.dummysGesamt - t.dummysGetroffen) * M.training.strafeJeDummy;
          beende('ziel');
        }
      }
    }
  }

  ereignisse.an(E.WESEN_TOT, ({ wesen, zone }) => {
    if (!aktiv) return;
    if (wesen === s) { beende('tod'); return; }
    if (wesen.team !== 'gegner') return;
    R.abschuesse++;
    if (zone === 'kopf') R.kopftreffer++;
    if (wesen.art === 'dummy') R.training.dummysGetroffen++;
    else R.gegnerOffen = Math.max(0, R.gegnerOffen - 1);
    stil('abschuss');
    const rolle = konfig.gegner.rollen[wesen.rolle];
    if (rolle) gibPunkte(rolle.punkte);
  });

  ereignisse.an(E.SPIELER_ABGESTUERZT, () => {
    if (!aktiv) return;
    const welt = ctx.module.welt.daten;
    if (zustand.modus === 'ueberleben') schaden.zufuegen(s, { menge: M.sturzSchaden, art: 'sturz' });
    if (!s.leben.tot) ctx.module.bewegung.setzePosition(welt.spielerStart.pos, welt.spielerStart.gier, 0);
  });

  return {
    name: 'modi',
    starte, schritt,
    beende() { aktiv = false; },
  };
}
