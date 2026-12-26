// Gemaltes Sammelbild fuer die im Code gebauten Waffen und Arme der Ich-Sicht.
//
// Das Bild ist grau: Es wird im Material mit der Eckfarbe malgenommen. So reicht EIN Bild fuer alle Farben
// (helle Platten, dunkler Kern, Orange, Charakterfarben der Arme). Gemalt wird, was dem erzeugten Gewehr sein
// Aussehen gibt: weiche Schattierung zum Rand jeder Flaeche, helle Kanten, Fugen, Rillen, Schlitze, Schrauben.
//
// kachelFeld() ist reine Rechnung und laeuft auch in Node (der Formenbauer braucht es fuer die Texturkoordinaten).
// maleSammelbild() braucht ein Canvas und laeuft nur im Browser. Ohne Canvas liefert es null, das Modell
// zeigt dann Farben und Fasen ohne gemalte Einzelheiten.

import * as THREE from 'three';

const SPALTEN = 4, ZEILEN = 4, KACHEL = 128, RAND = 4;

/** Felder des Sammelbilds: Name -> [Spalte, Zeile von oben]. */
export const KACHELN = {
  glatt: [0, 0],        // Flaeche mit weicher Schattierung zum Rand
  platte: [1, 0],       // Flaeche mit umlaufender Fuge und zwei Schrauben
  rillen: [2, 0],       // senkrechte Rillen (Schlitten, Vorderschaft)
  riffel: [3, 0],       // Rautenmuster (Griffschalen)
  schlitze: [0, 1],     // schraege Kuehlschlitze
  kante: [1, 1],        // heller Kantenton der Fasen
  rand: [2, 1],         // Randflaechen der Profilplatten
  rohr: [3, 1],         // Mantel der Rohre
  stoff: [0, 2],        // Aermel
  leder: [1, 2],        // Handschuh mit Naht
  haut: [2, 2],         // Haut
  streifen: [3, 2],     // schraege Warnstreifen (Akzentteile)
  schiene: [0, 3],      // Zahnschiene oben auf der Waffe
  klinge: [1, 3],       // Klinge mit Schliff
  dunkel: [2, 3],       // tiefe Fuge, Laufinneres
  finger: [3, 3],       // Flaeche mit drei Querfugen (Reserve: die Finger der Faust sind inzwischen eigene Glieder)
};

const felder = new Map();

/**
 * Texturkoordinaten eines Felds: [u0, v0, u1, v1], v0 unten. Unbekannte Namen bekommen das glatte Feld.
 * @param {string} name
 * @returns {number[]}
 */
export function kachelFeld(name) {
  const k = KACHELN[name] || KACHELN.glatt;
  const b = SPALTEN * KACHEL, h = ZEILEN * KACHEL;
  let f = felder.get(k);
  if (!f) {
    f = [(k[0] * KACHEL + RAND) / b, 1 - ((k[1] + 1) * KACHEL - RAND) / h, ((k[0] + 1) * KACHEL - RAND) / b, 1 - (k[1] * KACHEL + RAND) / h];
    felder.set(k, f);
  }
  return f;
}

/** Wiederholbarer Zufall, damit zwei Fotos dasselbe Bild zeigen. */
function zufallMit(saat) {
  let s = saat >>> 0;
  return () => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s / 4294967296; };
}

function grau(w, a = 1) { const v = Math.round(Math.max(0, Math.min(255, w))); return 'rgba(' + v + ',' + v + ',' + v + ',' + a + ')'; }

/**
 * Malt das Sammelbild. Nur im Browser.
 * @returns {THREE.CanvasTexture|null}
 */
