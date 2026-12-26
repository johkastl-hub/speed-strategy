// Stilblatt der Oberflaeche als Text. Farben kommen aus der Palette, alle Klassen tragen den Vorsatz "ob-".
// Stil der Vorlage: kantig, flaechig, Neon in Cyan, Magenta und Orange vor Nachtblau, gut lesbar.

function rgba(hex, alpha) {
  const n = parseInt(String(hex).slice(1), 16);
  return 'rgba(' + ((n >> 16) & 255) + ', ' + ((n >> 8) & 255) + ', ' + (n & 255) + ', ' + alpha + ')';
}

/** Kantige Stadtsilhouette als clip-path. Gleiche Saat ergibt dieselbe Stadt. */
function silhouette(saat, haeuser, minHoehe, maxHoehe) {
  let s = saat >>> 0;
  const zufall = () => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s / 4294967296; };
  const punkte = ['0% 100%'];
  let x = 0;
  for (let i = 0; i < haeuser; i++) {
    const breite = (100 / haeuser) * (0.7 + zufall() * 0.6);
    const oben = 100 - (minHoehe + zufall() * (maxHoehe - minHoehe));
    const rechts = i === haeuser - 1 ? 100 : Math.min(100, x + breite);
    punkte.push(x.toFixed(1) + '% ' + oben.toFixed(1) + '%', rechts.toFixed(1) + '% ' + oben.toFixed(1) + '%');
    x = rechts;
  }
  punkte.push('100% 100%');
  return 'polygon(' + punkte.join(', ') + ')';
}

/**
 * @param {object} P  KONFIG.palette
 * @returns {string} CSS
 */
