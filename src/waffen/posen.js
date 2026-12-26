// Haltungen der Waffen in der Ich-Sicht als reine Zahlen. Ohne three, ohne DOM.
//
// Sichtraum (Kameraraum der Ich-Sicht): +x rechts, +y oben, -z nach vorn, Meter, gezeichnet mit 62 Grad Sichtfeld.
// Waffenraum: Ursprung am oberen Ende des Griffs (dort liegt die rechte Hand), Lauf zeigt nach -z, +y oben.
//
// Diese Werte nutzt das Bild (modell.js) UND die Simulation (index.js): aus ihnen entsteht der Muendungspunkt
// fuer E.WAFFE_SCHUSS. So beginnt die Leuchtspur an der sichtbaren Muendung, und kopflos kommt dieselbe Zahl heraus.

/**
 * @typedef {Object} Haltung
 * @property {{x:number,y:number,z:number}} huefte      Ort des Waffenursprungs im Sichtraum, aus der Huefte
 * @property {{x:number,y:number,z:number}} ziel        Ort des Waffenursprungs im Sichtraum, voll angelegt
 * @property {{x:number,y:number,z:number}} dreh        Grunddrehung der Waffe (rad, Reihenfolge YXZ)
 * @property {{x:number,y:number,z:number}} muendung    Muendung im Waffenraum
 * @property {number} daempfer                         zusaetzliche Lauflaenge mit Schalldaempfer (m)
 * @property {number} visier                           Hoehe der Visierlinie im Waffenraum (m)
 * @property {number} visierFernrohr                   Hoehe der Visierlinie mit Zielfernrohr-Aufsatz (m)
 * @property {{ z:number, dreh:number }} stoss         Rueckschlag des Modells je Schuss: Weg nach hinten (m), Kippen (rad)
 * @property {{ p:number[], r:number[], roll:number }} rechts   rechte Hand: Ort im Waffenraum, Richtung zum Ellbogen, Drehung um den Unterarm
 * @property {{ p:number[], r:number[], roll:number }} links    linke Hand
 * @property {number[]} magazinHand                    Ort der linken Hand am Magazin (Nachladen)
 */

/**
 * Lage des erzeugten Gewehrs (Lager: 'waffe.gewehr') im Waffenraum des Sturmgewehrs. Das Lager liefert es mit der
 * Mitte seiner Huelle im Ursprung und der Muendung nach -z. Der Waffenraum hat seinen Ursprung am oberen Ende des
 * Griffs, deshalb wird das Modell um diesen Weg verschoben. Am Seitenbild des Modells eingemessen (0,74 m Laenge):
 * Griff oben bei z = +0,22 und y = -0,02, Muendung bei z = -0,37 und y = +0,053, Oberkante des Visiers bei y = +0,17.
 */
export const GEWEHR_ORT = { x: 0, y: 0.02, z: -0.22 };

/**
 * Erzeugte Waffen aus dem Lager und ihre Lage im Waffenraum der Ich-Sicht (nur fuer das Bild, die Simulation liest
 * weiter HALTUNGEN). ort verschiebt das Modell so, dass seine Oberkante auf der Visierlinie der Haltung liegt und
 * seine Muendung am Muendungspunkt der Haltung endet. rechts, links und magazinHand ersetzen die Haende der Haltung,
 * weil die Griffe der erzeugten Modelle anders sitzen als die der gebauten Ersatzfassungen. Fehlt ein Modell
 * (kopflos, ?lager=aus, Ladefehler), gilt die gebaute Ersatzfassung mit den Haenden aus HALTUNGEN.
 * Eingemessen an Scheiben des Netzes je Zentimeter (Pistole 0,29 m, Streublaster 0,55 m, Messer 0,40 m).
 * @type {Record<string, { kennung: string, ort: {x:number,y:number,z:number}, rechts?: object, links?: object, magazinHand?: number[] }>}
 */
