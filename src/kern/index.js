// Sammelstelle des Kerns: alles, was Module aus dem Kern einbinden duerfen.
export { E, erzeugeEreignisse } from './ereignisse.js';
export { KONFIG, PALETTE, ABSTIMMBAR, tempoBonus, epFuerLevel, wendeAbstimmungAn, mischeTief } from './konfig.js';
export { SCHICHT, MASKE, erzeugeKollisionswelt } from './kollision.js';
export { erzeugeLeben, erzeugeSchaden } from './schaden.js';
export { erzeugeZustand } from './zustand.js';
export { erzeugeSpeicher } from './speicher.js';
export { erzeugeSchleife } from './schleife.js';
export { erzeugeEingabe } from './eingabe.js';
export { standardAutopilot, takt } from './autopilot.js';
export * as M from './mathe.js';
export {
  TAU, GRAD, v3, klemme, klemme01, mischeZahl, anteil, weich, daempfe, naehere, winkelUnterschied,
  blickVektor, vorVektor, rechtsVektor, gierZu, nickZu, abstand, abstandXZ, abstandPunktStrecke, punktImQuader,
  erzeugeZufall,
} from './mathe.js';
export { pruefeWeltdaten, pruefeFigur, WELT_MINDESTENS } from './pruefung.js';
