// Bildschirm "Charakter erstellen": Name, Farben und Ausruestungsteile aus KONFIG.charakter, drehbare Vorschau.
// Nur Browser (hinter der Kopflos-Weiche in index.js).

import { TEXTE, TEIL_GRUPPEN } from './texte.js';
import { erzeugeVorschau } from './vorschau.js';

/**
 * @param {{ ctx: object, bau: object, wurzel: HTMLElement, logik: object, klick: (art: string) => void, zurueck: () => void }} umfeld
 * @returns {{ el: HTMLElement, oeffne(): void, schliesse(): void, bild(dtEcht: number): void, offen: boolean }}
 */
export function baueEditor(umfeld) {
  const { ctx, bau, wurzel, logik, klick, zurueck } = umfeld;
  const K = ctx.konfig.charakter;
  const c = ctx.zustand.charakter;
  let vorschau = null;
  let laufen = false;

  const el = bau.el('div', 'ob-schirm ob-feld ob-editor', '', wurzel);
  const kopf = bau.el('div', 'ob-feld-kopf', '', el);
  bau.el('h2', 'ob-ueberschrift', TEXTE.charakter, kopf);
  const inhalt = bau.el('div', 'ob-feld-inhalt', '', el);
  const teile = bau.el('div', 'ob-editor-teile', '', inhalt);

  // ---- links: Vorschau ----
  const halter = bau.el('div', 'ob-vorschau', '', teile);
  const vorschauKnoepfe = bau.el('div', 'ob-vorschau-knoepfe', '', halter);
  const stehKnopf = bau.el('button', 'ob-wahl', TEXTE.stehen, vorschauKnoepfe);
  const laufKnopf = bau.el('button', 'ob-wahl', TEXTE.laufen, vorschauKnoepfe);
  stehKnopf.type = 'button';
  laufKnopf.type = 'button';
  function setzeLaufen(an) {
    laufen = an;
    stehKnopf.classList.toggle('ob-gewaehlt', !an);
    laufKnopf.classList.toggle('ob-gewaehlt', an);
    if (vorschau) vorschau.setzeLaufen(an);
  }
  stehKnopf.addEventListener('click', () => { klick('wechsel'); setzeLaufen(false); });
  laufKnopf.addEventListener('click', () => { klick('wechsel'); setzeLaufen(true); });

  // ---- rechts: Auswahl ----
  const optionen = bau.el('div', 'ob-optionen', '', teile);

  const nameAbschnitt = bau.el('div', 'ob-abschnitt', '', optionen);
  const nameZeile = bau.el('label', 'ob-zeile', '', nameAbschnitt);
  bau.el('span', '', TEXTE.name, nameZeile);
  const nameFeld = bau.el('input', 'ob-eingabe', '', nameZeile);
  nameFeld.type = 'text';
  nameFeld.maxLength = logik.nameMax;
  nameFeld.setAttribute('autocomplete', 'off');
  nameFeld.setAttribute('spellcheck', 'false');
  nameFeld.addEventListener('input', () => { logik.setzeName(nameFeld.value); });
  // Erst beim Verlassen des Felds erscheint die bereinigte Fassung, damit das Tippen nicht gestoert wird.
  nameFeld.addEventListener('change', () => { logik.setzeName(nameFeld.value); nameFeld.value = c.name; });
  nameFeld.addEventListener('keydown', (e) => { if (e.code === 'Enter' && typeof nameFeld.blur === 'function') nameFeld.blur(); });

  const wahlKnoepfe = [];   // { el, art: 'farbe'|'teil', feld, wert }

  const farbAbschnitt = bau.el('div', 'ob-abschnitt', '', optionen);
  bau.el('h3', '', TEXTE.farben, farbAbschnitt);
  for (const feld of K.farbfelder) {
    const wahl = K.farbwahl[feld.id] || [];
    const zeile = bau.el('div', 'ob-zeile', '', farbAbschnitt);
    bau.el('span', '', feld.name, zeile);
    const reihe = bau.el('div', 'ob-reihe', '', zeile);
    for (const farbe of wahl) {
      const k = bau.el('button', 'ob-farbe', '', reihe);
      k.type = 'button';
      k.style.background = farbe;
      k.title = feld.name + ' ' + (wahl.indexOf(farbe) + 1);
      k.setAttribute('aria-label', k.title);
      k.addEventListener('click', () => { klick('wechsel'); if (logik.setzeFarbe(feld.id, farbe)) nachAenderung(); });
      wahlKnoepfe.push({ el: k, art: 'farbe', feld: feld.id, wert: farbe });
    }
  }

  const teilAbschnitt = bau.el('div', 'ob-abschnitt', '', optionen);
  bau.el('h3', '', TEXTE.ausruestung, teilAbschnitt);
  for (const gruppe of Object.keys(K.teile)) {
    const zeile = bau.el('div', 'ob-zeile', '', teilAbschnitt);
    bau.el('span', '', TEIL_GRUPPEN[gruppe] || gruppe, zeile);
    const reihe = bau.el('div', 'ob-reihe', '', zeile);
    for (const teil of K.teile[gruppe]) {
      const k = bau.el('button', 'ob-wahl', '', reihe);
      k.type = 'button';
      bau.el('b', '', teil.name, k);
      k.addEventListener('click', () => { klick('wechsel'); if (logik.setzeTeil(gruppe, teil.id)) nachAenderung(); });
      wahlKnoepfe.push({ el: k, art: 'teil', feld: gruppe, wert: teil.id });
    }
  }

  const fuss = bau.el('div', 'ob-feld-fuss', '', el);
  bau.knopf(fuss, TEXTE.fertig, 'zurueck', zurueck, 'ob-schmal ob-stark');
  bau.knopf(fuss, TEXTE.zufall, 'wechsel', () => { if (logik.zufall()) nachAenderung(); }, 'ob-schmal');
  bau.knopf(fuss, TEXTE.standard, 'wechsel', () => { if (logik.zuruecksetzen()) nachAenderung(); }, 'ob-schmal');

  /** Markiert die gewaehlten Farben und Teile nach dem Zustand. */
  function gleicheAb() {
    for (const k of wahlKnoepfe) {
      const ist = k.art === 'farbe' ? c.farben[k.feld] : c.teile[k.feld];
      k.el.classList.toggle('ob-gewaehlt', ist === k.wert);
    }
  }

  function nachAenderung() {
    gleicheAb();
    if (vorschau) vorschau.setzeCharakter(c);
  }

  function oeffne() {
    gleicheAb();
    nameFeld.value = c.name;
    if (!vorschau) vorschau = erzeugeVorschau(ctx, halter, bau);
    setzeLaufen(false);
  }

  function schliesse() {
    if (nameFeld.value !== c.name) { logik.setzeName(nameFeld.value); nameFeld.value = c.name; }
    if (vorschau) { vorschau.entsorge(); vorschau = null; }
  }

  function bild(dtEcht) { if (vorschau) vorschau.bild(dtEcht); }

  return { el, oeffne, schliesse, bild, get offen() { return !!vorschau; }, get vorschau() { return vorschau; } };
}
