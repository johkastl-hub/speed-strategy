// STUMMEL des Ordners ton (Modul effekte). Erfuellt den Vertrag (ARCHITEKTUR.md, Abschnitt "ton") und bleibt stumm.
// Feste Kopie des Stummels: gehoert dem Kern, wird NICHT ersetzt (Ersatz und Testpartner).

import { E } from '../../kern/index.js';

/** Kennzeichen des Stummels. Echte Module exportieren das NICHT. */
export const STUMMEL = true;

export function erzeuge(ctx) {
  let bereit = false;
  // WebAudio darf erst nach der ersten Nutzergeste starten und nie im Kopflos-Betrieb.
  ctx.ereignisse.an(E.EINGABE_ERSTE_GESTE, () => { if (!ctx.kopflos) bereit = true; });
  return {
    name: 'ton',
    /** true, sobald der Ton starten duerfte. */
    get bereit() { return bereit; },
    bild() { /* hier entstehen spaeter Toene und Musik */ },
  };
}
