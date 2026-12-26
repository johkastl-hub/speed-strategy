// Modus Training: Parcours mit Zeitmessung, Toren, Ziel, Zieldummys und Bestzeit. Ohne DOM, ohne three.
//
// Die Zeit laeuft ab der ersten Bewegungseingabe. Tore zaehlen nur der Reihe nach, nach dem letzten Tor beendet
// das Ziel die Runde. Je nicht getroffenem Dummy gibt es eine Zeitstrafe. Ein Absturz kostet kein Leben und
// fuehrt zurueck zum letzten Tor.

import { E, punktImQuader, gierZu } from '../kern/index.js';

const BEWEGUNG = ['vor', 'zurueck', 'links', 'rechts', 'springen', 'dash'];

/** Schneidet die Strecke a bis b den Quader mitte plus/minus halb? */
function streckeTrifftQuader(a, b, mitte, halb) {
  let t0 = 0, t1 = 1;
  for (let achse = 0; achse < 3; achse++) {
    const k = achse === 0 ? 'x' : (achse === 1 ? 'y' : 'z');
    const d = b[k] - a[k];
    const unten = mitte[k] - halb[k] - a[k], oben = mitte[k] + halb[k] - a[k];
    if (Math.abs(d) < 1e-9) {
      if (unten > 0 || oben < 0) return false;
    } else {
      let u0 = unten / d, u1 = oben / d;
      if (u0 > u1) { const t = u0; u0 = u1; u1 = t; }
      if (u0 > t0) t0 = u0;
      if (u1 < t1) t1 = u1;
      if (t0 > t1) return false;
    }
  }
  return true;
}

/**
 * @param {object} ctx
 * @param {{ aktiv: boolean }} lage
 * @param {{ gibPunkte: Function }} wertung
 * @param {object} geist
 * @param {(grund: string, training: object|null) => void} schliesseAb  beendet die Runde
 */
