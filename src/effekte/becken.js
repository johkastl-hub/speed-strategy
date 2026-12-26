// Becken der Effekte: Teilchen, Spuren an Flaechen, Leuchtspuren und Ringe als feste Ringpuffer.
// Reine Daten in Feldern fester Laenge, ohne three und ohne DOM. So laufen sie auch kopflos und lassen sich pruefen.
// Im laufenden Betrieb entsteht hier kein einziges neues Objekt: Ist ein Becken voll, wird der aelteste Platz ueberschrieben.

/** Kennzeichen eines Teilchens (Bits). */
export const T = Object.freeze({
  PRALL: 1,      // prallt am Boden ab
  SPUR: 2,       // hinterlaesst beim Aufkommen einen Klecks und vergeht
  STRECKEN: 4,   // wird entlang der Flugrichtung gestreckt gezeichnet (Funken)
  KLEBT: 8,      // bleibt am Boden liegen
  WABERN: 16,    // schwankt seitlich (Flimmern der Truhen)
});

/** Rechnet eine Farbe "#rrggbb" in lineare Anteile um (so erwartet es three bei Instanzfarben). */
export function hexZuLinear(hex, aus, versatz = 0) {
  const n = parseInt(String(hex).slice(1), 16);
  for (let i = 0; i < 3; i++) {
    const c = ((n >> (16 - 8 * i)) & 255) / 255;
    aus[versatz + i] = c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
  }
  return aus;
}

/**
 * Teilchenbecken als Ringpuffer.
 * @param {number} max feste Obergrenze
 */
export function erzeugeTeilchenbecken(max) {
  const f = () => new Float32Array(max);
  const b = {
    max,
    px: f(), py: f(), pz: f(), vx: f(), vy: f(), vz: f(),
    alter: f(), leben: f(),            // leben = 0 heisst: Platz frei
    groesse: f(), endGroesse: f(),     // Kantenlaenge in m, endGroesse als Faktor am Lebensende
    r: f(), g: f(), b: f(),
    schwerkraft: f(), widerstand: f(), // m/s2 nach unten, Bremsen in 1/s
    boden: f(),                        // y, auf dem das Teilchen aufkommt (-Infinity = keiner)
    dreh: f(), drehTempo: f(),
    flags: new Uint8Array(max),
    naechster: 0,
    /** lebende Teilchen nach dem letzten fortschreiben */
    aktiv: 0,
    /** insgesamt vergebene Plaetze seit dem Leeren */
    vergeben: 0,
    /** wird fuer Teilchen mit T.SPUR beim Aufkommen gerufen: (becken, index) */
    beiLandung: null,

    /** Belegt den naechsten Platz (der aelteste wird ueberschrieben) und gibt seinen Index zurueck. */
    gib(x, y, z, vx, vy, vz, leben, groesse, r, g, bl) {
      const i = b.naechster;
      b.naechster = (i + 1) % max;
      b.vergeben++;
      b.px[i] = x; b.py[i] = y; b.pz[i] = z; b.vx[i] = vx; b.vy[i] = vy; b.vz[i] = vz;
      b.alter[i] = 0; b.leben[i] = leben > 0 ? leben : 0.001;
      b.groesse[i] = groesse; b.endGroesse[i] = 0;
      b.r[i] = r; b.g[i] = g; b.b[i] = bl;
      b.schwerkraft[i] = 0; b.widerstand[i] = 0; b.boden[i] = -Infinity;
      b.dreh[i] = 0; b.drehTempo[i] = 0; b.flags[i] = 0;
      return i;
    },

    /** Schreibt alle Teilchen um dt Sekunden fort. */
    fortschreiben(dt) {
      let aktiv = 0;
      for (let i = 0; i < max; i++) {
        if (b.leben[i] <= 0) continue;
        const a = b.alter[i] + dt;
        if (a >= b.leben[i]) { b.leben[i] = 0; continue; }
        b.alter[i] = a;
        const w = b.widerstand[i];
        if (w > 0) {
          const k = Math.max(0, 1 - w * dt);
          b.vx[i] *= k; b.vy[i] *= k; b.vz[i] *= k;
        }
        b.vy[i] -= b.schwerkraft[i] * dt;
        b.px[i] += b.vx[i] * dt; b.py[i] += b.vy[i] * dt; b.pz[i] += b.vz[i] * dt;
        b.dreh[i] += b.drehTempo[i] * dt;
        const boden = b.boden[i];
        if (b.py[i] < boden) {
          const fl = b.flags[i];
          b.py[i] = boden;
          if (fl & T.SPUR) {
            if (b.beiLandung) b.beiLandung(b, i);
            b.leben[i] = 0;
            continue;
          }
          if (fl & T.PRALL) {
            b.vy[i] = -b.vy[i] * 0.38; b.vx[i] *= 0.62; b.vz[i] *= 0.62; b.drehTempo[i] *= 0.6;
            if (b.vy[i] < 0.6) { b.vy[i] = 0; b.flags[i] = (fl & ~T.PRALL) | T.KLEBT; }
          } else if (fl & T.KLEBT) {
            b.vx[i] = 0; b.vy[i] = 0; b.vz[i] = 0; b.schwerkraft[i] = 0; b.drehTempo[i] = 0;
          } else {
            b.vy[i] = 0;
          }
        }
        aktiv++;
      }
      b.aktiv = aktiv;
      return aktiv;
    },

    /** Zaehlt die lebenden Teilchen (ohne fortzuschreiben). */
    zaehle() {
      let n = 0;
      for (let i = 0; i < max; i++) if (b.leben[i] > 0) n++;
      b.aktiv = n;
      return n;
    },

    leere() {
      b.leben.fill(0);
      b.naechster = 0; b.aktiv = 0; b.vergeben = 0;
    },
  };
  return b;
}

