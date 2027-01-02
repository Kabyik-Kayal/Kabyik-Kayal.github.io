/* Copies a piece of the page onto a canvas: its words, pictures and lines exactly where the browser lays them out, and
   in a form also what is being typed. The valley shows the copy; the page's own element lies over it unseen and does the
   work of a link, a field or a button. (Some browsers draw the letters of an element standing in perspective only in
   part, so nothing that is to be read is left to them.) */
import * as THREE from 'three';
import { pen } from './shared.js';

const range = document.createRange(), pictures = new Map();
function picture(src, then) {
  let img = pictures.get(src);
  if (!img) { img = new Image(); pictures.set(src, img); img.src = src; }
  if (!img.complete) img.addEventListener('load', then, { once: true });
  return img.complete && img.naturalWidth ? img : null;
}

/* text being typed is set out again in a plain block of the same measure, where each letter's place can be asked */
const typed = document.createElement('div');
typed.setAttribute('aria-hidden', 'true');
typed.style.cssText = 'position:fixed;left:0;top:0;visibility:hidden;pointer-events:none;overflow-wrap:break-word;margin:0;padding:0;border:0;';

const fontOf = (cs) => `${cs.fontStyle} ${cs.fontWeight} ${cs.fontSize} ${cs.fontFamily}`;
const copies = new Map();   /* what makes each copy anew, and what it is a copy of */

