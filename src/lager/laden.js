// Ladewerk des Lagers. NUR IM BROWSER: Diese Datei bindet die Lader aus three/addons ein und wird von
// src/lager/index.js erst dann nachgeladen, wenn wirklich etwas geladen wird. In Node wird sie nie eingebunden.
// Hier steht, wie aus einem Verzeichniseintrag ein fertiges Stück wird (Lage, Größe, Material, Sparfassungen).

import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/addons/loaders/DRACOLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { MeshoptSimplifier } from 'three/addons/libs/meshopt_simplifier.module.js';
import { clone as kloneMitSkelett } from 'three/addons/utils/SkeletonUtils.js';
import { aufLambert, spareModell, setzeSparer, zaehleDreiecke, alsLagergut } from './hilfen.js';

/** Spielordner (zwei Ebenen über src/lager/), damit die Pfade des Verzeichnisses von jeder Seite aus stimmen. */
const BASIS = new URL('../../', import.meta.url);
const adresse = (pfad) => new URL(pfad, BASIS).href;

// Sonderfälle der Bausätze nach Materialname (aus der Grafikprobe übernommen). Die Dateien selbst geben das nicht
// her, weil die Bausätze dafür in den großen Engines eigene Shader mitbringen.
const SONDERFARBEN = { M_Decal_White: [0.9, 0.9, 0.92], MI_Decal_Red: [0.75, 0.06, 0.05], MI_Decal_Grey: [0.3, 0.31, 0.34], M_Decal_Screen: [0.35, 0.95, 1.0] };
const SONDERFALL = {
  M_Glass: { farbe: [0.35, 0.75, 0.9, 0.35], durchsicht: 'BLEND' },
  M_LightFade_Red: { farbe: [0.9, 0.08, 0.06, 1], leuchtfarbe: [0.9, 0.08, 0.06] },
  M_Decal_Screen: { leuchtfarbe: [0.25, 0.7, 0.75] },
};