/**
 * Spuren an Flaechen (Kleckse, Blutflecken, Einschlaege) als Ringpuffer.
 * @param {number} max feste Obergrenze
 */
export function erzeugeSpurenbecken(max) {
  const f = () => new Float32Array(max);
  const b = {
    max,
    px: f(), py: f(), pz: f(), nx: f(), ny: f(), nz: f(),
    groesse: f(), dreh: f(), alter: f(), leben: f(),   // leben = 0 heisst: Platz frei
    r: f(), g: f(), b: f(),
    form: new Uint8Array(max),
    naechster: 0,
    aktiv: 0,
    vergeben: 0,
    /** zaehlt jede Aenderung, damit die Darstellung nur bei Bedarf neu schreibt */
    stand: 0,

    gib(x, y, z, nx, ny, nz, groesse, dreh, leben, r, g, bl, form) {
      const i = b.naechster;
      b.naechster = (i + 1) % max;
      b.vergeben++;
      b.px[i] = x; b.py[i] = y; b.pz[i] = z; b.nx[i] = nx; b.ny[i] = ny; b.nz[i] = nz;
      b.groesse[i] = groesse; b.dreh[i] = dreh; b.alter[i] = 0; b.leben[i] = leben > 0 ? leben : 0.001;
      b.r[i] = r; b.g[i] = g; b.b[i] = bl; b.form[i] = form | 0;
      b.stand++;
      return i;
    },

    /** Laesst die Spuren altern. Die letzten Sekunden schrumpfen sie (ausblendZeit), dann sind sie weg. */
    fortschreiben(dt, ausblendZeit = 2) {
      let aktiv = 0;
      for (let i = 0; i < max; i++) {
        const l = b.leben[i];
        if (l <= 0) continue;
        const a = b.alter[i] + dt;
        if (a >= l) { b.leben[i] = 0; b.stand++; continue; }
        b.alter[i] = a;
        if (a < 0.2 || l - a < ausblendZeit) b.stand++;
        aktiv++;
      }
      b.aktiv = aktiv;
      return aktiv;
    },

    /** Sichtbare Groesse: waechst kurz auf, schrumpft am Ende. */
    sichtGroesse(i, ausblendZeit = 2) {
      const l = b.leben[i], a = b.alter[i];
      if (l <= 0) return 0;
      let k = 1;
      if (a < 0.12) k = 0.55 + 0.45 * (a / 0.12);
      const rest = l - a;
      if (rest < ausblendZeit) k *= rest / ausblendZeit;
      return b.groesse[i] * k;
    },

    /** Entfernt alle Spuren in einem Quader (zum Beispiel an einer zerbrochenen Kiste). Gibt die Anzahl zurueck. */
    entferneIn(mx, my, mz, hx, hy, hz) {
      let n = 0;
      for (let i = 0; i < max; i++) {
        if (b.leben[i] <= 0) continue;
        if (Math.abs(b.px[i] - mx) <= hx && Math.abs(b.py[i] - my) <= hy && Math.abs(b.pz[i] - mz) <= hz) { b.leben[i] = 0; n++; }
      }
      if (n) b.stand++;
      return n;
    },

    zaehle() {
      let n = 0;
      for (let i = 0; i < max; i++) if (b.leben[i] > 0) n++;
      b.aktiv = n;
      return n;
    },

    leere() {
      b.leben.fill(0);
      b.naechster = 0; b.aktiv = 0; b.vergeben = 0; b.stand++;
    },
  };
  return b;
}

