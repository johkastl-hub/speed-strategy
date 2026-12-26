// Selbst gezeichnete Texturen für die Welt (übertragen aus der Grafikprobe). Alles entsteht beim Laden auf Zeichenflächen
// (Canvas), nichts wird heruntergeladen. Der Stil folgt dem Stilblatt: ruhige Flächen, klare Kanten,
// gemalte Verläufe, dunkle Fugen mit heller Kante. Zu den Farbbildern entstehen Höhenbilder, aus denen
// eine Normalenkarte gerechnet wird, damit Fugen und Kanten auf das Licht antworten.

import * as THREE from 'three';
import { zufall } from './koerper.js';

function flaeche(b, h) {
  const c = document.createElement('canvas');
  c.width = b; c.height = h;
  return [c, c.getContext('2d', { willReadFrequently: false })];
}

function alsTextur(c, { srgb = true, kachel = true, aniso = 8 } = {}) {
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  t.wrapS = t.wrapT = kachel ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping;
  t.anisotropy = aniso;
  return t;
}

const rgba = (r, g, b, a = 1) => `rgba(${Math.round(r)},${Math.round(g)},${Math.round(b)},${a})`;
function hexZuRgb(hex) { return [(hex >> 16) & 255, (hex >> 8) & 255, hex & 255]; }
const hx = (hex, a = 1) => { const [r, g, b] = hexZuRgb(hex); return rgba(r, g, b, a); };

// Weiche Farbflecken wie mit breitem Pinsel. Bei kachel wird über die Ränder wiederholt.
function flecken(x, b, h, rnd, n, farben, rMin, rMax, alpha, kachel = true) {
  for (let i = 0; i < n; i++) {
    const px = rnd() * b, py = rnd() * h, r = rMin + rnd() * (rMax - rMin);
    const f = farben[Math.floor(rnd() * farben.length)];
    const sx = 0.6 + rnd() * 1.6;
    for (const ox of kachel ? [-b, 0, b] : [0]) for (const oy of kachel ? [-h, 0, h] : [0]) {
      if (px + ox + r * sx < 0 || px + ox - r * sx > b || py + oy + r < 0 || py + oy - r > h) continue;
      x.save();
      x.translate(px + ox, py + oy); x.scale(sx, 1);
      const g = x.createRadialGradient(0, 0, 0, 0, 0, r);
      g.addColorStop(0, hx(f, alpha)); g.addColorStop(0.6, hx(f, alpha * 0.5)); g.addColorStop(1, hx(f, 0));
      x.fillStyle = g; x.fillRect(-r, -r, 2 * r, 2 * r);
      x.restore();
    }
  }
}

// Normalenkarte aus einem Höhenbild (hell = hoch).
function normaleAus(hoehe, staerke) {
  const b = hoehe.width, h = hoehe.height;
  const quelle = hoehe.getContext('2d').getImageData(0, 0, b, h).data;
  const [c, x] = flaeche(b, h);
  const bild = x.createImageData(b, h);
  const z = bild.data;
  for (let py = 0; py < h; py++) {
    const o = ((py + h - 1) % h) * b, u = ((py + 1) % h) * b, m = py * b;
    for (let px = 0; px < b; px++) {
      const l = quelle[(m + (px + b - 1) % b) * 4], r = quelle[(m + (px + 1) % b) * 4];
      const ho = quelle[(o + px) * 4], hu = quelle[(u + px) * 4];
      let nx = (l - r) / 255 * staerke, ny = (hu - ho) / 255 * staerke;
      const len = Math.sqrt(nx * nx + ny * ny + 1);
      const k = (m + px) * 4;
      z[k] = (nx / len * 0.5 + 0.5) * 255; z[k + 1] = (ny / len * 0.5 + 0.5) * 255; z[k + 2] = (1 / len * 0.5 + 0.5) * 255; z[k + 3] = 255;
    }
  }
  x.putImageData(bild, 0, 0);
  return c;
}

function weichzeichnen(c, px) {
  const [k, x] = flaeche(c.width, c.height);
  x.filter = `blur(${px}px)`;
  // dreifach versetzt zeichnen, damit die Kachelränder zusammenpassen
  for (const ox of [-c.width, 0, c.width]) for (const oy of [-c.height, 0, c.height]) x.drawImage(c, ox, oy);
  return k;
}

// ---------- Boden: große Platten, 8 mal 8 Meter je Kachel ----------
export function maleBoden() {
  const G = 2048, M = G / 8; // Pixel je Meter
  const rnd = zufall(11);
  const [c, x] = flaeche(G, G);
  const [hc, hxx] = flaeche(1024, 1024);
  const [sc, sx] = flaeche(512, 512);
  x.fillStyle = '#211e36'; x.fillRect(0, 0, G, G);
  hxx.fillStyle = '#000'; hxx.fillRect(0, 0, 1024, 1024);
  sx.fillStyle = '#b0b0b0'; sx.fillRect(0, 0, 512, 512);
  // Plattenliste: Raster 2 m, einige geteilt
  const platten = [];
  for (let zy = 0; zy < 4; zy++) for (let zx = 0; zx < 4; zx++) {
    const nr = zy * 4 + zx;
    if (nr === 5 || nr === 14) { platten.push([zx * 2, zy * 2, 1, 2], [zx * 2 + 1, zy * 2, 1, 2]); }
    else if (nr === 2 || nr === 8) { platten.push([zx * 2, zy * 2, 2, 1], [zx * 2, zy * 2 + 1, 2, 1]); }
    else platten.push([zx * 2, zy * 2, 2, 2]);
  }
  const fuge = 0.022;
  for (const [px, py, pb, ph] of platten) {
    const hell = 0.9 + rnd() * 0.2, ton = rnd();
    const r = 104 * hell + ton * 8, g = 100 * hell, b = 138 * hell + (1 - ton) * 10;
    const X = (px + fuge) * M, Y = (py + fuge) * M, B = (pb - 2 * fuge) * M, H = (ph - 2 * fuge) * M;
    x.fillStyle = rgba(r, g, b); x.fillRect(X, Y, B, H);
    const v = x.createLinearGradient(X, Y, X + B, Y + H);
    v.addColorStop(0, 'rgba(255,255,255,0.07)'); v.addColorStop(1, 'rgba(10,0,40,0.10)');
    x.fillStyle = v; x.fillRect(X, Y, B, H);
    // helle Kante oben und links, dunkle unten und rechts (gemalte Fase)
    x.fillStyle = 'rgba(225,215,255,0.22)'; x.fillRect(X, Y, B, 5); x.fillRect(X, Y, 5, H);
    x.fillStyle = 'rgba(8,4,30,0.30)'; x.fillRect(X, Y + H - 5, B, 5); x.fillRect(X + B - 5, Y, 5, H);
    const hh = 190 + Math.floor(rnd() * 40);
    hxx.fillStyle = rgba(hh, hh, hh);
    hxx.fillRect(X / 2 + 1, Y / 2 + 1, B / 2 - 2, H / 2 - 2);
    const ss = 40 + Math.floor(rnd() * 50);
    sx.fillStyle = rgba(ss, ss, ss); sx.fillRect(X / 4, Y / 4, B / 4, H / 4);
  }
  // gemalte Wolken und Flecken
  flecken(x, G, G, rnd, 46, [0x1a1436, 0x2a2350, 0x15102c], 60, 300, 0.10);
  flecken(x, G, G, rnd, 26, [0xa9a2d6, 0x8f9ad8, 0xb89bd0], 50, 260, 0.07);
  // Risse
  x.lineCap = 'round'; x.lineJoin = 'round';
  hxx.lineCap = 'round';
  for (let i = 0; i < 9; i++) {
    let px = rnd() * G, py = rnd() * G, w = rnd() * Math.PI * 2;
    const pk = [[px, py]];
    const n = 4 + Math.floor(rnd() * 6);
    for (let k = 0; k < n; k++) { w += (rnd() - 0.5) * 1.3; const l = 25 + rnd() * 70; px += Math.cos(w) * l; py += Math.sin(w) * l; pk.push([px, py]); }
    const zieh = (ctx, f, versatz) => { ctx.beginPath(); pk.forEach((p, k) => (k ? ctx.lineTo(p[0] * f + versatz, p[1] * f + versatz) : ctx.moveTo(p[0] * f + versatz, p[1] * f + versatz))); ctx.stroke(); };
    x.strokeStyle = 'rgba(12,8,30,0.6)'; x.lineWidth = 2.5; zieh(x, 1, 0);
    x.strokeStyle = 'rgba(215,205,250,0.2)'; x.lineWidth = 1.5; zieh(x, 1, 2);
    hxx.strokeStyle = 'rgba(0,0,0,0.8)'; hxx.lineWidth = 2; zieh(hxx, 0.5, 0);
  }
  // feine Sprenkel
  for (let i = 0; i < 2600; i++) {
    const px = rnd() * G, py = rnd() * G, r = 0.8 + rnd() * 2.2;
    x.fillStyle = rnd() < 0.55 ? 'rgba(15,10,35,0.22)' : 'rgba(210,205,245,0.15)';
    x.beginPath(); x.arc(px, py, r, 0, 7); x.fill();
  }
  for (let i = 0; i < 5000; i++) {
    const t = 150 + Math.floor(rnd() * 105);
    hxx.fillStyle = rgba(t, t, t, 0.18);
    hxx.fillRect(rnd() * 1024, rnd() * 1024, 1 + rnd() * 3, 1 + rnd() * 3);
  }
  // Pfützen für den Glanz (hell = nass)
  for (let i = 0; i < 16; i++) {
    const px = rnd() * 512, py = rnd() * 512;
    sx.fillStyle = 'rgba(255,255,255,0.9)';
    for (let k = 0; k < 7; k++) {
      const r = 10 + rnd() * 38;
      const qx = px + (rnd() - 0.5) * 90, qy = py + (rnd() - 0.5) * 60;
      for (const ox of [-512, 0, 512]) for (const oy of [-512, 0, 512]) { sx.beginPath(); sx.ellipse(qx + ox, qy + oy, r * 1.4, r, rnd() * 3, 0, 7); sx.fill(); }
    }
  }
  const hoeheWeich = weichzeichnen(hc, 1.6);
  const glanz = weichzeichnen(sc, 5);
  return {
    farbe: alsTextur(c, { aniso: 16 }),
    normal: alsTextur(normaleAus(hoeheWeich, 5.5), { srgb: false }),
    glanz: alsTextur(glanz, { srgb: false }),
  };
}

