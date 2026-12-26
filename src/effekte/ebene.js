// Bildschirm-Ebene der Effekte (nur Browser): Tempo-Linien am Bildrand, Trefferrahmen, Kleckse auf dem Visier,
// Aufleuchten beim Fund und der Schleier der Zeitlupe. Alles liegt in ctx.dom.effektEbene und laesst Mausereignisse durch.
// Das DOM wird nur angefasst, wenn sich ein Wert sichtbar aendert.
//
// Leistung: Rahmen, Aufleuchten, Schleier und Kleckse aendern laufend nur ihre Deckkraft. Jedes dieser Elemente traegt
// deshalb "will-change: opacity" und bekommt damit eine eigene Ebene im Browser: Er malt es ein Mal und mischt es
// danach nur noch. Ohne das malte Chrome das bildfuellende Element bei jeder Stufe der Deckkraft neu (gemessen im
// Gefecht: 45 bis 70 statt 90 Bilder je Sekunde, obwohl Simulation und Grafikkarte zusammen unter 6 ms blieben).
// Aus demselben Grund besteht der Trefferrahmen aus Verlaeufen und nicht aus weichgezeichneten Innenschatten.

const SPRITZER_MAX = 6;
const EIGENE_EBENE = 'will-change:opacity;';

/**
 * @param {{ behaelter: HTMLElement, konfig: object }} teile
 */
