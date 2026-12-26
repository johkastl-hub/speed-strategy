// STUMMEL des Ordners effekte (Modul effekte). Erfuellt den Vertrag (ARCHITEKTUR.md, Abschnitt "effekte") und tut nichts
// Sichtbares: Er zaehlt nur, was er zeichnen muesste. Feste Kopie des Stummels: gehoert dem Kern, wird NICHT ersetzt (Ersatz und Testpartner).

import { E } from '../../kern/index.js';

/** Kennzeichen des Stummels. Echte Module exportieren das NICHT. */
export const STUMMEL = true;

export function erzeuge(ctx) {
  const zaehler = { schuesse: 0, treffer: 0, kisten: 0 };
  // Auch kopflos darf man zuhoeren; gezeichnet wird nur im Browser (ctx.kopflos === false).
  ctx.ereignisse.an(E.WAFFE_SCHUSS, () => { zaehler.schuesse++; });
  ctx.ereignisse.an(E.SCHADEN_ERLITTEN, () => { zaehler.treffer++; });
  ctx.ereignisse.an(E.KISTE_ZERSTOERT, () => { zaehler.kisten++; });
  return {
    name: 'effekte',
    zaehler,
    starte() { zaehler.schuesse = 0; zaehler.treffer = 0; zaehler.kisten = 0; },
    bild() { /* hier entstehen spaeter Muendungsfeuer, Leuchtspuren, Kleckse */ },
  };
}
