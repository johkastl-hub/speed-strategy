// Bildschirm "Tastenuebersicht": entsteht vollstaendig aus KONFIG.eingabe (tasten, aktionsNamen, tastenNamen).
// Nur Browser (hinter der Kopflos-Weiche in index.js).

import { TEXTE, tastenGruppen } from './texte.js';

/**
 * @param {{ ctx: object, bau: object, wurzel: HTMLElement, zurueck: () => void }} umfeld
 * @returns {{ el: HTMLElement, oeffne(): void, schliesse(): void, setzeNurLesen(an: boolean): void }}
 */
export function baueTasten(umfeld) {
  const { ctx, bau, wurzel, zurueck } = umfeld;

  const el = bau.el('div', 'ob-schirm ob-feld', '', wurzel);
  const kopf = bau.el('div', 'ob-feld-kopf', '', el);
  bau.el('h2', 'ob-ueberschrift', TEXTE.tasten, kopf);
  const inhalt = bau.el('div', 'ob-feld-inhalt', '', el);
  const raster = bau.el('div', 'ob-tasten', '', inhalt);
  for (const gruppe of tastenGruppen(ctx.konfig)) {
    const karte = bau.el('div', 'ob-karte', '', raster);
    bau.el('h3', '', gruppe.titel, karte);
    for (const zeile of gruppe.zeilen) {
      const z = bau.el('div', 'ob-tasten-zeile', '', karte);
      bau.el('span', '', zeile.name, z);
      bau.el('b', '', zeile.tasten, z);
    }
  }
  const fuss = bau.el('div', 'ob-feld-fuss', '', el);
  bau.knopf(fuss, TEXTE.zurueck, 'zurueck', zurueck, 'ob-schmal ob-stark');

  let nurLesen = false;
  /** Im Spiel (Taste gehalten) ohne Knopf und ohne Mausereignisse. */
  function setzeNurLesen(an) {
    if (nurLesen === an) return;
    nurLesen = an;
    el.classList.toggle('ob-nur-lesen', an);
  }

  return { el, oeffne() {}, schliesse() {}, setzeNurLesen };
}