export function erzeugeTraining(ctx, lage, wertung, geist, schliesseAb) {
  const { zustand, konfig, ereignisse, eingabe } = ctx;
  const R = zustand.runde;
  const t = R.training;
  const s = zustand.spieler;
  const M = konfig.modi;

  const mitte = { x: 0, y: 0, z: 0 };
  const vorher = { x: 0, y: 0, z: 0 };
  const startPos = { x: 0, y: 0, z: 0 };
  const fuss = { x: 0, y: 0, z: 0 };
  let vorherGueltig = false, fertig = false;
  let hinweisAb = 0;           // zustand.echtzeit, ab der der Hinweis auf ein ausgelassenes Tor wieder kommen darf
  const dummys = [];

  const nTor = { nummer: 0, gesamt: 0, zeit: 0 };
  const nZiel = { zeit: 0, bestzeit: null, neueBestzeit: false };
  const nHinweis = { text: '', dauer: 2 };
  const LEER = Object.freeze({});

  const parcours = () => {
    const daten = ctx.module.welt && ctx.module.welt.daten;
    return daten ? daten.parcours : null;
  };

  function starte() {
    const p = parcours();
    t.laeuft = false; t.zeit = 0; t.tor = 0; t.dummysGetroffen = 0;
    t.tore = p && p.tore ? p.tore.length : 0;
    t.bestzeit = zustand.profil.bestzeit;
    t.dummysGesamt = 0;
    dummys.length = 0;
    fertig = false; vorherGueltig = false; hinweisAb = 0;
    startPos.x = s.pos.x; startPos.y = s.pos.y; startPos.z = s.pos.z;
    if (p && p.dummys) {
      for (let i = 0; i < p.dummys.length; i++) {
        const d = p.dummys[i];
        try {
          const wesen = ctx.module.gegner.spawne('dummy', d.pos, { gier: d.gier || 0, welle: 1 });
          if (wesen) dummys.push(wesen);
        } catch (f) {
          ctx.melde(f, 'modi.training.spawne');
        }
      }
    }
    t.dummysGesamt = dummys.length;
    geist.starte(p);
  }

  function beende() {
    dummys.length = 0;
    geist.beende();
  }

  function hatSichBewegt() {
    for (let i = 0; i < BEWEGUNG.length; i++) if (eingabe.gedrueckt(BEWEGUNG[i])) return true;
    const dx = s.pos.x - startPos.x, dy = s.pos.y - startPos.y, dz = s.pos.z - startPos.z;
    const weit = M.training.startAbstand > 0 ? M.training.startAbstand : 1.5;
    return dx * dx + dy * dy + dz * dz > weit * weit;
  }

  function durchquert(q) {
    if (punktImQuader(mitte, q.mitte, q.halb)) return true;
    return vorherGueltig && streckeTrifftQuader(vorher, mitte, q.mitte, q.halb);
  }

  /** Steht der Spieler in einem spaeteren Tor oder im Ziel, obwohl das naechste Tor noch offen ist? */
  function hatTorAusgelassen(p, tore) {
    if (p.ziel && punktImQuader(mitte, p.ziel.mitte, p.ziel.halb)) return true;
    for (let i = t.tor + 1; i < tore.length; i++) if (punktImQuader(mitte, tore[i].mitte, tore[i].halb)) return true;
    return false;
  }

  function ziel() {
    const T = M.training;
    const laufzeit = t.zeit;
    const offen = Math.max(0, t.dummysGesamt - t.dummysGetroffen);
    const strafZeit = offen * T.strafeJeDummy;
    t.laeuft = false; fertig = true;
    t.zeit = laufzeit + strafZeit;
    const profil = zustand.profil;
    const neueBestzeit = profil.bestzeit === null || t.zeit < profil.bestzeit;
    if (neueBestzeit) {
      profil.bestzeit = t.zeit;
      t.bestzeit = t.zeit;
      geist.speichere(laufzeit);
    }
    wertung.gibPunkte((T.zielBonus || 0) + (neueBestzeit ? (T.bestzeitBonus || 0) : 0));
    nZiel.zeit = t.zeit; nZiel.bestzeit = profil.bestzeit; nZiel.neueBestzeit = neueBestzeit;
    ereignisse.sende(E.TRAINING_ZIEL, nZiel);
    schliesseAb('ziel', { zeit: t.zeit, neueBestzeit, strafZeit });
  }

  function schritt(dt) {
    const p = parcours();
    if (!p || fertig) return;
    mitte.x = s.pos.x; mitte.y = s.pos.y + s.hoehe / 2; mitte.z = s.pos.z;
    if (!t.laeuft && (M.training.startBeiBewegung === false || hatSichBewegt())) {
      t.laeuft = true;
      ereignisse.sende(E.TRAINING_START, LEER);
    }
    if (t.laeuft) {
      t.zeit += dt;
      geist.zeichneAuf(t.zeit);
      const tore = p.tore || [];
      while (t.tor < tore.length && durchquert(tore[t.tor])) {
        t.tor++;
        nTor.nummer = t.tor; nTor.gesamt = tore.length; nTor.zeit = t.zeit;
        ereignisse.sende(E.TRAINING_TOR, nTor);
      }
      if (t.tor >= tore.length && p.ziel && durchquert(p.ziel)) {
        ziel();
        return;
      }
      if (t.tor < tore.length && zustand.echtzeit >= hinweisAb && hatTorAusgelassen(p, tore)) {
        hinweisAb = zustand.echtzeit + 3;
        nHinweis.text = 'Tor ' + (t.tor + 1) + ' fehlt noch'; nHinweis.dauer = 2;
        ereignisse.sende(E.HINWEIS, nHinweis);
      }
    }
    vorher.x = mitte.x; vorher.y = mitte.y; vorher.z = mitte.z;
    vorherGueltig = true;
    geist.schritt(dt, t.zeit);
  }

  /** Nur Browser: Geist zwischen zwei Schritten glaetten. */
  function bild(alpha) {
    if (!geist.aktiv) return;
    geist.bild(t.laeuft ? t.zeit + alpha * ctx.schleife.FEST * zustand.zeitskala : t.zeit);
  }

  /** Ein Zieldummy ist gefallen. */
  function beiDummyTod(wesen) {
    const i = dummys.indexOf(wesen);
    if (i < 0) return;
    dummys[i] = dummys[dummys.length - 1];
    dummys.length--;
    if (t.dummysGetroffen < t.dummysGesamt) t.dummysGetroffen++;
  }

  /** Absturz: ohne Schaden zurueck zum letzten Tor, vor dem ersten Tor zum Start. */
  function beiAbsturz() {
    const p = parcours();
    const bewegung = ctx.module.bewegung;
    if (!bewegung || typeof bewegung.setzePosition !== 'function') return;
    const daten = ctx.module.welt && ctx.module.welt.daten;
    if (p && t.tor > 0 && p.tore && p.tore[t.tor - 1]) {
      const tor = p.tore[t.tor - 1];
      fuss.x = tor.mitte.x; fuss.y = tor.mitte.y - tor.halb.y; fuss.z = tor.mitte.z;
      const weiter = t.tor < p.tore.length ? p.tore[t.tor].mitte : (p.ziel ? p.ziel.mitte : null);
      bewegung.setzePosition(fuss, weiter ? gierZu(fuss, weiter) : s.gier, 0);
      nHinweis.text = 'Abgestürzt! Zurück zum letzten Tor';
    } else if (p && p.start) {
      bewegung.setzePosition(p.start.pos, p.start.gier, 0);
      nHinweis.text = 'Abgestürzt! Zurück zum Start';
    } else if (daten && daten.spielerStart) {
      bewegung.setzePosition(daten.spielerStart.pos, daten.spielerStart.gier, 0);
      nHinweis.text = 'Abgestürzt! Zurück zum Start';
    } else return;
    nHinweis.dauer = 2;
    ereignisse.sende(E.HINWEIS, nHinweis);
  }

  // Nach einem Versetzen (Absturz, Tests) darf die Strecke vom alten zum neuen Ort keine Tore ausloesen.
  ereignisse.an(E.SPIELER_VERSETZT, () => { vorherGueltig = false; });

  return { starte, beende, schritt, bild, beiDummyTod, beiAbsturz };
}