export function erzeugeEbene({ behaelter, konfig }) {
  const dok = behaelter.ownerDocument;
  const fenster = dok.defaultView;
  const P = konfig.palette;

  const neu = (tag, stil) => {
    const el = dok.createElement(tag);
    el.style.cssText = 'position:absolute;inset:0;pointer-events:none;' + stil;
    behaelter.appendChild(el);
    return el;
  };

  // Schleier der Zeitlupe: kuehler Farbstich, zum Rand hin dichter.
  const schleier = neu('div', EIGENE_EBENE + 'opacity:0;display:none;background:radial-gradient(ellipse at center, rgba(40,30,120,0.10) 0%, rgba(25,227,255,0.16) 62%, rgba(122,77,255,0.42) 100%);');
  // Tempo-Linien: kleine Zeichenflaeche, vom Browser auf Bildgroesse gestreckt (weich und billig).
  const leinwand = neu('canvas', 'width:100%;height:100%;display:none;');
  const stift = leinwand.getContext ? leinwand.getContext('2d') : null;
  // Aufleuchten beim Fund.
  const blitz = neu('div', EIGENE_EBENE + 'opacity:0;display:none;');
  // Trefferrahmen.
  const rahmen = neu('div', EIGENE_EBENE + 'opacity:0;display:none;');
  // Kleckse auf dem Visier.
  const spritzer = [];
  for (let i = 0; i < SPRITZER_MAX; i++) {
    const el = neu('div', EIGENE_EBENE + 'inset:auto;opacity:0;display:none;width:10vmin;height:10vmin;');
    spritzer.push({ el, rest: 0, dauer: 1, sichtbar: false, letzte: -1 });
  }

  const anzahl = Math.max(4, Math.round(konfig.effekte.tempoLinien || 34));
  const linien = [];
  for (let i = 0; i < anzahl; i++) {
    linien.push({ winkel: Math.random() * Math.PI * 2, lauf: Math.random(), tempo: 1.6 + Math.random() * 1.8, innen: 0.6 + Math.random() * 0.28, lang: 0.12 + Math.random() * 0.2, breite: 0.6 + Math.random() * 1.2 });
  }

  let breite = 0, hoehe = 0;
  function passeAn() {
    const b = behaelter.clientWidth || 1280, h = behaelter.clientHeight || 720;
    // Halbe Aufloesung reicht fuer Linien am Rand.
    breite = Math.max(160, Math.round(b / 2)); hoehe = Math.max(90, Math.round(h / 2));
    leinwand.width = breite; leinwand.height = hoehe;
    linienSauber = true;
  }
  let linienSauber = true;
  if (fenster && fenster.addEventListener) fenster.addEventListener('resize', passeAn);
  passeAn();

  // Gemerkte Werte, damit das DOM nur bei Aenderungen angefasst wird.
  let uhr = 0;
  let zRahmen = -1, zRahmenArt = '', zBlitz = -1, zBlitzFarbe = '', zSchleier = -1, zLinienAn = false, zSpritzer = 0, spritzerPlatz = 0;

  function setzeDeckkraft(el, wert, alt) {
    const w = Math.round(wert * 50) / 50;
    if (w === alt) return alt;
    if (w <= 0) { el.style.display = 'none'; el.style.opacity = '0'; }
    else { if (!(alt > 0)) el.style.display = 'block'; el.style.opacity = String(w); }
    return w;
  }

  /**
   * Rand aus acht Verlaeufen (je Bildkante ein schmaler Saum und eine breite Flaeche). Sieht aus wie ein weicher
   * Innenschatten, laesst sich aber ohne Weichzeichner malen. Masse in vmin ab der Bildkante.
   */
  function randVerlauf(saum, saumWeit, flaeche, flaecheMitte, flaecheHalb, flaecheWeit) {
    const klar = (f) => f.replace(/,[^,]+\)$/, ',0)');
    const teile = [];
    for (const seite of ['bottom', 'top', 'right', 'left']) {
      teile.push('linear-gradient(to ' + seite + ', ' + saum + ' 0, ' + klar(saum) + ' ' + saumWeit + 'vmin)');
      teile.push('linear-gradient(to ' + seite + ', ' + flaeche + ' 0, ' + flaecheHalb + ' ' + flaecheMitte + 'vmin, ' + klar(flaeche) + ' ' + flaecheWeit + 'vmin)');
    }
    return EIGENE_EBENE + 'background:' + teile.join(', ') + ';';
  }
  function rahmenStil(alter) {
    // "Für alle": warmer Neonrand. "Ab 18": dunkelrote Raender.
    if (alter === 'ab18') return randVerlauf('rgba(60,0,6,0.8)', 4.5, 'rgba(150,8,20,0.7)', 8, 'rgba(150,8,20,0.3)', 18);
    return randVerlauf('rgba(255,138,31,0.6)', 4, 'rgba(255,47,208,0.46)', 6.5, 'rgba(255,47,208,0.18)', 15);
  }

  function zeichneLinien(dt, staerke) {
    if (!stift) return;
    if (staerke <= 0.01) {
      if (!linienSauber) { stift.clearRect(0, 0, breite, hoehe); linienSauber = true; }
      if (zLinienAn) { leinwand.style.display = 'none'; zLinienAn = false; }
      return;
    }
    if (!zLinienAn) { leinwand.style.display = 'block'; zLinienAn = true; }
    stift.clearRect(0, 0, breite, hoehe);
    linienSauber = false;
    const mx = breite / 2, my = hoehe / 2;
    stift.lineCap = 'round';
    for (let i = 0; i < linien.length; i++) {
      const l = linien[i];
      l.lauf += l.tempo * (0.6 + staerke) * dt;
      if (l.lauf >= 1) { l.lauf -= 1; l.winkel = Math.random() * Math.PI * 2; l.innen = 0.6 + Math.random() * 0.28; }
      const c = Math.cos(l.winkel), s = Math.sin(l.winkel);
      // Die Linie laeuft von innen nach aussen und wird dabei laenger.
      // Halbmesser in Anteilen der halben Bildbreite und Bildhoehe (1 = Bildrand).
      const r0 = l.innen + l.lauf * 0.45;
      const r1 = r0 + l.lang * (0.5 + staerke) + l.lauf * 0.1;
      const deck = staerke * Math.sin(Math.PI * l.lauf) * 0.6;
      if (deck <= 0.01) continue;
      stift.globalAlpha = deck;
      stift.strokeStyle = (i % 5 === 0) ? P.neonCyan : P.spielerWeiss;
      stift.lineWidth = l.breite * (0.7 + staerke);
      stift.beginPath();
      stift.moveTo(mx + c * r0 * mx, my + s * r0 * my);
      stift.lineTo(mx + c * r1 * mx, my + s * r1 * my);
      stift.stroke();
    }
    stift.globalAlpha = 1;
  }

  function neuerSpritzer(alter) {
    const sp = spritzer[spritzerPlatz];
    spritzerPlatz = (spritzerPlatz + 1) % SPRITZER_MAX;
    const farben = P.kleckse;
    const farbe = alter === 'ab18' ? (Math.random() < 0.5 ? P.blut : P.blutDunkel) : farben[Math.floor(Math.random() * farben.length)];
    // Am Rand, nie in der Bildmitte (dort muss man zielen koennen).
    const seite = Math.floor(Math.random() * 4), lauf = 5 + Math.random() * 80, rand = 1 + Math.random() * 9;
    const gr = 5.5 + Math.random() * 6.5;       // kleiner als frueher: ein Klecks, keine Scheibe
    const st = sp.el.style;
    st.width = gr + 'vmin'; st.height = (gr * (0.7 + Math.random() * 0.5)) + 'vmin';
    st.left = 'auto'; st.right = 'auto'; st.top = 'auto'; st.bottom = 'auto';
    if (seite === 0) { st.left = rand + '%'; st.top = lauf + '%'; }
    else if (seite === 1) { st.right = rand + '%'; st.top = lauf + '%'; }
    else if (seite === 2) { st.top = rand + '%'; st.left = lauf + '%'; }
    else { st.bottom = rand + '%'; st.left = lauf + '%'; }
    const a = 35 + Math.random() * 30, b = 35 + Math.random() * 30, c = 35 + Math.random() * 30, d = 35 + Math.random() * 30;
    st.borderRadius = a + '% ' + (100 - a) + '% ' + b + '% ' + (100 - b) + '% / ' + c + '% ' + d + '% ' + (100 - d) + '% ' + (100 - c) + '%';
    st.background = farbe;
    // Ein Klecks statt einer glatten Scheibe: Glanzpunkt und dunkler Rand im Fleck, dazu drei bis fuenf Tropfen
    // daneben (Schatten in derselben Farbe, kleiner als der Fleck). Kostet nichts je Bild, nur beim Entstehen.
    st.backgroundImage = 'radial-gradient(ellipse at 34% 30%, rgba(255,255,255,0.42) 0%, rgba(255,255,255,0.08) 26%, rgba(0,0,0,0) 46%, rgba(0,0,0,0.3) 100%)';
    let tropfen = 'inset 0 0 ' + (gr * 0.16).toFixed(2) + 'vmin rgba(0,0,0,0.35)';
    const zahl = 3 + Math.floor(Math.random() * 3);
    for (let i = 0; i < zahl; i++) {
      const w = Math.random() * Math.PI * 2, weit = gr * (0.5 + Math.random() * 0.55);
      const schrumpf = gr * (0.3 + Math.random() * 0.14);     // negativer Rand: der Tropfen ist viel kleiner als der Fleck
      tropfen += ', ' + (Math.cos(w) * weit).toFixed(2) + 'vmin ' + (Math.sin(w) * weit).toFixed(2) + 'vmin 0 -' + schrumpf.toFixed(2) + 'vmin ' + farbe;
    }
    st.boxShadow = tropfen;
    st.transform = 'rotate(' + Math.round(Math.random() * 360) + 'deg)';
    sp.dauer = alter === 'ab18' ? 2.2 : 1.6; sp.rest = sp.dauer; sp.letzte = -1;
  }

  return {
    /**
     * Einmal je Bild.
     * @param {number} dt Echtzeit in s
     * @param {object} lage Werte aus effekte (rahmen, blitz, zeitlupe, linienStaerke, spritzer, alter)
     * @param {string} phase
     */
    zeichne(dt, lage, phase) {
      const sichtbar = phase !== 'menue';
      // Trefferrahmen
      if (lage.alter !== zRahmenArt) {
        zRahmenArt = lage.alter;
        rahmen.style.cssText = 'position:absolute;inset:0;pointer-events:none;' + rahmenStil(zRahmenArt) + 'display:none;opacity:0;';
        zRahmen = -1;
      }
      uhr += dt;
      const puls = lage.rahmenSockel > 0.01 ? lage.rahmenSockel * (0.75 + 0.25 * Math.sin(uhr * 6)) : 0;
      zRahmen = setzeDeckkraft(rahmen, sichtbar ? Math.min(1, Math.max(lage.rahmen, puls)) : 0, zRahmen);

      // Aufleuchten
      if (lage.blitz > 0.01 && lage.blitzFarbe !== zBlitzFarbe) {
        zBlitzFarbe = lage.blitzFarbe;
        blitz.style.background = 'radial-gradient(ellipse at center, transparent 45%, ' + zBlitzFarbe + ' 135%)';
      }
      zBlitz = setzeDeckkraft(blitz, sichtbar ? lage.blitz * 0.8 : 0, zBlitz);

      // Zeitlupe
      zSchleier = setzeDeckkraft(schleier, sichtbar ? lage.zeitlupe : 0, zSchleier);

      // Tempo-Linien (stehen in der Pause still)
      zeichneLinien(phase === 'spiel' ? dt : 0, sichtbar && phase !== 'ende' ? lage.linienStaerke : 0);

      // Kleckse auf dem Visier: je Treffer auf den Spieler einer, hoechstens zwei je Bild.
      if (lage.spritzer < zSpritzer) zSpritzer = lage.spritzer;
      let neue = 0;
      while (zSpritzer < lage.spritzer && neue < 2) { zSpritzer++; neue++; neuerSpritzer(lage.alter); }
      if (zSpritzer < lage.spritzer) zSpritzer = lage.spritzer;
      for (let i = 0; i < SPRITZER_MAX; i++) {
        const sp = spritzer[i];
        if (sp.rest <= 0 && !sp.sichtbar) continue;
        if (phase !== 'pause') sp.rest -= dt;
        const t = Math.max(0, sp.rest / sp.dauer);
        const deck = sichtbar ? Math.round(Math.min(1, t * 1.6) * 0.72 * 25) / 25 : 0;
        if (deck !== sp.letzte) {
          sp.letzte = deck;
          if (deck <= 0) { sp.el.style.display = 'none'; sp.sichtbar = false; sp.rest = 0; }
          else { if (!sp.sichtbar) { sp.el.style.display = 'block'; sp.sichtbar = true; } sp.el.style.opacity = String(deck); }
        }
      }
    },

    /** Alles sofort unsichtbar (Rundenstart, Menue). */
    leere() {
      zRahmen = setzeDeckkraft(rahmen, 0, zRahmen);
      zBlitz = setzeDeckkraft(blitz, 0, zBlitz);
      zSchleier = setzeDeckkraft(schleier, 0, zSchleier);
      zeichneLinien(0, 0);
      for (const sp of spritzer) { sp.rest = 0; sp.sichtbar = false; sp.letzte = 0; sp.el.style.display = 'none'; }
      zSpritzer = 0;
    },

    elemente: { schleier, leinwand, blitz, rahmen, spritzer },
  };
}
