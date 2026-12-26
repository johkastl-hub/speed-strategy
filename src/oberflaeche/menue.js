// Hauptmenue, Pause und Rundenende. Nur Browser (hinter der Kopflos-Weiche in index.js).

import { epFuerLevel } from '../kern/index.js';
import { TEXTE, TIPPS, tausender, ergebnisAnsicht, profilZeilen } from './texte.js';

/** Hintergrund des Hauptmenues: Neonstadt bei Nacht aus reinem CSS. */
export function baueHintergrund(bau, wurzel) {
  const el = bau.el('div', 'ob-hintergrund', '', wurzel);
  bau.el('div', 'ob-glut', '', el);
  bau.el('div', 'ob-stadt ob-stadt-fern', '', el);
  bau.el('div', 'ob-stadt ob-stadt-nah', '', el);
  bau.el('div', 'ob-horizont', '', el);
  const boden = bau.el('div', 'ob-boden', '', el);
  bau.el('div', 'ob-gitter', '', boden);
  return el;
}

/**
 * @param {{ ctx: object, bau: object, wurzel: HTMLElement, starte: (modus: string) => void, oeffne: (name: string) => void }} umfeld
 * @returns {{ el: HTMLElement, aktualisiere(): void }}
 */
export function baueHauptmenue(umfeld) {
  const { ctx, bau, wurzel, starte, oeffne } = umfeld;
  const { zustand, konfig } = ctx;
  let tippNummer = 0;

  const el = bau.el('div', 'ob-schirm ob-haupt', '', wurzel);
  const links = bau.el('div', 'ob-haupt-links', '', el);
  bau.el('h1', 'ob-titel', konfig.oberflaeche.titel, links);
  bau.el('p', 'ob-untertitel', konfig.oberflaeche.untertitel, links);
  bau.knopf(links, TEXTE.ueberleben, 'start', () => starte('ueberleben'), 'ob-stark');
  bau.knopf(links, TEXTE.training, 'start', () => starte('training'), 'ob-stark');
  bau.knopf(links, TEXTE.charakter, 'wechsel', () => oeffne('charakter'));
  bau.knopf(links, TEXTE.einstellungen, 'wechsel', () => oeffne('einstellungen'));
  bau.knopf(links, TEXTE.tasten, 'wechsel', () => oeffne('tasten'));

  const rechts = bau.el('div', 'ob-haupt-rechts', '', el);
  const profil = bau.el('div', 'ob-karte ob-profil', '', rechts);
  bau.el('h3', '', 'Dein Profil', profil);
  const name = bau.el('div', 'ob-profil-name', '', profil);
  const levelZeile = bau.el('div', 'ob-profil-level', '', profil);
  const level = bau.el('b', '', '', levelZeile);
  const ep = bau.el('span', 'ob-gedimmt', '', levelZeile);
  const epBalken = bau.el('i', '', '', bau.el('div', 'ob-spur', '', profil));
  const liste = bau.el('div', 'ob-liste', '', profil);
  const tippKarte = bau.el('div', 'ob-karte', '', rechts);
  bau.el('h3', '', 'Tipp', tippKarte);
  const tipp = bau.el('p', 'ob-tipp', '', tippKarte);

  /** Liest Name, Level und Rekorde neu aus dem Zustand. */
  function aktualisiere() {
    const p = zustand.profil;
    const stufe = Math.max(1, p.level | 0);
    const noetig = Math.max(1, epFuerLevel(stufe, konfig));
    const punkte = Math.max(0, Math.round(p.ep || 0));
    name.textContent = zustand.charakter.name;
    level.textContent = TEXTE.level + ' ' + stufe;
    ep.textContent = tausender(punkte) + ' ' + TEXTE.von + ' ' + tausender(noetig) + ' EP';
    epBalken.style.transform = 'scaleX(' + Math.min(1, punkte / noetig).toFixed(3) + ')';
    bau.leere(liste);
    for (const zeile of profilZeilen(p)) {
      bau.el('span', '', zeile.name, liste);
      bau.el('span', '', zeile.wert, liste);
    }
    tipp.textContent = TIPPS[tippNummer % TIPPS.length];
    tippNummer++;
  }

  aktualisiere();
  return { el, aktualisiere };
}

/**
 * @param {{ bau: object, wurzel: HTMLElement, weiter: () => void, neustart: () => void, oeffne: (name: string) => void,
 *           zumMenue: () => void }} umfeld
 */
export function bauePause(umfeld) {
  const { bau, wurzel, weiter, neustart, oeffne, zumMenue } = umfeld;
  const el = bau.el('div', 'ob-schirm ob-mittig', '', wurzel);
  bau.el('h2', 'ob-ueberschrift', TEXTE.pause, el);
  const spalte = bau.el('div', 'ob-spalte', '', el);
  bau.knopf(spalte, TEXTE.weiter, 'start', weiter, 'ob-stark');
  bau.knopf(spalte, TEXTE.neuStarten, 'start', neustart);
  bau.knopf(spalte, TEXTE.einstellungen, 'wechsel', () => oeffne('einstellungen'));
  bau.knopf(spalte, TEXTE.tasten, 'wechsel', () => oeffne('tasten'));
  bau.knopf(spalte, TEXTE.hauptmenue, 'zurueck', zumMenue);
  return { el };
}

/**
 * @param {{ bau: object, wurzel: HTMLElement, neustart: () => void, zumMenue: () => void }} umfeld
 * @returns {{ el: HTMLElement, fuelle(ergebnis: object|null): void }}
 */
export function baueEnde(umfeld) {
  const { bau, wurzel, neustart, zumMenue } = umfeld;
  const el = bau.el('div', 'ob-schirm ob-mittig ob-ende', '', wurzel);
  const modus = bau.el('div', 'ob-ende-modus', '', el);
  const titel = bau.el('h2', 'ob-ueberschrift', '', el);
  const haupt = bau.el('div', 'ob-ende-haupt', '', el);
  const hauptWert = bau.el('b', '', '', haupt);
  const hauptName = bau.el('span', '', '', haupt);
  const marken = bau.el('div', 'ob-marken', '', el);
  const karte = bau.el('div', 'ob-karte', '', el);
  const liste = bau.el('div', 'ob-liste', '', karte);
  const spalte = bau.el('div', 'ob-spalte', '', el);
  bau.knopf(spalte, TEXTE.nochmal, 'start', neustart, 'ob-stark');
  bau.knopf(spalte, TEXTE.hauptmenue, 'zurueck', zumMenue);

  /** Traegt das Ergebnis der Runde ein (ARCHITEKTUR.md, Abschnitt 7). */
  function fuelle(ergebnis) {
    const a = ergebnisAnsicht(ergebnis);
    modus.textContent = a.modus;
    titel.textContent = a.titel;
    hauptWert.textContent = a.haupt.wert;
    hauptName.textContent = a.haupt.name;
    bau.leere(marken);
    for (const m of a.marken) bau.el('div', 'ob-marke-text', m, marken);
    bau.leere(liste);
    for (const zeile of a.zeilen) {
      bau.el('span', '', zeile.name, liste);
      bau.el('span', '', zeile.wert, liste);
    }
  }

  fuelle(null);
  return { el, fuelle };
}
