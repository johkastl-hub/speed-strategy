// Wegfindung der Gegner ueber das Wegpunkte-Netz der Welt (daten.wegnetz.knoten). Ohne three, ohne DOM.
// Naechster Knoten, kuerzester Weg (A*), Deckungssuche. Alle Arbeitsfelder werden beim Setzen des Netzes angelegt,
// im laufenden Betrieb entsteht kein Muell.

/** Hoehe ueber dem Boden, in der geprueft wird, ob eine Strecke begehbar frei ist. */
const LAUFHOEHE = 0.6;

/**
 * @param {object} kollision  ctx.kollision
 * @param {number} maskeFest  ctx.MASKE.FEST
 */
export function erzeugeWege(kollision, maskeFest) {
  let knoten = [];
  let n = 0;
  let kosten = new Float32Array(0), schaetzung = new Float32Array(0);
  let eltern = new Int16Array(0), status = new Uint8Array(0), offen = new Int16Array(0);
  const a = { x: 0, y: 0, z: 0 }, b = { x: 0, y: 0, z: 0 };
  const beste = [-1, -1, -1], besteWert = [0, 0, 0];

  // Meide-Regel fuer plane (Flankierer): Knoten dieses Wegs kosten mehr, ausser nahe am Ziel.
  let meideWeg = null, meideFaktor = 1, meideX = 0, meideZ = 0, meideFrei2 = 0;

  /** Setzt das Netz (Liste der Knoten aus den Kartendaten) oder leert es. */
  function setze(liste) {
    knoten = Array.isArray(liste) ? liste : [];
    n = knoten.length;
    kosten = new Float32Array(n); schaetzung = new Float32Array(n);
    eltern = new Int16Array(n); status = new Uint8Array(n); offen = new Int16Array(n);
  }

  function abstandKnoten(i, j) {
    const p = knoten[i].pos, q = knoten[j].pos;
    const x = p.x - q.x, y = p.y - q.y, z = p.z - q.z;
    return Math.sqrt(x * x + y * y + z * z);
  }

  /**
   * Ist die gerade Strecke von p nach q in Laufhoehe frei von festen Koerpern?
   * breite (halbe Koerperbreite): dann zwei Strahlen links und rechts, damit auch der Koerper durchpasst
   * und nicht nur ein duenner Strahl durch eine Luecke.
   */
  function streckeFrei(p, q, breite) {
    if (!(breite > 0)) {
      a.x = p.x; a.y = p.y + LAUFHOEHE; a.z = p.z;
      b.x = q.x; b.y = q.y + LAUFHOEHE; b.z = q.z;
      return kollision.sichtlinie(a, b, maskeFest);
    }
    const dx = q.x - p.x, dz = q.z - p.z, l = Math.hypot(dx, dz);
    if (l < 1e-6) return true;
    const ox = -dz / l * breite, oz = dx / l * breite;
    a.x = p.x + ox; a.y = p.y + LAUFHOEHE; a.z = p.z + oz;
    b.x = q.x + ox; b.y = q.y + LAUFHOEHE; b.z = q.z + oz;
    if (!kollision.sichtlinie(a, b, maskeFest)) return false;
    a.x = p.x - ox; a.z = p.z - oz; b.x = q.x - ox; b.z = q.z - oz;
    return kollision.sichtlinie(a, b, maskeFest);
  }

  /**
   * Naechster Knoten zu einem Punkt (Hoehenunterschied zaehlt dreifach). -1 ohne Netz.
   * mitSicht: von den drei naechsten den ersten nehmen, zu dem die Strecke frei ist (sonst den naechsten).
   */
  function naechster(pos, mitSicht) {
    if (n === 0) return -1;
    beste[0] = beste[1] = beste[2] = -1;
    for (let i = 0; i < n; i++) {
      const p = knoten[i].pos;
      const x = p.x - pos.x, y = (p.y - pos.y) * 3, z = p.z - pos.z;
      const d = x * x + y * y + z * z;
      for (let s = 0; s < 3; s++) {
        if (beste[s] < 0 || d < besteWert[s]) {
          for (let t = 2; t > s; t--) { beste[t] = beste[t - 1]; besteWert[t] = besteWert[t - 1]; }
          beste[s] = i; besteWert[s] = d;
          break;
        }
      }
    }
    if (!mitSicht) return beste[0];
    for (let s = 0; s < 3; s++) {
      if (beste[s] >= 0 && streckeFrei(pos, knoten[beste[s]].pos)) return beste[s];
    }
    return beste[0];
  }

  /** Legt fest, welchen Weg der naechste plane-Aufruf meidet. weg = null: keiner. Im Umkreis frei um (x, z) gilt die Strafe nicht. */
  function meide(weg, faktor, x, z, frei) {
    meideWeg = weg || null; meideFaktor = faktor || 1; meideX = x || 0; meideZ = z || 0; meideFrei2 = (frei || 0) * (frei || 0);
  }

  function knotenFaktor(i) {
    if (meideWeg === null) return 1;
    const k = knoten[i];
    if (k.weg !== meideWeg) return 1;
    const x = k.pos.x - meideX, z = k.pos.z - meideZ;
    return x * x + z * z <= meideFrei2 ? 1 : meideFaktor;
  }

  /**
   * Kuerzester Weg von Knoten start nach Knoten ziel (A*). Schreibt die Knotenfolge (mit start und ziel) nach aus.
   * @param {number} start
   * @param {number} ziel
   * @param {Int16Array} aus
   * @returns {number} Zahl der Knoten im Weg, 0 wenn es keinen gibt
   */
  function plane(start, ziel, aus) {
    if (start < 0 || ziel < 0 || start >= n || ziel >= n) return 0;
    if (start === ziel) { aus[0] = start; return 1; }
    status.fill(0);
    let offenZahl = 0;
    kosten[start] = 0; schaetzung[start] = abstandKnoten(start, ziel); eltern[start] = -1; status[start] = 1;
    offen[offenZahl++] = start;
    let gefunden = false;
    while (offenZahl > 0) {
      // den offenen Knoten mit der kleinsten Summe holen (das Netz ist klein, lineare Suche reicht)
      let bi = 0;
      for (let i = 1; i < offenZahl; i++) {
        if (kosten[offen[i]] + schaetzung[offen[i]] < kosten[offen[bi]] + schaetzung[offen[bi]]) bi = i;
      }
      const k = offen[bi];
      offen[bi] = offen[--offenZahl];
      if (k === ziel) { gefunden = true; break; }
      status[k] = 2;
      const nachbarn = knoten[k].nachbarn;
      for (let j = 0; j < nachbarn.length; j++) {
        const m = nachbarn[j];
        if (m < 0 || m >= n || status[m] === 2) continue;
        const neu = kosten[k] + abstandKnoten(k, m) * knotenFaktor(m);
        if (status[m] === 0) {
          status[m] = 1; kosten[m] = neu; eltern[m] = k; schaetzung[m] = abstandKnoten(m, ziel);
          offen[offenZahl++] = m;
        } else if (neu < kosten[m]) { kosten[m] = neu; eltern[m] = k; }
      }
    }
    if (!gefunden) return 0;
    let laenge = 0;
    for (let k = ziel; k >= 0; k = eltern[k]) laenge++;
    // von hinten einfuellen; ist der Weg laenger als der Platz, bleibt der Anfang erhalten
    let stelle = laenge - 1;
    for (let k = ziel; k >= 0; k = eltern[k], stelle--) if (stelle < aus.length) aus[stelle] = k;
    return Math.min(laenge, aus.length);
  }

  /**
   * Sucht einen Deckungsknoten: hoechstens maxAbstand von vonPos entfernt, mit deckung: true, und so,
   * dass die Sichtlinie von dort in Hockhoehe zum Gefahrenpunkt versperrt ist. Der naechste gewinnt.
   * @returns {number} Knoten oder -1
   */
  function findeDeckung(vonPos, gefahr, maxAbstand) {
    let bester = -1, bWert = maxAbstand * maxAbstand;
    for (let durchgang = 0; durchgang < 4; durchgang++) {
      let kandidat = -1, kWert = bWert;
      for (let i = 0; i < n; i++) {
        const k = knoten[i];
        if (!k.deckung || status[i] === 3) continue;
        const x = k.pos.x - vonPos.x, z = k.pos.z - vonPos.z;
        const d = x * x + z * z;
        if (d < kWert) { kWert = d; kandidat = i; }
      }
      if (kandidat < 0) break;
      const p = knoten[kandidat].pos;
      a.x = p.x; a.y = p.y + 0.7; a.z = p.z;
      if (!kollision.sichtlinie(a, gefahr)) { bester = kandidat; break; }
      status[kandidat] = 3;   // geprueft und verworfen (plane setzt status neu)
    }
    for (let i = 0; i < n; i++) if (status[i] === 3) status[i] = 0;
    return bester;
  }

  return {
    setze, naechster, meide, plane, findeDeckung, streckeFrei,
    /** Zahl der Knoten. */
    get anzahl() { return n; },
    /** Knoten i des Netzes. */
    knoten(i) { return knoten[i]; },
  };
}