// ---------- Mauer: Betonfelder, 6 Meter breit, eine Wandhöhe ----------
export function maleWand() {
  const B = 2048, H = 1024;
  const rnd = zufall(23);
  const [c, x] = flaeche(B, H);
  const [hc, hxx] = flaeche(1024, 512);
  const g = x.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0, '#b2aecb'); g.addColorStop(0.55, '#a29ebf'); g.addColorStop(1, '#8985ab');
  x.fillStyle = g; x.fillRect(0, 0, B, H);
  hxx.fillStyle = '#c8c8c8'; hxx.fillRect(0, 0, 1024, 512);
  const spalten = [0, 683, 1365, 2048], zeilen = [0, 600, 1024];
  for (let s = 0; s < 3; s++) for (let z = 0; z < 2; z++) {
    const X = spalten[s], Y = zeilen[z], W = spalten[s + 1] - X, Hh = zeilen[z + 1] - Y;
    const t = rnd();
    x.fillStyle = t < 0.5 ? rgba(255, 245, 255, 0.05 * rnd()) : rgba(20, 10, 60, 0.10 * rnd());
    x.fillRect(X, Y, W, Hh);
    // Ankerlöcher
    for (const [ax, ay] of [[0.14, 0.2], [0.86, 0.2], [0.14, 0.8], [0.86, 0.8]]) {
      const px = X + W * ax, py = Y + Hh * ay;
      x.fillStyle = 'rgba(25,18,50,0.75)'; x.beginPath(); x.arc(px, py, 9, 0, 7); x.fill();
      x.strokeStyle = 'rgba(220,210,255,0.35)'; x.lineWidth = 2; x.beginPath(); x.arc(px, py, 10, 0.3, 2.4); x.stroke();
      hxx.fillStyle = '#505050'; hxx.beginPath(); hxx.arc(px / 2, py / 2, 4.5, 0, 7); hxx.fill();
    }
  }
  flecken(x, B, H, rnd, 30, [0x403a78, 0x35306a, 0x57508e], 80, 320, 0.10);
  flecken(x, B, H, rnd, 18, [0xc9c0ee, 0xb0b6ea, 0xd3b4e0], 70, 260, 0.08);
  // Laufspuren von oben
  for (let i = 0; i < 34; i++) {
    const px = rnd() * B, w = 8 + rnd() * 34, l = 120 + rnd() * 620;
    const v = x.createLinearGradient(0, 0, 0, l);
    v.addColorStop(0, 'rgba(30,22,62,0.22)'); v.addColorStop(1, 'rgba(30,22,62,0)');
    x.fillStyle = v;
    for (const ox of [-B, 0, B]) x.fillRect(px + ox, 0, w, l);
  }
  // Schmutz am Fuß, Licht an der Krone
  let v = x.createLinearGradient(0, H * 0.62, 0, H);
  v.addColorStop(0, 'rgba(18,12,44,0)'); v.addColorStop(1, 'rgba(18,12,44,0.26)');
  x.fillStyle = v; x.fillRect(0, 0, B, H);
  // Fugen: dunkle Linie mit heller Kante
  const fuge = (x0, y0, x1, y1) => {
    x.strokeStyle = 'rgba(28,20,58,0.85)'; x.lineWidth = 6; x.beginPath(); x.moveTo(x0, y0); x.lineTo(x1, y1); x.stroke();
    x.strokeStyle = 'rgba(225,215,255,0.30)'; x.lineWidth = 2.5; x.beginPath(); x.moveTo(x0 + (y0 === y1 ? 0 : 4.5), y0 + (y0 === y1 ? 4.5 : 0)); x.lineTo(x1 + (y0 === y1 ? 0 : 4.5), y1 + (y0 === y1 ? 4.5 : 0)); x.stroke();
    hxx.strokeStyle = '#303030'; hxx.lineWidth = 3.5; hxx.beginPath(); hxx.moveTo(x0 / 2, y0 / 2); hxx.lineTo(x1 / 2, y1 / 2); hxx.stroke();
  };
  for (const s of [0, 683, 1365, 2048]) fuge(s, 0, s, H);
  fuge(0, 600, B, 600);
  // aufgemalte Markierung: Winkel und kurze Balken (erfundene Zeichen, keine Schrift)
  x.save();
  x.globalAlpha = 0.5; x.strokeStyle = '#e9e4ff'; x.lineWidth = 9; x.lineCap = 'butt';
  x.beginPath(); x.moveTo(770, 700); x.lineTo(830, 760); x.lineTo(770, 820); x.stroke();
  x.beginPath(); x.moveTo(850, 700); x.lineTo(910, 760); x.lineTo(850, 820); x.stroke();
  x.fillStyle = '#e9e4ff'; x.fillRect(950, 712, 130, 14); x.fillRect(950, 742, 80, 14); x.fillRect(950, 772, 105, 14);
  x.restore();
  for (let i = 0; i < 3000; i++) {
    const t = 170 + Math.floor(rnd() * 60);
    hxx.fillStyle = rgba(t, t, t, 0.2);
    hxx.fillRect(rnd() * 1024, rnd() * 512, 1 + rnd() * 3, 1 + rnd() * 2);
  }
  return { farbe: alsTextur(c), normal: alsTextur(normaleAus(weichzeichnen(hc, 1.2), 4), { srgb: false }) };
}