export const LAGER_WAFFEN = {
  sturmgewehr: { kennung: 'waffe.gewehr', ort: GEWEHR_ORT },
  pistole: {
    kennung: 'waffe.pistole', ort: { x: 0, y: -0.011, z: -0.049 },
    rechts: { p: [0.004, -0.060, 0.045], r: [0.17, -0.60, 0.78], roll: -0.10 },
    links: { p: [-0.030, -0.088, 0.047], r: [-0.44, -0.60, 0.67], roll: 0.55 },
    magazinHand: [-0.01, -0.20, 0.06],
  },
  schrotflinte: {
    kennung: 'waffe.schrotflinte', ort: { x: 0, y: -0.022, z: -0.120 },
    rechts: { p: [0.004, -0.122, 0.047], r: [0.22, -0.45, 0.86], roll: -0.10 },
    links: { p: [-0.020, -0.085, -0.267], r: [-0.52, -0.40, 0.75], roll: 0.95 },
    magazinHand: [-0.02, -0.14, -0.10],
  },
  messer: { kennung: 'waffe.messer', ort: { x: 0, y: 0, z: -0.150 } },
};

/** @type {Record<string, Haltung>} */
export const HALTUNGEN = {
  pistole: {
    huefte: { x: 0.172, y: -0.186, z: -0.470 },
    ziel: { x: 0, y: -0.086, z: -0.540 },
    dreh: { x: 0.05, y: 0.10, z: 0 },
    muendung: { x: 0, y: 0.052, z: -0.194 },
    daempfer: 0.13,
    visier: 0.086, visierFernrohr: 0.086,
    stoss: { z: 0.035, dreh: 0.16 },
    rechts: { p: [0.004, -0.052, 0.030], r: [0.17, -0.60, 0.78], roll: -0.10 },
    links: { p: [-0.030, -0.080, 0.032], r: [-0.44, -0.60, 0.67], roll: 0.55 },
    magazinHand: [-0.01, -0.20, 0.05],
  },
  sturmgewehr: {
    // Haltung wie in der Grafikprobe: Mitte des Gewehrs bei (0,25, -0,25, -0,78), gedreht um (0,03, 0,10, 0).
    huefte: { x: 0.272, y: -0.277, z: -0.562 },
    ziel: { x: 0, y: -0.196, z: -0.360 },
    dreh: { x: 0.03, y: 0.10, z: 0 },
    muendung: { x: 0, y: 0.073, z: -0.590 },
    daempfer: 0.15,
    visier: 0.196, visierFernrohr: 0.196,
    stoss: { z: 0.022, dreh: 0.035 },
    rechts: { p: [0.004, -0.052, 0.026], r: [0.22, -0.45, 0.86], roll: -0.10 },
    links: { p: [-0.012, -0.030, -0.350], r: [-0.52, -0.40, 0.75], roll: 0.95 },
    magazinHand: [-0.02, -0.175, -0.165],
  },
  schrotflinte: {
    // Kurzer Streublaster: Die Muendung liegt bei -0,395, dort endet das erzeugte Modell (LAGER_WAFFEN). Die gebaute
    // Ersatzfassung ist dafuer vorn gestaucht (modell.js, SCHROT_STAUCHUNG), ihre linke Hand sitzt entsprechend.
    huefte: { x: 0.250, y: -0.245, z: -0.530 },
    ziel: { x: 0, y: -0.113, z: -0.500 },
    dreh: { x: 0.07, y: 0.13, z: 0 },
    muendung: { x: 0, y: 0.06, z: -0.395 },
    daempfer: 0,
    visier: 0.113, visierFernrohr: 0.113,
    stoss: { z: 0.07, dreh: 0.19 },
    rechts: { p: [0.004, -0.048, 0.044], r: [0.22, -0.45, 0.86], roll: -0.10 },
    links: { p: [-0.012, -0.022, -0.237], r: [-0.52, -0.40, 0.75], roll: 0.95 },
    magazinHand: [-0.02, -0.10, -0.083],
  },
  scharfschuetzengewehr: {
    huefte: { x: 0.250, y: -0.255, z: -0.500 },
    ziel: { x: 0, y: -0.132, z: -0.420 },
    dreh: { x: 0.07, y: 0.12, z: 0 },
    muendung: { x: 0, y: 0.05, z: -1.033 },
    daempfer: 0.17,
    visier: 0.132, visierFernrohr: 0.132,
    stoss: { z: 0.085, dreh: 0.13 },
    rechts: { p: [0.004, -0.050, 0.040], r: [0.22, -0.45, 0.86], roll: -0.10 },
    links: { p: [-0.012, -0.022, -0.380], r: [-0.52, -0.40, 0.75], roll: 0.95 },
    magazinHand: [-0.01, -0.16, -0.10],
  },
  messer: {
    huefte: { x: 0.230, y: -0.230, z: -0.470 },
    ziel: { x: 0.230, y: -0.230, z: -0.470 },
    dreh: { x: 0.62, y: 0.42, z: -0.25 },
    muendung: { x: 0, y: 0, z: -0.27 },
    daempfer: 0,
    visier: 0, visierFernrohr: 0,
    stoss: { z: 0, dreh: 0 },
    rechts: { p: [0.004, -0.002, 0.004], r: [0.10, -0.62, 0.78], roll: -0.20 },
    links: { p: [-0.25, -0.275, -0.44], r: [-0.12, -0.55, 0.83], roll: 0.25 },   // beim Messer im Sichtraum, nicht im Waffenraum
    magazinHand: [0, 0, 0],
  },
};

