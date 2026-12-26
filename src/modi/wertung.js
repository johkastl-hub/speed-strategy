// Punkte, Stilpunkte und Kombo. Ohne DOM, ohne three.
//
// Jede Stilaktion (Schluessel aus KONFIG.modi.stil) zaehlt die Kombo um eins hoch, setzt das Kombofenster neu
// und bringt Stilpunkte mal Kombofaktor als Punkte. Laeuft das Fenster ab, verfaellt die Kombo.
// Damit Dauerfeuer und Tastenhaemmern die Anzeige nicht fluten, hat jede Aktion eine kurze Sperre
// (KONFIG.modi.stilSperre, Sekunden Spielzeit). Abschuesse zaehlen immer.

import { E } from '../kern/index.js';

/** Bewegungsarten, die als "in der Luft" gelten, auch wenn bewegung amBoden anders fuehrt. */
const LUFT_ARTEN = { wandlauf: true, haken: true, jetpack: true, raketenschuhe: true };

/**
 * @param {object} ctx
 * @param {{ aktiv: boolean }} lage  gemeinsame Lage des Moduls (aktiv = Runde laeuft)
 */
export function erzeugeWertung(ctx, lage) {
  const { zustand, konfig, ereignisse } = ctx;
  const R = zustand.runde;
  const s = zustand.spieler;
  const M = konfig.modi;

  // Wiederverwendete Nutzlasten (Hoerer duerfen sie nicht behalten).
  const nStil = { art: '', punkte: 0, text: '' };
  const nKombo = { zahl: 0, faktor: 1 };
  const nVerloren = { zahl: 0 };
  const nPunkte = { punkte: 0, plus: 0 };

  /** art -> zustand.zeit, ab der die Aktion wieder zaehlt */
  const frei = Object.create(null);
  let wandlaufLaeuft = false, wandlaufGezaehlt = false, wandlaufSeit = 0;
  let messerWesen = null, letzterAbschuss = null;

  /** Punkte gutschreiben (ohne Kombofaktor). Sendet E.PUNKTE_GEAENDERT mit dem neuen Stand. */
  function gibPunkte(menge) {
    const plus = Math.round(menge);
    if (!(plus > 0)) return 0;
    R.punkte += plus;
    nPunkte.punkte = R.punkte; nPunkte.plus = plus;
    ereignisse.sende(E.PUNKTE_GEAENDERT, nPunkte);
    return plus;
  }

  /**
   * Eine Stilaktion verbuchen.
   * @param {string} art      Schluessel aus KONFIG.modi.stil
   * @param {number} [zusatz] weitere Punkte, die mit dem Kombofaktor malgenommen werden (Rollenpunkte beim Abschuss)
   * @param {boolean} [immer] true = die Sperre der Aktion gilt nicht
   * @returns {boolean} ob die Aktion gezaehlt hat
   */
  function stil(art, zusatz = 0, immer = false) {
    const a = M.stil[art];
    if (!a) return false;
    if (!immer) {
      const sperre = M.stilSperre ? M.stilSperre[art] : 0;
      if (sperre > 0) {
        if (zustand.zeit < (frei[art] || 0)) return false;
        frei[art] = zustand.zeit + sperre;
      }
    }
    const k = R.kombo, K = M.kombo;
    k.zahl++;
    if (k.zahl > k.hoechste) k.hoechste = k.zahl;
    k.faktor = 1 + K.faktorJeStufe * Math.min(k.zahl, K.maxStufen);
    k.rest = K.fenster;
    R.stilpunkte += a.punkte;
    nStil.art = art; nStil.punkte = a.punkte; nStil.text = a.text;
    ereignisse.sende(E.STIL_AKTION, nStil);
    nKombo.zahl = k.zahl; nKombo.faktor = k.faktor;
    ereignisse.sende(E.KOMBO_GEAENDERT, nKombo);
    gibPunkte((a.punkte + zusatz) * k.faktor);
    return true;
  }

  function inDerLuft() {
    if (LUFT_ARTEN[s.bewegungsart]) return true;
    return !s.amBoden && s.luftZeit >= (M.luftAbschussAb || 0);
  }

  /**
   * Abschuss durch den Spieler (Gegner oder Zieldummy). Nutzlast von E.WESEN_TOT.
   * Zaehlt Abschuss und Kopftreffer und verbucht die Stilaktionen dazu.
   */
  function abschuss(d) {
    const w = d.wesen;
    R.abschuesse++;
    letzterAbschuss = w;
    const rolle = konfig.gegner.rollen[w.rolle];
    stil('abschuss', rolle && rolle.punkte > 0 ? rolle.punkte : 0, true);
    if (d.zone === 'kopf') { R.kopftreffer++; stil('kopftreffer', 0, true); }
    else if (d.zone === 'schwachstelle') stil('schwachstelle', 0, true);
    if (d.waffe === 'messer' || d.art === 'nahkampf') { messerWesen = w; stil('messer', 0, true); }
    if (inDerLuft()) stil('luftAbschuss', 0, true);
    if (s.tempoAnteil >= (M.tempoAbschussAb === undefined ? 0.7 : M.tempoAbschussAb)) stil('tempoAbschuss', 0, true);
  }

  function wandsprung() { stil('wandsprung'); }

  function verliereKombo() {
    const k = R.kombo;
    if (k.zahl <= 0) { k.rest = 0; return; }
    nVerloren.zahl = k.zahl;
    k.zahl = 0; k.faktor = 1; k.rest = 0;
    ereignisse.sende(E.KOMBO_VERLOREN, nVerloren);
    nKombo.zahl = 0; nKombo.faktor = 1;
    ereignisse.sende(E.KOMBO_GEAENDERT, nKombo);
  }

  function starte() {
    for (const art in frei) frei[art] = 0;
    wandlaufLaeuft = false; wandlaufGezaehlt = false; wandlaufSeit = 0;
    messerWesen = null; letzterAbschuss = null;
  }

  function schritt(dt) {
    // Ein Wandlauf zaehlt erst, wenn er wirklich gehalten wird (kein Punkt fuer blosses Anstreifen).
    if (wandlaufLaeuft && !wandlaufGezaehlt && R.zeit - wandlaufSeit >= (M.wandlaufMinDauer || 0)) {
      wandlaufGezaehlt = true;
      stil('wandlauf', 0, true);
    }
    const k = R.kombo;
    if (k.zahl > 0) {
      k.rest -= dt;
      if (k.rest <= 0) verliereKombo();
    }
  }

  const laeuft = () => lage.aktiv && !s.leben.tot;

  // ---- Stil-Ereignisse der Bewegung ----
  ereignisse.an(E.SPIELER_RUTSCHEN_START, () => { if (laeuft()) stil('rutschen'); });
  ereignisse.an(E.SPIELER_DASH, () => { if (laeuft()) stil('dash'); });
  ereignisse.an(E.SPIELER_HAKEN_START, () => { if (laeuft()) stil('haken'); });
  ereignisse.an(E.SPIELER_SPRUNGFELD, () => { if (laeuft()) stil('sprungfeld'); });
  ereignisse.an(E.SPIELER_FLUG_START, () => { if (laeuft()) stil('flug'); });
  ereignisse.an(E.SPIELER_WANDLAUF_START, () => {
    if (!laeuft()) return;
    wandlaufLaeuft = true; wandlaufGezaehlt = false; wandlaufSeit = R.zeit;
  });
  ereignisse.an(E.SPIELER_WANDLAUF_ENDE, (d) => {
    if (!laeuft()) { wandlaufLaeuft = false; return; }
    if (wandlaufLaeuft && !wandlaufGezaehlt && d && d.dauer >= (M.wandlaufMinDauer || 0)) stil('wandlauf', 0, true);
    wandlaufLaeuft = false; wandlaufGezaehlt = false;
    if (d && d.absprung) wandsprung();
  });
  ereignisse.an(E.SPIELER_SPRUNG, (d) => { if (laeuft() && d && d.art === 'wand') wandsprung(); });

  // ---- Fundstuecke ----
  ereignisse.an(E.TRUHE_GEOEFFNET, () => { if (laeuft()) stil('truhe'); });

  // ---- Treffer in der Kette: nur Treffer des Spielers auf das Team der Gegner ----
  ereignisse.an(E.SCHADEN_ERLITTEN, (d) => {
    if (!lage.aktiv || d.quelle !== s || !d.ziel || d.ziel.team !== 'gegner') return;
    if (d.getoetet) return;          // den toedlichen Treffer verbucht abschuss()
    if (d.zone === 'kopf') stil('kopftreffer');
    else if (d.zone === 'schwachstelle') stil('schwachstelle');
    else stil('treffer');
  });

  // ---- Messer: Rueckfall, falls der Abschuss nicht schon als Messerabschuss erkannt wurde ----
  ereignisse.an(E.WAFFE_MESSER, (d) => {
    if (!lage.aktiv || !d || !d.getroffen || !d.wesen) return;
    const w = d.wesen;
    if (w === letzterAbschuss && w !== messerWesen && w.leben && w.leben.tot) { messerWesen = w; stil('messer', 0, true); }
  });

  return { starte, schritt, stil, gibPunkte, abschuss, verliereKombo };
}