export function stilText(P) {
  const flaeche = rgba(P.uiFlaeche, 0.93);
  const platte = rgba(P.himmelOben, 0.62);
  const schatten = '0 0 0.35em rgba(0, 0, 0, 0.95), 0 0.08em 0 rgba(0, 0, 0, 0.7)';
  return `
.ob-wurzel { pointer-events: none; color: ${P.uiText}; font-family: Bahnschrift, "Segoe UI", "Trebuchet MS", Arial, sans-serif;
  --ob-e: clamp(11px, 1.75vh, 22px); font-size: var(--ob-e); line-height: 1.25; user-select: none; -webkit-user-select: none; }
.ob-wurzel * { box-sizing: border-box; }
.ob-wurzel h1, .ob-wurzel h2, .ob-wurzel h3, .ob-wurzel p { margin: 0; }

/* ---------- Hintergrund des Hauptmenues: Neonstadt bei Nacht ---------- */
.ob-hintergrund { position: absolute; inset: 0; isolation: isolate; display: none; overflow: hidden; pointer-events: auto;
  background: linear-gradient(180deg, ${P.himmelOben} 0%, ${P.himmelMitte} 40%, ${P.himmelUnten} 66%, ${P.boden} 66%, ${P.himmelOben} 100%); }
.ob-glut { position: absolute; left: -10%; right: -10%; top: 30%; height: 44%;
  background: radial-gradient(ellipse at 62% 82%, ${rgba(P.neonMagenta, 0.55)} 0%, ${rgba(P.neonMagenta, 0.16)} 38%, transparent 68%); }
.ob-stadt { position: absolute; left: 0; right: 0; bottom: 34%; }
.ob-stadt-fern { height: 34%; background-color: ${P.stadtFern};
  background-image: repeating-linear-gradient(0deg, ${P.stadtFern} 0 0.8em, transparent 0.8em 1.05em),
    repeating-linear-gradient(90deg, transparent 0 1.1em, ${rgba(P.stadtFenster, 0.34)} 1.1em 1.3em);
  clip-path: ${silhouette(11, 19, 34, 100)}; }
.ob-stadt-nah { height: 21%; background-color: ${P.wandDunkel};
  background-image: repeating-linear-gradient(0deg, ${P.wandDunkel} 0 1.3em, transparent 1.3em 1.6em),
    repeating-linear-gradient(90deg, transparent 0 1.9em, ${rgba(P.neonCyan, 0.42)} 1.9em 2.15em);
  clip-path: ${silhouette(4711, 11, 30, 100)}; }
.ob-horizont { position: absolute; left: 0; right: 0; bottom: 34%; height: 0.22em; background: ${P.neonOrange};
  box-shadow: 0 0 1.4em 0.2em ${rgba(P.neonOrange, 0.75)}; }
/* translateZ(0): Der Boden wird als eigene, flache Ebene gemalt. Ohne das zeichnet Chrome das gekippte Gitter ueber die
   Felder des Menues, und dessen Linien laufen durch die Schrift. */
.ob-boden { position: absolute; left: 0; right: 0; bottom: 0; height: 34%; overflow: hidden; transform: translateZ(0); }
.ob-gitter { position: absolute; left: -60%; right: -60%; top: 0; height: 260%; transform-origin: 50% 0;
  transform: perspective(18em) rotateX(62deg);
  background-image: linear-gradient(${rgba(P.neonCyan, 0.55)} 0.1em, transparent 0.1em),
    linear-gradient(90deg, ${rgba(P.neonCyan, 0.55)} 0.1em, transparent 0.1em);
  background-size: 4em 4em; }
.ob-boden::after { content: ""; position: absolute; inset: 0;
  background: linear-gradient(180deg, ${rgba(P.himmelOben, 0.1)} 0%, ${rgba(P.himmelOben, 0.92)} 100%); }

.ob-schleier { position: absolute; inset: 0; display: none; pointer-events: auto;
  background: ${rgba(P.himmelOben, 0.78)}; backdrop-filter: blur(3px); }

/* ---------- Bildschirme ---------- */
.ob-schirm { position: absolute; inset: 0; display: none; pointer-events: auto; padding: 5vh 6vw; }
.ob-knopf { position: relative; display: block; font: inherit; font-weight: 700; font-size: 1.15em; letter-spacing: 0.06em;
  text-transform: uppercase; text-align: left; color: ${P.uiText}; cursor: pointer; min-width: 17em; margin: 0;
  background: linear-gradient(90deg, ${rgba(P.uiFlaeche, 0.95)}, ${rgba(P.himmelMitte, 0.85)});
  border: 0; border-left: 0.32em solid ${P.uiRand}; padding: 0.68em 2.4em 0.68em 1.1em;
  clip-path: polygon(0 0, 100% 0, calc(100% - 1.1em) 100%, 0 100%);
  transition: transform 0.08s ease-out, background 0.1s, color 0.1s; }
.ob-knopf:hover, .ob-knopf:focus-visible { background: ${P.uiRand}; color: ${P.uiFlaeche}; transform: translateX(0.45em); outline: none; }
.ob-knopf:active { transform: translateX(0.2em) scale(0.98); }
.ob-knopf.ob-stark { border-left-color: ${P.uiAkzent}; font-size: 1.5em; }
.ob-knopf.ob-stark:hover, .ob-knopf.ob-stark:focus-visible { background: ${P.uiAkzent}; }
.ob-knopf.ob-schmal { min-width: 0; font-size: 1em; padding: 0.55em 2em 0.55em 0.95em; }
.ob-knopf.ob-warn { border-left-color: ${P.uiWarnung}; }
.ob-knopf.ob-warn:hover, .ob-knopf.ob-warn:focus-visible { background: ${P.uiWarnung}; color: ${P.uiText}; }
.ob-reihe { display: flex; flex-wrap: wrap; gap: 0.7em; align-items: center; }
.ob-spalte { display: flex; flex-direction: column; gap: 0.7em; align-items: flex-start; }

.ob-titel { font-size: 5.6em; line-height: 0.92; font-weight: 800; font-style: italic; text-transform: uppercase;
  letter-spacing: 0.01em; color: ${P.uiText}; text-shadow: 0.055em 0.055em 0 ${P.neonMagenta}, -0.03em -0.03em 0 ${P.neonCyan}; }
.ob-untertitel { font-size: 1.35em; font-weight: 700; letter-spacing: 0.22em; text-transform: uppercase; color: ${P.uiAkzent};
  margin: 0.7em 0 1.6em 0.15em; }
.ob-ueberschrift { font-size: 3em; font-weight: 800; font-style: italic; text-transform: uppercase; letter-spacing: 0.03em;
  color: ${P.uiText}; text-shadow: 0.05em 0.05em 0 ${P.neonMagenta}; }
.ob-karte { background: ${flaeche}; border-top: 0.16em solid ${P.uiRand}; padding: 1em 1.2em;
  clip-path: polygon(0 0, 100% 0, 100% calc(100% - 1.1em), calc(100% - 1.1em) 100%, 0 100%); }
.ob-karte h3 { font-size: 0.9em; letter-spacing: 0.2em; text-transform: uppercase; color: ${P.uiRand}; margin-bottom: 0.6em; }
.ob-gedimmt { color: ${P.uiGedimmt}; }
.ob-liste { display: grid; grid-template-columns: 1fr auto; gap: 0.3em 1.6em; }
.ob-liste span:nth-child(odd) { color: ${P.uiGedimmt}; }
.ob-liste span:nth-child(even) { font-weight: 700; text-align: right; font-variant-numeric: tabular-nums; }
.ob-spur { position: relative; height: 0.55em; background: ${rgba(P.uiText, 0.16)}; overflow: hidden;
  clip-path: polygon(0.3em 0, 100% 0, calc(100% - 0.3em) 100%, 0 100%); }
.ob-spur > i { position: absolute; inset: 0; display: block; background: ${P.uiRand}; transform-origin: 0 50%; transform: scaleX(0); }

/* Hauptmenue */
.ob-haupt { align-items: center; justify-content: space-between; gap: 4vw; }
.ob-haupt-links { display: flex; flex-direction: column; align-items: flex-start; gap: 0.7em; max-width: 46em; }
.ob-haupt-rechts { display: flex; flex-direction: column; gap: 1em; width: 24em; max-width: 34vw; align-self: flex-end; }
.ob-profil-name { font-size: 1.7em; font-weight: 800; font-style: italic; }
.ob-profil-level { display: flex; align-items: baseline; justify-content: space-between; margin: 0.5em 0 0.3em; font-weight: 700; }
.ob-profil-level b { font-size: 1.25em; color: ${P.uiAkzent}; }
.ob-profil .ob-spur { margin-bottom: 0.9em; }
.ob-profil .ob-spur > i { background: ${P.uiAkzent}; }
.ob-tipp { font-size: 0.98em; line-height: 1.4; }

/* Pause und Rundenende */
.ob-mittig { flex-direction: column; align-items: center; justify-content: center; gap: 0.8em; text-align: center; }
.ob-mittig .ob-spalte { align-items: stretch; margin-top: 0.8em; }
.ob-mittig .ob-knopf { min-width: 19em; }
.ob-ende-modus { letter-spacing: 0.3em; text-transform: uppercase; color: ${P.uiRand}; font-weight: 700; }
.ob-ende-haupt { margin: 0.2em 0 0.3em; }
.ob-ende-haupt b { display: block; font-size: 5.2em; line-height: 1; font-weight: 800; font-style: italic; color: ${P.uiAkzent};
  text-shadow: 0.04em 0.04em 0 ${rgba(P.neonMagenta, 0.9)}; font-variant-numeric: tabular-nums; }
.ob-ende-haupt span { letter-spacing: 0.25em; text-transform: uppercase; color: ${P.uiGedimmt}; }
.ob-ende .ob-karte { min-width: 24em; text-align: left; }
.ob-marken { display: flex; gap: 0.6em; flex-wrap: wrap; justify-content: center; min-height: 0; }
.ob-marke-text { background: ${P.uiGut}; color: ${P.uiFlaeche}; font-weight: 800; text-transform: uppercase; letter-spacing: 0.08em;
  padding: 0.3em 1.2em; clip-path: polygon(0.6em 0, 100% 0, calc(100% - 0.6em) 100%, 0 100%); }

/* Felder: Charakter, Einstellungen, Tasten */
.ob-feld { flex-direction: column; gap: 1.2em; padding: 4vh 5vw; }
.ob-feld-kopf { display: flex; align-items: center; justify-content: space-between; gap: 2em; flex: 0 0 auto; }
.ob-feld-inhalt { flex: 1 1 auto; min-height: 0; overflow: auto; padding-right: 0.6em; }
.ob-feld-fuss { display: flex; gap: 0.8em; flex: 0 0 auto; flex-wrap: wrap; }
.ob-feld.ob-nur-lesen { pointer-events: none; background: ${rgba(P.himmelOben, 0.82)}; }
.ob-feld.ob-nur-lesen .ob-feld-fuss { display: none; }
.ob-abschnitt { margin-bottom: 1.2em; max-width: 56em; padding: 1em 1.2em 0.6em; background: ${flaeche}; border-top: 0.16em solid ${P.uiRand}; }
.ob-abschnitt h3 { font-size: 0.95em; letter-spacing: 0.2em; text-transform: uppercase; color: ${P.uiRand}; margin-bottom: 0.6em; }
.ob-wahl { font: inherit; color: ${P.uiText}; background: ${flaeche}; border: 0.14em solid ${rgba(P.uiText, 0.25)}; cursor: pointer;
  padding: 0.55em 1.1em; text-align: left; min-width: 8em;
  clip-path: polygon(0 0, calc(100% - 0.7em) 0, 100% 0.7em, 100% 100%, 0.7em 100%, 0 calc(100% - 0.7em)); }
.ob-wahl b { display: block; font-size: 1.05em; text-transform: uppercase; letter-spacing: 0.05em; }
.ob-wahl small { display: block; color: ${P.uiGedimmt}; font-size: 0.85em; margin-top: 0.15em; }
.ob-wahl:hover, .ob-wahl:focus-visible { border-color: ${P.uiRand}; outline: none; }
.ob-wahl.ob-gewaehlt { background: ${P.uiRand}; border-color: ${P.uiRand}; color: ${P.uiFlaeche}; }
.ob-wahl.ob-gewaehlt small { color: ${P.uiFlaeche}; }
.ob-frage { display: none; margin-top: 0.8em; padding: 0.9em 1.1em; background: ${rgba(P.uiWarnung, 0.18)};
  border-left: 0.3em solid ${P.uiWarnung}; max-width: 44em; }
.ob-frage p { margin-bottom: 0.7em; }
.ob-regler { display: grid; grid-template-columns: 13em minmax(10em, 26em) 6em; align-items: center; gap: 1em; margin-bottom: 0.9em; }
.ob-regler label { font-weight: 700; }
.ob-regler output { font-weight: 700; font-variant-numeric: tabular-nums; color: ${P.uiAkzent}; }
.ob-regler input[type=range] { -webkit-appearance: none; appearance: none; width: 100%; height: 0.5em; background: ${rgba(P.uiText, 0.2)};
  outline: none; cursor: pointer; margin: 0; }
.ob-regler input[type=range]::-webkit-slider-thumb { -webkit-appearance: none; appearance: none; width: 0.9em; height: 1.7em;
  background: ${P.uiRand}; border: 0; transform: skewX(-14deg); }
.ob-regler input[type=range]::-moz-range-thumb { width: 0.9em; height: 1.7em; background: ${P.uiRand}; border: 0; border-radius: 0; }
.ob-regler input[type=range]:focus-visible { background: ${rgba(P.uiRand, 0.45)}; }
.ob-tasten { display: grid; grid-template-columns: repeat(auto-fit, minmax(24em, 1fr)); gap: 1.2em 2em; align-items: start; }
.ob-tasten .ob-karte { padding: 0.8em 1em; }
.ob-tasten-zeile { display: grid; grid-template-columns: 1fr auto; gap: 1em; padding: 0.22em 0; border-bottom: 1px solid ${rgba(P.uiText, 0.08)};
  font-size: 0.92em; align-items: center; }
.ob-tasten-zeile b { color: ${P.uiFlaeche}; background: ${P.uiText}; padding: 0.05em 0.55em; font-size: 0.9em; white-space: nowrap;
  clip-path: polygon(0.3em 0, 100% 0, calc(100% - 0.3em) 100%, 0 100%); }

/* Charakter erstellen */
.ob-editor-teile { display: grid; grid-template-columns: minmax(16em, 30em) 1fr; gap: 2.5em; height: 100%; min-height: 0; }
.ob-vorschau { position: relative; min-height: 18em; height: 100%; background:
  radial-gradient(ellipse at 50% 86%, ${rgba(P.neonCyan, 0.32)} 0%, transparent 46%),
  linear-gradient(180deg, ${rgba(P.himmelMitte, 0.9)}, ${rgba(P.himmelOben, 0.95)});
  border-bottom: 0.2em solid ${P.uiRand};
  clip-path: polygon(0 0, calc(100% - 1.6em) 0, 100% 1.6em, 100% 100%, 0 100%); }
.ob-vorschau-leinwand { position: absolute; inset: 0; width: 100%; height: 100%; display: block; cursor: grab; touch-action: none; }
.ob-vorschau-text { position: absolute; right: 1.9em; top: 1.05em; text-align: right; color: ${P.uiGedimmt}; font-size: 0.85em; pointer-events: none; }
.ob-vorschau-knoepfe { position: absolute; left: 0.8em; top: 0.8em; display: flex; gap: 0.4em; }
.ob-vorschau-knoepfe .ob-wahl { min-width: 0; padding: 0.3em 0.8em; font-size: 0.85em; }
.ob-optionen { overflow: auto; min-height: 0; padding: 1em 1.2em; background: ${flaeche}; border-top: 0.16em solid ${P.uiRand}; }
.ob-zeile { display: grid; grid-template-columns: 9em 1fr; gap: 1em; align-items: center; margin-bottom: 0.7em; }
.ob-zeile > span { font-weight: 700; }
.ob-eingabe { font: inherit; font-weight: 700; color: ${P.uiText}; background: ${flaeche}; border: 0; border-bottom: 0.16em solid ${P.uiRand};
  padding: 0.45em 0.7em; width: 16em; max-width: 100%; outline: none; user-select: text; -webkit-user-select: text; }
.ob-eingabe:focus { background: ${rgba(P.himmelMitte, 0.95)}; }
.ob-farbe { width: 2.3em; height: 2.3em; border: 0.14em solid ${rgba(P.uiText, 0.3)}; cursor: pointer; padding: 0;
  clip-path: polygon(0 0, calc(100% - 0.55em) 0, 100% 0.55em, 100% 100%, 0.55em 100%, 0 calc(100% - 0.55em)); transition: transform 0.08s; }
.ob-farbe:hover, .ob-farbe:focus-visible { transform: scale(1.14); outline: none; }
.ob-farbe.ob-gewaehlt { border: 0.24em solid ${P.uiText}; transform: scale(1.18); }

/* ---------- HUD ---------- */
.ob-hud { position: absolute; inset: 0; display: none; pointer-events: none; text-shadow: ${schatten}; font-variant-numeric: tabular-nums; }
.ob-ecke { position: absolute; display: flex; flex-direction: column; gap: 0.5em; }
.ob-ul { left: 1.6em; bottom: 1.4em; width: 19em; }
.ob-ur { right: 1.6em; bottom: 1.4em; width: 19em; align-items: flex-end; text-align: right; }
.ob-um { left: 50%; bottom: 1.4em; width: 22em; margin-left: -11em; align-items: stretch; text-align: center; }
.ob-om { left: 50%; top: 1.1em; width: 30em; margin-left: -15em; align-items: center; text-align: center; gap: 0.2em; }
.ob-or { right: 1.6em; top: 1.1em; width: 17em; align-items: flex-end; text-align: right; gap: 0.3em; }
.ob-ol { left: 1.6em; top: 1.1em; gap: 0.1em; }
.ob-platte { background: ${platte}; padding: 0.5em 0.9em 0.6em; text-shadow: none;
  clip-path: polygon(0 0, calc(100% - 0.9em) 0, 100% 0.9em, 100% 100%, 0 100%); }
.ob-ur .ob-platte { clip-path: polygon(0.9em 0, 100% 0, 100% 100%, 0 100%, 0 0.9em); }
.ob-klein { font-size: 0.78em; letter-spacing: 0.18em; text-transform: uppercase; color: ${P.uiGedimmt}; font-weight: 700; }

.ob-leben { width: 100%; }
.ob-leben-kopf { display: flex; align-items: baseline; gap: 0.5em; }
.ob-leben-zahl { font-size: 2.6em; font-weight: 800; font-style: italic; line-height: 1; }
.ob-leben .ob-spur { height: 0.75em; margin-top: 0.3em; }
.ob-leben .ob-spur > i { background: ${P.uiGut}; transition: background 0.2s; }
.ob-leben.ob-niedrig .ob-spur > i { background: ${P.uiWarnung}; }
.ob-leben.ob-niedrig .ob-leben-zahl { color: ${P.uiWarnung}; animation: ob-blinken 0.7s steps(2, start) infinite; }
.ob-energie { width: 100%; }
.ob-energie-kopf { display: flex; justify-content: space-between; align-items: baseline; gap: 0.6em; }
.ob-energie-name { font-weight: 800; text-transform: uppercase; letter-spacing: 0.06em; color: ${P.neonCyan}; }
.ob-energie .ob-spur { margin-top: 0.3em; }
.ob-energie .ob-spur > i { background: ${P.neonCyan}; }
.ob-energie.ob-aktiv .ob-spur > i { background: ${P.neonOrange}; }
.ob-energie.ob-leer .ob-spur > i { background: ${P.uiWarnung}; }
.ob-vorrat { display: flex; gap: 1.3em; align-items: center; }
.ob-vorrat > div { display: flex; gap: 0.45em; align-items: center; white-space: nowrap; }
.ob-pip { width: 1.1em; height: 0.6em; background: ${rgba(P.uiText, 0.22)}; transform: skewX(-18deg); }
.ob-pip.ob-voll { background: ${P.uiAkzent}; box-shadow: 0 0 0.5em ${rgba(P.uiAkzent, 0.8)}; }
.ob-vorrat b { font-size: 1.15em; }

.ob-waffe-name { font-size: 1.05em; font-weight: 800; text-transform: uppercase; letter-spacing: 0.1em; color: ${P.uiAkzent}; }
.ob-muni { display: flex; align-items: baseline; justify-content: flex-end; gap: 0.4em; line-height: 1; }
.ob-mag { font-size: 3.2em; font-weight: 800; font-style: italic; }
.ob-res { font-size: 1.3em; font-weight: 700; color: ${P.uiGedimmt}; }
.ob-muni.ob-knapp .ob-mag { color: ${P.uiAkzent}; }
.ob-muni.ob-leer .ob-mag { color: ${P.uiWarnung}; }
.ob-nachlade { width: 12em; display: none; }
.ob-nachlade .ob-spur > i { background: ${P.uiAkzent}; }
.ob-muni-hinweis { font-weight: 700; color: ${P.uiWarnung}; min-height: 1.25em; }
.ob-aufsaetze { font-size: 0.82em; color: ${P.neonCyan}; min-height: 1.1em; }
.ob-plaetze { display: flex; gap: 0.3em; justify-content: flex-end; }
.ob-platz { width: 1.7em; height: 1.5em; line-height: 1.5em; text-align: center; font-weight: 800; font-size: 0.9em; text-shadow: none;
  background: ${platte}; color: ${P.uiGedimmt}; transform: skewX(-12deg); }
.ob-platz.ob-gewaehlt { background: ${P.uiAkzent}; color: ${P.uiFlaeche}; }
.ob-platz.ob-fehlt { opacity: 0.3; }

.ob-tempo-kopf { display: flex; align-items: baseline; justify-content: center; gap: 0.4em; }
.ob-tempo-zahl { font-size: 2.2em; font-weight: 800; font-style: italic; line-height: 1; min-width: 1.4em; text-align: right; }
.ob-bonus { margin-left: 0.9em; font-weight: 800; color: ${P.uiGedimmt}; }
.ob-um.ob-geladen .ob-bonus { color: ${P.uiAkzent}; }
.ob-um.ob-voll .ob-bonus { color: ${P.neonMagenta}; }
.ob-tempo-spur { height: 0.7em; overflow: visible; clip-path: none; }
.ob-tempo-spur > i { background: linear-gradient(90deg, ${P.neonCyan}, ${P.neonCyan} 40%, ${P.neonOrange} 75%, ${P.neonMagenta}); }
.ob-tempo-spur > u { position: absolute; top: -0.25em; bottom: -0.25em; width: 0.14em; background: ${P.uiText}; opacity: 0.75; }

.ob-kopf-titel { font-size: 1.7em; font-weight: 800; font-style: italic; text-transform: uppercase; letter-spacing: 0.06em; line-height: 1.05; }
.ob-kopf-unter { font-weight: 700; color: ${P.uiAkzent}; }
.ob-kopf-dritt { font-size: 0.85em; color: ${P.uiGedimmt}; font-weight: 700; }
.ob-boss { width: 100%; margin-top: 0.5em; display: none; }
.ob-boss-kopf { display: flex; justify-content: space-between; font-weight: 800; text-transform: uppercase; letter-spacing: 0.08em; }
.ob-boss-kopf span:last-child { color: ${P.uiGedimmt}; }
.ob-boss.ob-offen .ob-boss-kopf span:last-child { color: ${P.schwachstelle}; }
.ob-boss .ob-spur { height: 0.8em; margin-top: 0.2em; }
.ob-boss .ob-spur > i { background: ${P.gegnerRot}; }
.ob-boss.ob-offen .ob-spur > i { background: ${P.schwachstelle}; }

.ob-punkte { font-size: 2.3em; font-weight: 800; font-style: italic; line-height: 1; }
.ob-kombo { display: none; flex-direction: column; align-items: flex-end; gap: 0.15em; margin-top: 0.3em; }
.ob-kombo-kopf { display: flex; align-items: baseline; gap: 0.5em; }
.ob-kombo-zahl { font-size: 1.9em; font-weight: 800; font-style: italic; color: ${P.neonMagenta}; line-height: 1; }
.ob-kombo-faktor { font-size: 1.2em; font-weight: 800; color: ${P.uiAkzent}; }
.ob-kombo .ob-spur { width: 11em; height: 0.4em; }
.ob-kombo .ob-spur > i { background: ${P.neonMagenta}; transform-origin: 100% 50%; }
.ob-stil { display: flex; flex-direction: column; align-items: flex-end; gap: 0.1em; margin-top: 0.3em; min-height: 7em; }
.ob-stil > div { font-weight: 800; opacity: 0; transition: opacity 0.45s, transform 0.45s; transform: translateX(1.2em); white-space: nowrap; }
.ob-stil > div.ob-an { opacity: 1; transform: none; transition: none; }
.ob-stil > div.ob-rot { color: ${P.uiWarnung}; }
.ob-stil > div.ob-blau { color: ${P.neonCyan}; }
.ob-stil > div.ob-gruen { color: ${P.uiGut}; }
.ob-stil > div b { color: ${P.uiAkzent}; margin-right: 0.4em; }

/* Mitte: Fadenkreuz, Treffer, Schadensrichtung, Zielfernrohr */
.ob-kreuz { position: absolute; left: 50%; top: 50%; width: 0; height: 0; --ob-spalt: 6px; }
.ob-kreuz i { position: absolute; display: block; background: ${P.uiText}; box-shadow: 0 0 2px #000, 0 0 1px #000; }
.ob-kreuz .ob-o { width: 2px; height: 9px; left: -1px; bottom: var(--ob-spalt); }
.ob-kreuz .ob-u { width: 2px; height: 9px; left: -1px; top: var(--ob-spalt); }
.ob-kreuz .ob-l { width: 9px; height: 2px; top: -1px; right: var(--ob-spalt); }
.ob-kreuz .ob-r { width: 9px; height: 2px; top: -1px; left: var(--ob-spalt); }
.ob-kreuz .ob-p { width: 2px; height: 2px; left: -1px; top: -1px; }
.ob-kreuz.ob-geladen i { background: ${P.uiAkzent}; }
.ob-marke { position: absolute; left: 50%; top: 50%; width: 0; height: 0; transform: rotate(45deg); opacity: 0; --ob-farbe: ${P.uiText}; }
.ob-marke.ob-an { opacity: 1; }
.ob-marke i { position: absolute; display: block; background: var(--ob-farbe); box-shadow: 0 0 3px #000; }
.ob-marke i:nth-child(1) { width: 3px; height: 11px; left: -1.5px; bottom: 7px; }
.ob-marke i:nth-child(2) { width: 3px; height: 11px; left: -1.5px; top: 7px; }
.ob-marke i:nth-child(3) { width: 11px; height: 3px; top: -1.5px; right: 7px; }
.ob-marke i:nth-child(4) { width: 11px; height: 3px; top: -1.5px; left: 7px; }
.ob-marke.ob-m-kiste { --ob-farbe: ${P.uiGedimmt}; }
.ob-marke.ob-m-kopf { --ob-farbe: ${P.uiAkzent}; }
.ob-marke.ob-m-schwach { --ob-farbe: ${P.schwachstelle}; }
.ob-marke.ob-m-abschuss { --ob-farbe: ${P.uiWarnung}; }
.ob-marke.ob-m-kopf i, .ob-marke.ob-m-schwach i { transform: scale(1.25); }
.ob-marke.ob-m-abschuss i { transform: scale(1.6); }
.ob-marke.ob-puls-a { animation: ob-marke-a 0.16s ease-out; }
.ob-marke.ob-puls-b { animation: ob-marke-b 0.16s ease-out; }
.ob-schadzahl { position: absolute; left: 50%; top: 50%; margin: -2.6em 0 0 1.6em; font-size: 1.25em; font-weight: 800; font-style: italic;
  color: ${P.uiText}; opacity: 0; transition: opacity 0.3s; }
.ob-schadzahl.ob-an { opacity: 1; transition: none; }
.ob-richtung { position: absolute; left: 50%; top: 50%; width: 0; height: 0; opacity: 0; }
.ob-richtung i { position: absolute; display: block; left: -4em; top: -11.5em; width: 8em; height: 2em; background: ${P.uiWarnung};
  clip-path: polygon(0 100%, 14% 38%, 50% 0, 86% 38%, 100% 100%, 50% 52%); filter: drop-shadow(0 0 0.4em ${P.uiWarnung}); }
.ob-blende { position: absolute; inset: 0; display: none;
  background: radial-gradient(circle at 50% 50%, transparent 0, transparent 36vh, ${rgba(P.neonCyan, 0.5)} 36.2vh, #05030c 36.8vh, #05030c 100%); }
.ob-blende::before, .ob-blende::after { content: ""; position: absolute; background: rgba(5, 3, 12, 0.9); }
.ob-blende::before { left: 50%; top: 14vh; bottom: 14vh; width: 1px; }
.ob-blende::after { top: 50%; left: calc(50% - 36vh); right: calc(50% - 36vh); height: 1px; }

/* Mitte: Einblendungen */
.ob-banner { position: absolute; left: 0; right: 0; top: 19%; text-align: center; opacity: 0; transition: opacity 0.5s; }
.ob-banner.ob-an { opacity: 1; transition: none; }
.ob-banner-titel { font-size: 3.4em; font-weight: 800; font-style: italic; text-transform: uppercase; letter-spacing: 0.08em; line-height: 1;
  text-shadow: 0.05em 0.05em 0 ${P.neonMagenta}, 0 0 0.5em rgba(0, 0, 0, 0.9); }
.ob-banner-unter { font-size: 1.25em; font-weight: 700; color: ${P.uiAkzent}; margin-top: 0.3em; }
.ob-banner.ob-b-warn .ob-banner-titel { color: ${P.uiWarnung}; text-shadow: 0.05em 0.05em 0 #000; }
.ob-banner.ob-b-gut .ob-banner-titel { color: ${P.uiGut}; text-shadow: 0.05em 0.05em 0 #000; }
.ob-banner.ob-puls-a .ob-banner-titel { animation: ob-banner-a 0.3s ease-out; }
.ob-banner.ob-puls-b .ob-banner-titel { animation: ob-banner-b 0.3s ease-out; }
.ob-zeitlupe { position: absolute; left: 0; right: 0; top: 12.5%; text-align: center; font-weight: 800; letter-spacing: 0.5em;
  text-transform: uppercase; color: ${P.neonCyan}; display: none; }
.ob-warnung { position: absolute; left: 0; right: 0; top: 36%; text-align: center; font-weight: 800; font-size: 1.2em; letter-spacing: 0.08em;
  text-transform: uppercase; color: ${P.uiWarnung}; display: none; animation: ob-blinken 0.5s steps(2, start) infinite; }
.ob-mitte-unten { position: absolute; left: 0; right: 0; bottom: 23%; display: flex; flex-direction: column; align-items: center; gap: 0.35em; }
.ob-hinweis { font-size: 1.15em; font-weight: 700; padding: 0.25em 1.4em; background: ${platte}; text-shadow: none; opacity: 0;
  transition: opacity 0.4s; clip-path: polygon(0.7em 0, 100% 0, calc(100% - 0.7em) 100%, 0 100%); }
.ob-hinweis.ob-an { opacity: 1; transition: none; }
.ob-truhe { font-size: 1.15em; font-weight: 800; padding: 0.3em 1.6em; color: ${P.uiFlaeche}; background: ${P.neonGelb}; text-shadow: none;
  display: none; clip-path: polygon(0.7em 0, 100% 0, calc(100% - 0.7em) 100%, 0 100%); }
.ob-truhe.ob-oeffnen { background: ${P.uiGut}; }
.ob-maus { position: absolute; left: 0; right: 0; top: 58%; text-align: center; font-size: 1.3em; font-weight: 800; display: none; }
.ob-maus span { background: ${P.uiRand}; color: ${P.uiFlaeche}; padding: 0.35em 1.6em; text-shadow: none;
  clip-path: polygon(0.7em 0, 100% 0, calc(100% - 0.7em) 100%, 0 100%); }

.ob-auf.ob-puls-a { animation: ob-auf-a 0.22s ease-out; }
.ob-auf.ob-puls-b { animation: ob-auf-b 0.22s ease-out; }

@keyframes ob-blinken { 0% { opacity: 1; } 100% { opacity: 0.45; } }
@keyframes ob-marke-a { 0% { transform: rotate(45deg) scale(1.7); } 100% { transform: rotate(45deg) scale(1); } }
@keyframes ob-marke-b { 0% { transform: rotate(45deg) scale(1.7); } 100% { transform: rotate(45deg) scale(1); } }
@keyframes ob-banner-a { 0% { transform: scale(1.5); opacity: 0; } 100% { transform: none; opacity: 1; } }
@keyframes ob-banner-b { 0% { transform: scale(1.5); opacity: 0; } 100% { transform: none; opacity: 1; } }
@keyframes ob-auf-a { 0% { transform: scale(1.22); } 100% { transform: none; } }
@keyframes ob-auf-b { 0% { transform: scale(1.22); } 100% { transform: none; } }

/* Schmales oder hohes Fenster: die Tempoanzeige rueckt ueber die unteren Ecken, damit sich nichts ueberdeckt. */
@media (max-aspect-ratio: 5/4), (max-width: 1100px) {
  .ob-um { bottom: 9.5em; }
  .ob-om { width: 20em; margin-left: -10em; }
}

@media (max-width: 900px) {
  .ob-haupt-rechts { display: none; }
  .ob-editor-teile { grid-template-columns: 1fr; }
  .ob-vorschau { height: 16em; }
}
`;
}
