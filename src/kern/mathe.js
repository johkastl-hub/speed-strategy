// Kleine Rechenhelfer auf schlichten Objekten {x, y, z}. Ohne three, ohne DOM.
// Einheiten: Meter, Sekunden, Bogenmass. Achsen: +X rechts, +Y oben, +Z nach hinten (Blick bei gier 0 zeigt nach -Z).

export const TAU = Math.PI * 2;
export const GRAD = Math.PI / 180;

/** Neuer Vektor. */
export function v3(x = 0, y = 0, z = 0) { return { x, y, z }; }

export function setze(aus, x, y, z) { aus.x = x; aus.y = y; aus.z = z; return aus; }
export function kopiere(aus, a) { aus.x = a.x; aus.y = a.y; aus.z = a.z; return aus; }
export function addiere(aus, a, b) { aus.x = a.x + b.x; aus.y = a.y + b.y; aus.z = a.z + b.z; return aus; }
export function subtrahiere(aus, a, b) { aus.x = a.x - b.x; aus.y = a.y - b.y; aus.z = a.z - b.z; return aus; }
export function skaliere(aus, a, s) { aus.x = a.x * s; aus.y = a.y * s; aus.z = a.z * s; return aus; }
/** aus = a + b * s */
export function addiereSkaliert(aus, a, b, s) { aus.x = a.x + b.x * s; aus.y = a.y + b.y * s; aus.z = a.z + b.z * s; return aus; }
export function punkt(a, b) { return a.x * b.x + a.y * b.y + a.z * b.z; }
export function kreuz(aus, a, b) {
  const x = a.y * b.z - a.z * b.y, y = a.z * b.x - a.x * b.z, z = a.x * b.y - a.y * b.x;
  aus.x = x; aus.y = y; aus.z = z; return aus;
}
export function laenge(a) { return Math.sqrt(a.x * a.x + a.y * a.y + a.z * a.z); }
export function laengeXZ(a) { return Math.sqrt(a.x * a.x + a.z * a.z); }
export function abstand(a, b) {
  const x = a.x - b.x, y = a.y - b.y, z = a.z - b.z; return Math.sqrt(x * x + y * y + z * z);
}
export function abstandXZ(a, b) { const x = a.x - b.x, z = a.z - b.z; return Math.sqrt(x * x + z * z); }
export function abstandQuadrat(a, b) { const x = a.x - b.x, y = a.y - b.y, z = a.z - b.z; return x * x + y * y + z * z; }
/** Normiert a nach aus. Gibt die alte Laenge zurueck. Nullvektor bleibt Null. */
export function normiere(aus, a) {
  const l = Math.sqrt(a.x * a.x + a.y * a.y + a.z * a.z);
  if (l > 1e-9) { aus.x = a.x / l; aus.y = a.y / l; aus.z = a.z / l; } else { aus.x = 0; aus.y = 0; aus.z = 0; }
  return l;
}
export function mische(aus, a, b, t) {
  aus.x = a.x + (b.x - a.x) * t; aus.y = a.y + (b.y - a.y) * t; aus.z = a.z + (b.z - a.z) * t; return aus;
}

export function klemme(w, min, max) { return w < min ? min : (w > max ? max : w); }
export function klemme01(w) { return w < 0 ? 0 : (w > 1 ? 1 : w); }
export function mischeZahl(a, b, t) { return a + (b - a) * t; }
/** 0 unter a, 1 ueber b, dazwischen linear. */
export function anteil(w, a, b) { return b === a ? (w >= b ? 1 : 0) : klemme01((w - a) / (b - a)); }
export function weich(t) { t = klemme01(t); return t * t * (3 - 2 * t); }
/**
 * Bildratenunabhaengiges Angleichen: naehert aktuell dem ziel, rate = Schaerfe in 1/s.
 * daempfe(a, b, 10, dt) erreicht nach 0,1 s rund 63 Prozent des Wegs.
 */