// ---------- Kiste: Seitenfläche und Deckel nebeneinander (2048 x 1024) ----------
export function maleKiste() {
  const G = 1024;
  const rnd = zufall(37);
  const [c, x] = flaeche(G * 2, G);
  const [hc, hxx] = flaeche(G, G / 2);
  const hmal = (f) => { hxx.save(); hxx.scale(0.5, 0.5); f(hxx); hxx.restore(); };
  const rahmenlinien = (X, Y, W, Hh, tiefe) => { // gemalte Stufe: innen tiefer
    x.fillStyle = 'rgba(8,10,28,0.55)'; x.fillRect(X, Y, W, tiefe); x.fillRect(X, Y, tiefe, Hh);
    x.fillStyle = 'rgba(190,210,255,0.28)'; x.fillRect(X, Y + Hh - tiefe, W, tiefe); x.fillRect(X + W - tiefe, Y, tiefe, Hh);
  };
  for (const teil of [0, 1]) {
    const ox = teil * G;
    x.save(); x.translate(ox, 0);
    const g = x.createLinearGradient(0, 0, 0, G);
    g.addColorStop(0, '#7b84a2'); g.addColorStop(1, '#575f80');
    x.fillStyle = g; x.fillRect(0, 0, G, G);
    hmal((h) => { h.fillStyle = '#e0e0e0'; h.fillRect(ox, 0, G, G); });
    flecken(x, G, G, rnd, 14, [0x3a4160, 0x454d70], 80, 260, 0.14, false);
    flecken(x, G, G, rnd, 10, [0xa3acd0, 0x96a0c8], 60, 200, 0.10, false);
    // vertieftes Feld
    const r = 120;
    x.fillStyle = '#666f91'; x.fillRect(r, r, G - 2 * r, G - 2 * r);
    const g2 = x.createLinearGradient(0, r, 0, G - r);
    g2.addColorStop(0, 'rgba(120,140,200,0.16)'); g2.addColorStop(1, 'rgba(8,10,30,0.20)');
    x.fillStyle = g2; x.fillRect(r, r, G - 2 * r, G - 2 * r);
    x.restore();
    x.save(); x.translate(ox, 0);
    rahmenlinien(r, r, G - 2 * r, G - 2 * r, 9);
    hmal((h) => { h.fillStyle = '#808080'; h.fillRect(ox + r, r, G - 2 * r, G - 2 * r); });
    if (teil === 0) {
      // drei Rippen
      for (let k = 0; k < 3; k++) {
        const y = 330 + k * 150;
        x.fillStyle = '#77819f'; x.fillRect(r + 50, y, G - 2 * r - 100, 56);
        x.fillStyle = 'rgba(200,215,255,0.35)'; x.fillRect(r + 50, y, G - 2 * r - 100, 7);
        x.fillStyle = 'rgba(8,10,28,0.5)'; x.fillRect(r + 50, y + 56, G - 2 * r - 100, 9);
        hmal((h) => { h.fillStyle = '#c0c0c0'; h.fillRect(ox + r + 50, y, G - 2 * r - 100, 56); });
      }
      // Lüftung oben links
      for (let k = 0; k < 5; k++) {
        x.fillStyle = '#161c30'; x.fillRect(r + 60, 180 + k * 22, 190, 12);
        x.fillStyle = 'rgba(190,210,255,0.3)'; x.fillRect(r + 60, 192 + k * 22, 190, 3);
        hmal((h) => { h.fillStyle = '#404040'; h.fillRect(ox + r + 60, 180 + k * 22, 190, 12); });
      }
      // Warnband unten
      x.save(); x.beginPath(); x.rect(r + 50, G - r - 110, G - 2 * r - 100, 46); x.clip();
      x.fillStyle = '#1b2036'; x.fillRect(r, G - r - 120, G, 70);
      x.fillStyle = '#f29a2e';
      for (let k = -2; k < 16; k++) { x.beginPath(); x.moveTo(r + k * 70, G - r - 64); x.lineTo(r + k * 70 + 36, G - r - 64); x.lineTo(r + k * 70 + 82, G - r - 110); x.lineTo(r + k * 70 + 46, G - r - 110); x.fill(); }
      x.restore();
      // erfundenes Zeichen als Schablone: Dreieck, Punkt und Winkel (bewusst keinem Buchstaben ähnlich)
      x.strokeStyle = 'rgba(225,232,255,0.6)'; x.fillStyle = 'rgba(225,232,255,0.6)'; x.lineWidth = 12; x.lineCap = 'butt'; x.lineJoin = 'miter';
      x.beginPath(); x.moveTo(600, 276); x.lineTo(652, 186); x.lineTo(704, 276); x.closePath(); x.stroke();
      x.beginPath(); x.arc(652, 248, 9, 0, 7); x.fill();
      x.beginPath(); x.moveTo(740, 186); x.lineTo(790, 231); x.lineTo(740, 276); x.stroke();
      x.beginPath(); x.moveTo(800, 186); x.lineTo(850, 231); x.lineTo(800, 276); x.stroke();
    } else {
      // Deckel: Kreuzstrebe und runde Luke
      x.strokeStyle = '#77819f'; x.lineWidth = 60;
      x.beginPath(); x.moveTo(r + 20, r + 20); x.lineTo(G - r - 20, G - r - 20); x.moveTo(G - r - 20, r + 20); x.lineTo(r + 20, G - r - 20); x.stroke();
      x.strokeStyle = 'rgba(200,215,255,0.25)'; x.lineWidth = 5;
      x.beginPath(); x.moveTo(r + 20, r - 10); x.lineTo(G - r - 20, G - r - 50); x.stroke();
      x.fillStyle = '#4b5475'; x.beginPath(); x.arc(G / 2, G / 2, 150, 0, 7); x.fill();
      x.strokeStyle = '#f29a2e'; x.lineWidth = 16; x.beginPath(); x.arc(G / 2, G / 2, 150, 0, 7); x.stroke();
      x.strokeStyle = 'rgba(8,10,28,0.6)'; x.lineWidth = 6; x.beginPath(); x.arc(G / 2, G / 2, 164, 0, 7); x.stroke();
      x.fillStyle = '#808aac'; x.fillRect(G / 2 - 70, G / 2 - 14, 140, 28);
      hmal((h) => { h.fillStyle = '#b0b0b0'; h.beginPath(); h.arc(ox + G / 2, G / 2, 150, 0, 7); h.fill(); });
    }
    // Schrauben im Rahmen
    for (let k = 0; k < 8; k++) for (const [bx, by] of [[90 + k * 120, 58], [90 + k * 120, G - 58], [58, 90 + k * 120], [G - 58, 90 + k * 120]]) {
      x.fillStyle = '#1a2036'; x.beginPath(); x.arc(bx, by, 11, 0, 7); x.fill();
      x.fillStyle = 'rgba(190,210,255,0.5)'; x.beginPath(); x.arc(bx - 3, by - 3, 5, 0, 7); x.fill();
      hmal((h) => { h.fillStyle = '#ffffff'; h.beginPath(); h.arc(ox + bx, by, 10, 0, 7); h.fill(); });
    }
    // Kratzer und abgeriebene Kanten
    x.lineCap = 'round';
    for (let k = 0; k < 46; k++) {
      const px = rnd() * G, py = rnd() * G, w = rnd() * 6.3, l = 20 + rnd() * 110;
      x.strokeStyle = rgba(190, 205, 245, 0.10 + rnd() * 0.16); x.lineWidth = 1 + rnd() * 2.5;
      x.beginPath(); x.moveTo(px, py); x.lineTo(px + Math.cos(w) * l, py + Math.sin(w) * l); x.stroke();
    }
    x.strokeStyle = 'rgba(175,195,245,0.35)'; x.lineWidth = 7; x.strokeRect(4, 4, G - 8, G - 8);
    let v = x.createLinearGradient(0, G * 0.7, 0, G);
    v.addColorStop(0, 'rgba(10,8,30,0)'); v.addColorStop(1, 'rgba(10,8,30,0.45)');
    x.fillStyle = v; x.fillRect(0, 0, G, G);
    x.restore();
  }
  return { farbe: alsTextur(c, { kachel: false }), normal: alsTextur(normaleAus(weichzeichnen(hc, 1.2), 3.5), { srgb: false, kachel: false }) };
}

