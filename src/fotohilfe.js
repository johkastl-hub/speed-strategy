// Fotohilfe: feste Blickpunkte fuer Pruef- und Vergleichsfotos, eingefrorene Simulation, Gegner vor die Kamera.
// Gehoert zum Kern (nur haupt.js bindet sie ein) und laeuft nur im Browser. Beschrieben in ARCHITEKTUR.md Abschnitt 13.
//
// Ein Blickpunkt: { name, p: [x, y, z] Fusspunkt des Spielers, ziel: [x, y, z] Punkt, auf den er schaut }.
// Die Kamera sitzt auf Augenhoehe (KONFIG.spieler.augenhoehe) ueber dem Fusspunkt. Norden ist -Z.

/** Blickpunkte der Arena (Modus ueberleben). Nummern ab 1 in dieser Reihenfolge. */
export const BLICKPUNKTE_ARENA = Object.freeze([
  { name: 'start_sued', titel: 'Start im Sueden, Blick nach Norden', p: [0, 0, 35.5], ziel: [0, 3.2, 0] },
  { name: 'platz_mitte', titel: 'Platz in der Mitte vor der Zentrale', p: [-3, 0, 21], ziel: [1, 3.0, 0] },
  { name: 'boulevard_west', titel: 'Boulevard im Westen', p: [-33, 0, 25], ziel: [-30.5, 2.6, -12] },
  { name: 'gasse_ost', titel: 'Gasse im Osten', p: [30.6, 0, 23.5], ziel: [32.4, 2.2, -12] },
  { name: 'garten', titel: 'Garten im Suedosten', p: [28.6, 0, 28.6], ziel: [34, 3.0, 34] },
  { name: 'depot', titel: 'Depot im Nordwesten', p: [-23, 0, -23], ziel: [-34, 2.4, -33] },
  { name: 'nordtor', titel: 'Nordtor (Gegnertor)', p: [0, 0, -13], ziel: [0, 3.4, -42] },
  { name: 'blick_nach_oben', titel: 'Blick nach oben ueber die Zentrale', p: [15, 0, 7], ziel: [9, 9.5, -4] },
  { name: 'werkstatt', titel: 'Werkstatt im Suedwesten', p: [-24, 0, 26], ziel: [-35, 2.0, 33] },
  { name: 'funkturm', titel: 'Funkturm im Nordosten', p: [21, 0, -22], ziel: [33, 6.5, -33.5] },
]);

/** Blickpunkte des Parcours (Modus training). */
export const BLICKPUNKTE_PARCOURS = Object.freeze([
  { name: 'start', titel: 'Start, Blick die Bahn entlang', p: [0, 0, 63], ziel: [0, 2.2, 40] },
  { name: 'huerden_grube', titel: 'Huerden und erste Grube', p: [3, 0, 37], ziel: [0, 0, 24] },
  { name: 'rutschen', titel: 'Rutschwand', p: [0, 0, 22.5], ziel: [0, 1.6, 14] },
  { name: 'wandlauf', titel: 'Zweite Grube mit Wandlauf', p: [0, 0, 11.5], ziel: [-7, 2.2, -10] },
  { name: 'sprungfeld', titel: 'Sprungfeld vor dem Podest', p: [0, 0, -11], ziel: [0, 5.2, -22] },
  { name: 'schlucht_haken', titel: 'Auf dem Podest, Blick zur Hakenschlucht', p: [0, 6, -25], ziel: [0, 9.5, -62] },
  { name: 'ziel', titel: 'Ziel', p: [4.5, 6, -59.2], ziel: [0, 9.4, -68] },
  { name: 'blick_nach_oben', titel: 'Blick nach oben zum Hakenbalken', p: [0, 0, -44], ziel: [0, 13, -61] },
]);

const SAETZE = { arena: BLICKPUNKTE_ARENA, parcours: BLICKPUNKTE_PARCOURS };
const MODUS_ZU_SATZ = { ueberleben: 'arena', training: 'parcours' };
const SATZ_ZU_MODUS = { arena: 'ueberleben', parcours: 'training' };
const ROLLEN_GEMISCHT = ['stuermer', 'scharfschuetze', 'flankierer'];

/**
 * @param {{ ctx: object, dom: object, friere: (an: boolean, bewegt?: boolean) => void, zeigeWaffe: (an: boolean) => void }} o
 *   friere: haelt die Simulation in haupt.js an (Bilder laufen weiter, mit bewegt bekommt bild() weiter Zeit).
 *   zeigeWaffe: zweiter Durchgang an oder aus.
 */
