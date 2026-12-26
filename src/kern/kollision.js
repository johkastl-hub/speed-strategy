// Kollisionskern: achsenparallele Quader, Bewegung mit Gleiten, Strahl-Abfrage, Wandsuche. Ohne three, ohne DOM.
//
// Grundsaetze:
// - Die Kollisionswelt kennt NUR achsenparallele Quader (min/max in Weltkoordinaten, Meter).
//   Schraegen werden als Treppen aus Quadern gebaut (Stufe hoechstens 0,35 m); die Bewegung steigt Stufen selbst.
// - Jeder Koerper hat genau eine Schicht (Bit). Abfragen waehlen ueber eine Maske, welche Schichten zaehlen.
// - Koerper werden an- und abgemeldet (fuegeQuaderHinzu, entferne) und duerfen verschoben werden (setzeMitte, setzeQuader).
// - Vektoren sind schlichte Objekte {x, y, z}. THREE.Vector3 passt ebenfalls.

/** Schichten (genau ein Bit je Koerper). */
export const SCHICHT = Object.freeze({
  WELT: 1,        // Boden, Mauern, Daecher: fest, unzerstoerbar
  KISTE: 2,       // zerstoerbare Kisten: fest, bis sie zerbrechen
  SPIELER: 4,     // Trefferkoerper des Spielers und des Lockvogels (nicht fest)
  GEGNER: 8,      // Trefferkoerper der Gegner und Zieldummys (nicht fest)
  AUSLOESER: 16,  // Sprungfelder und andere Ausloeseflaechen (nicht fest, kein Strahlziel)
  FUNDSTUECK: 32, // Pakete und Truhen (nicht fest, kein Strahlziel)
  SPERRE: 64,     // unsichtbare Sperren (Kartenrand ueber den Mauern, Decke): halten Bewegung auf, lassen Schuesse und Blicke durch
});

/** Uebliche Masken. */
export const MASKE = Object.freeze({
  FEST: SCHICHT.WELT | SCHICHT.KISTE | SCHICHT.SPERRE,             // blockiert Bewegung (auch unsichtbare Sperren)
  SICHT: SCHICHT.WELT | SCHICHT.KISTE,                             // blockiert Sichtlinien
  SCHUSS_SPIELER: SCHICHT.WELT | SCHICHT.KISTE | SCHICHT.GEGNER,   // Schuesse des Spielers
  SCHUSS_GEGNER: SCHICHT.WELT | SCHICHT.KISTE | SCHICHT.SPIELER,   // Schuesse der Gegner
  ALLES: 127,
});

const EPS = 1e-5;        // Beruehren zaehlt nicht als Ueberlappen
const TOLERANZ = 0.02;   // so tief darf ein Quader schon stecken und wird trotzdem noch sauber geblockt
const ACHSEN = ['x', 'y', 'z'];

/**
 * @typedef {Object} Koerper
 * @property {number} id
 * @property {{x:number,y:number,z:number}} min   untere Ecke (nur ueber setzeMitte/setzeQuader aendern)
 * @property {{x:number,y:number,z:number}} max   obere Ecke
 * @property {number} schicht   ein Wert aus SCHICHT
 * @property {boolean} statisch true: bewegt sich nie (nur Hinweis, keine Sperre)
 * @property {string} art       frei waehlbar: 'boden', 'wand', 'dach', 'kiste', 'sprungfeld', 'treffer' ...
 * @property {any} besitzer     bei Trefferkoerpern das Wesen, sonst null
 * @property {string|null} zone bei Trefferkoerpern 'koerper', 'kopf' oder 'schwachstelle'
 * @property {boolean} wandlauf darf man an dieser Wand entlanglaufen
 * @property {boolean} haken    darf der Greifhaken hier greifen
 * @property {any} daten        frei (zum Beispiel der Impuls eines Sprungfelds)
 * @property {boolean} aktiv    false nach entferne
 */

/**
 * Erzeugt eine leere Kollisionswelt.
 * @param {{ zellgroesse?: number, grossAb?: number }} [optionen] Rastergroesse in Metern (Standard 4).
 */