// ---------- Stahl dunkelblau, 2 Meter je Kachel ----------
export function maleStahl() {
  const G = 512, rnd = zufall(41);
  const [c, x] = flaeche(G, G);
  const [hc, hxx] = flaeche(G, G);
  x.fillStyle = '#474a66'; x.fillRect(0, 0, G, G);
  hxx.fillStyle = '#d0d0d0'; hxx.fillRect(0, 0, G, G);
  flecken(x, G, G, rnd, 16, [0x2a2c48, 0x30324e], 50, 180, 0.2);
  flecken(x, G, G, rnd, 12, [0x8086b4, 0x7078a6], 40, 150, 0.12);
  for (const p of [0, 256]) {
    x.fillStyle = 'rgba(8,10,28,0.7)'; x.fillRect(p, 0, 4, G); x.fillRect(0, p, G, 4);
    x.fillStyle = 'rgba(180,200,255,0.25)'; x.fillRect(p + 4, 0, 2, G); x.fillRect(0, p + 4, G, 2);
    hxx.fillStyle = '#404040'; hxx.fillRect(p, 0, 4, G); hxx.fillRect(0, p, G, 4);
  }
  for (let a = 0; a < 2; a++) for (let b = 0; b < 2; b++) for (const [u, v] of [[26, 26], [230, 26], [26, 230], [230, 230]]) {
    const px = a * 256 + u, py = b * 256 + v;
    x.fillStyle = '#161c30'; x.beginPath(); x.arc(px, py, 6, 0, 7); x.fill();
    x.fillStyle = 'rgba(190,210,255,0.45)'; x.beginPath(); x.arc(px - 2, py - 2, 2.5, 0, 7); x.fill();
    hxx.fillStyle = '#ffffff'; hxx.beginPath(); hxx.arc(px, py, 5, 0, 7); hxx.fill();
  }
  x.lineCap = 'round';
  for (let k = 0; k < 30; k++) {
    const px = rnd() * G, py = rnd() * G, w = rnd() * 6.3, l = 10 + rnd() * 60;
    x.strokeStyle = rgba(170, 190, 240, 0.08 + rnd() * 0.12); x.lineWidth = 1 + rnd() * 1.5;
    x.beginPath(); x.moveTo(px, py); x.lineTo(px + Math.cos(w) * l, py + Math.sin(w) * l); x.stroke();
  }
  return { farbe: alsTextur(c), normal: alsTextur(normaleAus(weichzeichnen(hc, 1), 3), { srgb: false }) };
}

// ---------- Orange lackiertes Blech, 1 Meter je Kachel ----------
export function maleOrange() {
  const G = 512, rnd = zufall(43);
  const [c, x] = flaeche(G, G);
  const g = x.createLinearGradient(0, 0, G, G);
  g.addColorStop(0, '#ff9a34'); g.addColorStop(0.5, '#f47a1e'); g.addColorStop(1, '#e66416');
  x.fillStyle = g; x.fillRect(0, 0, G, G);
  flecken(x, G, G, rnd, 12, [0xffb866, 0xffa850], 40, 160, 0.14);
  flecken(x, G, G, rnd, 14, [0xb9440f, 0xc6500f], 40, 150, 0.16);
  // abgeplatzte Stellen
  for (let k = 0; k < 7; k++) {
    const px = rnd() * G, py = rnd() * G, r = 2 + rnd() * 5;
    for (const ox of [-G, 0, G]) for (const oy of [-G, 0, G]) {
      x.fillStyle = '#7a3a22'; x.beginPath(); x.ellipse(px + ox, py + oy, r * 1.6, r, 0.4, 0, 7); x.fill();
    }
  }
  x.lineCap = 'round';
  for (let k = 0; k < 40; k++) {
    const px = rnd() * G, py = rnd() * G, w = rnd() * 6.3, l = 10 + rnd() * 80;
    x.strokeStyle = rnd() < 0.5 ? 'rgba(255,235,190,0.25)' : 'rgba(110,45,10,0.25)'; x.lineWidth = 1 + rnd() * 2;
    x.beginPath(); x.moveTo(px, py); x.lineTo(px + Math.cos(w) * l, py + Math.sin(w) * l); x.stroke();
  }
  return { farbe: alsTextur(c) };
}

// ---------- Heller Beton für Kronen, Sockel, Simse, 3 Meter je Kachel ----------
export function maleBeton() {
  const G = 1024, rnd = zufall(47);
  const [c, x] = flaeche(G, G);
  const [hc, hxx] = flaeche(512, 512);
  x.fillStyle = '#a5a1bd'; x.fillRect(0, 0, G, G);
  hxx.fillStyle = '#b4b4b4'; hxx.fillRect(0, 0, 512, 512);
  flecken(x, G, G, rnd, 30, [0x5a5490, 0x4a4580, 0x6a64a0], 60, 280, 0.12);
  flecken(x, G, G, rnd, 22, [0xd6cff5, 0xc0c6f0], 60, 240, 0.10);
  for (let i = 0; i < 26; i++) {
    const px = rnd() * G, w = 6 + rnd() * 24, py = rnd() * G, l = 80 + rnd() * 380;
    const v = x.createLinearGradient(0, py, 0, py + l);
    v.addColorStop(0, 'rgba(30,22,62,0.16)'); v.addColorStop(1, 'rgba(30,22,62,0)');
    x.fillStyle = v; x.fillRect(px, py, w, l);
  }
  for (let i = 0; i < 1400; i++) {
    const px = rnd() * G, py = rnd() * G, r = 0.8 + rnd() * 2.4;
    x.fillStyle = rnd() < 0.5 ? 'rgba(20,14,50,0.2)' : 'rgba(225,220,255,0.16)';
    x.beginPath(); x.arc(px, py, r, 0, 7); x.fill();
    const t = 120 + Math.floor(rnd() * 120);
    hxx.fillStyle = rgba(t, t, t, 0.35); hxx.fillRect(px / 2, py / 2, 2 + rnd() * 3, 2 + rnd() * 3);
  }
  return { farbe: alsTextur(c), normal: alsTextur(normaleAus(weichzeichnen(hc, 1.5), 2.2), { srgb: false }) };
}

// ---------- Sprungfeld: leuchtender Rahmen mit Doppelpfeil (Schwarz = durchsichtig, wird addiert) ----------
export function maleSprungfeld() {
  const G = 1024;
  const [c, x] = flaeche(G, G);
  x.fillStyle = '#000'; x.fillRect(0, 0, G, G);
  const kern = x.createRadialGradient(G / 2, G / 2, 40, G / 2, G / 2, 470);
  kern.addColorStop(0, 'rgba(60,220,255,0.34)'); kern.addColorStop(1, 'rgba(20,120,255,0.10)');
  x.fillStyle = kern; x.fillRect(110, 110, G - 220, G - 220);
  // feines Raster im Feld
  x.strokeStyle = 'rgba(90,220,255,0.16)'; x.lineWidth = 2;
  for (let k = 1; k < 8; k++) { const p = 110 + k * (G - 220) / 8; x.beginPath(); x.moveTo(p, 110); x.lineTo(p, G - 110); x.moveTo(110, p); x.lineTo(G - 110, p); x.stroke(); }
  const zweimal = (zeichne) => {
    x.save(); x.shadowColor = '#22ccff'; x.shadowBlur = 38; x.strokeStyle = '#35d4ff'; zeichne(1.0); zeichne(1.0); x.restore();
    x.save(); x.strokeStyle = '#d6fbff'; zeichne(0.42); x.restore();
  };
  x.lineJoin = 'miter'; x.lineCap = 'butt';
  zweimal((f) => { x.lineWidth = 26 * f; x.strokeRect(96, 96, G - 192, G - 192); });
  zweimal((f) => { x.lineWidth = 8 * f; x.strokeRect(150, 150, G - 300, G - 300); });
  // Doppelpfeil nach vorn (im Bild nach oben)
  for (const y of [300, 470]) {
    zweimal((f) => { x.lineWidth = 44 * f; x.beginPath(); x.moveTo(290, y + 210); x.lineTo(G / 2, y); x.lineTo(G - 290, y + 210); x.stroke(); });
  }
  // Eckmarken
  for (const [ex, ey] of [[96, 96], [G - 96, 96], [96, G - 96], [G - 96, G - 96]]) {
    x.save(); x.shadowColor = '#22ccff'; x.shadowBlur = 30; x.fillStyle = '#e8fdff';
    x.fillRect(ex - 22, ey - 22, 44, 44); x.restore();
  }
  return alsTextur(c, { kachel: false });
}