/** Haltung zu einer Waffenkennung. Unbekannte Kennungen bekommen die Haltung des Sturmgewehrs. */
export function haltungVon(kennung) {
  return HALTUNGEN[kennung] || HALTUNGEN.sturmgewehr;
}

/**
 * Ort des Waffenursprungs im Sichtraum fuer einen Anlegegrad.
 * @param {string} kennung
 * @param {number} zielen 0 = Huefte, 1 = voll angelegt (schon geglaettet, wenn gewuenscht)
 * @param {boolean} fernrohr Zielfernrohr-Aufsatz montiert (hoehere Visierlinie)
 * @param {{x:number,y:number,z:number}} aus
 */
export function ursprungImSichtraum(kennung, zielen, fernrohr, aus) {
  const h = haltungVon(kennung);
  const zy = fernrohr ? h.ziel.y - (h.visierFernrohr - h.visier) : h.ziel.y;
  aus.x = h.huefte.x + (h.ziel.x - h.huefte.x) * zielen;
  aus.y = h.huefte.y + (zy - h.huefte.y) * zielen;
  aus.z = h.huefte.z + (h.ziel.z - h.huefte.z) * zielen;
  return aus;
}

/**
 * Muendung im Sichtraum (fuer ctx.sichtpunktZuWelt). Rechnet nur aus Zahlen, laeuft also auch kopflos.
 * Die Grunddrehung der Waffe ist eingerechnet, das Wippen des Bilds bleibt aussen vor.
 * @param {string} kennung
 * @param {number} zielen 0 bis 1
 * @param {{ fernrohr?: boolean, daempfer?: boolean }} aufsatz
 * @param {{x:number,y:number,z:number}} aus
 */
export function muendungImSichtraum(kennung, zielen, aufsatz, aus) {
  const h = haltungVon(kennung);
  const t = zielen * zielen * (3 - 2 * zielen);
  // Muendung im Waffenraum, mit der Grunddrehung der Waffe (Reihenfolge YXZ, klingt beim Anlegen ab).
  const mx = h.muendung.x, my = h.muendung.y;
  const mz = h.muendung.z - ((aufsatz && aufsatz.daempfer) ? h.daempfer : 0);
  const rx = h.dreh.x * (1 - t), ry = h.dreh.y * (1 - t), rz = h.dreh.z * (1 - t);
  const cz = Math.cos(rz), sz = Math.sin(rz);
  const x1 = mx * cz - my * sz, y1 = mx * sz + my * cz;            // um z
  const cx = Math.cos(rx), sx = Math.sin(rx);
  const y2 = y1 * cx - mz * sx, z2 = y1 * sx + mz * cx;            // um x
  const cy = Math.cos(ry), sy = Math.sin(ry);
  const x3 = x1 * cy + z2 * sy, z3 = -x1 * sy + z2 * cy;           // um y
  ursprungImSichtraum(kennung, t, !!(aufsatz && aufsatz.fernrohr), aus);
  aus.x += x3; aus.y += y2; aus.z += z3;
  return aus;
}