export function daempfe(aktuell, ziel, rate, dt) { return ziel + (aktuell - ziel) * Math.exp(-rate * dt); }
/** Bewegt aktuell um hoechstens schritt auf ziel zu. */
export function naehere(aktuell, ziel, schritt) {
  if (aktuell < ziel) return Math.min(aktuell + schritt, ziel);
  return Math.max(aktuell - schritt, ziel);
}
/** Kleinster Winkelunterschied b minus a in (-PI, PI]. */
export function winkelUnterschied(a, b) {
  let d = (b - a) % TAU;
  if (d > Math.PI) d -= TAU; else if (d <= -Math.PI) d += TAU;
  return d;
}

/**
 * Blickvektor aus Gier und Nick (Einheitsvektor).
 * gier 0 = Blick nach -Z, gier waechst bei Linksdrehung (gegen den Uhrzeigersinn von oben gesehen).
 * nick 0 = waagerecht, nick positiv = nach oben.
 */
export function blickVektor(aus, gier, nick = 0) {
  const c = Math.cos(nick);
  aus.x = -Math.sin(gier) * c; aus.y = Math.sin(nick); aus.z = -Math.cos(gier) * c; return aus;
}
/** Waagerechter Vorwaertsvektor zur Gier (y = 0). */
export function vorVektor(aus, gier) { aus.x = -Math.sin(gier); aus.y = 0; aus.z = -Math.cos(gier); return aus; }
/** Waagerechter Rechtsvektor zur Gier (y = 0). */
export function rechtsVektor(aus, gier) { aus.x = Math.cos(gier); aus.y = 0; aus.z = -Math.sin(gier); return aus; }
/** Gier, mit der man von a nach b blickt. */
export function gierZu(a, b) { return Math.atan2(-(b.x - a.x), -(b.z - a.z)); }
/** Nick, mit dem man von a nach b blickt. */
export function nickZu(a, b) {
  const x = b.x - a.x, z = b.z - a.z; return Math.atan2(b.y - a.y, Math.sqrt(x * x + z * z));
}

/** Kuerzester Abstand des Punkts p zur Strecke a bis b. */
export function abstandPunktStrecke(p, a, b) {
  const abx = b.x - a.x, aby = b.y - a.y, abz = b.z - a.z;
  const l2 = abx * abx + aby * aby + abz * abz;
  let t = l2 > 1e-12 ? ((p.x - a.x) * abx + (p.y - a.y) * aby + (p.z - a.z) * abz) / l2 : 0;
  t = t < 0 ? 0 : (t > 1 ? 1 : t);
  const x = a.x + abx * t - p.x, y = a.y + aby * t - p.y, z = a.z + abz * t - p.z;
  return Math.sqrt(x * x + y * y + z * z);
}

/** Liegt der Punkt p im Quader mitte plus/minus halb? */
export function punktImQuader(p, mitte, halb) {
  return Math.abs(p.x - mitte.x) <= halb.x && Math.abs(p.y - mitte.y) <= halb.y && Math.abs(p.z - mitte.z) <= halb.z;
}

/**
 * Zufallsgenerator mit Saat (mulberry32). Gleiche Saat ergibt gleiche Folge.
 * Rueckgabe: Funktion () => Zahl in [0, 1) mit den Helfern .bereich(a, b), .ganz(a, b), .wahl(liste), .saat(n).
 */
export function erzeugeZufall(saat = 12345) {
  let s = saat >>> 0;
  const z = function () {
    s = (s + 0x6D2B79F5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  /** Zahl in [a, b). */
  z.bereich = (a, b) => a + (b - a) * z();
  /** Ganze Zahl in [a, b] (beide Grenzen eingeschlossen). */
  z.ganz = (a, b) => a + Math.floor(z() * (b - a + 1));
  /** Zufaelliges Element der Liste (undefined bei leerer Liste). */
  z.wahl = (liste) => liste[Math.floor(z() * liste.length)];
  /** Setzt die Saat neu. */
  z.saat = (n) => { s = n >>> 0; };
  return z;
}