// ---------- Erfundene Leuchtzeichen: 4 mal 4 Felder, Weiß auf Schwarz, wird addiert und eingefärbt ----------
// Felder 0 bis 11: Zeichen. 12: Doppelwinkel. 13: Ring. 14: Leuchtstab quer. 15: weiches Rechteck.
export function maleZeichen() {
  const G = 1024, Z = 256;
  const rnd = zufall(59);
  const [c, x] = flaeche(G, G);
  x.fillStyle = '#000'; x.fillRect(0, 0, G, G);
  x.lineCap = 'round'; x.lineJoin = 'round';
  const leuchte = (zeichne) => {
    x.save(); x.shadowColor = 'rgba(255,255,255,0.9)'; x.shadowBlur = 20; x.strokeStyle = 'rgba(255,255,255,0.55)'; x.fillStyle = 'rgba(255,255,255,0.55)'; x.lineWidth = 17; zeichne(); x.restore();
    x.save(); x.strokeStyle = '#fff'; x.fillStyle = '#fff'; x.lineWidth = 11; zeichne(); x.restore();
  };
  for (let nr = 0; nr < 16; nr++) {
    const ox = (nr % 4) * Z, oy = Math.floor(nr / 4) * Z;
    x.save();
    x.beginPath(); x.rect(ox + 6, oy + 6, Z - 12, Z - 12); x.clip();
    x.translate(ox, oy);
    const p = (i, j) => [62 + i * 66, 62 + j * 66];
    if (nr < 12) {
      const striche = [];
      const n = 3 + Math.floor(rnd() * 3);
      let i = Math.floor(rnd() * 3), j = Math.floor(rnd() * 3);
      for (let k = 0; k < n; k++) {
        const art = rnd();
        let i2 = Math.max(0, Math.min(2, i + Math.floor(rnd() * 3) - 1)), j2 = Math.max(0, Math.min(2, j + Math.floor(rnd() * 3) - 1));
        if (i2 === i && j2 === j) { i2 = (i + 1) % 3; j2 = (j + 2) % 3; }
        if (art < 0.62) striche.push(['linie', p(i, j), p(i2, j2)]);
        else if (art < 0.82) striche.push(['bogen', p(i, j), p(i2, j2)]);
        else striche.push(['punkt', p(i2, j2)]);
        if (rnd() < 0.75) { i = i2; j = j2; } else { i = Math.floor(rnd() * 3); j = Math.floor(rnd() * 3); }
      }
      leuchte(() => {
        for (const s of striche) {
          x.beginPath();
          if (s[0] === 'linie') { x.moveTo(s[1][0], s[1][1]); x.lineTo(s[2][0], s[2][1]); x.stroke(); }
          else if (s[0] === 'bogen') { x.moveTo(s[1][0], s[1][1]); x.quadraticCurveTo(s[1][0], s[2][1], s[2][0], s[2][1]); x.stroke(); }
          else { x.arc(s[1][0], s[1][1], 9, 0, 7); x.fill(); }
        }
      });
    } else if (nr === 12) {
      leuchte(() => { for (const dx of [70, 130]) { x.beginPath(); x.moveTo(dx, 70); x.lineTo(dx + 56, 128); x.lineTo(dx, 186); x.stroke(); } });
    } else if (nr === 13) {
      leuchte(() => { x.beginPath(); x.arc(128, 128, 74, 0, 7); x.stroke(); x.beginPath(); x.arc(128, 128, 12, 0, 7); x.fill(); });
    } else if (nr === 14) {
      leuchte(() => { x.beginPath(); x.moveTo(44, 128); x.lineTo(212, 128); x.stroke(); });
    } else {
      const g = x.createRadialGradient(128, 128, 0, 128, 128, 118);
      g.addColorStop(0, 'rgba(255,255,255,0.9)'); g.addColorStop(0.5, 'rgba(255,255,255,0.45)'); g.addColorStop(1, 'rgba(255,255,255,0)');
      x.fillStyle = g; x.fillRect(0, 0, Z, Z);
    }
    x.restore();
  }
  return alsTextur(c, { kachel: false, aniso: 4 });
}
export const ZEICHENFELD = (nr) => { const i = nr % 4, j = Math.floor(nr / 4); return [i / 4 + 0.006, 1 - (j + 1) / 4 + 0.006, (i + 1) / 4 - 0.006, 1 - j / 4 - 0.006]; };

// ---------- Lichtformen für Höfe und aufgemaltes Licht: 2 mal 2 Felder ----------
// 0: runder Hof. 1: Lichtfall an der Wand (oben hell, nach unten breiter und schwächer).
// 2: länglicher Hof für Leisten. 3: flacher Lichtfleck am Boden.
export function maleLicht() {
  const G = 512, Z = 256;
  const [c, x] = flaeche(G, G);
  const bild = x.createImageData(G, G);
  const d = bild.data;
  const weich = (t) => { const k = Math.max(0, Math.min(1, t)); return k * k * (3 - 2 * k); };
  for (let py = 0; py < G; py++) for (let px = 0; px < G; px++) {
    const feld = (px >= Z ? 1 : 0) + (py >= Z ? 2 : 0);
    const u = ((px % Z) + 0.5) / Z * 2 - 1, v = ((py % Z) + 0.5) / Z * 2 - 1; // -1 bis 1, v nach unten
    const rand = weich((1 - Math.max(Math.abs(u), Math.abs(v))) * 6);
    let w = 0;
    const r = Math.sqrt(u * u + v * v);
    if (feld === 0) w = Math.pow(Math.max(0, 1 - r), 2.4) * 1.0 + Math.exp(-r * r * 38) * 0.6;
    else if (feld === 1) {
      const t = (v + 1) / 2; // 0 oben, 1 unten
      const breite = 0.16 + t * 0.62;
      w = Math.exp(-(u * u) / (breite * breite) * 2.2) * Math.pow(1 - t, 1.7) * weich(t * 9) * 1.15;
    } else if (feld === 2) {
      const dx = Math.max(0, Math.abs(u) - 0.5) / 0.5;
      w = Math.exp(-(v * v) * 9) * Math.pow(Math.max(0, 1 - dx), 2) * 0.9 + Math.exp(-(v * v) * 90) * (Math.abs(u) < 0.62 ? 0.5 : 0);
    } else w = Math.pow(Math.max(0, 1 - r), 1.5) * 0.9;
    const t = Math.max(0, Math.min(1, w * rand)) * 255;
    const k = (py * G + px) * 4;
    d[k] = d[k + 1] = d[k + 2] = t; d[k + 3] = 255;
  }
  x.putImageData(bild, 0, 0);
  return alsTextur(c, { kachel: false, aniso: 2 });
}
export const LICHTFELD = (nr) => { const i = nr % 2, j = Math.floor(nr / 2); return [i / 2 + 0.004, 1 - (j + 1) / 2 + 0.004, (i + 1) / 2 - 0.004, 1 - j / 2 - 0.004]; };

// ---------- Fenster ferner Hochhäuser: 16 Fensterachsen breit, 40 Stockwerke ----------
export function maleFenster() {
  const B = 1024, H = 2048, rnd = zufall(71);
  const [c, x] = flaeche(B, H);
  x.fillStyle = '#141a3c'; x.fillRect(0, 0, B, H);
  const farben = [[70, 220, 255], [70, 220, 255], [255, 80, 210], [255, 80, 210], [255, 178, 92], [255, 178, 92], [160, 110, 255], [210, 232, 255]];
  const zb = B / 16, zh = H / 40;
  for (let j = 0; j < 40; j++) {
    const Y = j * zh;
    const band = rnd() < 0.06, dunkel = rnd() < 0.18;
    const bandfarbe = farben[Math.floor(rnd() * farben.length)];
    const dichte = dunkel ? 0.04 : 0.12 + rnd() * 0.3;
    // Brüstung mit heller Kante
    x.fillStyle = '#0f1432'; x.fillRect(0, Y + zh - 11, B, 11);
    x.fillStyle = 'rgba(130,150,255,0.14)'; x.fillRect(0, Y + zh - 11, B, 2);
    for (let i = 0; i < 16; i++) {
      const X = i * zb;
      const an = band || rnd() < dichte;
      const f = band ? bandfarbe : farben[Math.floor(rnd() * farben.length)];
      const k = 0.5 + rnd() * 0.5;
      for (const sx of [0, 1]) {
        const px = X + 9 + sx * 25, py = Y + 6, pw = 21, ph = zh - 21;
        if (an) {
          const g = x.createLinearGradient(0, py, 0, py + ph);
          g.addColorStop(0, rgba(f[0] * k * 0.7, f[1] * k * 0.7, f[2] * k * 0.7)); g.addColorStop(1, rgba(Math.min(255, f[0] * k * 1.15), Math.min(255, f[1] * k * 1.15), Math.min(255, f[2] * k * 1.15)));
          x.fillStyle = g; x.fillRect(px, py, pw, ph);
          const art = rnd();
          if (art < 0.35) { x.fillStyle = 'rgba(12,12,44,0.5)'; const hh = ph * (0.25 + rnd() * 0.45); x.fillRect(px, py, pw, hh); x.fillStyle = 'rgba(255,255,255,0.18)'; x.fillRect(px, py + hh - 2, pw, 2); }
          else if (art < 0.55) { x.fillStyle = 'rgba(10,10,40,0.6)'; x.fillRect(px + 3 + rnd() * 8, py + ph * 0.45, 7, ph * 0.55); }
        } else {
          x.fillStyle = '#1b2350'; x.fillRect(px, py, pw, ph);
          x.fillStyle = 'rgba(130,150,255,0.10)';
          x.beginPath(); x.moveTo(px, py); x.lineTo(px + pw * 0.7, py); x.lineTo(px, py + ph * 0.8); x.fill();
        }
      }
    }
  }
  // Pfeiler
  x.fillStyle = 'rgba(46,58,124,0.6)';
  for (let i = 0; i <= 16; i += 4) x.fillRect(i * zb - 4, 0, 8, H);
  return alsTextur(c, { aniso: 4 });
}

