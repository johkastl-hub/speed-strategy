// Das Spiel mit ALLEN echten Modulen, fest eingebunden. Ohne DOM: laeuft im Browser und kopflos in Node.
// test/kopflos.mjs nutzt diese Datei: Ist irgendein Modul kaputt, faellt der Test (so soll es sein).
// Die Verdrahtung selbst steht in src/kern/aufbau.js. Der Browser laedt ueber src/lader.js (mit Stummel-Ersatz).

import { baueSpiel, MODUL_REIHENFOLGE } from './kern/aufbau.js';

import * as welt from './welt/index.js';
import * as bewegung from './bewegung/index.js';
import * as waffen from './waffen/index.js';
import * as figuren from './figuren/index.js';
import * as gegner from './gegner/index.js';
import * as fundstuecke from './fundstuecke/index.js';
import * as modi from './modi/index.js';
import * as effekte from './effekte/index.js';
import * as ton from './ton/index.js';
import * as oberflaeche from './oberflaeche/index.js';

export { MODUL_REIHENFOLGE };

/** Tabelle aller echten Module. */
export const ECHTE_MODULE = Object.freeze({ welt, bewegung, waffen, figuren, gegner, fundstuecke, modi, effekte, ton, oberflaeche });

/**
 * Baut das Spiel mit allen echten Modulen auf. Optionen wie baueSpiel (src/kern/aufbau.js).
 * @returns {object} ctx
 */
export function erzeugeSpiel(optionen = {}) {
  return baueSpiel(ECHTE_MODULE, optionen);
}