export function erzeugeFotohilfe({ ctx, dom, friere, zeigeWaffe }) {
  const augen = ctx.konfig.spieler.augenhoehe;

  function zeigeOberflaeche(an) {
    const wert = an ? '' : 'hidden';
    if (dom.oberflaeche) dom.oberflaeche.style.visibility = wert;
    if (dom.effektEbene) dom.effektEbene.style.visibility = wert;
  }

  /**
   * Stellt einen festen Blickpunkt ein und friert die Simulation ein. Laeuft noch keine Runde (oder die falsche
   * Karte), startet die passende.
   * @param {number|string} nr Nummer ab 1 oder Name des Blickpunkts
   * @param {{ satz?: 'arena'|'parcours', hud?: boolean, waffe?: boolean, gegner?: number, rolle?: string, friere?: boolean, bewegt?: boolean }} [o]
   *   satz: Vorgabe ist die Karte der laufenden Runde, sonst 'arena'. hud: false blendet Oberflaeche und Effekt-Ebene aus.
   *   waffe: false laesst das Waffenmodell weg. gegner: so viele Gegner vor die Kamera stellen. friere: false laesst die Simulation laufen.
   *   bewegt: true = die Simulation steht (niemand laeuft, schiesst, stirbt), aber bild() bekommt weiter Zeit: Figuren
   *   spielen ihre Bewegung, Effekte laufen. Vorgabe false: alles steht, zwei Fotos desselben Blickpunkts sind gleich.
   * @returns {object|null} der Blickpunkt samt gier und nick, oder null bei unbekannter Nummer
   */
  function foto(nr, o = {}) {
    const z = ctx.zustand;
    const satz = o.satz && SAETZE[o.satz] ? o.satz : (MODUS_ZU_SATZ[z.modus] || 'arena');
    const liste = SAETZE[satz];
    const index = typeof nr === 'string' && Number.isNaN(Number(nr)) ? liste.findIndex((b) => b.name === nr) : Number(nr) - 1;
    const b = liste[index];
    if (!b) return null;
    if (z.modus !== SATZ_ZU_MODUS[satz] || z.phase !== 'spiel') {
      friere(false);
      ctx.spiel.starte(SATZ_ZU_MODUS[satz]);
    }
    const dx = b.ziel[0] - b.p[0], dy = b.ziel[1] - (b.p[1] + augen), dz = b.ziel[2] - b.p[2];
    const gier = Math.atan2(-dx, -dz), nick = Math.atan2(dy, Math.hypot(dx, dz));
    ctx.module.bewegung.setzePosition({ x: b.p[0], y: b.p[1], z: b.p[2] }, gier, nick);
    friere(o.friere !== false, o.bewegt === true);
    zeigeOberflaeche(o.hud !== false);
    zeigeWaffe(o.waffe !== false);
    if (o.gegner > 0) fotoGegner(o.gegner, { rolle: o.rolle });
    return { satz, nr: index + 1, name: b.name, titel: b.titel, p: b.p.slice(), ziel: b.ziel.slice(), gier, nick };
  }

  /**
   * Stellt Gegner sichtbar vor die Kamera: in versetzten Reihen, alle blicken zum Spieler. Genommen werden nur
   * Plaetze, die von der Kamera aus frei zu sehen sind (Kopf, Brust und Fuesse) und Boden unter sich haben.
   * Vorhandene Gegner werden vorher entfernt. Braucht eine laufende Runde.
   * @param {number} anzahl
   * @param {{ rolle?: string, abstand?: number, reihe?: number, breite?: number }} [o]
   *   rolle: 'stuermer' (Vorgabe), 'scharfschuetze', 'flankierer', 'endgegner', 'dummy' oder 'gemischt'.
   *   abstand: Meter bis zur ersten Reihe (Vorgabe 6). reihe: Abstand der Reihen (2.8). breite: Abstand nebeneinander (2.2).
   * @returns {number} Zahl der gestellten Gegner (kleiner als anzahl, wenn vor der Kamera nicht genug freie Plaetze sind)
   */
  function fotoGegner(anzahl, o = {}) {
    const gegner = ctx.module.gegner, s = ctx.zustand.spieler, kollision = ctx.kollision;
    if (!gegner || typeof gegner.spawne !== 'function' || ctx.zustand.phase === 'menue') return 0;
    if (typeof gegner.entferneAlle === 'function') gegner.entferneAlle();
    const abstand = o.abstand || 6, reihe = o.reihe || 2.8, breite = o.breite || 2.2;
    const vx = -Math.sin(s.gier), vz = -Math.cos(s.gier);      // Blick in der Ebene
    const rx = Math.cos(s.gier), rz = -Math.sin(s.gier);       // rechts davon
    const auge = { x: s.pos.x, y: s.pos.y + augen, z: s.pos.z };
    const ziel = { x: 0, y: 0, z: 0 }, runter = { x: 0, y: -1, z: 0 };
    const frei = (pos) => {
      for (const h of [1.75, 1.0, 0.2]) {
        ziel.x = pos.x; ziel.y = pos.y + h; ziel.z = pos.z;
        if (!kollision.sichtlinie(auge, ziel)) return false;
      }
      ziel.y = pos.y + 1.0;
      return !!kollision.strahl(ziel, runter, 1.3);
    };
    let n = 0;
    for (let r = 0; r < 18 && n < anzahl; r++) {
      const vor = abstand + r * reihe;
      const seitenMax = Math.max(1, Math.floor(vor * 0.42 / breite));     // was links und rechts noch ins Bild passt
      for (let i = 0; i <= seitenMax * 2 && n < anzahl; i++) {
        const k = i === 0 ? 0 : (i % 2 ? (i + 1) / 2 : -i / 2);
        const seit = k * breite + (r % 2 ? breite / 2 : 0);
        const pos = { x: s.pos.x + vx * vor + rx * seit, y: s.pos.y, z: s.pos.z + vz * vor + rz * seit };
        if (!frei(pos)) continue;
        const rolle = o.rolle === 'gemischt' ? ROLLEN_GEMISCHT[n % ROLLEN_GEMISCHT.length] : (o.rolle || 'stuermer');
        try {
          gegner.spawne(rolle, pos, { gier: Math.atan2(-(s.pos.x - pos.x), -(s.pos.z - pos.z)), welle: 1 });
          n++;
        } catch (f) {
          ctx.melde(f, 'fotoGegner');
          return n;
        }
      }
    }
    return n;
  }

  return {
    foto, fotoGegner, zeigeOberflaeche,
    /** Liste der Blickpunkte eines Satzes ('arena' oder 'parcours') mit Nummer, Name und Titel. */
    blickpunkte(satz = 'arena') { return (SAETZE[satz] || []).map((b, i) => ({ nr: i + 1, name: b.name, titel: b.titel })); },
  };
}