// ---------- Blüten ----------
function tupfer(x, px, py, r, farbe, rnd) {
  x.fillStyle = farbe;
  x.beginPath(); x.ellipse(px, py, r * (0.8 + rnd() * 0.5), r * (0.65 + rnd() * 0.4), rnd() * 3.1, 0, 7); x.fill();
}
const ROSA = ['#ffb6d9', '#ff8fc6', '#ffd8ec', '#f06fb0', '#ffa3d0', '#ff7cc0', '#ffe9f4'];
const ROSA_TIEF = ['#b23f86', '#c94d93', '#9d3580', '#d85fa3'];
const GRUEN = ['#4c9a3f', '#63b84d', '#3a7c38', '#86cf5e', '#58a646'];
const GRUEN_TIEF = ['#1f4a2d', '#27583a', '#1a3f2a'];

// Deckende Kachel für die Blütenballen (palette 'rosa') oder Blattballen ('gruen')
export function maleBallen(palette = 'rosa') {
  const G = 512, rnd = zufall(palette === 'rosa' ? 83 : 89);
  const hell = palette === 'rosa' ? ROSA : GRUEN, tief = palette === 'rosa' ? ROSA_TIEF : GRUEN_TIEF;
  const [c, x] = flaeche(G, G);
  x.fillStyle = palette === 'rosa' ? '#f48cc2' : '#35743a'; x.fillRect(0, 0, G, G);
  for (let i = 0; i < 1100; i++) {
    const px = rnd() * G, py = rnd() * G, r = 4 + rnd() * 10;
    const f = rnd() < (palette === 'rosa' ? 0.16 : 0.3) ? tief[Math.floor(rnd() * tief.length)] : hell[Math.floor(rnd() * hell.length)];
    for (const ox of [-G, 0, G]) for (const oy of [-G, 0, G]) {
      if (px + ox < -30 || px + ox > G + 30 || py + oy < -30 || py + oy > G + 30) continue;
      tupfer(x, px + ox, py + oy, r, f, rnd);
    }
  }
  return alsTextur(c, { aniso: 4 });
}

// Karte mit durchsichtigem Rand: lockerer Blütenbüschel oder Blattbüschel
export function maleBueschel(palette = 'rosa') {
  const G = 512, rnd = zufall(palette === 'rosa' ? 97 : 101);
  const hell = palette === 'rosa' ? ROSA : GRUEN, tief = palette === 'rosa' ? ROSA_TIEF : GRUEN_TIEF;
  const [c, x] = flaeche(G, G);
  // Hintergrund in der Mittelfarbe mit Alpha 0, damit beim Verkleinern kein dunkler Saum entsteht
  x.clearRect(0, 0, G, G);
  // mehrere kleine Dolden statt einer runden Scheibe, damit der Umriss ausfranst
  const dolden = [];
  for (let k = 0; k < (palette === 'rosa' ? 9 : 6); k++) { const w = rnd() * 6.3, a = palette === 'rosa' ? 70 + rnd() * 120 : rnd() * 110; dolden.push([G / 2 + Math.cos(w) * a, G / 2 + Math.sin(w) * a * 0.9, palette === 'rosa' ? 38 + rnd() * 46 : 90 + rnd() * 50]); }
  if (palette === 'rosa') dolden.push([G / 2, G / 2, 80]);
  for (let i = 0; i < (palette === 'rosa' ? 420 : 300); i++) {
    const dd = dolden[Math.floor(rnd() * dolden.length)];
    const w = rnd() * 6.3, rr = Math.pow(rnd(), 0.7) * dd[2];
    const px = dd[0] + Math.cos(w) * rr, py = dd[1] + Math.sin(w) * rr;
    if (px < 70 && py < 70) continue;
    const r = palette === 'rosa' ? (rr > dd[2] * 0.75 ? 5 + rnd() * 6 : 7 + rnd() * 10) : (rr > 170 ? 8 + rnd() * 9 : 11 + rnd() * 18);
    const unten = py > G * 0.58;
    const f = rnd() < (unten ? 0.5 : 0.16) ? tief[Math.floor(rnd() * tief.length)] : hell[Math.floor(rnd() * hell.length)];
    if (palette === 'rosa') tupfer(x, px, py, r, f, rnd);
    else blatt(x, px, py, r * 1.5, rnd() * 6.3, f, tief[0]);
  }
  // einzelnes Blatt in der Ecke oben links (für gefallene Blütenblätter)
  x.clearRect(0, 0, 66, 66);
  x.fillStyle = palette === 'rosa' ? '#ffd3ea' : '#63b84d';
  x.beginPath(); x.ellipse(32, 32, 26, 15, 0.5, 0, 7); x.fill();
  x.fillStyle = palette === 'rosa' ? '#ff9ccd' : '#3a7c38';
  x.beginPath(); x.ellipse(24, 28, 12, 7, 0.5, 0, 7); x.fill();
  return alsTextur(c, { kachel: false, aniso: 4 });
}

function blatt(x, px, py, r, winkel, farbe, ader) {
  x.save();
  x.translate(px, py); x.rotate(winkel);
  x.fillStyle = farbe;
  x.beginPath(); x.moveTo(0, -r); x.bezierCurveTo(r * 0.9, -r * 0.5, r * 0.75, r * 0.6, 0, r); x.bezierCurveTo(-r * 0.75, r * 0.6, -r * 0.9, -r * 0.5, 0, -r); x.fill();
  x.fillStyle = 'rgba(10,40,20,0.22)';
  x.beginPath(); x.moveTo(0, -r); x.bezierCurveTo(r * 0.9, -r * 0.5, r * 0.75, r * 0.6, 0, r); x.lineTo(0, -r); x.fill();
  x.strokeStyle = ader; x.globalAlpha = 0.35; x.lineWidth = 1.5; x.beginPath(); x.moveTo(0, -r * 0.8); x.lineTo(0, r * 0.9); x.stroke();
  x.restore();
}

// ---------- Efeu: hängende Ranken, oben dicht, unten ausgefranst ----------
export function maleEfeu() {
  const B = 512, H = 1024, rnd = zufall(103);
  const [c, x] = flaeche(B, H);
  x.clearRect(0, 0, B, H);
  const ranken = 11;
  // dichter Kopf
  for (let i = 0; i < 150; i++) blatt(x, 20 + rnd() * (B - 40), 24 + rnd() * 150, 16 + rnd() * 16, rnd() * 6.3, rnd() < 0.25 ? GRUEN_TIEF[Math.floor(rnd() * 3)] : GRUEN[Math.floor(rnd() * GRUEN.length)], '#12301c');
  for (let k = 0; k < ranken; k++) {
    let px = 30 + (k + rnd() * 0.8) * (B - 60) / ranken, py = 60;
    const ende = 260 + rnd() * rnd() * 720;
    x.strokeStyle = '#1d3d24'; x.lineWidth = 4; x.lineCap = 'round';
    while (py < ende) {
      const nx = Math.max(20, Math.min(B - 20, px + (rnd() - 0.5) * 30)), ny = py + 18 + rnd() * 16;
      x.beginPath(); x.moveTo(px, py); x.lineTo(nx, ny); x.stroke();
      const duenn = (ende - ny) / ende;
      for (let b = 0; b < 2; b++) {
        if (rnd() > 0.55 + duenn * 0.5) continue;
        const r = 11 + rnd() * 13 + duenn * 6;
        const f = rnd() < 0.22 ? GRUEN_TIEF[Math.floor(rnd() * 3)] : GRUEN[Math.floor(rnd() * GRUEN.length)];
        blatt(x, nx + (rnd() - 0.5) * 44, ny + (rnd() - 0.5) * 18, r, 2.2 + rnd() * 1.9, f, '#12301c');
      }
      px = nx; py = ny;
    }
  }
  return alsTextur(c, { kachel: false, aniso: 4 });
}

