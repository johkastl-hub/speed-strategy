// Zuordnung von Zustand zu Bewegung fuer die Skelettfigur. Reine Rechnung ohne three und ohne DOM, damit sie sich in
// Node pruefen laesst (test/figuren.test.mjs). Die Darstellung dazu steht in skelett.js.
//
// Die Figur spielt zwei Schichten zugleich:
//   unten  Huefte und Beine: stehen, gehen, rennen, je nach echtem Tempo und nach der Laufrichtung relativ zum Blick
//   oben   Rumpf, Arme, Kopf: dieselbe Bewegung wie unten, oder die Schusshaltung, oder kurz die Trefferbewegung
// Die Beine laufen dorthin, wohin sich die Figur wirklich bewegt (beinGier), der Oberkoerper bleibt dem Blick der
// Logik zugewandt. So zeigt das Gewehr beim Schiessen zum Ziel, auch wenn der Gegner seitlich um den Spieler kreist,
// und die Fuesse rutschen nicht, weil das Abspieltempo aus dem echten Tempo folgt.

/** Knochen der unteren Schicht (meshyrig). Alle anderen gehoeren zur oberen. */
export const KNOCHEN_UNTEN = Object.freeze(['Hips', 'LeftUpLeg', 'LeftLeg', 'LeftFoot', 'LeftToeBase', 'RightUpLeg', 'RightLeg', 'RightFoot', 'RightToeBase']);

/** Gehoert die Spur (zum Beispiel "LeftLeg.quaternion") zur unteren Schicht? */
export function istUnten(spurName) {
  const punkt = spurName.lastIndexOf('.');
  return KNOCHEN_UNTEN.indexOf(punkt < 0 ? spurName : spurName.slice(0, punkt)) >= 0;
}

/** Alle Bewegungen der Figur in fester Reihenfolge (so heissen die Clips in der Datei und im Verzeichnis). */
export const BEWEGUNGEN = Object.freeze(['stehen', 'kampfhaltung', 'stuermen', 'vor_schiessen', 'zurueck_schiessen', 'seitwaerts', 'rennen_schiessen', 'treffer', 'sturz_hinten', 'sturz_vorn']);

/** Grundwerte (der Kern mischt KONFIG.figuren.bewegung darueber, siehe ABSTIMMUNG in index.js). */
export const GANG_GRUND = Object.freeze({
  stehBis: 0.6,        // m/s (bei 1,85 m): darunter steht die Figur
  gehBis: 1.3,         // m/s: darunter geht sie, darueber laeuft sie
  rennAb: 4.1,         // m/s: ab hier der Sturmlauf (bis dahin reicht der Lauf mit rateMax)
  rateMin: 0.5,        // langsamstes Abspieltempo einer Laufbewegung
  rateMax: 1.75,       // schnellstes Abspieltempo (darueber rutschen die Fuesse lieber, als dass die Beine wirbeln)
  rueckAb: 1.75,       // rad: laeuft die Figur weiter als so vom Blick weg, geht sie rueckwaerts
  rueckBis: 1.4,       // rad: erst unter diesem Winkel laeuft sie wieder vorwaerts (Hysterese)
  // rad: so weit drehen sich die Beine hoechstens gegen den Oberkoerper. Ein Viertelkreis: wer quer laeuft (Kreisen um
  // den Spieler), laeuft mit den Beinen ganz in Laufrichtung und dreht nur den Rumpf zum Ziel. Kleinere Werte lassen
  // die Fuesse quer rutschen (bei 60 Grad bis zur Haelfte des Tempos).
  drehMax: Math.PI / 2,
  zielClip: 'vor_schiessen',   // Schusshaltung des Oberkoerpers
  sturzRate: 1.3,      // Abspieltempo der Sterbebewegungen
});

const klemme = (w, a, b) => (w < a ? a : (w > b ? b : w));

/**
 * Tempo-Tabelle aus dem Verzeichniseintrag der Figur: { clip: Schrittgeschwindigkeit in m/s bei Bezugshoehe }.
 * @param {object|null} eintrag lager.eintrag('figur.stuermer')
 */
export function tempoTabelle(eintrag) {
  const tabelle = {};
  for (const name of BEWEGUNGEN) tabelle[name] = 0;
  for (const c of (eintrag && eintrag.clips) || []) tabelle[c.name] = c.tempo || 0;
  return tabelle;
}

/** Leeres Ergebnis fuer waehleBewegung (einmal anlegen, immer wieder fuellen). */
export function neueWahl() {
  return { unten: 'stehen', oben: 'stehen', rate: 1, beinGier: 0, rueckwaerts: false, einmal: false, zielt: false };
}