export function erzeugeKollisionswelt(optionen = {}) {
  const ZG = optionen.zellgroesse || 4;
  const GROSS_AB = optionen.grossAb || 64;
  let naechsteId = 1;
  let stempel = 0;
  /** @type {Map<number, Koerper[]>} */
  const zellen = new Map();
  /** @type {Koerper[]} */
  const gross = [];
  /** @type {Set<Koerper>} */
  const alle = new Set();
  /** @type {Koerper[]} */
  const kand = [];

  const zi = (w) => Math.floor(w / ZG);
  const schluessel = (ix, iz) => (ix + 32768) * 65536 + (iz + 32768);

  function trageEin(k) {
    const x0 = zi(k.min.x), x1 = zi(k.max.x), z0 = zi(k.min.z), z1 = zi(k.max.z);
    k._x0 = x0; k._x1 = x1; k._z0 = z0; k._z1 = z1;
    if ((x1 - x0 + 1) * (z1 - z0 + 1) > GROSS_AB) { k._gross = true; gross.push(k); return; }
    k._gross = false;
    for (let ix = x0; ix <= x1; ix++) {
      for (let iz = z0; iz <= z1; iz++) {
        const s = schluessel(ix, iz);
        let liste = zellen.get(s);
        if (!liste) { liste = []; zellen.set(s, liste); }
        liste.push(k);
      }
    }
  }

  function trageAus(k) {
    if (k._gross) {
      const i = gross.indexOf(k);
      if (i >= 0) gross.splice(i, 1);
      return;
    }
    for (let ix = k._x0; ix <= k._x1; ix++) {
      for (let iz = k._z0; iz <= k._z1; iz++) {
        const s = schluessel(ix, iz);
        const liste = zellen.get(s);
        if (!liste) continue;
        const i = liste.indexOf(k);
        if (i >= 0) { liste[i] = liste[liste.length - 1]; liste.pop(); }
        if (liste.length === 0) zellen.delete(s);
      }
    }
  }

  /**
   * Meldet einen Quader an.
   * @param {{ mitte?: {x,y,z}, halb?: {x,y,z}, min?: {x,y,z}, max?: {x,y,z} }} form  entweder mitte und halb oder min und max
   * @param {{ schicht?: number, statisch?: boolean, art?: string, besitzer?: any, zone?: string|null,
   *           wandlauf?: boolean, haken?: boolean, daten?: any }} [o]
   *   wandlauf: Standard true, wenn Schicht WELT und Hoehe mindestens 2 m, sonst false.
   *   haken: Standard true fuer WELT und KISTE.
   * @returns {Koerper}
   */
  function fuegeQuaderHinzu(form, o = {}) {
    let min, max;
    if (form.min && form.max) {
      min = { x: form.min.x, y: form.min.y, z: form.min.z };
      max = { x: form.max.x, y: form.max.y, z: form.max.z };
    } else if (form.mitte && form.halb) {
      min = { x: form.mitte.x - form.halb.x, y: form.mitte.y - form.halb.y, z: form.mitte.z - form.halb.z };
      max = { x: form.mitte.x + form.halb.x, y: form.mitte.y + form.halb.y, z: form.mitte.z + form.halb.z };
    } else {
      throw new Error('fuegeQuaderHinzu: braucht {mitte, halb} oder {min, max}');
    }
    if (!(max.x >= min.x && max.y >= min.y && max.z >= min.z)) {
      throw new Error('fuegeQuaderHinzu: max liegt unter min oder Werte sind keine Zahlen');
    }
    const schicht = o.schicht === undefined ? SCHICHT.WELT : o.schicht;
    const k = {
      id: naechsteId++,
      min, max, schicht,
      statisch: o.statisch === undefined ? true : !!o.statisch,
      art: o.art || 'wand',
      besitzer: o.besitzer === undefined ? null : o.besitzer,
      zone: o.zone === undefined ? null : o.zone,
      wandlauf: o.wandlauf === undefined ? (schicht === SCHICHT.WELT && (max.y - min.y) >= 2) : !!o.wandlauf,
      haken: o.haken === undefined ? (schicht === SCHICHT.WELT || schicht === SCHICHT.KISTE) : !!o.haken,
      daten: o.daten === undefined ? null : o.daten,
      aktiv: true,
      _stempel: 0, _gross: false, _x0: 0, _x1: 0, _z0: 0, _z1: 0,
    };
    alle.add(k);
    trageEin(k);
    return k;
  }

  /** Meldet einen Koerper ab. Mehrfaches Abmelden ist erlaubt. */
  function entferne(k) {
    if (!k || !k.aktiv) return;
    k.aktiv = false;
    trageAus(k);
    alle.delete(k);
  }

  /** Meldet alle Koerper ab, fuer die filter(koerper) wahr ist (ohne filter: alle). Gibt die Anzahl zurueck. */
  function entferneAlle(filter) {
    let n = 0;
    for (const k of Array.from(alle)) {
      if (!filter || filter(k)) { entferne(k); n++; }
    }
    return n;
  }

  function neuEintragen(k) {
    const x0 = zi(k.min.x), x1 = zi(k.max.x), z0 = zi(k.min.z), z1 = zi(k.max.z);
    if (x0 === k._x0 && x1 === k._x1 && z0 === k._z0 && z1 === k._z1) return;
    trageAus(k);
    trageEin(k);
  }

  /** Verschiebt einen Koerper so, dass seine Mitte auf mitte liegt. Groesse bleibt. */
  function setzeMitte(k, mitte) {
    if (!k.aktiv) return;
    const hx = (k.max.x - k.min.x) / 2, hy = (k.max.y - k.min.y) / 2, hz = (k.max.z - k.min.z) / 2;
    k.min.x = mitte.x - hx; k.max.x = mitte.x + hx;
    k.min.y = mitte.y - hy; k.max.y = mitte.y + hy;
    k.min.z = mitte.z - hz; k.max.z = mitte.z + hz;
    neuEintragen(k);
  }

  /** Setzt Mitte und halbe Kantenlaengen eines Koerpers neu. */
  function setzeQuader(k, mitte, halb) {
    if (!k.aktiv) return;
    k.min.x = mitte.x - halb.x; k.max.x = mitte.x + halb.x;
    k.min.y = mitte.y - halb.y; k.max.y = mitte.y + halb.y;
    k.min.z = mitte.z - halb.z; k.max.z = mitte.z + halb.z;
    neuEintragen(k);
  }

  /** Sammelt Kandidaten, deren Rasterzellen den Bereich (in XZ) beruehren, nach kand. Gibt die Anzahl zurueck. */
  function sammle(minx, minz, maxx, maxz, maske, ziel) {
    ziel.length = 0;
    const st = ++stempel;
    for (let i = 0; i < gross.length; i++) {
      const k = gross[i];
      if ((k.schicht & maske) === 0) continue;
      k._stempel = st;
      if (k.max.x < minx || k.min.x > maxx || k.max.z < minz || k.min.z > maxz) continue;
      ziel.push(k);
    }
    const x0 = zi(minx), x1 = zi(maxx), z0 = zi(minz), z1 = zi(maxz);
    if ((x1 - x0 + 1) * (z1 - z0 + 1) > 4096) {
      for (const k of alle) {
        if (k._gross || (k.schicht & maske) === 0) continue;
        if (k.max.x < minx || k.min.x > maxx || k.max.z < minz || k.min.z > maxz) continue;
        ziel.push(k);
      }
      return ziel.length;
    }
    for (let ix = x0; ix <= x1; ix++) {
      for (let iz = z0; iz <= z1; iz++) {
        const liste = zellen.get(schluessel(ix, iz));
        if (!liste) continue;
        for (let i = 0; i < liste.length; i++) {
          const k = liste[i];
          if (k._stempel === st) continue;
          k._stempel = st;
          if ((k.schicht & maske) === 0) continue;
          if (k.max.x < minx || k.min.x > maxx || k.max.z < minz || k.min.z > maxz) continue;
          ziel.push(k);
        }
      }
    }
    return ziel.length;
  }

  // ---------------------------------------------------------------------------------------------
  // Bewegung mit Gleiten
  // ---------------------------------------------------------------------------------------------

  const p = [0, 0, 0];   // laufende Mitte
  const h = [0, 0, 0];   // halbe Kantenlaengen
  let blockKoerper = null;

  /** Wie weit darf der Quader (p, h) entlang Achse a um d? Setzt blockKoerper. */
  function strecke(n, a, d) {
    blockKoerper = null;
    if (d === 0) return 0;
    const b = (a + 1) % 3, c = (a + 2) % 3;
    const ka = ACHSEN[a], kb = ACHSEN[b], kc = ACHSEN[c];
    const bMin = p[b] - h[b] + EPS, bMax = p[b] + h[b] - EPS;
    const cMin = p[c] - h[c] + EPS, cMax = p[c] + h[c] - EPS;
    let erlaubt = d;
    if (d > 0) {
      const vorn = p[a] + h[a];
      for (let i = 0; i < n; i++) {
        const k = kand[i];
        if (bMax <= k.min[kb] || bMin >= k.max[kb] || cMax <= k.min[kc] || cMin >= k.max[kc]) continue;
        const luecke = k.min[ka] - vorn;
        if (luecke >= -TOLERANZ && luecke < erlaubt) { erlaubt = luecke > 0 ? luecke : 0; blockKoerper = k; }
      }
    } else {
      const hinten = p[a] - h[a];
      for (let i = 0; i < n; i++) {
        const k = kand[i];
        if (bMax <= k.min[kb] || bMin >= k.max[kb] || cMax <= k.min[kc] || cMin >= k.max[kc]) continue;
        const luecke = hinten - k.max[ka];
        if (luecke >= -TOLERANZ && -luecke > erlaubt) { erlaubt = luecke > 0 ? -luecke : 0; blockKoerper = k; }
      }
    }
    return erlaubt;
  }

  /** Schiebt den Quader (p, h) aus Koerpern heraus, in denen er tiefer als TOLERANZ steckt. */
  function loeseUeberlappung(n) {
    for (let runde = 0; runde < 4; runde++) {
      let tiefste = 0, achse = -1, richtung = 0;
      for (let i = 0; i < n; i++) {
        const k = kand[i];
        let kleinste = Infinity, ka = -1, kr = 0;
        let ueberlappt = true;
        for (let a = 0; a < 3; a++) {
          const key = ACHSEN[a];
          const nachMinus = (p[a] + h[a]) - k.min[key];   // so weit muesste er nach minus
          const nachPlus = k.max[key] - (p[a] - h[a]);    // so weit muesste er nach plus
          if (nachMinus <= TOLERANZ || nachPlus <= TOLERANZ) { ueberlappt = false; break; }
          if (nachMinus < kleinste) { kleinste = nachMinus; ka = a; kr = -1; }
          if (nachPlus < kleinste) { kleinste = nachPlus; ka = a; kr = 1; }
        }
        if (ueberlappt && kleinste > tiefste) { tiefste = kleinste; achse = ka; richtung = kr; }
      }
      if (achse < 0) return runde > 0;
      p[achse] += richtung * tiefste;
    }
    return true;
  }

  function leeresErgebnis() {
    return {
      mitte: { x: 0, y: 0, z: 0 },
      bewegt: { x: 0, y: 0, z: 0 },
      boden: false, decke: false, wand: false,
      wandNormale: { x: 0, y: 0, z: 0 },
      bodenKoerper: null, wandKoerper: null, deckeKoerper: null,
      gestiegen: 0, befreit: false,
    };
  }

  /**
   * Bewegt einen Quader um delta und gleitet an Hindernissen entlang. Der Quader muss nicht angemeldet sein.
   *
   * @param {{x,y,z}} mitte  Mitte des Quaders vor der Bewegung (wird nicht veraendert)
   * @param {{x,y,z}} halb   halbe Kantenlaengen
   * @param {{x,y,z}} delta  gewuenschter Weg in diesem Schritt (Meter, also Geschwindigkeit mal dt)
   * @param {{ maske?: number, ignoriere?: Koerper|null, ignoriereBesitzer?: any, stufe?: number, haftung?: number, aus?: object }} [o]
   *   maske: welche Schichten blockieren (Standard MASKE.FEST)
   *   stufe: Stufen bis zu dieser Hoehe werden erstiegen (Standard 0 = aus; ueblich 0.4 am Boden, 0 in der Luft)
   *   haftung: liegt innerhalb dieser Tiefe Boden unter dem Quader, wird er nach der Bewegung daraufgesetzt
   *            (haelt beim Treppabgehen am Boden; Standard 0; nur setzen, wenn vorher am Boden und kein Sprung)
   *   aus: Ergebnisobjekt zur Wiederverwendung (aus einem frueheren Aufruf)
   * @returns {{ mitte: {x,y,z}, bewegt: {x,y,z}, boden: boolean, decke: boolean, wand: boolean,
   *             wandNormale: {x,y,z}, bodenKoerper: Koerper|null, wandKoerper: Koerper|null, deckeKoerper: Koerper|null,
   *             gestiegen: number, befreit: boolean }}
   *   mitte: neue Mitte. boden: nach unten geblockt (steht). decke: nach oben geblockt. wand: seitlich geblockt.
   *   wandNormale: zeigt von der Wand weg zum Quader (Einheitsvektor, y = 0), nur gueltig bei wand = true.
   *   gestiegen: erstiegene Stufenhoehe in Metern. befreit: der Quader steckte fest und wurde herausgeschoben.
   *   Der Aufrufer nimmt selbst die Geschwindigkeit an geblockten Achsen weg
   *   (boden/decke: geschw.y = 0; wand: Anteil entlang wandNormale entfernen).
   */
  function bewege(mitte, halb, delta, o = {}) {
    const maske = o.maske === undefined ? MASKE.FEST : o.maske;
    const stufe = o.stufe || 0;
    const haftung = o.haftung || 0;
    const ign = o.ignoriere || null;
    const ignBesitzer = o.ignoriereBesitzer === undefined ? null : o.ignoriereBesitzer;
    const erg = o.aus || leeresErgebnis();
    erg.boden = false; erg.decke = false; erg.wand = false;
    erg.wandNormale.x = 0; erg.wandNormale.y = 0; erg.wandNormale.z = 0;
    erg.bodenKoerper = null; erg.wandKoerper = null; erg.deckeKoerper = null;
    erg.gestiegen = 0; erg.befreit = false;

    p[0] = mitte.x; p[1] = mitte.y; p[2] = mitte.z;
    h[0] = halb.x; h[1] = halb.y; h[2] = halb.z;
    const dx = delta.x, dy = delta.y, dz = delta.z;

    const rand = 0.1 + TOLERANZ;
    let n = sammle(
      p[0] - h[0] + Math.min(dx, 0) - rand, p[2] - h[2] + Math.min(dz, 0) - rand,
      p[0] + h[0] + Math.max(dx, 0) + rand, p[2] + h[2] + Math.max(dz, 0) + rand, maske, kand);
    // Grob in Y aussieben und Ignorierte entfernen.
    const yMin = p[1] - h[1] + Math.min(dy, 0) - haftung - rand;
    const yMax = p[1] + h[1] + Math.max(dy, 0) + stufe + rand;
    let m = 0;
    for (let i = 0; i < n; i++) {
      const k = kand[i];
      if (k === ign || (ignBesitzer !== null && k.besitzer === ignBesitzer)) continue;
      if (k.max.y < yMin || k.min.y > yMax) continue;
      kand[m++] = k;
    }
    n = m;

    if (n > 0) {
      erg.befreit = loeseUeberlappung(n);

      // In Teilstuecke zerlegen, damit schnelle Bewegungen keine Ecken schneiden.
      const groesste = Math.max(Math.abs(dx), Math.abs(dy), Math.abs(dz));
      const teil = Math.max(0.05, Math.min(h[0], h[1], h[2]) * 0.9);
      const teile = Math.min(64, Math.max(1, Math.ceil(groesste / teil)));
      const sx = dx / teile, sy = dy / teile, sz = dz / teile;

      for (let t = 0; t < teile; t++) {
        // Waagerecht: erst X, dann Z.
        for (let a = 0; a <= 2; a += 2) {
          const d = a === 0 ? sx : sz;
          if (d === 0) continue;
          const erlaubt = strecke(n, a, d);
          p[a] += erlaubt;
          if (blockKoerper) {
            const block = blockKoerper;
            const rest = d - erlaubt;
            let gestiegen = false;
            if (stufe > 0) {
              const hoch = block.max.y - (p[1] - h[1]);
              if (hoch > EPS && hoch <= stufe + EPS) {
                // Ist ueber uns Platz fuer die Stufe?
                const frei = strecke(n, 1, hoch);
                if (!blockKoerper) {
                  p[1] += frei;
                  const weiter = strecke(n, a, rest);
                  if (Math.abs(weiter) > 1e-4) {
                    p[a] += weiter;
                    erg.gestiegen += hoch;
                    gestiegen = true;
                    if (blockKoerper) {
                      erg.wand = true; erg.wandKoerper = blockKoerper;
                      erg.wandNormale.x = a === 0 ? (d > 0 ? -1 : 1) : 0;
                      erg.wandNormale.z = a === 2 ? (d > 0 ? -1 : 1) : 0;
                    }
                  } else {
                    p[1] -= frei;
                  }
                }
              }
            }
            if (!gestiegen) {
              erg.wand = true; erg.wandKoerper = block;
              if (a === 0) { erg.wandNormale.x = d > 0 ? -1 : 1; erg.wandNormale.z = 0; }
              else { erg.wandNormale.z = d > 0 ? -1 : 1; erg.wandNormale.x = 0; }
            }
          }
        }
        // Senkrecht.
        if (sy !== 0) {
          const erlaubt = strecke(n, 1, sy);
          p[1] += erlaubt;
          // Es zaehlt der Stand nach dem letzten Teilstueck (wer ueber eine Kante hinauslaeuft, steht nicht mehr).
          if (sy < 0) { erg.boden = !!blockKoerper; erg.bodenKoerper = blockKoerper; }
          else { erg.decke = !!blockKoerper; erg.deckeKoerper = blockKoerper; }
        }
      }

      // Am Boden halten (Treppab, kleine Kanten).
      if (haftung > 0 && !erg.boden && dy <= 0) {
        const erlaubt = strecke(n, 1, -haftung);
        if (blockKoerper) { p[1] += erlaubt; erg.boden = true; erg.bodenKoerper = blockKoerper; }
      }
    } else {
      p[0] += dx; p[1] += dy; p[2] += dz;
    }

    erg.mitte.x = p[0]; erg.mitte.y = p[1]; erg.mitte.z = p[2];
    erg.bewegt.x = p[0] - mitte.x; erg.bewegt.y = p[1] - mitte.y; erg.bewegt.z = p[2] - mitte.z;
    return erg;
  }

  // ---------------------------------------------------------------------------------------------
  // Strahl
  // ---------------------------------------------------------------------------------------------

  let sAchse = -1, sVorzeichen = 0;

  /** Strahl gegen Quader. Rueckgabe Eintrittsabstand, -1 kein Treffer, -2 Ursprung liegt im Quader. */
  function schneide(ox, oy, oz, dx, dy, dz, k, tMax) {
    let tmin = 0, tmax = tMax, achse = -1, vz = 0;
    // X
    if (Math.abs(dx) < 1e-12) {
      if (ox < k.min.x || ox > k.max.x) return -1;
    } else {
      const inv = 1 / dx;
      let t1 = (k.min.x - ox) * inv, t2 = (k.max.x - ox) * inv, s = -1;
      if (t1 > t2) { const t = t1; t1 = t2; t2 = t; s = 1; }
      if (t1 > tmin) { tmin = t1; achse = 0; vz = s; }
      if (t2 < tmax) tmax = t2;
      if (tmin > tmax) return -1;
    }
    // Y
    if (Math.abs(dy) < 1e-12) {
      if (oy < k.min.y || oy > k.max.y) return -1;
    } else {
      const inv = 1 / dy;
      let t1 = (k.min.y - oy) * inv, t2 = (k.max.y - oy) * inv, s = -1;
      if (t1 > t2) { const t = t1; t1 = t2; t2 = t; s = 1; }
      if (t1 > tmin) { tmin = t1; achse = 1; vz = s; }
      if (t2 < tmax) tmax = t2;
      if (tmin > tmax) return -1;
    }
    // Z
    if (Math.abs(dz) < 1e-12) {
      if (oz < k.min.z || oz > k.max.z) return -1;
    } else {
      const inv = 1 / dz;
      let t1 = (k.min.z - oz) * inv, t2 = (k.max.z - oz) * inv, s = -1;
      if (t1 > t2) { const t = t1; t1 = t2; t2 = t; s = 1; }
      if (t1 > tmin) { tmin = t1; achse = 2; vz = s; }
      if (t2 < tmax) tmax = t2;
      if (tmin > tmax) return -1;
    }
    if (achse < 0) return -2;
    sAchse = achse; sVorzeichen = vz;
    return tmin;
  }

  function istIgnoriert(k, ign, ignBesitzer, filter) {
    if (ign) {
      if (ign === k) return true;
      if (Array.isArray(ign) && ign.indexOf(k) >= 0) return true;
    }
    if (ignBesitzer !== null && k.besitzer === ignBesitzer) return true;
    if (filter && !filter(k)) return true;
    return false;
  }

  /** Geht alle Koerper entlang des Strahls ab und ruft besuch(k, t, achse, vorzeichen) fuer jeden Treffer. besuch gibt die neue Hoechstdistanz zurueck. */
  function geheStrahl(ox, oy, oz, dx, dy, dz, maxDistanz, maske, ign, ignBesitzer, filter, besuch) {
    let grenze = maxDistanz;
    const st = ++stempel;
    for (let i = 0; i < gross.length; i++) {
      const k = gross[i];
      if ((k.schicht & maske) === 0) continue;
      k._stempel = st;
      if (istIgnoriert(k, ign, ignBesitzer, filter)) continue;
      const t = schneide(ox, oy, oz, dx, dy, dz, k, grenze);
      if (t >= 0) grenze = besuch(k, t, sAchse, sVorzeichen, grenze);
    }
    let ix = zi(ox), iz = zi(oz);
    const schrittX = dx > 0 ? 1 : -1, schrittZ = dz > 0 ? 1 : -1;
    const tDeltaX = Math.abs(dx) < 1e-12 ? Infinity : Math.abs(ZG / dx);
    const tDeltaZ = Math.abs(dz) < 1e-12 ? Infinity : Math.abs(ZG / dz);
    let tMaxX = Math.abs(dx) < 1e-12 ? Infinity : ((dx > 0 ? (ix + 1) * ZG - ox : ox - ix * ZG) / Math.abs(dx));
    let tMaxZ = Math.abs(dz) < 1e-12 ? Infinity : ((dz > 0 ? (iz + 1) * ZG - oz : oz - iz * ZG) / Math.abs(dz));
    let wache = Math.ceil(Math.min(maxDistanz, 4000) / ZG) * 2 + 8;
    let eintritt = 0;
    while (wache-- > 0) {
      const liste = zellen.get(schluessel(ix, iz));
      if (liste) {
        for (let i = 0; i < liste.length; i++) {
          const k = liste[i];
          if (k._stempel === st) continue;
          k._stempel = st;
          if ((k.schicht & maske) === 0) continue;
          if (istIgnoriert(k, ign, ignBesitzer, filter)) continue;
          const t = schneide(ox, oy, oz, dx, dy, dz, k, grenze);
          if (t >= 0) grenze = besuch(k, t, sAchse, sVorzeichen, grenze);
        }
      }
      if (tMaxX < tMaxZ) { eintritt = tMaxX; tMaxX += tDeltaX; ix += schrittX; }
      else { eintritt = tMaxZ; tMaxZ += tDeltaZ; iz += schrittZ; }
      if (eintritt > grenze) break;
    }
  }

  function leererTreffer() {
    return { koerper: null, wesen: null, zone: null, distanz: 0, punkt: { x: 0, y: 0, z: 0 }, normale: { x: 0, y: 0, z: 0 } };
  }

  function fuelleTreffer(tr, k, t, achse, vz, ox, oy, oz, dx, dy, dz) {
    tr.koerper = k; tr.wesen = k.besitzer; tr.zone = k.zone; tr.distanz = t;
    tr.punkt.x = ox + dx * t; tr.punkt.y = oy + dy * t; tr.punkt.z = oz + dz * t;
    tr.normale.x = achse === 0 ? vz : 0; tr.normale.y = achse === 1 ? vz : 0; tr.normale.z = achse === 2 ? vz : 0;
    return tr;
  }

  /**
   * Schickt einen Strahl und liefert den naechsten Treffer.
   *
   * @param {{x,y,z}} ursprung   Startpunkt
   * @param {{x,y,z}} richtung   Richtung (muss nicht normiert sein, wird hier normiert)
   * @param {number} [maxDistanz] Reichweite in Metern (Standard 1000)
   * @param {{ maske?: number, ignoriere?: Koerper|Koerper[]|null, ignoriereBesitzer?: any,
   *           filter?: (k: Koerper) => boolean, aus?: object }} [o]
   *   maske: Standard MASKE.SICHT (Welt und Kisten).
   *   ignoriereBesitzer: alle Koerper dieses Besitzers (Wesen) ueberspringen, etwa die eigenen Trefferkoerper.
   *   filter: nur Koerper, fuer die filter wahr liefert.
   * @returns {{ koerper: Koerper, wesen: any, zone: string|null, distanz: number, punkt: {x,y,z}, normale: {x,y,z} } | null}
   *   normale: Flaechennormale am Trefferpunkt, zeigt vom Koerper weg (Einheitsvektor entlang einer Achse).
   *   wesen und zone sind Kurzformen fuer koerper.besitzer und koerper.zone.
   *   Koerper, in denen der Ursprung liegt, werden uebersprungen.
   */
  function strahl(ursprung, richtung, maxDistanz = 1000, o = {}) {
    let dx = richtung.x, dy = richtung.y, dz = richtung.z;
    const l = Math.sqrt(dx * dx + dy * dy + dz * dz);
    if (l < 1e-9) return null;
    dx /= l; dy /= l; dz /= l;
    const maske = o.maske === undefined ? MASKE.SICHT : o.maske;
    const ox = ursprung.x, oy = ursprung.y, oz = ursprung.z;
    let bester = null, bT = 0, bA = 0, bV = 0;
    geheStrahl(ox, oy, oz, dx, dy, dz, maxDistanz, maske, o.ignoriere || null,
      o.ignoriereBesitzer === undefined ? null : o.ignoriereBesitzer, o.filter || null,
      (k, t, achse, vz, grenze) => {
        if (t <= grenze && (bester === null || t < bT)) { bester = k; bT = t; bA = achse; bV = vz; return t; }
        return grenze;
      });
    if (!bester) return null;
    return fuelleTreffer(o.aus || leererTreffer(), bester, bT, bA, bV, ox, oy, oz, dx, dy, dz);
  }

  /**
   * Wie strahl, liefert aber alle Treffer entlang des Strahls, nach Abstand sortiert (fuer Durchschuesse).
   * @returns {Array<{ koerper, wesen, zone, distanz, punkt, normale }>}
   */
  function strahlAlle(ursprung, richtung, maxDistanz = 1000, o = {}) {
    let dx = richtung.x, dy = richtung.y, dz = richtung.z;
    const l = Math.sqrt(dx * dx + dy * dy + dz * dz);
    if (l < 1e-9) return [];
    dx /= l; dy /= l; dz /= l;
    const maske = o.maske === undefined ? MASKE.SICHT : o.maske;
    const ox = ursprung.x, oy = ursprung.y, oz = ursprung.z;
    const treffer = [];
    geheStrahl(ox, oy, oz, dx, dy, dz, maxDistanz, maske, o.ignoriere || null,
      o.ignoriereBesitzer === undefined ? null : o.ignoriereBesitzer, o.filter || null,
      (k, t, achse, vz, grenze) => {
        treffer.push(fuelleTreffer(leererTreffer(), k, t, achse, vz, ox, oy, oz, dx, dy, dz));
        return grenze;
      });
    treffer.sort((a, b) => a.distanz - b.distanz);
    return treffer;
  }

  const slA = { x: 0, y: 0, z: 0 };
  /**
   * Freie Sichtlinie zwischen zwei Punkten?
   * @param {{x,y,z}} a
   * @param {{x,y,z}} b
   * @param {number} [maske] Standard MASKE.SICHT
   * @param {{ ignoriere?: any, ignoriereBesitzer?: any }} [o]
   * @returns {boolean} true, wenn nichts dazwischen liegt
   */
  function sichtlinie(a, b, maske = MASKE.SICHT, o = {}) {
    slA.x = b.x - a.x; slA.y = b.y - a.y; slA.z = b.z - a.z;
    const d = Math.sqrt(slA.x * slA.x + slA.y * slA.y + slA.z * slA.z);
    if (d < 1e-6) return true;
    let frei = true;
    geheStrahl(a.x, a.y, a.z, slA.x / d, slA.y / d, slA.z / d, d - 1e-3, maske, o.ignoriere || null,
      o.ignoriereBesitzer === undefined ? null : o.ignoriereBesitzer, null,
      (k, t, achse, vz, grenze) => { if (t <= grenze) { frei = false; return -1; } return grenze; });
    return frei;
  }

  // ---------------------------------------------------------------------------------------------
  // Bereichsabfragen
  // ---------------------------------------------------------------------------------------------

  const kand2 = [];

  /**
   * Alle Koerper, die den Quader min/max echt ueberlappen (Beruehren zaehlt nicht).
   * @param {{x,y,z}} min
   * @param {{x,y,z}} max
   * @param {number} [maske] Standard MASKE.ALLES
   * @param {Koerper[]} [aus] Zielliste (wird geleert)
   * @returns {Koerper[]}
   */
  function ueberlappend(min, max, maske = MASKE.ALLES, aus = []) {
    aus.length = 0;
    const n = sammle(min.x, min.z, max.x, max.z, maske, kand2);
    for (let i = 0; i < n; i++) {
      const k = kand2[i];
      if (k.max.x <= min.x + EPS || k.min.x >= max.x - EPS) continue;
      if (k.max.y <= min.y + EPS || k.min.y >= max.y - EPS) continue;
      if (k.max.z <= min.z + EPS || k.min.z >= max.z - EPS) continue;
      aus.push(k);
    }
    return aus;
  }

  const qMin = { x: 0, y: 0, z: 0 }, qMax = { x: 0, y: 0, z: 0 }, qListe = [];

  /**
   * Ist der Quader mitte/halb frei von Koerpern der Maske? (zum Beispiel: kann der Spieler hier aufstehen)
   * @param {{x,y,z}} mitte
   * @param {{x,y,z}} halb
   * @param {number} [maske] Standard MASKE.FEST
   * @param {{ ignoriere?: Koerper|null, ignoriereBesitzer?: any }} [o]
   * @returns {boolean}
   */
  function istFrei(mitte, halb, maske = MASKE.FEST, o = {}) {
    qMin.x = mitte.x - halb.x; qMin.y = mitte.y - halb.y; qMin.z = mitte.z - halb.z;
    qMax.x = mitte.x + halb.x; qMax.y = mitte.y + halb.y; qMax.z = mitte.z + halb.z;
    ueberlappend(qMin, qMax, maske, qListe);
    const ign = o.ignoriere || null;
    const ib = o.ignoriereBesitzer === undefined ? null : o.ignoriereBesitzer;
    for (let i = 0; i < qListe.length; i++) {
      const k = qListe[i];
      if (k === ign || (ib !== null && k.besitzer === ib)) continue;
      return false;
    }
    return true;
  }

  /**
   * Alle Koerper, deren Quader die Kugel schneidet.
   * @param {{x,y,z}} mitte
   * @param {number} radius
   * @param {number} [maske] Standard MASKE.ALLES
   * @param {Koerper[]} [aus]
   * @returns {Koerper[]}
   */
  function inKugel(mitte, radius, maske = MASKE.ALLES, aus = []) {
    aus.length = 0;
    const n = sammle(mitte.x - radius, mitte.z - radius, mitte.x + radius, mitte.z + radius, maske, kand2);
    const r2 = radius * radius;
    for (let i = 0; i < n; i++) {
      const k = kand2[i];
      const x = mitte.x < k.min.x ? k.min.x - mitte.x : (mitte.x > k.max.x ? mitte.x - k.max.x : 0);
      const y = mitte.y < k.min.y ? k.min.y - mitte.y : (mitte.y > k.max.y ? mitte.y - k.max.y : 0);
      const z = mitte.z < k.min.z ? k.min.z - mitte.z : (mitte.z > k.max.z ? mitte.z - k.max.z : 0);
      if (x * x + y * y + z * z <= r2) aus.push(k);
    }
    return aus;
  }

  /**
   * Sucht die naechste Wand seitlich neben einem Quader (fuer den Wandlauf).
   * Geprueft werden die vier waagerechten Seiten. Es zaehlen nur Koerper mit wandlauf = true.
   *
   * @param {{x,y,z}} mitte  Mitte des Quaders (Spieler)
   * @param {{x,y,z}} halb   halbe Kantenlaengen
   * @param {{ abstand?: number, maske?: number, minUeberdeckung?: number, ignoriere?: Koerper|null }} [o]
   *   abstand: so weit darf die Wand von der Quaderseite entfernt sein (Standard 0.35 m)
   *   minUeberdeckung: Anteil der Quaderhoehe, den die Wand mindestens abdecken muss (Standard 0.6)
   * @returns {{ koerper: Koerper, normale: {x,y,z}, abstand: number, punkt: {x,y,z} } | null}
   *   normale: zeigt von der Wand zum Quader (Einheitsvektor, y = 0).
   *   punkt: naechster Punkt auf der Wandflaeche in Hoehe der Quadermitte.
   *   abstand: Luecke zwischen Quaderseite und Wand in Metern (0 = beruehrt).
   */
  function wandNeben(mitte, halb, o = {}) {
    const reich = o.abstand === undefined ? 0.35 : o.abstand;
    const maske = o.maske === undefined ? MASKE.FEST : o.maske;
    const minUe = (o.minUeberdeckung === undefined ? 0.6 : o.minUeberdeckung) * halb.y * 2;
    const ign = o.ignoriere || null;
    const n = sammle(mitte.x - halb.x - reich, mitte.z - halb.z - reich, mitte.x + halb.x + reich, mitte.z + halb.z + reich, maske, kand2);
    let beste = null, bAbstand = Infinity, nx = 0, nz = 0;
    const yMin = mitte.y - halb.y, yMax = mitte.y + halb.y;
    for (let i = 0; i < n; i++) {
      const k = kand2[i];
      if (!k.wandlauf || k === ign) continue;
      const ue = Math.min(yMax, k.max.y) - Math.max(yMin, k.min.y);
      if (ue < minUe) continue;
      const inZ = mitte.z + halb.z > k.min.z + EPS && mitte.z - halb.z < k.max.z - EPS;
      const inX = mitte.x + halb.x > k.min.x + EPS && mitte.x - halb.x < k.max.x - EPS;
      if (inZ) {
        let l = k.min.x - (mitte.x + halb.x);           // Wand liegt bei +X
        if (l >= -TOLERANZ && l <= reich && l < bAbstand) { beste = k; bAbstand = l; nx = -1; nz = 0; }
        l = (mitte.x - halb.x) - k.max.x;               // Wand liegt bei -X
        if (l >= -TOLERANZ && l <= reich && l < bAbstand) { beste = k; bAbstand = l; nx = 1; nz = 0; }
      }
      if (inX) {
        let l = k.min.z - (mitte.z + halb.z);           // Wand liegt bei +Z
        if (l >= -TOLERANZ && l <= reich && l < bAbstand) { beste = k; bAbstand = l; nx = 0; nz = -1; }
        l = (mitte.z - halb.z) - k.max.z;               // Wand liegt bei -Z
        if (l >= -TOLERANZ && l <= reich && l < bAbstand) { beste = k; bAbstand = l; nx = 0; nz = 1; }
      }
    }
    if (!beste) return null;
    const abstand = Math.max(0, bAbstand);
    return {
      koerper: beste,
      normale: { x: nx, y: 0, z: nz },
      abstand,
      punkt: {
        x: nx !== 0 ? mitte.x - nx * (halb.x + abstand) : mitte.x,
        y: mitte.y,
        z: nz !== 0 ? mitte.z - nz * (halb.z + abstand) : mitte.z,
      },
    };
  }

  const buRichtung = { x: 0, y: -1, z: 0 };
  /**
   * Sucht den Boden senkrecht unter einem Punkt.
   * @param {{x,y,z}} punkt
   * @param {number} [maxTiefe] Standard 100 m
   * @param {number} [maske] Standard MASKE.FEST
   * @returns {{ y: number, koerper: Koerper, distanz: number } | null}  y = Hoehe der Bodenflaeche
   */
  function bodenUnter(punkt, maxTiefe = 100, maske = MASKE.FEST) {
    const tr = strahl(punkt, buRichtung, maxTiefe, { maske });
    return tr ? { y: tr.punkt.y, koerper: tr.koerper, distanz: tr.distanz } : null;
  }

  return {
    SCHICHT, MASKE,
    fuegeQuaderHinzu, entferne, entferneAlle, setzeMitte, setzeQuader,
    bewege, strahl, strahlAlle, sichtlinie,
    ueberlappend, istFrei, inKugel, wandNeben, bodenUnter,
    /** Leeres Trefferobjekt fuer die Option aus von strahl (Wiederverwendung ohne Muell). */
    neuerTreffer: leererTreffer,
    /** Leeres Ergebnisobjekt fuer die Option aus von bewege. */
    neuesBewegungsergebnis: leeresErgebnis,
    /** Anzahl angemeldeter Koerper. */
    get anzahl() { return alle.size; },
    /** Alle angemeldeten Koerper als neue Liste (fuer Fehlersuche und Tests). */
    alle() { return Array.from(alle); },
  };
}
