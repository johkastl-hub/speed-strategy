// Darstellung der Effekte: wenige three-Netze, die je Bild aus den Becken gefuellt werden.
// Hoechstens acht Zeichenaufrufe: kantige Teilchen, weiche Teilchen, Leuchtspuren, zwei Klecksformen, Ringe,
// Muendungsfeuer, Hakenseil. Alles entsteht einmal in erzeuge, danach wird nur noch in feste Felder geschrieben.
// Braucht kein DOM und keinen Renderer (die Textur der weichen Teilchen ist ein Zahlenfeld), laeuft also auch im Test.

import { T, hexZuLinear } from './becken.js';

/** Unregelmaessiger, kantiger Klecks in der XY-Ebene (Normale +Z), Durchmesser rund 1. */
function baueKlecksGeometrie(THREE, saat) {
  let sa = saat >>> 0;
  const zufall = () => { sa = (sa * 1664525 + 1013904223) >>> 0; return sa / 4294967296; };
  const pos = [], index = [];
  const zacken = 16;
  pos.push(0, 0, 0);
  for (let i = 0; i < zacken; i++) {
    const w = (i / zacken) * Math.PI * 2 + (zufall() - 0.5) * 0.18;
    const r = (i % 2 === 0 ? 0.5 : 0.3) * (0.72 + zufall() * 0.5);
    pos.push(Math.cos(w) * r, Math.sin(w) * r, 0);
  }
  for (let i = 0; i < zacken; i++) index.push(0, 1 + i, 1 + ((i + 1) % zacken));
  // Ein paar Spritzer daneben (kleine Rauten).
  for (let k = 0; k < 4; k++) {
    const w = zufall() * Math.PI * 2, a = 0.5 + zufall() * 0.22, g = 0.045 + zufall() * 0.06;
    const x = Math.cos(w) * a, y = Math.sin(w) * a, b = pos.length / 3;
    pos.push(x + g, y, 0, x, y + g * 0.8, 0, x - g, y, 0, x, y - g * 0.8, 0);
    index.push(b, b + 1, b + 2, b, b + 2, b + 3);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setIndex(index);
  return geo;
}

/** Muendungsfeuer: gezackter Stern zur Kamera hin und zwei gekreuzte Flammenzungen nach vorn (-Z). */
function baueMuendungsGeometrie(THREE, farbe) {
  const pos = [], index = [];
  // Eckfarben: heller Kern, Spitzen in der kraeftigen Farbe der Palette. Gemalt wird deckend (nicht additiv):
  // ueber einem hellen Boden wuerde additives Orange zu Weiss ausbrennen.
  const kern = [farbe[0] + (1 - farbe[0]) * 0.7, farbe[1] + (1 - farbe[1]) * 0.7, farbe[2] + (1 - farbe[2]) * 0.55];
  const spitze = [farbe[0], farbe[1] * 0.62, farbe[2] * 0.4];
  const col = [];
  const spitzen = 6;
  pos.push(0, 0, 0); col.push(...kern);
  for (let i = 0; i < spitzen * 2; i++) {
    const w = (i / (spitzen * 2)) * Math.PI * 2;
    const r = i % 2 === 0 ? 0.1 : 0.036;
    pos.push(Math.cos(w) * r, Math.sin(w) * r, 0);
    if (i % 2 === 0) col.push(...spitze); else col.push(farbe[0], farbe[1], farbe[2]);
  }
  for (let i = 0; i < spitzen * 2; i++) index.push(0, 1 + i, 1 + ((i + 1) % (spitzen * 2)));
  const zunge = (ax, ay) => {
    const b = pos.length / 3, br = 0.036, lang = 0.27;
    pos.push(0, 0, 0.02, ax * br, ay * br, -lang * 0.35, 0, 0, -lang, -ax * br, -ay * br, -lang * 0.35);
    col.push(...kern, farbe[0], farbe[1], farbe[2], ...spitze, farbe[0], farbe[1], farbe[2]);
    index.push(b, b + 1, b + 2, b, b + 2, b + 3);
  };
  zunge(1, 0); zunge(0, 1);
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  geo.setIndex(index);
  return geo;
}

/** Wuerfel mit festen Helligkeiten je Seite: wirkt flaechig gemalt, ganz ohne Licht. */
function baueTeilchenGeometrie(THREE) {
  const geo = new THREE.BoxGeometry(1, 1, 1);
  // Reihenfolge der Seiten bei three: +x, -x, +y, -y, +z, -z, je vier Ecken.
  const hell = [0.82, 0.62, 1.0, 0.5, 0.74, 0.68];
  const farben = new Float32Array(24 * 3);
  for (let seite = 0; seite < 6; seite++) {
    for (let e = 0; e < 4; e++) {
      const o = (seite * 4 + e) * 3;
      farben[o] = hell[seite]; farben[o + 1] = hell[seite]; farben[o + 2] = hell[seite];
    }
  }
  geo.setAttribute('color', new THREE.BufferAttribute(farben, 3));
  return geo;
}

/** Weicher runder Fleck als Zahlenfeld (kein Canvas noetig). */
function baueWeichTextur(THREE) {
  const n = 48, daten = new Uint8Array(n * n * 4);
  for (let y = 0; y < n; y++) {
    for (let x = 0; x < n; x++) {
      const dx = (x + 0.5) / n * 2 - 1, dy = (y + 0.5) / n * 2 - 1;
      const r = Math.sqrt(dx * dx + dy * dy);
      const a = r >= 1 ? 0 : Math.pow(1 - r, 1.6);
      const o = (y * n + x) * 4;
      daten[o] = 255; daten[o + 1] = 255; daten[o + 2] = 255; daten[o + 3] = Math.round(a * 255);
    }
  }
  const tex = new THREE.DataTexture(daten, n, n, THREE.RGBAFormat);
  tex.magFilter = THREE.LinearFilter; tex.minFilter = THREE.LinearFilter;
  tex.needsUpdate = true;
  return tex;
}

/**
 * @param {{ THREE: object, szene: object, kamera: object, konfig: object,
 *           becken: { hart: object, weich: object, spuren: object, leuchtspuren: object, ringe: object } }} teile
 */
export function erzeugeDarstellung({ THREE, szene, kamera, becken, konfig }) {
  const { hart, weich, spuren, leuchtspuren, ringe } = becken;
  const P = konfig.palette;
  const sichtEbene = konfig.render.sichtEbene;

  const gruppe = new THREE.Group();
  gruppe.name = 'effekte';
  szene.add(gruppe);

  function instanzNetz(geo, material, max, name) {
    const netz = new THREE.InstancedMesh(geo, material, max);
    netz.name = name;
    netz.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    netz.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(max * 3), 3);
    netz.instanceColor.setUsage(THREE.DynamicDrawUsage);
    netz.count = 0;
    netz.frustumCulled = false;
    netz.matrixAutoUpdate = false;
    gruppe.add(netz);
    return netz;
  }
  const leuchtend = (o) => new THREE.MeshBasicMaterial(Object.assign({
    color: 0xffffff, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false,
  }, o));

  const netzHart = instanzNetz(baueTeilchenGeometrie(THREE), new THREE.MeshBasicMaterial({ color: 0xffffff, vertexColors: true }), hart.max, 'effekte-teilchen');
  const weichTextur = baueWeichTextur(THREE);
  const netzWeich = instanzNetz(new THREE.PlaneGeometry(1, 1), leuchtend({ map: weichTextur }), weich.max, 'effekte-leuchten');
  const netzSpur = instanzNetz(new THREE.BoxGeometry(1, 1, 1), leuchtend({}), leuchtspuren.max, 'effekte-leuchtspuren');
  const klecksMaterial = new THREE.MeshBasicMaterial({
    color: 0xffffff, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3,
  });
  const netzKlecks = [
    instanzNetz(baueKlecksGeometrie(THREE, 11), klecksMaterial, spuren.max, 'effekte-kleckse-a'),
    instanzNetz(baueKlecksGeometrie(THREE, 77), klecksMaterial, spuren.max, 'effekte-kleckse-b'),
  ];
  const netzRing = instanzNetz(new THREE.RingGeometry(0.84, 1, 28), leuchtend({ side: THREE.DoubleSide }), ringe.max, 'effekte-ringe');

  // Gruppe, die der Kamera folgt: Muendungsfeuer auf der Ebene des Waffenmodells.
  const sichtGruppe = new THREE.Group();
  sichtGruppe.name = 'effekte-sicht';
  sichtGruppe.matrixAutoUpdate = false;
  gruppe.add(sichtGruppe);
  const muendungFarbe = hexZuLinear(P.muendung, [0, 0, 0]);
  const netzMuendung = new THREE.Mesh(baueMuendungsGeometrie(THREE, muendungFarbe),
    new THREE.MeshBasicMaterial({ color: 0xffffff, vertexColors: true, transparent: true, depthWrite: false, fog: false, side: THREE.DoubleSide }));
  netzMuendung.name = 'effekte-muendung';
  netzMuendung.layers.set(sichtEbene);
  netzMuendung.visible = false;
  netzMuendung.frustumCulled = false;
  sichtGruppe.add(netzMuendung);

  // Hakenseil: gestreckter Quader vom Handgelenk zum Hakenpunkt.
  const netzSeil = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshBasicMaterial({ color: P.neonCyan, fog: false }));
  netzSeil.name = 'effekte-seil';
  netzSeil.visible = false;
  netzSeil.frustumCulled = false;
  netzSeil.matrixAutoUpdate = false;
  gruppe.add(netzSeil);

  /**
   * Teilchen dicht vor dem Auge: Ein Funke von 4 cm, der 10 cm an der Kamera vorbeifliegt, fuellt sonst das halbe Bild
   * (helle Platten quer durch das Sichtfeld, wenn der Spieler an einer Wand entlang schiesst). Unter NAH_WEG werden
   * Teilchen nicht gezeichnet, bis NAH_VOLL wachsen sie auf ihre Groesse.
   */
  const NAH_WEG = 0.35, NAH_VOLL = 1.2;
  function nahFaktor(kam, x, y, z) {
    const dx = x - kam[12], dy = y - kam[13], dz = z - kam[14];
    const d2 = dx * dx + dy * dy + dz * dz;
    if (d2 >= NAH_VOLL * NAH_VOLL) return 1;
    const k = (Math.sqrt(d2) - NAH_WEG) / (NAH_VOLL - NAH_WEG);
    return k <= 0 ? 0 : k * k * (3 - 2 * k);
  }
  /** So nah am Auge endet keine Leuchtspur (m). */
  const AUGEN_ABSTAND = 2.2;
  let spurStand = -1;
  let ax = 0, ay = 0, az = 0, bx = 0, by = 0, bz = 0;   // Arbeitsbasis

  /** Zwei Achsen senkrecht zu n (normiert). Ergebnis in a und b. */
  function basisZu(nx, ny, nz) {
    if (Math.abs(ny) > 0.9) { ax = 1; ay = 0; az = 0; } else { ax = 0; ay = 1; az = 0; }
    // b = n x a, a = b x n
    bx = ny * az - nz * ay; by = nz * ax - nx * az; bz = nx * ay - ny * ax;
    const l = Math.sqrt(bx * bx + by * by + bz * bz) || 1;
    bx /= l; by /= l; bz /= l;
    ax = by * nz - bz * ny; ay = bz * nx - bx * nz; az = bx * ny - by * nx;
  }

  function schreibe(arr, o, x0, x1, x2, y0, y1, y2, z0, z1, z2, px, py, pz) {
    arr[o] = x0; arr[o + 1] = x1; arr[o + 2] = x2; arr[o + 3] = 0;
    arr[o + 4] = y0; arr[o + 5] = y1; arr[o + 6] = y2; arr[o + 7] = 0;
    arr[o + 8] = z0; arr[o + 9] = z1; arr[o + 10] = z2; arr[o + 11] = 0;
    arr[o + 12] = px; arr[o + 13] = py; arr[o + 14] = pz; arr[o + 15] = 1;
  }

  function fuelleHart() {
    const b = hart, arr = netzHart.instanceMatrix.array, col = netzHart.instanceColor.array;
    const kam = kamera.matrixWorld.elements;
    let n = 0;
    for (let i = 0; i < b.max; i++) {
      const leben = b.leben[i];
      if (leben <= 0) continue;
      const t = b.alter[i] / leben;
      const nah = nahFaktor(kam, b.px[i], b.py[i], b.pz[i]);
      if (nah <= 0) continue;
      const g = b.groesse[i] * (1 + (b.endGroesse[i] - 1) * t * t) * nah;
      const o = n * 16;
      if (b.flags[i] & T.STRECKEN) {
        const vx = b.vx[i], vy = b.vy[i], vz = b.vz[i];
        const tempo = Math.sqrt(vx * vx + vy * vy + vz * vz);
        if (tempo > 0.01) {
          const fx = vx / tempo, fy = vy / tempo, fz = vz / tempo;
          basisZu(fx, fy, fz);
          const lang = g * Math.min(9, 1.5 + tempo * 0.5);
          schreibe(arr, o, ax * g, ay * g, az * g, bx * g, by * g, bz * g, fx * lang, fy * lang, fz * lang, b.px[i], b.py[i], b.pz[i]);
        } else {
          schreibe(arr, o, g, 0, 0, 0, g, 0, 0, 0, g, b.px[i], b.py[i], b.pz[i]);
        }
      } else {
        // Drehung um eine feste schraege Achse (je Teilchen gespiegelt), Rodrigues von Hand.
        const w = b.dreh[i], c = Math.cos(w), sn = Math.sin(w), k = 1 - c;
        const x = (i & 1) ? 0.4558 : -0.4558, y = 0.7645, z = (i & 2) ? 0.4558 : -0.4558;
        schreibe(arr, o,
          (k * x * x + c) * g, (k * x * y + sn * z) * g, (k * x * z - sn * y) * g,
          (k * x * y - sn * z) * g, (k * y * y + c) * g, (k * y * z + sn * x) * g,
          (k * x * z + sn * y) * g, (k * y * z - sn * x) * g, (k * z * z + c) * g,
          b.px[i], Math.max(b.py[i], b.boden[i] + g * 0.4), b.pz[i]);   // liegt auf dem Boden, statt halb darin zu stecken
      }
      const co = n * 3;
      col[co] = b.r[i]; col[co + 1] = b.g[i]; col[co + 2] = b.b[i];
      n++;
    }
    setzeAnzahl(netzHart, n);
  }

  function fuelleWeich() {
    const b = weich, arr = netzWeich.instanceMatrix.array, col = netzWeich.instanceColor.array;
    const e = kamera.matrixWorld.elements;
    const r0 = e[0], r1 = e[1], r2 = e[2], u0 = e[4], u1 = e[5], u2 = e[6], f0 = e[8], f1 = e[9], f2 = e[10];
    let n = 0;
    for (let i = 0; i < b.max; i++) {
      const leben = b.leben[i];
      if (leben <= 0) continue;
      const alter = b.alter[i], t = alter / leben;
      const g = b.groesse[i] * (1 + (b.endGroesse[i] - 1) * t);
      let x = b.px[i];
      if (b.flags[i] & T.WABERN) x += Math.sin(alter * 9 + i) * 0.035;
      schreibe(arr, n * 16, r0 * g, r1 * g, r2 * g, u0 * g, u1 * g, u2 * g, f0 * g, f1 * g, f2 * g, x, b.py[i], b.pz[i]);
      // Weich einblenden, zum Ende hin verglimmen (bei additivem Mischen heisst dunkler: durchsichtiger).
      // Dicht vor dem Auge verglimmt der Schein, statt das Bild zu ueberstrahlen.
      const hell = Math.min(1, t * 10) * (1 - t) * (1 - t) * nahFaktor(e, x, b.py[i], b.pz[i]);
      const co = n * 3;
      col[co] = b.r[i] * hell; col[co + 1] = b.g[i] * hell; col[co + 2] = b.b[i] * hell;
      n++;
    }
    setzeAnzahl(netzWeich, n);
  }

  function fuelleLeuchtspuren() {
    const b = leuchtspuren, arr = netzSpur.instanceMatrix.array, col = netzSpur.instanceColor.array;
    const kam = kamera.matrixWorld.elements;
    let n = 0;
    for (let i = 0; i < b.max; i++) {
      const dauer = b.dauer[i];
      if (dauer <= 0) continue;
      const t = b.alter[i] / dauer;
      // Das Ende steht, der Anfang laeuft hinterher: So sieht die Spur aus, als fliege sie.
      const hinten = t * (0.35 + 0.5 * t);
      const sx = b.sx[i] + (b.ex[i] - b.sx[i]) * hinten, sy = b.sy[i] + (b.ey[i] - b.sy[i]) * hinten, sz = b.sz[i] + (b.ez[i] - b.sz[i]) * hinten;
      let dx = b.ex[i] - sx, dy = b.ey[i] - sy, dz = b.ez[i] - sz;
      let lang = Math.sqrt(dx * dx + dy * dy + dz * dz);
      if (lang < 0.01) continue;
      const fx = dx / lang, fy = dy / lang, fz = dz / lang;
      // Endet die Spur dicht vor dem Auge (Schuss eines Gegners auf den Spieler), wird sie davor gekappt:
      // sonst steht ein armdicker Balken quer im Bild.
      const kx = b.ex[i] - kam[12], ky = b.ey[i] - kam[13], kz = b.ez[i] - kam[14];
      const nah = Math.sqrt(kx * kx + ky * ky + kz * kz);
      if (nah < AUGEN_ABSTAND) {
        const kuerzer = Math.max(0, lang - (AUGEN_ABSTAND - nah));
        if (kuerzer < 0.05) continue;
        dx = fx * kuerzer; dy = fy * kuerzer; dz = fz * kuerzer; lang = kuerzer;
      }
      basisZu(fx, fy, fz);
      const br = b.breite[i] * (1 - 0.55 * t);
      schreibe(arr, n * 16, ax * br, ay * br, az * br, bx * br, by * br, bz * br, dx, dy, dz, sx + dx * 0.5, sy + dy * 0.5, sz + dz * 0.5);
      const hell = (1 - t) * (1 - t * 0.5);
      const co = n * 3;
      col[co] = b.r[i] * hell; col[co + 1] = b.g[i] * hell; col[co + 2] = b.b[i] * hell;
      n++;
    }
    setzeAnzahl(netzSpur, n);
  }

  function fuelleSpuren() {
    if (spuren.stand === spurStand) return;
    spurStand = spuren.stand;
    const b = spuren, ausblenden = konfig.effekte.spurAusblenden;
    let n0 = 0, n1 = 0;
    for (let i = 0; i < b.max; i++) {
      if (b.leben[i] <= 0) continue;
      const netz = b.form[i] ? netzKlecks[1] : netzKlecks[0];
      const n = b.form[i] ? n1++ : n0++;
      const g = b.sichtGroesse(i, ausblenden);
      const nx = b.nx[i], ny = b.ny[i], nz = b.nz[i];
      basisZu(nx, ny, nz);
      const c = Math.cos(b.dreh[i]) * g, sn = Math.sin(b.dreh[i]) * g;
      // Leicht abgehoben und je Platz etwas anders, damit uebereinanderliegende Kleckse nicht flimmern.
      const ab = 0.006 + (i % 16) * 0.0011;
      schreibe(netz.instanceMatrix.array, n * 16,
        ax * c + bx * sn, ay * c + by * sn, az * c + bz * sn,
        bx * c - ax * sn, by * c - ay * sn, bz * c - az * sn,
        nx, ny, nz,
        b.px[i] + nx * ab, b.py[i] + ny * ab, b.pz[i] + nz * ab);
      const col = netz.instanceColor.array, co = n * 3;
      col[co] = b.r[i]; col[co + 1] = b.g[i]; col[co + 2] = b.b[i];
    }
    setzeAnzahl(netzKlecks[0], n0);
    setzeAnzahl(netzKlecks[1], n1);
  }

  function fuelleRinge() {
    const b = ringe, arr = netzRing.instanceMatrix.array, col = netzRing.instanceColor.array;
    let n = 0;
    for (let i = 0; i < b.max; i++) {
      const dauer = b.dauer[i];
      if (dauer <= 0) continue;
      const t = b.alter[i] / dauer;
      const weit = 1 - (1 - t) * (1 - t);
      const r = b.radius0[i] + (b.radius1[i] - b.radius0[i]) * weit;
      let nx = b.nx[i], ny = b.ny[i], nz = b.nz[i];
      const l = Math.sqrt(nx * nx + ny * ny + nz * nz) || 1;
      nx /= l; ny /= l; nz /= l;
      basisZu(nx, ny, nz);
      schreibe(arr, n * 16, ax * r, ay * r, az * r, bx * r, by * r, bz * r, nx, ny, nz, b.px[i], b.py[i], b.pz[i]);
      const hell = (1 - t) * (1 - t);
      const co = n * 3;
      col[co] = b.r[i] * hell; col[co + 1] = b.g[i] * hell; col[co + 2] = b.b[i] * hell;
      n++;
    }
    setzeAnzahl(netzRing, n);
  }

  function setzeAnzahl(netz, n) {
    if (n === 0 && netz.count === 0) return;
    netz.count = n;
    netz.instanceMatrix.needsUpdate = true;
    netz.instanceColor.needsUpdate = true;
  }

  function zeichneSeil(lage) {
    const h = lage.haken;
    if (!h.aktiv) { netzSeil.visible = false; return; }
    // Anfang: linkes Handgelenk im Bild, umgerechnet auf das aktuelle Sichtfeld der Hauptkamera.
    const k = Math.tan(kamera.fov * Math.PI / 360) / Math.tan(konfig.render.sichtmodellSichtfeldGrad * Math.PI / 360);
    const lx = -0.26 * k, ly = -0.24 * k, lz = -0.55;
    const e = kamera.matrixWorld.elements;
    const sx = e[0] * lx + e[4] * ly + e[8] * lz + e[12];
    const sy = e[1] * lx + e[5] * ly + e[9] * lz + e[13];
    const sz = e[2] * lx + e[6] * ly + e[10] * lz + e[14];
    const dx = h.punkt.x - sx, dy = h.punkt.y - sy, dz = h.punkt.z - sz;
    const lang = Math.sqrt(dx * dx + dy * dy + dz * dz);
    if (lang < 0.3) { netzSeil.visible = false; return; }
    basisZu(dx / lang, dy / lang, dz / lang);
    const br = 0.022;
    schreibe(netzSeil.matrix.elements, 0, ax * br, ay * br, az * br, bx * br, by * br, bz * br, dx, dy, dz, sx + dx * 0.5, sy + dy * 0.5, sz + dz * 0.5);
    netzSeil.matrixWorldNeedsUpdate = true;
    netzSeil.visible = true;
  }

  function zeichneMuendung(lage) {
    const m = lage.muendung;
    if (!(m.rest > 0)) { netzMuendung.visible = false; return; }
    const t = 1 - m.rest / m.dauer;
    const g = m.groesse * (0.55 + 0.4 * t);
    netzMuendung.position.set(m.x, m.y, m.z);
    netzMuendung.rotation.set(0, 0, m.dreh);
    netzMuendung.scale.set(g, g, g * (1.2 - 0.5 * t));
    netzMuendung.material.opacity = Math.min(1, m.hell * (1 - t * t) * 1.15);    // Farbe steht in den Ecken, hier nur die Deckkraft
    netzMuendung.visible = true;
  }

  return {
    gruppe,
    netze: { hart: netzHart, weich: netzWeich, leuchtspuren: netzSpur, kleckse: netzKlecks, ringe: netzRing, muendung: netzMuendung, seil: netzSeil },

    /**
     * Fuellt alle Netze aus den Becken. Einmal je Bild, nach bewegung.bild (die Kamera steht dann schon).
     * @param {object} lage  Muendung und Haken aus effekte
     * @param {boolean} sichtbar  false im Menue: alles aus
     */
    zeichne(lage, sichtbar) {
      gruppe.visible = !!sichtbar;
      if (!sichtbar) { netzMuendung.visible = false; netzSeil.visible = false; return; }
      kamera.updateWorldMatrix(true, false);
      sichtGruppe.matrix.copy(kamera.matrixWorld);
      sichtGruppe.matrixWorldNeedsUpdate = true;
      fuelleHart();
      fuelleWeich();
      fuelleLeuchtspuren();
      fuelleSpuren();
      fuelleRinge();
      zeichneMuendung(lage);
      zeichneSeil(lage);
    },

    /** Gibt Geometrien, Materialien und die Textur frei (wird im Spiel nie gebraucht, nur in Tests). */
    entsorge() {
      szene.remove(gruppe);
      gruppe.traverse((o) => {
        if (o.geometry) o.geometry.dispose();
        if (o.material) o.material.dispose();
      });
      weichTextur.dispose();
    },
  };
}