export function copyOf(el, p) {
  const c = document.createElement('canvas'), g = pen(c), map = new THREE.CanvasTexture(c);
  c.width = 64; c.height = 32;
  map.anisotropy = 8;
  map.premultiplyAlpha = true;
  const own = { map, stale: true };
  const again = () => { own.stale = true; window.valley.poke?.(); };
  let dark = false, blinked = 0;

  /* ---- one run of text ---- */
  function write(node, cs, dx = 0, dy = 0) {
    g.font = fontOf(cs);
    g.textBaseline = 'alphabetic';
    const m = g.measureText('x'), up = m.fontBoundingBoxAscent, tall = up + m.fontBoundingBoxDescent;
    const put = (s, r) => r && r.width && g.fillText(s, r.left + dx, r.top + dy + up + (r.height - tall) / 2);
    for (const word of node.data.matchAll(/\S+/g)) {
      range.setStart(node, word.index);
      range.setEnd(node, word.index + word[0].length);
      const rects = range.getClientRects();
      if (rects.length === 1) put(word[0], rects[0]);
      else for (let i = 0; i < word[0].length; i++) {   /* broken over two lines */
        range.setStart(node, word.index + i);
        range.setEnd(node, word.index + i + 1);
        put(word[0][i], range.getClientRects()[0]);
      }
    }
  }
  const px = (s) => parseFloat(s) || 0;

  /* ---- a field: its rules, what has been typed or what it asks for, and the caret ---- */
  function field(node, cs) {
    const r = node.getBoundingClientRect(), fs = px(cs.fontSize), many = node.tagName === 'TEXTAREA', here = document.activeElement === node;
    const x = r.left + px(cs.borderLeftWidth) + px(cs.paddingLeft), y = r.top + px(cs.borderTopWidth) + px(cs.paddingTop);
    const w = node.clientWidth - px(cs.paddingLeft) - px(cs.paddingRight), hold = !node.value;
    g.save();
    g.beginPath(); g.rect(r.left, r.top, r.width, r.height); g.clip();
    if (many) {
      g.fillStyle = 'rgba(76,112,170,.42)';
      for (let n = 0, line = px(cs.lineHeight); n * line < r.height + node.scrollTop; n++) g.fillRect(r.left, r.top + (n + 0.95) * line - node.scrollTop, r.width, 0.1 * fs);
    }
    Object.assign(typed.style, { font: cs.font, lineHeight: cs.lineHeight, letterSpacing: cs.letterSpacing, whiteSpace: many ? 'pre-wrap' : 'pre', width: many ? `${w}px` : 'auto' });
    let from = node.value.length, to = from;
    try { if (node.selectionStart !== null) [from, to] = [node.selectionStart, node.selectionEnd]; } catch { /* some kinds of field keep it to themselves */ }
    const caret = document.createElement('span'), before = document.createTextNode(hold ? node.placeholder : node.value.slice(0, to)), after = document.createTextNode(hold ? '' : node.value.slice(to));
    caret.textContent = '\u200b';
    typed.replaceChildren(...(hold ? [caret, before] : [before, caret, after]));
    document.body.append(typed);
    const dx = x - node.scrollLeft, dy = many ? y - node.scrollTop : r.top + (r.height - px(cs.borderBottomWidth) - typed.offsetHeight) / 2;
    if (here && to > from) {
      g.fillStyle = 'rgba(92,142,214,.36)';
      range.setStart(before, from); range.setEnd(before, to);
      for (const b of range.getClientRects()) g.fillRect(b.left + dx, b.top + dy, b.width, b.height);
    }
    const asks = hold && getComputedStyle(node, '::placeholder');
    g.fillStyle = hold ? asks.color : cs.color;
    g.globalAlpha = hold ? px(asks.opacity) || 1 : 1;
    write(before, cs, dx, dy);
    write(after, cs, dx, dy);
    g.globalAlpha = 1;
    if (here && !dark && to === from) {
      const b = caret.getBoundingClientRect();
      g.fillStyle = cs.color;
      g.fillRect(b.left + dx, b.top + dy + b.height * 0.06, Math.max(1.4, fs * 0.09), b.height * 0.88);
    }
    typed.remove();
    g.restore();
  }

  const edge = (x, y, w, h, color, style) => {
    if (w <= 0 || h <= 0) return;
    g.fillStyle = color;
    if (style === 'dashed') for (let d = 0; d < Math.max(w, h); d += 7) g.fillRect(w > h ? x + d : x, w > h ? y : y + d, w > h ? Math.min(4, w - d) : w, w > h ? h : Math.min(4, h - d));
    else g.fillRect(x, y, w, h);
  };

  function visit(node, alpha) {
    const cs = getComputedStyle(node), r = node.getBoundingClientRect();
    if (cs.display === 'none' || (r.width < 1.5 && r.height < 1.5)) return;
    if (node !== el) alpha *= px(cs.opacity);
    if (alpha < 0.01) return;
    g.globalAlpha = alpha;
    const [t, e, b, l] = ['Top', 'Right', 'Bottom', 'Left'].map((s) => (cs[`border${s}Style`] === 'none' ? 0 : px(cs[`border${s}Width`])));
    if (node !== el) {
      edge(r.left, r.top, r.width, t, cs.borderTopColor, cs.borderTopStyle);
      edge(r.left, r.bottom - b, r.width, b, cs.borderBottomColor, cs.borderBottomStyle);
      edge(r.left, r.top, l, r.height, cs.borderLeftColor, cs.borderLeftStyle);
      edge(r.right - e, r.top, e, r.height, cs.borderRightColor, cs.borderRightStyle);
    }
    if (node.tagName === 'IMG') {
      const img = picture(node.currentSrc || node.src, again), w = r.width - l - e, h = r.height - t - b;
      if (img) {   /* covering its frame, held at the top */
        const k = Math.max(w / img.naturalWidth, h / img.naturalHeight);
        g.drawImage(img, (img.naturalWidth - w / k) / 2, 0, w / k, h / k, r.left + l, r.top + t, w, h);
      }
      if (cs.outlineStyle !== 'none') { g.strokeStyle = cs.outlineColor; g.lineWidth = px(cs.outlineWidth); g.strokeRect(r.left, r.top, r.width, r.height); }
      return;
    }
    if (node.tagName === 'svg') {
      const copy = node.cloneNode(true);
      copy.setAttribute('width', 192);
      copy.setAttribute('height', 192);
      const img = picture(`data:image/svg+xml,${encodeURIComponent(new XMLSerializer().serializeToString(copy))}`, again);
      if (img) { g.shadowColor = 'rgba(80,20,20,.4)'; g.shadowBlur = 5; g.shadowOffsetY = 3; g.drawImage(img, r.left, r.top, r.width, r.height); g.shadowColor = 'transparent'; g.shadowOffsetY = 0; }
      return;
    }
    if (node.tagName === 'TEXTAREA' || node.tagName === 'INPUT') return field(node, cs);
    if (node.classList.contains('away')) {   /* the page's folded corner */
      const fold = g.createLinearGradient(r.left, r.top, r.right, r.bottom);
      [[0, '#b98e5e'], [0.04, '#b98e5e'], [0.08, '#fff8e6'], [0.46, '#fff8e6'], [0.5, '#d9b98a'], [0.51, '#b9472f'], [1, '#b9472f']].forEach((s) => fold.addColorStop(...s));
      g.fillStyle = fold; g.fillRect(r.left, r.top, r.width, r.height);
    }
    if (node.tagName === 'STRONG') for (const q of node.getClientRects()) { g.fillStyle = 'rgba(236,168,78,.36)'; g.fillRect(q.left, q.top + q.height * 0.62, q.width, q.height * 0.38); }
    const lead = getComputedStyle(node, '::after');
    for (const child of node.childNodes) {
      g.globalAlpha = alpha;
      if (child.nodeType === 3) {
        if (!child.data.trim()) continue;
        g.fillStyle = cs.color;
        write(child, cs);
        const mark = lead.content.match(/^"(.+)"$/)?.[1];
        if (mark && child === node.lastChild) {
          range.selectNodeContents(child);
          const q = [...range.getClientRects()].pop(), m = g.measureText(mark);
          g.fillText(mark, q.right + px(lead.marginLeft), q.top + m.fontBoundingBoxAscent + (q.height - m.fontBoundingBoxAscent - m.fontBoundingBoxDescent) / 2);
        }
      } else if (child.nodeType === 1) visit(child, alpha);
    }
    g.globalAlpha = alpha;
    if (cs.textDecorationLine.includes('underline')) {
      g.font = fontOf(cs);
      const m = g.measureText('x'), thick = px(cs.textDecorationThickness) || 1.4;
      g.strokeStyle = cs.textDecorationColor; g.lineWidth = thick;
      if (cs.textDecorationStyle === 'dashed') g.setLineDash([thick * 2.6, thick * 1.7]);
      for (const q of node.getClientRects()) {
        const y = q.top + (q.height + m.fontBoundingBoxAscent - m.fontBoundingBoxDescent) / 2 + (px(cs.textUnderlineOffset) || thick * 1.6) + thick / 2;
        g.beginPath(); g.moveTo(q.left, y); g.lineTo(q.right, y); g.stroke();
      }
      g.setLineDash([]);
    }
    if (node !== el && node.matches('a:focus-visible, button:focus-visible')) { g.strokeStyle = '#2c4a86'; g.lineWidth = 2.5; g.setLineDash([7, 5]); g.strokeRect(r.left - 4, r.top - 4, r.width + 8, r.height + 8); g.setLineDash([]); }
  }

  own.draw = () => {
    own.stale = false;
    const was = el.style.transform;
    el.style.transform = 'none';
    const box = el.getBoundingClientRect(), k = c.width / box.width;
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.globalAlpha = 1;
    g.clearRect(0, 0, c.width, c.height);
    g.setTransform(k, 0, 0, k, -box.left * k, -box.top * k);
    visit(el, 1);
    el.style.transform = was;
    map.needsUpdate = true;
    window.valley.load?.(map);   /* handed over now, not when it is first seen */
    /* something on it is still fading or moving: copy it again */
    if (el.getAnimations?.({ subtree: true }).some((a) => a.playState === 'running')) own.stale = true;
  };
  own.size = (w) => {
    w = Math.max(64, Math.min(1500, Math.round(w)));
    own.stale = true;
    if (Math.abs(w - c.width) < 3) return;
    map.dispose();
    c.width = w; c.height = Math.round(w * p.h / p.w);
  };
  /* the caret's blinking */
  own.tick = (now) => {
    const at = document.activeElement;
    if (!/^(INPUT|TEXTAREA)$/.test(at?.tagName) || !el.contains(at)) return;
    if (now - blinked > 530) { blinked = now; dark = !dark; own.stale = true; }
  };
  const typing = () => { dark = false; blinked = performance.now(); again(); };
  const ears = new AbortController(), { signal } = ears;
  for (const name of ['input', 'focusin', 'focusout', 'keyup', 'pointerup']) el.addEventListener(name, typing, { signal });
  for (const name of ['pointerover', 'pointerout', 'transitionend', 'scroll', 'reset']) el.addEventListener(name, again, { capture: true, signal });
  const eyes = new MutationObserver((list) => list.some((m) => m.target !== el || m.type === 'childList') && again());
  eyes.observe(el, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ['class', 'disabled'] });
  copies.set(again, el);
  /* another copy takes its place */
  own.free = () => { ears.abort(); eyes.disconnect(); copies.delete(again); map.dispose(); };
  return own;
}
const all = () => copies.forEach((el, f) => f());
document.fonts?.addEventListener?.('loadingdone', all);
document.addEventListener('selectionchange', () => { const at = document.activeElement; if (/^(INPUT|TEXTAREA)$/.test(at?.tagName)) copies.forEach((el, f) => el.contains(at) && f()); });