// ---------- Rinde ----------
export function maleRinde() {
  const B = 256, H = 512, rnd = zufall(107);
  const [c, x] = flaeche(B, H);
  x.fillStyle = '#5c3f5c'; x.fillRect(0, 0, B, H);
  for (let i = 0; i < 90; i++) {
    const px = rnd() * B, py = rnd() * H, l = 40 + rnd() * 160, w = 3 + rnd() * 9;
    x.strokeStyle = rnd() < 0.5 ? 'rgba(25,14,34,0.5)' : 'rgba(150,110,150,0.35)'; x.lineWidth = w; x.lineCap = 'round';
    for (const oy of [-H, 0, H]) for (const ox of [-B, 0, B]) { x.beginPath(); x.moveTo(px + ox, py + oy); x.bezierCurveTo(px + ox + 8, py + oy + l * 0.3, px + ox - 8, py + oy + l * 0.6, px + ox + 3, py + oy + l); x.stroke(); }
  }
  return alsTextur(c, { aniso: 4 });
}

// ---------- Beet: Erde mit Grasstrichen ----------
export function maleBeet() {
  const G = 512, rnd = zufall(109);
  const [c, x] = flaeche(G, G);
  x.fillStyle = '#2a5236'; x.fillRect(0, 0, G, G);
  flecken(x, G, G, rnd, 30, [0x1a3526, 0x3a2f3f, 0x20402c], 30, 110, 0.4);
  flecken(x, G, G, rnd, 22, [0x5aa64c, 0x4c9a3f], 30, 100, 0.3);
  x.lineCap = 'round';
  for (let i = 0; i < 900; i++) {
    const px = rnd() * G, py = rnd() * G, l = 6 + rnd() * 14, w = -1.57 + (rnd() - 0.5) * 1.2;
    x.strokeStyle = GRUEN[Math.floor(rnd() * GRUEN.length)]; x.globalAlpha = 0.6; x.lineWidth = 2;
    x.beginPath(); x.moveTo(px, py); x.lineTo(px + Math.cos(w) * l, py + Math.sin(w) * l); x.stroke();
  }
  x.globalAlpha = 1;
  return alsTextur(c, { aniso: 4 });
}

// ---------- Bodenmarkierung: abgenutzte Farbe, Weiß, wird über die Eckfarbe getönt ----------
export function maleMarkierung() {
  const B = 512, H = 128, rnd = zufall(113);
  const [c, x] = flaeche(B, H);
  x.clearRect(0, 0, B, H);
  x.fillStyle = '#ffffff'; x.fillRect(0, 10, B, H - 20);
  x.globalCompositeOperation = 'destination-out';
  for (let i = 0; i < 60; i++) {
    const px = rnd() * B, py = rnd() * H, r = 1.2 + rnd() * 3.5;
    x.globalAlpha = 0.3 + rnd() * 0.4;
    for (const ox of [-B, 0, B]) { x.beginPath(); x.ellipse(px + ox, py, r * (1 + rnd() * 2), r * 0.7, rnd() * 3, 0, 7); x.fill(); }
  }
  x.globalAlpha = 1; x.globalCompositeOperation = 'source-over';
  const t = alsTextur(c, { aniso: 8 });
  t.wrapT = THREE.ClampToEdgeWrapping;
  return t;
}

// ---------- Plakate und Warnband: 2 mal 2 Plakate oben, darunter ein Warnstreifen ----------
// Felder 0 bis 3: Plakate (hochkant). Feld 4: Warnband (quer, kachelt nicht).
export function malePlakate() {
  const G = 1024, rnd = zufall(131);
  const [c, x] = flaeche(G, G);
  x.fillStyle = '#2a2748'; x.fillRect(0, 0, G, G);
  const paletten = [
    ['#2b1a55', '#ff4fc8', '#ffd0f0', '#35dcff'],
    ['#10304a', '#35dcff', '#d8fbff', '#ff9a2e'],
    ['#4a1f10', '#ff9a2e', '#ffe2b0', '#ff4fc8'],
    ['#1d1a3e', '#b68cff', '#efe4ff', '#f2c84a'],
  ];
  for (let nr = 0; nr < 4; nr++) {
    const ox = (nr % 2) * 512, oy = Math.floor(nr / 2) * 400, B = 512, H = 400;
    const [grund, haupt, hell, akzent] = paletten[nr];
    x.save();
    x.beginPath(); x.rect(ox + 6, oy + 6, B - 12, H - 12); x.clip();
    const g = x.createLinearGradient(ox, oy, ox + B * 0.3, oy + H);
    g.addColorStop(0, grund); g.addColorStop(1, '#0d0a22');
    x.fillStyle = g; x.fillRect(ox, oy, B, H);
    x.translate(ox, oy);
    // großes Motiv: Kreis, Strahlen oder Dreiecke
    x.globalAlpha = 0.9;
    if (nr === 0) {
      x.fillStyle = haupt; x.beginPath(); x.arc(256, 170, 110, 0, 7); x.fill();
      x.fillStyle = grund; for (let k = 0; k < 6; k++) x.fillRect(120, 150 + k * 26, 280, 9 + k * 2);
    } else if (nr === 1) {
      x.strokeStyle = haupt; x.lineWidth = 16; x.lineJoin = 'miter';
      for (let k = 0; k < 4; k++) { x.beginPath(); x.moveTo(110 + k * 30, 250 - k * 6); x.lineTo(256, 70 + k * 34); x.lineTo(402 - k * 30, 250 - k * 6); x.stroke(); }
    } else if (nr === 2) {
      x.fillStyle = haupt;
      for (let k = 0; k < 9; k++) { x.save(); x.translate(256, 250); x.rotate(-1.57 + (k - 4) * 0.36); x.beginPath(); x.moveTo(-14, 0); x.lineTo(0, -210); x.lineTo(14, 0); x.fill(); x.restore(); }
      x.fillStyle = hell; x.beginPath(); x.arc(256, 250, 62, 3.14, 6.29); x.fill();
    } else {
      x.fillStyle = haupt; x.beginPath(); x.moveTo(110, 260); x.lineTo(256, 60); x.lineTo(402, 260); x.fill();
      x.fillStyle = grund; x.beginPath(); x.moveTo(190, 240); x.lineTo(256, 150); x.lineTo(322, 240); x.fill();
      x.fillStyle = akzent; x.beginPath(); x.arc(256, 212, 16, 0, 7); x.fill();
    }
    x.globalAlpha = 1;
    // erfundene Zeichen als Titelzeile und kleine Zeilen (Balken, keine Schrift)
    x.strokeStyle = hell; x.lineWidth = 10; x.lineCap = 'round'; x.lineJoin = 'round';
    for (let k = 0; k < 5; k++) {
      const px = 96 + k * 68, py = 300;
      x.beginPath();
      const art = Math.floor(rnd() * 4);
      if (art === 0) { x.moveTo(px, py); x.lineTo(px + 34, py + 22); x.lineTo(px, py + 44); }
      else if (art === 1) { x.moveTo(px, py + 44); x.lineTo(px + 17, py); x.lineTo(px + 34, py + 44); }
      else if (art === 2) { x.arc(px + 17, py + 22, 19, 0.6, 5.6); }
      else { x.moveTo(px, py); x.lineTo(px + 34, py); x.moveTo(px + 17, py); x.lineTo(px + 17, py + 44); x.moveTo(px + 34, py + 44); x.lineTo(px + 6, py + 44); }
      x.stroke();
    }
    x.fillStyle = akzent; x.fillRect(96, 362, 150 + rnd() * 120, 8);
    x.fillStyle = 'rgba(255,255,255,0.35)'; x.fillRect(96, 378, 90 + rnd() * 160, 6);
    // heller Rand, Knicke, Abrieb
    x.strokeStyle = 'rgba(240,235,255,0.5)'; x.lineWidth = 8; x.strokeRect(12, 12, B - 24, H - 24);
    for (let k = 0; k < 26; k++) { x.fillStyle = rnd() < 0.5 ? 'rgba(10,6,30,0.25)' : 'rgba(255,255,255,0.10)'; x.beginPath(); x.ellipse(rnd() * B, rnd() * H, 4 + rnd() * 26, 2 + rnd() * 8, rnd() * 3, 0, 7); x.fill(); }
    x.restore();
  }
  // Warnband: schräge Streifen Orange und Dunkel
  x.save();
  x.beginPath(); x.rect(0, 820, G, 190); x.clip();
  x.fillStyle = '#20223a'; x.fillRect(0, 820, G, 190);
  x.fillStyle = '#f59a2c';
  for (let k = -3; k < 14; k++) { x.beginPath(); x.moveTo(k * 100, 1010); x.lineTo(k * 100 + 50, 1010); x.lineTo(k * 100 + 240, 820); x.lineTo(k * 100 + 190, 820); x.fill(); }
  for (let k = 0; k < 40; k++) { x.fillStyle = 'rgba(15,10,35,0.3)'; x.beginPath(); x.ellipse(rnd() * G, 820 + rnd() * 190, 4 + rnd() * 20, 2 + rnd() * 6, rnd() * 3, 0, 7); x.fill(); }
  x.restore();
  return alsTextur(c, { kachel: false, aniso: 8 });
}
export const PLAKATFELD = (nr) => {
  if (nr === 4) return [0.004, 1 - 1006 / 1024, 0.996, 1 - 824 / 1024];
  const i = nr % 2, j = Math.floor(nr / 2);
  return [i * 0.5 + 0.008, 1 - (j + 1) * 400 / 1024 + 0.008, (i + 1) * 0.5 - 0.008, 1 - j * 400 / 1024 - 0.008];
};

