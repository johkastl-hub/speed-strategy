// Raumklang und Musiklage als reine Rechnung. Ohne WebAudio, ohne DOM: laeuft kopflos und laesst sich pruefen.

/**
 * Wie laut und von welcher Seite eine Quelle zu hoeren ist.
 * @param {{x:number,y:number,z:number}} auge   Hoerer (spieler.auge)
 * @param {{x:number,y:number,z:number}} blick  Blickrichtung des Hoerers (spieler.blick)
 * @param {{x:number,y:number,z:number}} quelle Ort der Quelle
 * @param {number} hoerweite  m, dahinter ist nichts mehr zu hoeren
 * @param {{ laut: number, seite: number, abstand: number }} aus
 *   laut 0 bis 1, seite -1 (ganz links) bis 1 (ganz rechts)
 */
export function raumlage(auge, blick, quelle, hoerweite, aus) {
  const dx = quelle.x - auge.x, dy = quelle.y - auge.y, dz = quelle.z - auge.z;
  const abstand = Math.sqrt(dx * dx + dy * dy + dz * dz);
  aus.abstand = abstand;
  if (!(hoerweite > 0) || abstand >= hoerweite) { aus.laut = 0; aus.seite = 0; return aus; }
  const nah = 1 - abstand / hoerweite;
  aus.laut = nah * nah;
  // Rechts vom Hoerer: Blick (bx, bz) um 90 Grad im Uhrzeigersinn gedreht (von oben gesehen).
  const bl = Math.sqrt(blick.x * blick.x + blick.z * blick.z);
  const wl = Math.sqrt(dx * dx + dz * dz);
  if (bl < 1e-6 || wl < 1e-6) { aus.seite = 0; return aus; }
  const rechtsX = -blick.z / bl, rechtsZ = blick.x / bl;
  let seite = (dx * rechtsX + dz * rechtsZ) / wl;
  // Ganz nah klingt es von vorn, sonst springt der Ton beim Vorbeilaufen hart von Ohr zu Ohr.
  seite *= Math.min(1, wl / 1.5) * 0.85;
  aus.seite = seite < -1 ? -1 : (seite > 1 ? 1 : seite);
  return aus;
}

const klemme01 = (w) => (w < 0 ? 0 : (w > 1 ? 1 : w));
const anteil = (w, a, b) => klemme01((w - a) / (b - a));

/**
 * Wie die Musik gerade klingen soll: Tempo und Lautstaerke der vier Schichten.
 * Mit Tempo und Kombo wird sie schneller und voller, im Menue und in der Wellenpause ruhiger,
 * in der Bosswelle dichter, in Zeitlupe tiefer und langsamer.
 *
 * @param {{ phase: string, modus: string|null, wellenPhase: string, tempoAnteil: number, kombo: number, zeitskala: number }} ein
 * @param {{ musikTempoMin: number, musikTempoMax: number }} ton  KONFIG.ton
 * @param {object} aus  { bpm, staerke, dichte, bass, schlagwerk, flaeche, melodie, boss, ruhig, verstimmung }
 */
export function musikLage(ein, ton, aus) {
  const min = ton.musikTempoMin, max = ton.musikTempoMax;
  const tempo = klemme01(ein.tempoAnteil || 0);
  const kombo = Math.max(0, ein.kombo || 0);
  const skala = ein.zeitskala === undefined ? 1 : klemme01(ein.zeitskala);
  let staerke = klemme01(0.6 * tempo + 0.4 * Math.min(1, kombo / 10));
  aus.boss = false; aus.ruhig = false;

  if (ein.phase === 'menue') {
    aus.ruhig = true; staerke = 0;
    aus.bass = 0.25; aus.schlagwerk = 0; aus.flaeche = 1; aus.melodie = 0.3;
  } else if (ein.phase === 'ende') {
    aus.ruhig = true; staerke = 0;
    aus.bass = 0.3; aus.schlagwerk = 0; aus.flaeche = 1; aus.melodie = 0;
  } else {
    const ueberleben = ein.modus === 'ueberleben';
    const boss = ueberleben && ein.wellenPhase === 'boss';
    const wellenPause = ueberleben && ein.wellenPhase === 'pause';
    if (boss) staerke = Math.max(0.45, Math.min(1, staerke + 0.3));
    if (wellenPause) staerke = Math.min(staerke, 0.3) * 0.8;
    aus.boss = boss; aus.ruhig = wellenPause;
    aus.bass = 0.55 + 0.45 * staerke;
    aus.schlagwerk = anteil(staerke, 0.06, 0.4) * (wellenPause ? 0.4 : 1);
    aus.flaeche = 0.85 - 0.35 * staerke;
    let melodie = Math.max(anteil(tempo, 0.45, 0.9), anteil(kombo, 3, 10));
    if (boss) melodie = Math.max(melodie, 0.65);
    if (wellenPause) melodie *= 0.3;
    aus.melodie = melodie;
  }
  aus.staerke = staerke;
  aus.dichte = staerke;
  aus.bpm = (min + (max - min) * staerke) * (0.55 + 0.45 * skala);
  aus.verstimmung = skala >= 1 ? 0 : -500 * (1 - skala);   // Cent: in Zeitlupe bis zu einer Quarte tiefer
  return aus;
}