/**
 * Leuchtspuren (Strecke von Start bis Ende, klingt in Sekundenbruchteilen ab) als Ringpuffer.
 * @param {number} max feste Obergrenze
 */
export function erzeugeLeuchtspurbecken(max) {
  const f = () => new Float32Array(max);
  const b = {
    max,
    sx: f(), sy: f(), sz: f(), ex: f(), ey: f(), ez: f(),
    alter: f(), dauer: f(),            // dauer = 0 heisst: Platz frei
    breite: f(), r: f(), g: f(), b: f(),
    naechster: 0,
    aktiv: 0,
    vergeben: 0,

    gib(sx, sy, sz, ex, ey, ez, dauer, breite, r, g, bl) {
      const i = b.naechster;
      b.naechster = (i + 1) % max;
      b.vergeben++;
      b.sx[i] = sx; b.sy[i] = sy; b.sz[i] = sz; b.ex[i] = ex; b.ey[i] = ey; b.ez[i] = ez;
      b.alter[i] = 0; b.dauer[i] = dauer > 0 ? dauer : 0.001; b.breite[i] = breite;
      b.r[i] = r; b.g[i] = g; b.b[i] = bl;
      return i;
    },

    fortschreiben(dt) {
      let aktiv = 0;
      for (let i = 0; i < max; i++) {
        if (b.dauer[i] <= 0) continue;
        const a = b.alter[i] + dt;
        if (a >= b.dauer[i]) { b.dauer[i] = 0; continue; }
        b.alter[i] = a;
        aktiv++;
      }
      b.aktiv = aktiv;
      return aktiv;
    },

    zaehle() {
      let n = 0;
      for (let i = 0; i < max; i++) if (b.dauer[i] > 0) n++;
      b.aktiv = n;
      return n;
    },

    leere() {
      b.dauer.fill(0);
      b.naechster = 0; b.aktiv = 0; b.vergeben = 0;
    },
  };
  return b;
}

/**
 * Ringe (Staubring, Druckwelle, Aufleuchten): wachsen von radius0 auf radius1 und verblassen.
 * @param {number} max feste Obergrenze
 */
export function erzeugeRingbecken(max) {
  const f = () => new Float32Array(max);
  const b = {
    max,
    px: f(), py: f(), pz: f(), nx: f(), ny: f(), nz: f(),
    alter: f(), dauer: f(), radius0: f(), radius1: f(),
    r: f(), g: f(), b: f(),
    naechster: 0,
    aktiv: 0,
    vergeben: 0,

    gib(x, y, z, nx, ny, nz, dauer, radius0, radius1, r, g, bl) {
      const i = b.naechster;
      b.naechster = (i + 1) % max;
      b.vergeben++;
      b.px[i] = x; b.py[i] = y; b.pz[i] = z; b.nx[i] = nx; b.ny[i] = ny; b.nz[i] = nz;
      b.alter[i] = 0; b.dauer[i] = dauer > 0 ? dauer : 0.001; b.radius0[i] = radius0; b.radius1[i] = radius1;
      b.r[i] = r; b.g[i] = g; b.b[i] = bl;
      return i;
    },

    fortschreiben(dt) {
      let aktiv = 0;
      for (let i = 0; i < max; i++) {
        if (b.dauer[i] <= 0) continue;
        const a = b.alter[i] + dt;
        if (a >= b.dauer[i]) { b.dauer[i] = 0; continue; }
        b.alter[i] = a;
        aktiv++;
      }
      b.aktiv = aktiv;
      return aktiv;
    },

    zaehle() {
      let n = 0;
      for (let i = 0; i < max; i++) if (b.dauer[i] > 0) n++;
      b.aktiv = n;
      return n;
    },

    leere() {
      b.dauer.fill(0);
      b.naechster = 0; b.aktiv = 0; b.vergeben = 0;
    },
  };
  return b;
}
