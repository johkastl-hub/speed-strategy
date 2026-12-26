// Das ganze Verzeichnis des Lagers: alle Dateien, die das Spiel laden darf, als Daten.
// Zusammengesetzt aus drei Teilen mit je einem Besitzer, damit sich die Module beim Umbau nicht ins Gehege kommen:
//   verzeichnis_welt.js     Modul welt     Textursätze, Abziehbilder, Himmel, Requisiten, Bausatzteile
//   verzeichnis_figuren.js  Modul gegner   Figuren mit Skelett und Bewegungen
//   verzeichnis_waffen.js   Modul waffen   Gewehre
// Nur Daten, kein three, kein DOM. Der Node-Test test/lager.test.mjs prüft jede Datei, Lizenz und Quelle.

import { WELT, BAUSATZ_START, BAUSATZ_VORRAT } from './verzeichnis_welt.js';
import { FIGUREN } from './verzeichnis_figuren.js';
import { WAFFEN } from './verzeichnis_waffen.js';

/**
 * Die beiden Bausätze (Quaternius, CC0). Die Kennung eines Teils ist '<paket>/<Name>', der Name steht in
 * assets/bausaetze/katalog.json (dort mit Maßen, Dreiecken und Materialien).
 */
export const BAUSATZ_PAKETE = Object.freeze({
  downtown: Object.freeze({
    ordner: 'assets/bausaetze/downtown_city_megakit/gltf/',
    lizenz: 'CC0 1.0 (gemeinfrei, keine Namensnennung nötig)',
    quelle: 'Quaternius, Downtown City MegaKit, https://quaternius.com',
  }),
  scifi: Object.freeze({
    ordner: 'assets/bausaetze/modular_scifi_megakit/gltf/',
    lizenz: 'CC0 1.0 (gemeinfrei, keine Namensnennung nötig)',
    quelle: 'Quaternius, Modular Sci-Fi MegaKit, https://quaternius.com',
  }),
});
export const BAUSATZ_KATALOG = 'assets/bausaetze/katalog.json';

export const VERZEICHNIS = Object.freeze([...WELT, ...FIGUREN, ...WAFFEN]);
export { BAUSATZ_START, BAUSATZ_VORRAT };

const NACH_KENNUNG = new Map();
for (const e of VERZEICHNIS) {
  if (NACH_KENNUNG.has(e.kennung)) throw new Error('Lager: Kennung doppelt im Verzeichnis: ' + e.kennung);
  NACH_KENNUNG.set(e.kennung, e);
}

/** true, wenn die Kennung ein Bausatzteil meint ('downtown/Building_Large_2'). */
export function istBausatzKennung(kennung) {
  const i = typeof kennung === 'string' ? kennung.indexOf('/') : -1;
  return i > 0 && Object.prototype.hasOwnProperty.call(BAUSATZ_PAKETE, kennung.slice(0, i));
}

/**
 * Eintrag zu einer Kennung. Bausatzteile bekommen ihren Eintrag aus der Kennung gebaut.
 * @returns {object|null}
 */
export function findeEintrag(kennung) {
  const e = NACH_KENNUNG.get(kennung);
  if (e) return e;
  if (!istBausatzKennung(kennung)) return null;
  const i = kennung.indexOf('/'), paket = kennung.slice(0, i), name = kennung.slice(i + 1);
  if (!/^[A-Za-z0-9_.-]+$/.test(name)) return null;
  const p = BAUSATZ_PAKETE[paket];
  return { kennung, art: 'bausatzteil', paket: 'bedarf', titel: name, datei: p.ordner + name + '.gltf', lizenz: p.lizenz, quelle: p.quelle };
}

/** Alle Dateien eines Eintrags (Pfade ab dem Spielordner), auch die, die das Lager nicht lädt. */
export function dateienVon(eintrag) {
  const liste = [];
  if (eintrag.datei) liste.push(eintrag.datei);
  if (eintrag.karten) for (const pfad of Object.values(eintrag.karten)) liste.push(pfad);
  if (eintrag.clips) for (const c of eintrag.clips) if (c.datei) liste.push(c.datei);
  return liste;
}

/** Kennungen des Startpakets: alles mit paket 'start' und die Bausatzteile aus BAUSATZ_START. */
export function startpaket() {
  return VERZEICHNIS.filter((e) => e.paket === 'start').map((e) => e.kennung).concat(BAUSATZ_START);
}
