// Kleine Bauhelfer fuer das DOM der Oberflaeche. Wird nur im Browser benutzt (hinter der Kopflos-Weiche).

/**
 * @param {Document} dok
 * @param {(art: string) => void} beiKlick  wird vor jeder Knopfaktion gerufen (sendet E.MENUE_KLICK)
 */
export function erzeugeBaukasten(dok, beiKlick) {
  /** Legt ein Element an. text wird als reiner Text gesetzt (nie als HTML). */
  function el(marke, klasse, text, eltern) {
    const e = dok.createElement(marke);
    if (klasse) e.className = klasse;
    if (text !== undefined && text !== null && text !== '') e.textContent = text;
    if (eltern) eltern.appendChild(e);
    return e;
  }

  /**
   * Knopf mit Klickton. Nach dem Klick gibt er den Fokus ab, damit die Leertaste im Spiel ihn nicht erneut ausloest.
   * @param {'klick'|'wechsel'|'zurueck'|'start'} art
   */
  function knopf(eltern, text, art, aktion, klasse) {
    const k = el('button', 'ob-knopf' + (klasse ? ' ' + klasse : ''), text, eltern);
    k.type = 'button';
    k.addEventListener('click', () => {
      beiKlick(art);
      if (typeof k.blur === 'function') k.blur();
      aktion();
    });
    return k;
  }

  /** Entfernt alle Kinder. */
  function leere(e) { while (e.lastChild) e.removeChild(e.lastChild); }

  return { dok, el, knopf, leere };
}

// ---- Sparsame Schreiber fuer das HUD: das DOM wird nur bei geaenderten Werten angefasst ----

export function textFeld(e) { return { el: e, t: '', n: NaN, form: null }; }
export function setzeText(f, t) {
  if (f.t !== t || f.n === f.n) { f.t = t; f.n = NaN; f.form = null; f.el.textContent = t; }
}
/** Setzt eine Zahl. Der Text entsteht nur, wenn sich die Zahl geaendert hat. */
export function setzeZahl(f, n, form) {
  if (f.n !== n || f.form !== (form || null)) { f.n = n; f.form = form || null; f.t = form ? form(n) : String(n); f.el.textContent = f.t; }
}

export function schalter(e, klasse) { return { el: e, klasse, an: false }; }
export function schalte(s, an) {
  const w = !!an;
  if (s.an !== w) { s.an = w; if (w) s.el.classList.add(s.klasse); else s.el.classList.remove(s.klasse); }
}

export function sicht(e, art = '') { return { el: e, art, an: null }; }
export function zeige(s, an) {
  const w = !!an;
  if (s.an !== w) { s.an = w; s.el.style.display = w ? s.art : 'none'; }
}

export function balken(e) { return { el: e, q: -1 }; }
/** Fuellt einen Balken (Anteil 0 bis 1) ueber transform, in 200 Stufen. */
export function fuelle(b, anteil) {
  const a = anteil > 1 ? 1 : (anteil > 0 ? anteil : 0);
  const q = Math.round(a * 200);
  if (b.q !== q) { b.q = q; b.el.style.transform = 'scaleX(' + (q / 200) + ')'; }
}

export function pulser(e) { return { el: e, a: false }; }
/** Startet die Aufblitz-Animation neu (zwei gleiche Animationen im Wechsel, ohne Layout zu erzwingen). */
export function pulse(p) {
  p.a = !p.a;
  p.el.classList.remove(p.a ? 'ob-puls-b' : 'ob-puls-a');
  p.el.classList.add(p.a ? 'ob-puls-a' : 'ob-puls-b');
}
