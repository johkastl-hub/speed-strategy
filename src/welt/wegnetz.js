// Wegnetz fuer die Gegner. Die Knoten werden von Hand gesetzt, die Kanten rechnet diese Datei selbst aus:
// Zwei Knoten gleicher Hoehe sind verbunden, wenn ein Gegner die gerade Strecke wirklich gehen kann
// (kein fester Koerper im Weg, durchgehend Boden unter den Fuessen). Aus allen begehbaren Strecken bleibt der
// Gabriel-Graph: eine Kante faellt weg, wenn ein dritter Knoten naeher an ihrer Mitte liegt und ueber zwei kuerzere
// begehbare Strecken erreichbar ist. So bleibt das Netz zusammenhaengend, uebersichtlich und frei von Abkuerzungen
// durch Mauern oder Kisten. Hoehenunterschiede gibt es nur ueber die ausdruecklich genannten Treppenkanten.
// Ohne three, ohne DOM.

import { SCHICHT, MASKE } from '../kern/index.js';

const mitte = { x: 0, y: 0, z: 0 };
const oben = { x: 0, y: 0, z: 0 };

/**
 * Kann ein Gegner die gerade Strecke von a nach b gehen? Beide Punkte sind Fusspunkte gleicher Hoehe.
 * @param {object} kollision
 * @param {{x:number,y:number,z:number}} a
 * @param {{x:number,y:number,z:number}} b
 * @param {number} halbBreite halbe Breite des Pruefquaders (Gegner plus Luft)
 */
export function streckeBegehbar(kollision, a, b, halbBreite = 0.55) {
  const dx = b.x - a.x, dz = b.z - a.z;
  const laenge = Math.hypot(dx, dz);
  const halb = { x: halbBreite, y: 0.9, z: halbBreite };
  const schritte = Math.max(1, Math.ceil(laenge / 0.25));
  for (let i = 0; i <= schritte; i++) {
    const t = i / schritte;
    mitte.x = a.x + dx * t; mitte.y = a.y + 1.0; mitte.z = a.z + dz * t;
    if (!kollision.istFrei(mitte, halb, MASKE.FEST)) return false;
    oben.x = mitte.x; oben.y = a.y + 0.5; oben.z = mitte.z;
    const boden = kollision.bodenUnter(oben, 1.0, SCHICHT.WELT);
    if (!boden || Math.abs(boden.y - a.y) > 0.05) return false;
  }
  return true;
}

/**
 * Baut das Wegnetz.
 * @param {object} ctx
 * @param {Array<{ name: string, x: number, y?: number, z: number, weg: string, deckung?: boolean }>} angaben
 * @param {Array<[string, string]>} [treppen]  feste Kanten ueber Treppen (Namen der Knoten)
 * @param {{ reichweite?: number, halbBreite?: number }} [o]
 * @returns {{ knoten: Array<{ id: number, pos: {x,y,z}, nachbarn: number[], weg: string, deckung: boolean }>, namen: Map<string, number> }}
 */
export function baueWegnetz(ctx, angaben, treppen = [], o = {}) {
  const { kollision } = ctx;
  const R = o.reichweite || 14, halbBreite = o.halbBreite || 0.55;
  const n = angaben.length;
  const namen = new Map();
  const knoten = angaben.map((a, i) => {
    if (namen.has(a.name)) throw new Error('Wegnetz: Knotenname doppelt: ' + a.name);
    namen.set(a.name, i);
    return { id: i, pos: { x: a.x, y: a.y || 0, z: a.z }, nachbarn: [], weg: a.weg, deckung: !!a.deckung };
  });

  // Alle begehbaren Strecken innerhalb der Reichweite.
  const frei = [];
  const weite = [];
  for (let i = 0; i < n; i++) { frei.push(new Uint8Array(n)); weite.push(new Float32Array(n)); }
  for (let i = 0; i < n; i++) {
    for (let j = i + 1; j < n; j++) {
      const a = knoten[i].pos, b = knoten[j].pos;
      const d = Math.hypot(a.x - b.x, a.z - b.z);
      weite[i][j] = weite[j][i] = d;
      if (d > R || Math.abs(a.y - b.y) > 0.05) continue;
      if (streckeBegehbar(kollision, a, b, halbBreite)) { frei[i][j] = 1; frei[j][i] = 1; }
    }
  }

  // Gabriel-Graph ueber den begehbaren Strecken.
  const verbinde = (i, j) => {
    if (knoten[i].nachbarn.indexOf(j) < 0) knoten[i].nachbarn.push(j);
    if (knoten[j].nachbarn.indexOf(i) < 0) knoten[j].nachbarn.push(i);
  };
  for (let i = 0; i < n; i++) {
    for (let j = i + 1; j < n; j++) {
      if (!frei[i][j]) continue;
      const d2 = weite[i][j] * weite[i][j];
      let bleibt = true;
      for (let k = 0; k < n && bleibt; k++) {
        if (k === i || k === j || !frei[i][k] || !frei[k][j]) continue;
        if (weite[i][k] * weite[i][k] + weite[k][j] * weite[k][j] < d2 - 1e-6) bleibt = false;
      }
      if (bleibt) verbinde(i, j);
    }
  }

  for (const [von, nach] of treppen) {
    if (!namen.has(von) || !namen.has(nach)) throw new Error('Wegnetz: Treppenkante mit unbekanntem Knoten: ' + von + ' nach ' + nach);
    verbinde(namen.get(von), namen.get(nach));
  }
  for (const k of knoten) k.nachbarn.sort((a, b) => a - b);
  return { knoten, namen };
}