export async function erzeugeLadewerk({ anisotropie = 4 } = {}) {
  const gltfLader = new GLTFLoader();
  const draco = new DRACOLoader();
  draco.setDecoderPath(adresse('node_modules/three/examples/jsm/libs/draco/gltf/'));
  gltfLader.setDRACOLoader(draco);
  gltfLader.setMeshoptDecoder(MeshoptDecoder);
  const bildLader = new THREE.TextureLoader();
  await MeshoptSimplifier.ready;
  setzeSparer(MeshoptSimplifier);

  const einstellung = { anisotropie };
  const bausatzTexturen = new Map();     // Adresse -> { textur, zusage } (geteilt über alle Teile)
  const bausatzMaterialien = new Map();  // Schlüssel -> THREE.Material (geteilt über alle Teile)

  // ---- Kleinkram ----
  async function holeJson(pfad) {
    const antwort = await fetch(adresse(pfad));
    if (!antwort.ok) throw new Error('nicht gefunden (' + antwort.status + ')');
    return antwort.json();
  }
  async function holePuffer(pfad) {
    const antwort = await fetch(adresse(pfad));
    if (!antwort.ok) throw new Error('nicht gefunden (' + antwort.status + ')');
    return antwort.arrayBuffer();
  }
  const ordnerVon = (pfad) => pfad.slice(0, pfad.lastIndexOf('/') + 1);
  function zeichneAus(wurzel, kennung) {
    let nr = 0;
    wurzel.traverse((o) => {
      if (!o.isMesh) return;
      o.userData.lagerVon = kennung; o.userData.lagerNetz = nr++;
      alsLagergut(o.geometry);
      for (const m of (Array.isArray(o.material) ? o.material : [o.material])) {
        alsLagergut(m);
        for (const karte of ['map', 'emissiveMap', 'normalMap', 'alphaMap']) if (m[karte]) alsLagergut(m[karte]);
      }
    });
    wurzel.userData.lager = kennung;
    return wurzel;
  }
  function baueFassungen(wurzel, plan) {
    const voll = [];
    wurzel.traverse((o) => { if (o.isMesh) voll.push(o.geometry); });
    const fassungen = { voll: { dreiecke: zaehleDreiecke(wurzel), geometrien: voll } };
    for (const [name, f] of Object.entries(plan || {})) {
      const geometrien = spareModell(wurzel, f.dreiecke, f.fehler === undefined ? 0.05 : f.fehler).map((x) => alsLagergut(x.geometrie));
      let dreiecke = 0;
      for (const g of geometrien) dreiecke += (g.index ? g.index.count : g.attributes.position.count) / 3;
      fassungen[name] = { dreiecke: Math.round(dreiecke), geometrien };
    }
    return fassungen;
  }
  const masseVon = (huelle, s = 1) => { const m = huelle.getSize(new THREE.Vector3()); return [m.x * s, m.y * s, m.z * s].map((v) => Number(v.toFixed(3))); };

  // ---- Texturen ----
  function richteTextur(t, e, karte) {
    t.colorSpace = karte === 'farbe' ? THREE.SRGBColorSpace : THREE.NoColorSpace;
    const kachelt = e.wiederholung === true;
    t.wrapS = t.wrapT = kachelt ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping;
    if (kachelt && e.kante) t.repeat.set(1 / e.kante[0], 1 / e.kante[1]);
    t.anisotropy = einstellung.anisotropie;
    t.name = e.kennung + (karte === 'farbe' ? '' : '.' + karte);
    return alsLagergut(t);
  }
  async function ladeKarten(e) {
    const karten = {};
    await Promise.all((e.lade || ['farbe']).map(async (karte) => {
      const pfad = e.karten[karte];
      if (!pfad) throw new Error('Karte "' + karte + '" steht nicht im Verzeichnis');
      let bild;
      try { bild = await bildLader.loadAsync(adresse(pfad)); } catch { throw new Error('Karte "' + karte + '" (' + pfad + ') fehlt oder ist kein lesbares Bild'); }
      karten[karte] = richteTextur(bild, e, karte);
    }));
    return { karten, textur: karten.farbe || null, kante: e.kante || null };
  }
  async function ladeHimmel(e) {
    let t;
    try { t = await bildLader.loadAsync(adresse(e.datei)); } catch { throw new Error('Datei fehlt oder ist kein lesbares Bild'); }
    t.colorSpace = THREE.SRGBColorSpace;
    t.wrapS = THREE.RepeatWrapping; t.wrapT = THREE.ClampToEdgeWrapping;
    t.name = e.kennung;
    return { textur: alsLagergut(t) };
  }
  async function ladeHdr(e) {
    const { HDRLoader } = await import('three/addons/loaders/HDRLoader.js');
    const t = await new HDRLoader().loadAsync(adresse(e.datei));
    t.mapping = THREE.EquirectangularReflectionMapping;
    t.name = e.kennung;
    return { textur: alsLagergut(t) };
  }

  // ---- glTF-Dateien ----
  /** Nimmt aus einer glTF-Beschreibung alle Texturen bis auf die Farbtextur heraus (Normale, Rauheit, Leuchten). */
  function nurFarbe(json) {
    for (const m of json.materials || []) {
      delete m.normalTexture; delete m.occlusionTexture; delete m.emissiveTexture; delete m.extensions;
      if (m.pbrMetallicRoughness) delete m.pbrMetallicRoughness.metallicRoughnessTexture;
    }
    return json;
  }
  const parse = (daten, pfad) => new Promise((ok, fehler) => gltfLader.parse(daten, adresse(pfad), ok, fehler));

  async function ladeRequisit(e) {
    const json = nurFarbe(await holeJson(e.datei));
    const gltf = await parse(JSON.stringify(json), ordnerVon(e.datei));
    const wurzel = gltf.scene;
    aufLambert(wurzel, 0, { wirft: true, empfaengt: true, anisotropie: einstellung.anisotropie });
    wurzel.updateMatrixWorld(true);
    return { objekt: wurzel, masse: masseVon(new THREE.Box3().setFromObject(wurzel)), fassungen: baueFassungen(wurzel, e.fassungen) };
  }

  // GLB in Beschreibung und Daten zerlegen und wieder zusammensetzen (für Dateien, aus denen nur die Bewegung gebraucht wird)
  function zerlegeGlb(puffer) {
    const dv = new DataView(puffer);
    if (dv.getUint32(0, true) !== 0x46546C67) throw new Error('keine GLB-Datei');
    let ort = 12, json = null, bin = null;
    while (ort + 8 <= dv.byteLength) {
      const laenge = dv.getUint32(ort, true), typ = dv.getUint32(ort + 4, true);
      const daten = new Uint8Array(puffer, ort + 8, laenge);
      if (typ === 0x4E4F534A) json = JSON.parse(new TextDecoder().decode(daten));
      else if (typ === 0x004E4942) bin = daten;
      ort += 8 + laenge;
    }
    if (!json) throw new Error('GLB ohne Beschreibung');
    return { json, bin };
  }
  function packeGlb(json, bin) {
    const text = new TextEncoder().encode(JSON.stringify(json));
    const jl = (text.length + 3) & ~3, bl = bin ? (bin.length + 3) & ~3 : 0;
    const gesamt = 12 + 8 + jl + (bin ? 8 + bl : 0);
    const aus = new Uint8Array(gesamt), dv = new DataView(aus.buffer);
    dv.setUint32(0, 0x46546C67, true); dv.setUint32(4, 2, true); dv.setUint32(8, gesamt, true);
    dv.setUint32(12, jl, true); dv.setUint32(16, 0x4E4F534A, true);
    aus.fill(0x20, 20, 20 + jl); aus.set(text, 20);
    if (bin) { dv.setUint32(20 + jl, bl, true); dv.setUint32(24 + jl, 0x004E4942, true); aus.set(bin, 28 + jl); }
    return aus.buffer;
  }
  /** Lädt aus einer GLB-Datei nur die Bewegungen: Netz, Skelettbindung und Texturen werden vorher herausgenommen. */
  async function ladeNurClips(pfad) {
    const { json, bin } = zerlegeGlb(await holePuffer(pfad));
    delete json.meshes; delete json.materials; delete json.textures; delete json.images; delete json.samplers; delete json.skins;
    for (const k of json.nodes || []) { delete k.mesh; delete k.skin; }
    const gltf = await parse(packeGlb(json, bin), ordnerVon(pfad));
    return gltf.animations || [];
  }
  /** Laufbewegungen am Ort halten: die Wurzel des Skeletts darf sich in der Ebene nicht fortbewegen. */
  function halteAmOrt(clip, wurzelName) {
    for (const spur of clip.tracks) {
      if (spur.name !== wurzelName + '.position') continue;
      const w = spur.values;
      for (let i = 3; i < w.length; i += 3) { w[i] = w[0]; w[i + 2] = w[2]; }
    }
  }

  async function ladeFigur(e) {
    const gltf = await gltfLader.loadAsync(adresse(e.datei));
    const szene = gltf.scene;
    let wurzelKnochen = null, knochen = 0, skelett = false;
    szene.traverse((o) => {
      if (o.isBone) { knochen++; if (!wurzelKnochen && !(o.parent && o.parent.isBone)) wurzelKnochen = o; }
      if (o.isSkinnedMesh) skelett = true;
    });
    aufLambert(szene, e.eigenlicht || 0, { anisotropie: einstellung.anisotropie });
    const dreher = new THREE.Group();
    dreher.name = 'dreher';
    dreher.add(szene);
    const d = e.drehung || [0, 0, 0];
    dreher.rotation.set(d[0], d[1], d[2]);
    dreher.updateMatrixWorld(true);
    // Figuren mit Skelett: Hülle aus der Ruhelage, Sichtprüfung aus (Bewegungen verlassen die Ruhehülle)
    szene.traverse((o) => { if (o.isSkinnedMesh) { o.computeBoundingBox(); o.frustumCulled = false; } });
    const huelle = new THREE.Box3().setFromObject(dreher), mass = huelle.getSize(new THREE.Vector3());
    const s = e.hoehe ? e.hoehe / mass.y : 1;
    dreher.scale.setScalar(s);
    dreher.position.set(skelett ? 0 : -(huelle.min.x + huelle.max.x) / 2 * s, -huelle.min.y * s, skelett ? 0 : -(huelle.min.z + huelle.max.z) / 2 * s);
    const halter = new THREE.Group();
    halter.name = e.kennung;
    halter.add(dreher);
    halter.updateMatrixWorld(true);

    // Bewegungen: aus der Hauptdatei oder je einer eigenen Datei, von dort nur der Clip
    const clips = {}, fehlend = [];
    await Promise.all((e.clips || []).map(async (c) => {
      try {
        const liste = c.datei ? await ladeNurClips(c.datei) : gltf.animations;
        const clip = liste.find((a) => a.name === c.quelle) || (c.datei ? liste[0] : null);
        if (!clip) throw new Error('Clip "' + c.quelle + '" steht nicht in der Datei');
        const eigen = c.datei ? clip : clip.clone();
        eigen.name = c.name;
        if (c.amOrt && wurzelKnochen) halteAmOrt(eigen, wurzelKnochen.name);
        clips[c.name] = eigen;
      } catch (f) {
        fehlend.push('Bewegung "' + c.name + '" (' + (c.datei || e.datei) + '): ' + ((f && f.message) || f));
      }
    }));
    return {
      objekt: halter, clips, skelett, knochen, wurzelKnochen: wurzelKnochen ? wurzelKnochen.name : null,
      masse: masseVon(huelle, s), massstab: s, fassungen: baueFassungen(halter, e.fassungen), hinweise: fehlend,
    };
  }

  /** Gewehr: Mündung nach -Z drehen, Mitte der Hülle in den Ursprung, längste Seite auf laenge skalieren. */
  async function ladeWaffe(e) {
    const gltf = await gltfLader.loadAsync(adresse(e.datei));
    const modell = gltf.scene;
    aufLambert(modell, e.eigenlicht || 0, { anisotropie: einstellung.anisotropie });
    const dreher = new THREE.Group();
    dreher.name = 'dreher';
    dreher.add(modell);
    const d = e.drehung || [0, 0, 0];
    dreher.rotation.set(d[0], d[1], d[2]);
    dreher.updateMatrixWorld(true);
    const huelle = new THREE.Box3().setFromObject(dreher), mass = huelle.getSize(new THREE.Vector3()), mitte = huelle.getCenter(new THREE.Vector3());
    const s = e.laenge ? e.laenge / Math.max(mass.x, mass.y, mass.z) : 1;
    dreher.scale.setScalar(s);
    dreher.position.set(-mitte.x * s, -mitte.y * s, -mitte.z * s);
    const halter = new THREE.Group();
    halter.name = e.kennung;
    halter.add(dreher);
    halter.updateMatrixWorld(true);
    return { objekt: halter, masse: masseVon(huelle, s), massstab: s, fassungen: baueFassungen(halter, e.fassungen) };
  }

  // ---- Bausatzteile (Quaternius): nur Geometrie laden, einfache geteilte Materialien mit geteilten Farbtexturen ----
  // Warum nicht einfach GLTFLoader.load? Jede Datei verweist auf Normal- und ORM-Texturen (je 2048 Pixel, bis 9 MB),
  // GLTFLoader legt je Datei eigene Texturen und Materialien an, und die Eckfarben der Teile sind eine Maske für
  // Abnutzung, die Asphalt und Mauern rot einfärben würde.
  // Jedes Teil wartet auf ALLE seine Farbtexturen, auch auf die, die ein anderes Teil gerade schon lädt. Sonst gälte
  // ein Teil als fertig, während sein Bild noch unterwegs ist. Eine fehlende Textur meldet nur das erste Teil.
  function bausatzTextur(url, alsMaske, warten) {
    const schluessel = url + (alsMaske ? '|maske' : '');
    let e = bausatzTexturen.get(schluessel);
    if (e) { warten.push(e.zusage.then(() => true)); return e.textur; }
    let melde;
    const zusage = new Promise((ok) => { melde = ok; });
    const t = bildLader.load(url, () => melde(true), undefined, () => melde(false));
    t.flipY = false;
    t.colorSpace = alsMaske ? THREE.NoColorSpace : THREE.SRGBColorSpace;
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.anisotropy = einstellung.anisotropie;
    t.name = url.slice(url.lastIndexOf('/') + 1) + (alsMaske ? '.maske' : '');
    e = { textur: alsLagergut(t), zusage };
    bausatzTexturen.set(schluessel, e);
    warten.push(zusage.then((gut) => gut || t.name));
    return t;
  }
  function bausatzMaterial(info, warten) {
    const schluessel = [info.name, info.farbtextur || '', info.farbe.join(','), info.durchsicht, info.schwelle, info.beidseitig ? 2 : 1, info.leuchtfarbe.join(',')].join('|');
    let m = bausatzMaterialien.get(schluessel);
    if (m) return m;
    m = new THREE.MeshLambertMaterial();
    m.name = info.name;
    m.color.setRGB(info.farbe[0], info.farbe[1], info.farbe[2], THREE.LinearSRGBColorSpace);
    if (info.maske) {
      // Abziehbild aus Helligkeit: Farbe vom Material, Form aus der Textur
      m.alphaMap = bausatzTextur(info.farbtextur, true, warten);
      m.alphaTest = info.schwelle;
      m.polygonOffset = true; m.polygonOffsetFactor = -2; m.polygonOffsetUnits = -2;
    } else if (info.farbtextur) {
      m.map = bausatzTextur(info.farbtextur, false, warten);
    }
    m.side = info.beidseitig ? THREE.DoubleSide : THREE.FrontSide;
    m.vertexColors = false;
    if (info.durchsicht === 'BLEND') {
      m.transparent = true; m.opacity = info.farbe[3]; m.depthWrite = false;
      if (/Decal/i.test(info.name)) { m.polygonOffset = true; m.polygonOffsetFactor = -2; m.polygonOffsetUnits = -2; }
    } else if (info.durchsicht === 'MASK' && !info.maske) {
      m.alphaTest = info.schwelle;
    }
    if (info.leuchtfarbe.some((x) => x > 0)) m.emissive.setRGB(info.leuchtfarbe[0], info.leuchtfarbe[1], info.leuchtfarbe[2], THREE.LinearSRGBColorSpace);
    m.userData.bausatz = info;
    bausatzMaterialien.set(schluessel, alsLagergut(m));
    return m;
  }
  async function ladeBausatzteil(e) {
    const json = await holeJson(e.datei);
    const ordner = adresse(ordnerVon(e.datei));
    const infos = (json.materials || []).map((m) => {
      const pbr = m.pbrMetallicRoughness || {};
      let farbtextur = null;
      if (pbr.baseColorTexture && json.textures && json.images) {
        const bild = json.images[json.textures[pbr.baseColorTexture.index].source];
        if (bild && bild.uri) farbtextur = ordner + bild.uri;
      }
      const name = m.name || 'ohne_namen';
      const info = {
        name, farbtextur,
        farbe: pbr.baseColorFactor ? pbr.baseColorFactor.slice() : [1, 1, 1, 1],
        durchsicht: m.alphaMode || 'OPAQUE',
        schwelle: m.alphaCutoff !== undefined ? m.alphaCutoff : 0.5,
        beidseitig: m.doubleSided === true,
        leuchtfarbe: m.emissiveFactor ? m.emissiveFactor.slice() : [0, 0, 0],
        maske: false,
      };
      if (farbtextur && /\/T_Decals\.png$/.test(farbtextur)) {
        info.maske = true;
        const f = SONDERFARBEN[name] || [0.9, 0.9, 0.9];
        info.farbe = [f[0], f[1], f[2], 1];
      }
      if (SONDERFALL[name]) Object.assign(info, SONDERFALL[name]);
      return info;
    });
    for (const m of json.materials || []) {
      delete m.normalTexture; delete m.occlusionTexture; delete m.emissiveTexture; delete m.extensions;
      if (m.pbrMetallicRoughness) { delete m.pbrMetallicRoughness.baseColorTexture; delete m.pbrMetallicRoughness.metallicRoughnessTexture; }
    }
    delete json.images; delete json.textures; delete json.samplers; delete json.extensionsUsed; delete json.extensionsRequired;
    const gltf = await parse(JSON.stringify(json), ordnerVon(e.datei));
    const wurzel = gltf.scene, warten = [];
    wurzel.name = e.titel;
    let skelett = false;
    wurzel.traverse((o) => {
      if (o.isSkinnedMesh) skelett = true;
      if (!o.isMesh) return;
      const tausche = (alt) => {
        const zuordnung = gltf.parser.associations.get(alt);
        let info = zuordnung && zuordnung.materials !== undefined ? infos[zuordnung.materials] : null;
        if (!info) info = infos.find((i) => i.name === alt.name) || { name: alt.name || 'ohne_namen', farbtextur: null, farbe: [0.8, 0.8, 0.8, 1], durchsicht: 'OPAQUE', schwelle: 0.5, beidseitig: true, leuchtfarbe: [0, 0, 0], maske: false };
        alt.dispose();
        return bausatzMaterial(info, warten);
      };
      o.material = Array.isArray(o.material) ? o.material.map(tausche) : tausche(o.material);
      o.castShadow = true; o.receiveShadow = true;
    });
    const ergebnisse = await Promise.all(warten);
    wurzel.updateMatrixWorld(true);
    return {
      objekt: wurzel, skelett, clips: Object.fromEntries((gltf.animations || []).map((a) => [a.name, a])),
      masse: masseVon(new THREE.Box3().setFromObject(wurzel)), fassungen: baueFassungen(wurzel, null),
      hinweise: ergebnisse.filter((x) => x !== true).map((name) => 'Farbtextur ' + name + ' des Bausatzes fehlt, ihre Flächen bleiben schwarz'),
    };
  }

  const WEGE = {
    textursatz: ladeKarten, abziehbild: ladeKarten, himmel: ladeHimmel, hdr: ladeHdr,
    requisit: ladeRequisit, figur: ladeFigur, modell: ladeFigur, waffe: ladeWaffe, bausatzteil: ladeBausatzteil,
  };

  return {
    einstellung,
    kloneMitSkelett,
    /** Baut aus einem Verzeichniseintrag das fertige Stück. Wirft, wenn die Datei fehlt oder nicht lesbar ist. */
    async ladeEintrag(e) {
      const weg = WEGE[e.art];
      if (!weg) throw new Error('unbekannte Art "' + e.art + '"');
      const teil = await weg(e);
      const stueck = Object.assign({
        kennung: e.kennung, art: e.art, eintrag: e, objekt: null, textur: null, karten: null, kante: null,
        clips: {}, fassungen: {}, skelett: false, knochen: 0, masse: null, dreiecke: 0, hinweise: [],
      }, teil);
      if (stueck.objekt) { zeichneAus(stueck.objekt, e.kennung); stueck.dreiecke = zaehleDreiecke(stueck.objekt); }
      return stueck;
    },
  };
}
