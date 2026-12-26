// Modus Ueberleben: Wellen, Pausen, Nachschub, Endgegner, Absturz. Ohne DOM, ohne three.
//
// Ablauf: Pause, dann welle++ und Kampf (jede fuenfte Welle Endgegner). Die Gegner einer Welle stehen als Rollen
// in einer Schlange und ruecken nach, sobald Platz ist. Sind Schlange und Feld leer, gilt die Welle als geschafft:
// Bonus, Heilung, Pause, naechste Welle.

import { E, MASKE, SCHICHT, abstandXZ } from '../kern/index.js';

/**
 * @param {object} ctx
 * @param {{ aktiv: boolean }} lage
 * @param {{ gibPunkte: Function }} wertung
 */
export function erzeugeUeberleben(ctx, lage, wertung) {
  const { zustand, konfig, ereignisse, kollision, schaden, zufall } = ctx;
  const R = zustand.runde;
  const s = zustand.spieler;
  const M = konfig.modi;
  const S = konfig.spieler;

  /** lebende Gegner dieser Welle, die modi selbst hat erscheinen lassen */
  const eigene = [];
  /** Rollen, die in dieser Welle noch kommen (wird von hinten abgebaut) */
  const schlange = [];
  /** je Startplatz: zustand.zeit der letzten Nutzung */
  const benutzt = [];
  let schub = 0, nachschubRest = 0, pruefRest = 0;

  // Arbeitsobjekte (kein Muell im laufenden Betrieb)
  const nPause = { welle: 1, dauer: 0 };
  const nStart = { welle: 1, boss: false, anzahl: 0 };
  const nGeschafft = { welle: 1, bonus: 0 };
  const nHinweis = { text: '', dauer: 2 };
  const zielPunkt = { x: 0, y: 0, z: 0 };
  const punkt = { x: 0, y: 0, z: 0 };
  const runter = { x: 0, y: -1, z: 0 };
  const mitte = { x: 0, y: 0, z: 0 };
  const halb = { x: 0, y: 0, z: 0 };
  const strahlOpt = { maske: MASKE.FEST, aus: kollision.neuerTreffer() };
  const sichtOpt = {};
  const rollenNamen = [], rollenAnteil = [], rollenZahl = [];

  // Letzter sicherer Standort fuer die Rueckkehr nach einem Absturz.
  const sicher = { x: 0, y: 0, z: 0, gueltig: false };
  let standZeit = 0, merkRest = 0;

  const welt = () => ctx.module.welt && ctx.module.welt.daten;

  // ---------------------------------------------------------------------------------------------
  // Zusammensetzung einer Welle
  // ---------------------------------------------------------------------------------------------

  /** Fuellt die Schlange mit n Rollen nach der Mischung der aktuellen Welle (Anteile fest, Reihenfolge gewuerfelt). */
  function fuelleSchlange(n) {
    schlange.length = 0;
    if (!(n > 0)) return;
    const mischung = M.ueberleben.mischung || [];
    let eintrag = null;
    for (let i = 0; i < mischung.length; i++) {
      if (mischung[i].ab <= R.welle && (!eintrag || mischung[i].ab >= eintrag.ab)) eintrag = mischung[i];
    }
    rollenNamen.length = 0; rollenAnteil.length = 0; rollenZahl.length = 0;
    let summe = 0;
    if (eintrag) {
      for (const rolle in eintrag) {
        if (rolle === 'ab' || rolle === 'dummy' || rolle === 'endgegner') continue;
        const gewicht = eintrag[rolle];
        if (!(gewicht > 0) || !konfig.gegner.rollen[rolle]) continue;
        rollenNamen.push(rolle); rollenAnteil.push(gewicht); rollenZahl.push(0);
        summe += gewicht;
      }
    }
    if (rollenNamen.length === 0) { rollenNamen.push('stuermer'); rollenAnteil.push(1); rollenZahl.push(0); summe = 1; }
    // Groesste Reste: erst die ganzen Anteile, dann die uebrigen Plaetze an die groessten Bruchteile.
    let vergeben = 0;
    for (let i = 0; i < rollenNamen.length; i++) {
      const genau = n * rollenAnteil[i] / summe;
      rollenZahl[i] = Math.floor(genau);
      rollenAnteil[i] = genau - rollenZahl[i];
      vergeben += rollenZahl[i];
    }
    while (vergeben < n) {
      let bester = 0;
      for (let i = 1; i < rollenNamen.length; i++) if (rollenAnteil[i] > rollenAnteil[bester]) bester = i;
      rollenZahl[bester]++; rollenAnteil[bester] = -1; vergeben++;
    }
    for (let i = 0; i < rollenNamen.length; i++) for (let j = 0; j < rollenZahl[i]; j++) schlange.push(rollenNamen[i]);
    for (let i = schlange.length - 1; i > 0; i--) {
      const j = zufall.ganz(0, i);
      const t = schlange[i]; schlange[i] = schlange[j]; schlange[j] = t;
    }
  }

  /** Gegnerzahl einer gewoehnlichen Welle. */
  function gegnerZahl(welle) {
    const U = M.ueberleben;
    return Math.max(1, Math.round(U.gegnerBasis + U.gegnerJeWelle * (welle - 1)));
  }

  /** Wie viele Gegner in dieser Welle zugleich leben duerfen. */
  function gleichzeitig() {
    const U = M.ueberleben;
    const wachstum = Math.floor((U.gleichzeitigJeWelle || 0) * (R.welle - 1));
    return Math.max(1, Math.min(konfig.gegner.maxGleichzeitig, U.gleichzeitig + wachstum));
  }

  // ---------------------------------------------------------------------------------------------
  // Erscheinen
  // ---------------------------------------------------------------------------------------------

  /** Waehlt einen Startplatz: weit weg vom Spieler, moeglichst ausser Sicht, nicht eben erst benutzt. */
  function waehleStart(daten) {
    const starts = daten.gegnerStarts;
    if (!starts || starts.length === 0) return null;
    const U = M.ueberleben;
    const mindest = U.startMindestAbstand || 0;
    let bester = -1, besterWert = -Infinity;
    for (let i = 0; i < starts.length; i++) {
      const p = starts[i].pos;
      const d = abstandXZ(p, s.pos);
      let wert = Math.min(d, 60);
      if (d < mindest) wert -= 200;
      zielPunkt.x = p.x; zielPunkt.y = p.y + 1.2; zielPunkt.z = p.z;
      if (!kollision.sichtlinie(s.auge, zielPunkt, MASKE.SICHT, sichtOpt)) wert += 25;
      const seit = zustand.zeit - (benutzt[i] === undefined ? -1000 : benutzt[i]);
      if (seit < 4) wert -= (4 - seit) * 12;
      wert += zufall() * 14;
      if (wert > besterWert) { besterWert = wert; bester = i; }
    }
    benutzt[bester] = zustand.zeit;
    return starts[bester];
  }

  /** Laesst einen Gegner ueber das Modul gegner erscheinen. Scheitert das, faellt er aus der Welle. */
  function spawne(rolle, platz) {
    if (!platz) return null;
    let wesen = null;
    try {
      wesen = ctx.module.gegner.spawne(rolle, platz.pos, { gier: platz.gier || 0, welle: R.welle });
    } catch (f) {
      ctx.melde(f, 'modi.ueberleben.spawne');
    }
    if (wesen && wesen.leben && !wesen.leben.tot) { eigene.push(wesen); return wesen; }
    return null;
  }

  function starteWelle() {
    const U = M.ueberleben, daten = welt();
    R.welle++;
    const boss = U.bossJede > 0 && R.welle % U.bossJede === 0;
    R.wellenPhase = boss ? 'boss' : 'kampf';
    R.pauseRest = 0;
    R.boss = null;
    if (boss) {
      const nummer = Math.round(R.welle / U.bossJede);
      fuelleSchlange(Math.max(0, Math.round(U.bossBegleiter + (U.bossBegleiterJeBoss || 0) * (nummer - 1))));
      if (daten) R.boss = spawne('endgegner', daten.bossStart || (daten.gegnerStarts && daten.gegnerStarts[0]) || null);
    } else {
      fuelleSchlange(gegnerZahl(R.welle));
    }
    R.gegnerOffen = schlange.length + eigene.length;
    schub = Math.max(1, U.startSchub || 1);
    nachschubRest = 0;
    nStart.welle = R.welle; nStart.boss = boss; nStart.anzahl = R.gegnerOffen;
    ereignisse.sende(E.WELLE_START, nStart);
  }

  function ruecktNach(dt) {
    const daten = welt();
    if (!daten) { schlange.length = 0; return; }
    nachschubRest -= dt;
    const max = gleichzeitig();
    while (schlange.length > 0 && eigene.length < max && zustand.gegner.lebend < konfig.gegner.maxGleichzeitig) {
      if (schub > 0) schub--;
      else if (nachschubRest > 0) break;
      spawne(schlange.pop(), waehleStart(daten));
      nachschubRest = M.ueberleben.nachschubAbstand;
      if (schub <= 0) break;
    }
  }

  function welleGeschafft() {
    const U = M.ueberleben;
    const bonus = U.wellenBonus * R.welle;
    wertung.gibPunkte(bonus);
    nGeschafft.welle = R.welle; nGeschafft.bonus = bonus;
    ereignisse.sende(E.WELLE_GESCHAFFT, nGeschafft);
    schaden.heile(s, U.heilungNachWelle);
    R.boss = null;
    R.wellenPhase = 'pause';
    R.pauseRest = U.wellenPause;
    nPause.welle = R.welle + 1; nPause.dauer = R.pauseRest;
    ereignisse.sende(E.WELLE_PAUSE, nPause);
  }

  // ---------------------------------------------------------------------------------------------
  // Aufsicht
  // ---------------------------------------------------------------------------------------------

  function nimmHeraus(wesen) {
    const i = eigene.indexOf(wesen);
    if (i < 0) return false;
    eigene[i] = eigene[eigene.length - 1];
    eigene.length--;
    R.gegnerOffen = schlange.length + eigene.length;
    return true;
  }

  /** Gegner, die aus der Karte gefallen oder ohne Tod verschwunden sind, halten die Welle sonst ewig offen. */
  function pruefeVerirrte() {
    const daten = welt();
    for (let i = eigene.length - 1; i >= 0; i--) {
      const w = eigene[i];
      if (!w || !w.leben || w.leben.tot || schaden.liste.indexOf(w) < 0) {
        eigene[i] = eigene[eigene.length - 1]; eigene.length--;
        continue;
      }
      if (!daten) continue;
      const g = daten.grenzen, p = w.pos;
      const draussen = p.y < daten.todeshoehe
        || (g && (p.x < g.min.x - 6 || p.x > g.max.x + 6 || p.z < g.min.z - 6 || p.z > g.max.z + 6));
      if (draussen) schaden.zufuegen(w, { menge: 1e7, art: 'umgebung' });   // loest E.WESEN_TOT aus, beiTod nimmt ihn heraus
    }
    R.gegnerOffen = schlange.length + eigene.length;
  }

  /** Merkt sich Standorte auf festem Boden der Welt (nicht auf Kisten, die zerbrechen koennen). */
  function merkeStandort(dt) {
    if (s.leben.tot || !s.amBoden) { standZeit = 0; return; }
    standZeit += dt;
    merkRest -= dt;
    if (standZeit < 0.3 || merkRest > 0) return;
    merkRest = 0.25;
    const daten = welt();
    if (!daten) return;
    const g = daten.grenzen;
    if (g && (s.pos.x < g.min.x + 1 || s.pos.x > g.max.x - 1 || s.pos.z < g.min.z + 1 || s.pos.z > g.max.z - 1)) return;
    punkt.x = s.pos.x; punkt.y = s.pos.y + 0.5; punkt.z = s.pos.z;
    const tr = kollision.strahl(punkt, runter, 1.2, strahlOpt);
    if (!tr || !tr.koerper || tr.koerper.schicht !== SCHICHT.WELT) return;
    sicher.x = s.pos.x; sicher.y = tr.punkt.y; sicher.z = s.pos.z; sicher.gueltig = true;
  }

  /** Steht dort fester Boden und ist Platz fuer den Spieler? */
  function istStandplatz(p) {
    punkt.x = p.x; punkt.y = p.y + 0.5; punkt.z = p.z;
    const tr = kollision.strahl(punkt, runter, 1.2, strahlOpt);
    if (!tr) return false;
    halb.x = S.halbBreite; halb.y = S.hoehe / 2 - 0.03; halb.z = S.halbBreite;
    mitte.x = p.x; mitte.y = p.y + S.hoehe / 2 + 0.03; mitte.z = p.z;
    return kollision.istFrei(mitte, halb, MASKE.FEST, sichtOpt);
  }

  // ---------------------------------------------------------------------------------------------
  // Lebenszyklus
  // ---------------------------------------------------------------------------------------------

  function starte() {
    eigene.length = 0; schlange.length = 0; benutzt.length = 0;
    schub = 0; nachschubRest = 0; pruefRest = 1;
    sicher.gueltig = false; standZeit = 0; merkRest = 0;
    R.welle = 0; R.wellenPhase = 'pause'; R.gegnerOffen = 0; R.boss = null;
    R.pauseRest = M.ueberleben.erstePause;
    nPause.welle = 1; nPause.dauer = R.pauseRest;
    ereignisse.sende(E.WELLE_PAUSE, nPause);
  }

  function beende() {
    eigene.length = 0; schlange.length = 0;
    sicher.gueltig = false;
    R.boss = null;
  }

  function schritt(dt) {
    merkeStandort(dt);
    if (R.wellenPhase === 'pause') {
      R.pauseRest -= dt;
      if (R.pauseRest <= 0) { R.pauseRest = 0; starteWelle(); ruecktNach(0); }
      return;
    }
    pruefRest -= dt;
    if (pruefRest <= 0) { pruefRest = 1; pruefeVerirrte(); }
    ruecktNach(dt);
    R.gegnerOffen = schlange.length + eigene.length;
    if (R.gegnerOffen <= 0) welleGeschafft();
  }

  /** Ein Wesen des Teams der Gegner ist gestorben. */
  function beiTod(wesen) { nimmHeraus(wesen); }

  /** gegner hat ein Wesen entfernt. Lebte es noch, zaehlt es nicht mehr zur Welle. */
  function beiEntfernt(wesen) {
    if (wesen && wesen.leben && !wesen.leben.tot) nimmHeraus(wesen);
  }

  /** Absturz: Schaden, wer ueberlebt, steht wieder auf festem Boden. */
  function beiAbsturz() {
    schaden.zufuegen(s, { menge: M.sturzSchaden, art: 'sturz' });
    if (s.leben.tot) return;
    const daten = welt();
    const bewegung = ctx.module.bewegung;
    if (!bewegung || typeof bewegung.setzePosition !== 'function') return;
    if (sicher.gueltig && istStandplatz(sicher)) {
      punkt.x = sicher.x; punkt.y = sicher.y; punkt.z = sicher.z;
      bewegung.setzePosition(punkt);
    } else if (daten && daten.spielerStart) {
      bewegung.setzePosition(daten.spielerStart.pos, daten.spielerStart.gier, 0);
    }
    standZeit = 0;
    nHinweis.text = 'Abgestürzt! Zurück auf festem Boden'; nHinweis.dauer = 2;
    ereignisse.sende(E.HINWEIS, nHinweis);
  }

  return { starte, beende, schritt, beiTod, beiEntfernt, beiAbsturz, gegnerZahl, gleichzeitig };
}