// ---------- Gemalte Ladeninnenräume: vier verschiedene nebeneinander (2048 x 512) ----------
// Hell gemalt, die Farbe des Ladens kommt über die Eckfarbe dazu.
export function maleLaeden() {
  const Z = 512, rnd = zufall(149);
  const [c, x] = flaeche(Z * 4, Z);
  const bunt = ['#ff7ad0', '#5fe6ff', '#ffc070', '#b99cff', '#fff2c8', '#8dffb0'];
  for (let nr = 0; nr < 4; nr++) {
    x.save();
    x.beginPath(); x.rect(nr * Z, 0, Z, Z); x.clip();
    x.translate(nr * Z, 0);
    // Rückwand und Boden
    const g = x.createLinearGradient(0, 0, 0, Z);
    g.addColorStop(0, '#6f6a8a'); g.addColorStop(0.62, '#d9d2e6'); g.addColorStop(0.63, '#8d86a6'); g.addColorStop(1, '#55506e');
    x.fillStyle = g; x.fillRect(0, 0, Z, Z);
    x.fillStyle = 'rgba(40,30,70,0.25)';
    for (let k = 1; k < 5; k++) x.fillRect(k * 102, 0, 3, Z * 0.62);
    // Bodenfugen in die Tiefe
    x.strokeStyle = 'rgba(40,30,70,0.3)'; x.lineWidth = 2;
    for (let k = -4; k <= 12; k++) { x.beginPath(); x.moveTo(256 + (k - 4) * 40, Z * 0.63); x.lineTo(256 + (k - 4) * 130, Z); x.stroke(); }
    if (nr === 0 || nr === 3) {
      // Regale mit bunter Ware
      for (let r = 0; r < 3; r++) {
        const y = 110 + r * 70;
        x.fillStyle = '#3c3658'; x.fillRect(36, y + 44, Z - 72, 9);
        for (let px = 44; px < Z - 60;) {
          const b = 14 + rnd() * 26, h = 18 + rnd() * 26;
          x.fillStyle = bunt[Math.floor(rnd() * bunt.length)];
          if (nr === 3 && rnd() < 0.4) { x.beginPath(); x.arc(px + b / 2, y + 44 - b / 2, b / 2, 0, 7); x.fill(); } else x.fillRect(px, y + 44 - h, b, h);
          x.fillStyle = 'rgba(30,20,60,0.25)'; x.fillRect(px + b * 0.62, y + 44 - h, b * 0.38, h);
          px += b + 4 + rnd() * 12;
        }
      }
      x.fillStyle = '#4a4468'; x.fillRect(nr === 0 ? 60 : 250, 352, 210, 96);
      x.fillStyle = 'rgba(255,255,255,0.3)'; x.fillRect(nr === 0 ? 60 : 250, 352, 210, 8);
    } else if (nr === 1) {
      // Theke mit Hockern und Flaschenwand
      for (let k = 0; k < 16; k++) { x.fillStyle = bunt[k % bunt.length]; const h = 28 + rnd() * 30; x.fillRect(70 + k * 24, 210 - h, 12, h); x.fillRect(73 + k * 24, 210 - h - 10, 6, 10); }
      x.fillStyle = '#3c3658'; x.fillRect(56, 210, Z - 112, 10);
      x.fillStyle = '#5a5378'; x.fillRect(40, 330, Z - 80, 90);
      x.fillStyle = '#ffd9a0'; x.fillRect(40, 322, Z - 80, 12);
      for (let k = 0; k < 4; k++) { const px = 100 + k * 105; x.fillStyle = '#2e2946'; x.fillRect(px - 3, 420, 6, 60); x.beginPath(); x.ellipse(px, 418, 26, 9, 0, 0, 7); x.fill(); }
    } else {
      // Automatenwand: leuchtende Felder
      for (let i = 0; i < 4; i++) {
        const px = 40 + i * 112;
        x.fillStyle = '#34304e'; x.fillRect(px, 120, 96, 300);
        for (let r = 0; r < 4; r++) for (let s = 0; s < 3; s++) { x.fillStyle = bunt[Math.floor(rnd() * bunt.length)]; x.globalAlpha = 0.55 + rnd() * 0.45; x.fillRect(px + 9 + s * 27, 134 + r * 44, 22, 34); }
        x.globalAlpha = 1;
        x.fillStyle = '#fff2c8'; x.fillRect(px + 9, 316, 78, 26);
        x.fillStyle = '#1c1830'; x.fillRect(px + 20, 360, 56, 40);
      }
    }
    // Hängelampen mit Schein
    for (let k = 0; k < 3; k++) {
      const px = 90 + k * 165 + (rnd() - 0.5) * 40, py = 62 + rnd() * 24;
      x.strokeStyle = '#2e2946'; x.lineWidth = 3; x.beginPath(); x.moveTo(px, 0); x.lineTo(px, py); x.stroke();
      const s = x.createRadialGradient(px, py + 8, 0, px, py + 8, 90);
      s.addColorStop(0, 'rgba(255,255,255,0.95)'); s.addColorStop(0.18, 'rgba(255,250,230,0.5)'); s.addColorStop(1, 'rgba(255,250,230,0)');
      x.fillStyle = s; x.fillRect(px - 90, py - 82, 180, 180);
      x.fillStyle = '#3c3658'; x.beginPath(); x.moveTo(px - 22, py + 4); x.lineTo(px - 8, py - 12); x.lineTo(px + 8, py - 12); x.lineTo(px + 22, py + 4); x.fill();
    }
    // Rand dunkler (Blick in einen Raum)
    const v = x.createRadialGradient(256, 250, 150, 256, 250, 400);
    v.addColorStop(0, 'rgba(20,12,50,0)'); v.addColorStop(1, 'rgba(20,12,50,0.55)');
    x.fillStyle = v; x.fillRect(0, 0, Z, Z);
    x.restore();
  }
  return alsTextur(c, { kachel: false, aniso: 4 });
}
export const LADENFELD = (nr) => [nr / 4 + 0.003, 0.004, (nr + 1) / 4 - 0.003, 0.996];