/**
 * Waehlt die Bewegungen beider Schichten.
 * @param {{ basis: string, tempo: number, vor: number, seit: number, wach: boolean, treffer: boolean, sturz: string }} lage
 *   basis: 'stehen' | 'laufen' | 'schiessen' | 'tot'. tempo: m/s, umgerechnet auf die Bezugshoehe 1,85 m.
 *   vor, seit: Laufrichtung relativ zum Blick (Einheitsvektor, vor = in Blickrichtung, seit = nach rechts).
 *   wach: der Gegner hat den Spieler bemerkt (Kampfhaltung statt ruhigem Stand). treffer: Trefferbewegung laeuft.
 *   sturz: 'vorn' oder 'hinten' (nur bei basis 'tot').
 * @param {object} aus     Ergebnis von neueWahl(), wird ueberschrieben. aus.rueckwaerts vom letzten Mal gilt als Gedaechtnis.
 * @param {object} tempoVon Tabelle aus tempoTabelle()
 * @param {object} [werte] KONFIG.figuren.bewegung
 * @returns {object} aus: { unten, oben, rate, beinGier, rueckwaerts, einmal, zielt }
 *   rate: Abspieltempo der unteren Schicht (negativ = rueckwaerts abgespielt). beinGier: Drehung der Beine gegen den
 *   Blick in rad (links positiv). einmal: die Bewegung laeuft einmal durch und bleibt stehen.
 */
export function waehleBewegung(lage, aus, tempoVon, werte) {
  const W = werte || GANG_GRUND;
  const w = (name) => (W[name] === undefined ? GANG_GRUND[name] : W[name]);
  aus.einmal = false; aus.zielt = false;
  if (lage.basis === 'tot') {
    aus.unten = aus.oben = lage.sturz === 'vorn' ? 'sturz_vorn' : 'sturz_hinten';
    aus.rate = w('sturzRate'); aus.einmal = true; aus.rueckwaerts = false;
    return aus;             // beinGier bleibt, wie sie war: wer faellt, dreht sich nicht mehr
  }
  const schiesst = lage.basis === 'schiessen';
  const tempo = lage.basis === 'stehen' ? 0 : Math.max(0, lage.tempo || 0);
  if (tempo < w('stehBis')) {
    aus.unten = schiesst || lage.wach ? 'kampfhaltung' : 'stehen';
    aus.rate = 1; aus.beinGier = 0; aus.rueckwaerts = false;
  } else {
    let vor = lage.vor, seit = lage.seit;
    if (vor === undefined || seit === undefined || (vor === 0 && seit === 0)) { vor = 1; seit = 0; }
    let winkel = Math.atan2(-seit, vor) || 0;                  // links positiv, 0 = in Blickrichtung (nie -0)
    const rueck = Math.abs(winkel) > (aus.rueckwaerts ? w('rueckBis') : w('rueckAb'));
    if (rueck) winkel += winkel > 0 ? -Math.PI : Math.PI;      // die Beine zeigen dann entgegen der Laufrichtung
    aus.rueckwaerts = rueck;
    aus.beinGier = klemme(winkel, -w('drehMax'), w('drehMax')) || 0;
    let rate;
    if (rueck) {
      aus.unten = tempo < w('gehBis') ? 'zurueck_schiessen' : 'rennen_schiessen';
      rate = tempo / (tempoVon[aus.unten] || 1);
      rate = klemme(rate, w('rateMin'), w('rateMax'));
      if (aus.unten === 'rennen_schiessen') rate = -rate;       // der Lauf rueckwaerts abgespielt
    } else {
      aus.unten = tempo < w('gehBis') ? 'vor_schiessen' : (tempo < w('rennAb') ? 'rennen_schiessen' : 'stuermen');
      rate = klemme(tempo / (tempoVon[aus.unten] || 1), w('rateMin'), w('rateMax'));
    }
    aus.rate = rate;
  }
  if (schiesst) { aus.oben = w('zielClip'); aus.zielt = true; }
  else if (lage.treffer) aus.oben = 'treffer';
  else aus.oben = aus.unten;
  return aus;
}

/**
 * Welcher Sturz passt zur Schussrichtung? laengs = Anteil der Schussrichtung in Blickrichtung der Figur
 * (positiv = der Schuss kam von hinten und treibt sie nach vorn).
 */
export function sturzNach(laengs) { return laengs > 0.2 ? 'vorn' : 'hinten'; }
