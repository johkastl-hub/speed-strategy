// Drehbare Vorschau der eigenen Figur im Editor: eigene kleine Leinwand, eigener Renderer, eigene Szene
// (nicht ctx.szene). Lebt nur, solange der Editor offen ist, und wird danach vollstaendig entsorgt.
// Nur Browser (hinter der Kopflos-Weiche in index.js).

import { TEXTE } from './texte.js';

/**
 * @param {object} ctx
 * @param {HTMLElement} halter  Kasten, in den die Leinwand kommt
 * @param {object} bau          Baukasten aus dom.js
 * @returns {{ bild(dtEcht: number): void, setzeCharakter(charakter: object): void, setzeLaufen(an: boolean): void,
 *             entsorge(): void, hatFigur: boolean, hatBild: boolean }}
 */
export function erzeugeVorschau(ctx, halter, bau) {
  const THREE = ctx.THREE;
  const P = ctx.konfig.palette;
  const O = ctx.konfig.oberflaeche;
  const dok = bau.dok;
  const fenster = dok.defaultView || null;
  const animation = { tempo: 0 };
  const entsorgbar = [];
  let figur = null, renderer = null, breite = 0, hoehe = 0;
  let drehung = 0.55, zieht = false, letztesX = 0, ruhe = 0, laufen = false, entsorgt = false;

  const leinwand = bau.el('canvas', 'ob-vorschau-leinwand', '', halter);
  const text = bau.el('div', 'ob-vorschau-text', TEXTE.drehen, halter);

  // ---- Szene ----
  const szene = new THREE.Scene();
  const teller = new THREE.Group();
  szene.add(teller);
  const kamera = new THREE.PerspectiveCamera(30, 1, 0.1, 40);
  szene.add(new THREE.HemisphereLight(0xffffff, 0x3a2a70, 1.5));
  const vorn = new THREE.DirectionalLight(0xffffff, 1.9);
  vorn.position.set(-2.2, 4, -3.5);     // die Figur blickt nach -Z, also zur Kamera
  szene.add(vorn);
  const kante = new THREE.DirectionalLight(new THREE.Color(P.neonCyan), 1.4);
  kante.position.set(2.6, 2.2, 3.2);
  szene.add(kante);
  const ringGeo = new THREE.RingGeometry(0.78, 0.86, 40);
  const ringMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(P.neonCyan), side: THREE.DoubleSide });
  const ring = new THREE.Mesh(ringGeo, ringMat);
  ring.rotation.x = -Math.PI / 2;
  ring.position.y = 0.005;
  const scheibeGeo = new THREE.CircleGeometry(0.78, 40);
  const scheibeMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(P.himmelOben), transparent: true, opacity: 0.55, side: THREE.DoubleSide });
  const scheibe = new THREE.Mesh(scheibeGeo, scheibeMat);
  scheibe.rotation.x = -Math.PI / 2;
  szene.add(ring, scheibe);
  entsorgbar.push(ringGeo, ringMat, scheibeGeo, scheibeMat);

  // ---- Figur aus der Bibliothek figuren ----
  try {
    figur = ctx.module.figuren.erzeugeFigur({ art: 'spieler', charakter: ctx.zustand.charakter });
    teller.add(figur.objekt);
    if (typeof figur.setzeAnimation === 'function') figur.setzeAnimation('stehen');
  } catch (fehler) {
    figur = null;
    ctx.melde(fehler, 'oberflaeche.vorschau');
  }
  const figurHoehe = figur && figur.hoehe > 0 ? figur.hoehe : ctx.konfig.figuren.grundHoehe;
  // Abstand so, dass die ganze Figur mit etwas Rand ins Bild passt (senkrechtes Sichtfeld 30 Grad).
  const abstand = (figurHoehe * 1.38) / (2 * Math.tan(15 * Math.PI / 180));
  kamera.position.set(0, figurHoehe * 0.56, -abstand);
  kamera.lookAt(0, figurHoehe * 0.5, 0);

  // ---- Renderer (fehlt WebGL, bleibt die Auswahl trotzdem benutzbar) ----
  if (figur) {
    let gl = null;
    try { gl = leinwand.getContext('webgl2', { antialias: true, alpha: true }); } catch { gl = null; }
    if (gl) {
      try {
        renderer = new THREE.WebGLRenderer({ canvas: leinwand, context: gl, antialias: true, alpha: true });
        renderer.setClearColor(0x000000, 0);
        renderer.toneMapping = THREE.NoToneMapping;
      } catch (fehler) {
        renderer = null;
      }
    }
  }
  if (!renderer) text.textContent = TEXTE.vorschauFehlt;

  // ---- Drehen mit der Maus ----
  const beiDruck = (e) => {
    zieht = true;
    letztesX = e.clientX;
    try { if (leinwand.setPointerCapture) leinwand.setPointerCapture(e.pointerId); } catch { /* egal */ }
    if (e.preventDefault) e.preventDefault();
  };
  const beiZug = (e) => {
    if (!zieht) return;
    drehung += (e.clientX - letztesX) * 0.012;
    letztesX = e.clientX;
  };
  const beiEnde = () => { if (zieht) { zieht = false; ruhe = 1.6; } };
  leinwand.addEventListener('pointerdown', beiDruck);
  leinwand.addEventListener('pointermove', beiZug);
  leinwand.addEventListener('pointerup', beiEnde);
  leinwand.addEventListener('pointercancel', beiEnde);

  function passeGroesseAn() {
    const b = halter.clientWidth | 0, h = halter.clientHeight | 0;
    if (b <= 0 || h <= 0 || (b === breite && h === hoehe)) return;
    breite = b; hoehe = h;
    if (renderer) {
      renderer.setPixelRatio(Math.min((fenster && fenster.devicePixelRatio) || 1, ctx.konfig.render.maxPixelVerhaeltnis));
      renderer.setSize(b, h, false);
    }
    kamera.aspect = b / h;
    kamera.updateProjectionMatrix();
  }

  /** Einmal je Bild, solange der Editor offen ist. */
  function bild(dtEcht) {
    if (entsorgt) return;
    const dt = dtEcht > 0 ? Math.min(dtEcht, 0.1) : 0;
    if (!zieht) {
      if (ruhe > 0) ruhe -= dt; else drehung += dt * O.vorschauDrehung;
    }
    teller.rotation.y = drehung;
    if (figur && typeof figur.aktualisiere === 'function') {
      animation.tempo = laufen ? 6 : 0;
      figur.aktualisiere(dt, animation);
    }
    passeGroesseAn();
    if (renderer && breite > 0) renderer.render(szene, kamera);
  }

  function setzeCharakter(charakter) {
    if (figur && typeof figur.setzeCharakter === 'function') figur.setzeCharakter(charakter);
  }

  function setzeLaufen(an) {
    laufen = !!an;
    if (figur && typeof figur.setzeAnimation === 'function') figur.setzeAnimation(laufen ? 'laufen' : 'stehen');
  }

  function entsorge() {
    if (entsorgt) return;
    entsorgt = true;
    leinwand.removeEventListener('pointerdown', beiDruck);
    leinwand.removeEventListener('pointermove', beiZug);
    leinwand.removeEventListener('pointerup', beiEnde);
    leinwand.removeEventListener('pointercancel', beiEnde);
    if (figur) {
      teller.remove(figur.objekt);
      try { figur.entsorge(); } catch (fehler) { ctx.melde(fehler, 'oberflaeche.vorschau'); }
      figur = null;
    }
    for (const teil of entsorgbar) teil.dispose();
    if (renderer) {
      try { renderer.dispose(); renderer.forceContextLoss(); } catch { /* egal */ }
      renderer = null;
    }
    if (leinwand.parentNode) leinwand.parentNode.removeChild(leinwand);
    if (text.parentNode) text.parentNode.removeChild(text);
  }

  return {
    bild, setzeCharakter, setzeLaufen, entsorge,
    get hatFigur() { return !!figur; },
    get hatBild() { return !!renderer; },
    get drehung() { return drehung; },
  };
}