export function maleSammelbild() {
  if (typeof document === 'undefined' || !document.createElement) return null;
  const c = document.createElement('canvas');
  c.width = SPALTEN * KACHEL; c.height = ZEILEN * KACHEL;
  const g = c.getContext('2d');
  if (!g) return null;
  const zufall = zufallMit(4711);
  const K = KACHEL;

  /** Malt ein Feld: Der Ursprung liegt oben links im Feld, gemalt wird ueber die ganze Kachel (der Rand blutet mit aus). */
  function feld(name, male) {
    const k = KACHELN[name];
    g.save();
    g.translate(k[0] * K, k[1] * K);
    g.beginPath(); g.rect(0, 0, K, K); g.clip();
    male();
    g.restore();
  }
  /** Grundton mit weichem Verlauf von oben (heller) nach unten und Pinselspuren. */
  function grund(hell, spuren = 26, staerke = 0.05) {
    const v = g.createLinearGradient(0, 0, 0, K);
    v.addColorStop(0, grau(hell + 8)); v.addColorStop(1, grau(hell - 10));
    g.fillStyle = v; g.fillRect(0, 0, K, K);
    for (let i = 0; i < spuren; i++) {
      const x = zufall() * K, y = zufall() * K, l = 14 + zufall() * 40, d = 2 + zufall() * 5;
      g.fillStyle = zufall() < 0.5 ? 'rgba(255,255,255,' + staerke + ')' : 'rgba(0,0,0,' + staerke + ')';
      g.beginPath(); g.ellipse(x, y, l, d, (zufall() - 0.5) * 0.5, 0, Math.PI * 2); g.fill();
    }
  }
  /** Dunkler Saum am Rand der Flaeche (wie die gemalten Schatten in den Fugen des Gewehrs). */
  function saum(breite = 16, tiefe = 0.3) {
    for (const [x0, y0, x1, y1] of [[0, 0, 0, breite], [0, K, 0, K - breite], [0, 0, breite, 0], [K, 0, K - breite, 0]]) {
      const v = g.createLinearGradient(x0, y0, x1, y1);
      v.addColorStop(0, 'rgba(10,6,30,' + tiefe + ')'); v.addColorStop(1, 'rgba(10,6,30,0)');
      g.fillStyle = v; g.fillRect(0, 0, K, K);
    }
  }
  function linie(x0, y0, x1, y1, breite, farbe) {
    g.strokeStyle = farbe; g.lineWidth = breite; g.lineCap = 'round';
    g.beginPath(); g.moveTo(x0, y0); g.lineTo(x1, y1); g.stroke();
  }
  function rundRechteck(x, y, b, h, r) {
    g.beginPath();
    g.moveTo(x + r, y); g.lineTo(x + b - r, y); g.quadraticCurveTo(x + b, y, x + b, y + r);
    g.lineTo(x + b, y + h - r); g.quadraticCurveTo(x + b, y + h, x + b - r, y + h);
    g.lineTo(x + r, y + h); g.quadraticCurveTo(x, y + h, x, y + h - r);
    g.lineTo(x, y + r); g.quadraticCurveTo(x, y, x + r, y);
    g.closePath();
  }

  feld('glatt', () => { grund(232); saum(14, 0.26); });

  feld('platte', () => {
    grund(232); saum(12, 0.22);
    g.strokeStyle = 'rgba(12,8,34,0.55)'; g.lineWidth = 2.5; rundRechteck(16, 18, K - 32, K - 36, 8); g.stroke();
    g.strokeStyle = 'rgba(255,255,255,0.35)'; g.lineWidth = 1.2; rundRechteck(18.5, 20.5, K - 37, K - 41, 7); g.stroke();
    for (const [x, y] of [[28, 30], [K - 28, K - 30]]) {
      g.fillStyle = 'rgba(12,8,34,0.6)'; g.beginPath(); g.arc(x, y, 4.2, 0, Math.PI * 2); g.fill();
      g.fillStyle = grau(215); g.beginPath(); g.arc(x - 0.6, y - 0.6, 2.6, 0, Math.PI * 2); g.fill();
    }
  });

  feld('rillen', () => {
    grund(228, 10); saum(8, 0.2);
    for (let x = 10; x < K; x += 13) {
      linie(x, 10, x, K - 10, 4.5, 'rgba(12,8,34,0.6)');
      linie(x + 3.4, 11, x + 3.4, K - 11, 1.3, 'rgba(255,255,255,0.4)');
    }
  });

  feld('riffel', () => {
    grund(222, 8); saum(8, 0.25);
    g.save();
    g.beginPath(); g.rect(8, 8, K - 16, K - 16); g.clip();
    for (let i = -K; i < 2 * K; i += 11) {
      linie(i, 0, i + K, K, 2.2, 'rgba(12,8,34,0.42)');
      linie(i + K, 0, i, K, 2.2, 'rgba(12,8,34,0.42)');
    }
    g.restore();
  });

  feld('schlitze', () => {
    grund(232); saum(12, 0.22);
    for (let i = 0; i < 4; i++) {
      const x = 20 + i * 26;
      linie(x + 8, 34, x - 2, K - 34, 9, 'rgba(10,6,30,0.82)');
      linie(x + 13.5, 36, x + 3.5, K - 36, 1.6, 'rgba(255,255,255,0.45)');
    }
  });

  feld('kante', () => { g.fillStyle = grau(255); g.fillRect(0, 0, K, K); });

  feld('rand', () => {
    grund(238, 12, 0.04);
    // Der Rand ist ein schmales Band: quer zum Band (v) zur Mitte etwas dunkler, damit die Kanten hell bleiben
    const v = g.createLinearGradient(0, 0, 0, K);
    v.addColorStop(0, 'rgba(10,6,30,0)'); v.addColorStop(0.5, 'rgba(10,6,30,0.1)'); v.addColorStop(1, 'rgba(10,6,30,0)');
    g.fillStyle = v; g.fillRect(0, 0, K, K);
  });

  feld('rohr', () => {
    g.fillStyle = grau(232); g.fillRect(0, 0, K, K);
    for (let i = 0; i < 10; i++) {
      const y = zufall() * K;
      g.fillStyle = zufall() < 0.5 ? 'rgba(255,255,255,0.05)' : 'rgba(0,0,0,0.05)';
      g.fillRect(0, y, K, 3 + zufall() * 8);
    }
    // schmale Schattenringe an beiden Enden
    for (const [y0, y1] of [[0, 14], [K, K - 14]]) {
      const v = g.createLinearGradient(0, y0, 0, y1);
      v.addColorStop(0, 'rgba(10,6,30,0.3)'); v.addColorStop(1, 'rgba(10,6,30,0)');
      g.fillStyle = v; g.fillRect(0, 0, K, K);
    }
  });

  feld('stoff', () => {
    grund(226, 14, 0.06);
    for (let i = 0; i < K; i += 4) { linie(i, 0, i, K, 1, 'rgba(0,0,0,0.07)'); linie(0, i, K, i, 1, 'rgba(255,255,255,0.05)'); }
    // Falten quer zum Arm
    for (let i = 0; i < 5; i++) {
      const y = 14 + i * 24 + zufall() * 8;
      const v = g.createLinearGradient(0, y - 7, 0, y + 7);
      v.addColorStop(0, 'rgba(10,6,30,0)'); v.addColorStop(0.5, 'rgba(10,6,30,0.2)'); v.addColorStop(1, 'rgba(10,6,30,0)');
      g.fillStyle = v; g.fillRect(0, y - 7, K, 14);
      linie(0, y - 6, K, y - 6, 1.2, 'rgba(255,255,255,0.14)');
    }
  });

  feld('leder', () => {
    grund(230, 18, 0.05); saum(12, 0.26);
    g.setLineDash([5, 4]);
    g.strokeStyle = 'rgba(12,8,34,0.4)'; g.lineWidth = 1.6; rundRechteck(15, 15, K - 30, K - 30, 10); g.stroke();
    g.setLineDash([]);
  });

  feld('haut', () => { grund(238, 8, 0.03); saum(18, 0.16); });

  feld('streifen', () => {
    grund(236, 8); saum(10, 0.2);
    g.save();
    g.beginPath(); g.rect(10, 10, K - 20, K - 20); g.clip();
    for (let i = -K; i < 2 * K; i += 30) linie(i, K, i + K * 0.6, 0, 9, 'rgba(12,8,34,0.5)');
    g.restore();
  });

  feld('schiene', () => {
    grund(226, 6); saum(6, 0.2);
    for (let x = 6; x < K; x += 16) {
      g.fillStyle = 'rgba(10,6,30,0.62)'; g.fillRect(x, 0, 6, K);
      g.fillStyle = 'rgba(255,255,255,0.3)'; g.fillRect(x + 6, 0, 1.5, K);
    }
  });

  feld('klinge', () => {
    // Schliff: unten (zur Schneide) hell, oben dunkler Ruecken, dazwischen eine helle Schlifflinie
    const v = g.createLinearGradient(0, 0, 0, K);
    v.addColorStop(0, grau(196)); v.addColorStop(0.52, grau(214)); v.addColorStop(0.56, grau(255)); v.addColorStop(1, grau(240));
    g.fillStyle = v; g.fillRect(0, 0, K, K);
    for (let i = 0; i < 14; i++) linie(zufall() * K, zufall() * K, zufall() * K, zufall() * K, 0.8, 'rgba(255,255,255,0.12)');
  });

  feld('dunkel', () => { g.fillStyle = grau(150); g.fillRect(0, 0, K, K); saum(30, 0.5); });

  feld('finger', () => {
    grund(232, 8); saum(10, 0.22);
    for (let i = 1; i < 4; i++) {
      const y = i * K / 4;
      linie(0, y, K, y, 5, 'rgba(12,8,34,0.5)');
      linie(0, y + 3.6, K, y + 3.6, 1.4, 'rgba(255,255,255,0.3)');
    }
  });

  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping;
  t.name = 'waffen-sammelbild';
  return t;
}
