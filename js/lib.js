// Small helpers shared by every chart on the page.
// No third-party code: the charts are hand-written SVG.

export const SVGNS = 'http://www.w3.org/2000/svg';

// Create an SVG element. attrs.text sets textContent (never innerHTML).
export function svgEl(tag, attrs = {}, parent) {
  const node = document.createElementNS(SVGNS, tag);
  for (const [key, value] of Object.entries(attrs)) {
    if (value === undefined || value === null || value === false) continue;
    if (key === 'text') node.textContent = value;
    else node.setAttribute(key, value);
  }
  if (parent) parent.appendChild(node);
  return node;
}

// Create an HTML element. attrs.text sets textContent.
export function htmlEl(tag, attrs = {}, parent) {
  const node = document.createElement(tag);
  for (const [key, value] of Object.entries(attrs)) {
    if (value === undefined || value === null || value === false) continue;
    if (key === 'text') node.textContent = value;
    else if (key === 'class') node.className = value;
    else node.setAttribute(key, value);
  }
  if (parent) parent.appendChild(node);
  return node;
}

// Remove em and en dashes from any text that comes from a data file.
export function noDash(text) {
  return String(text ?? '').replace(/\s*\u2014\s*/g, ' - ').replace(/\u2013/g, '-');
}

// Numbers ------------------------------------------------------------------

export function fixed(value, digits = 4) {
  const out = Number(value).toFixed(digits);
  return /^-0\.?0*$/.test(out) ? out.slice(1) : out;
}

export function pct(value, digits = 0) {
  return `${fixed(value * 100, digits)}%`;
}

export function int(value) {
  return Math.round(value).toLocaleString('en-US');
}

export const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
export const lerp = (a, b, t) => a + (b - a) * t;
export const sigmoid = (s) => 1 / (1 + Math.exp(-s));

// Scales -------------------------------------------------------------------

export function niceTicks(a, b, count = 5) {
  const lo = Math.min(a, b);
  const hi = Math.max(a, b);
  const raw = (hi - lo) / Math.max(1, count);
  const power = 10 ** Math.floor(Math.log10(raw));
  let step = power * 10;
  for (const m of [1, 2, 2.5, 5, 10]) {
    if (raw <= m * power + 1e-12) { step = m * power; break; }
  }
  const out = [];
  for (let v = Math.ceil(lo / step - 1e-9) * step; v <= hi + step * 1e-9; v += step) {
    out.push(Number(v.toFixed(10)));
  }
  return out;
}

export function scaleLinear(domain, range) {
  const [d0, d1] = domain;
  const [r0, r1] = range;
  const k = (r1 - r0) / (d1 - d0 || 1);
  const scale = (v) => r0 + (v - d0) * k;
  scale.invert = (p) => d0 + (p - r0) / k;
  scale.ticks = (count = 5) => niceTicks(d0, d1, count);
  scale.domain = domain;
  scale.range = range;
  return scale;
}

// SVG paths ----------------------------------------------------------------

// Horizontal bar, square at the baseline x0 and rounded at the data end x1.
export function hBarPath(x0, x1, y, h, r = 4) {
  const len = Math.abs(x1 - x0);
  if (len < 0.5) return '';
  const rr = Math.min(r, len, h / 2);
  if (x1 >= x0) {
    return `M${x0},${y}H${x1 - rr}A${rr},${rr} 0 0 1 ${x1},${y + rr}V${y + h - rr}` +
      `A${rr},${rr} 0 0 1 ${x1 - rr},${y + h}H${x0}Z`;
  }
  return `M${x0},${y}H${x1 + rr}A${rr},${rr} 0 0 0 ${x1},${y + rr}V${y + h - rr}` +
    `A${rr},${rr} 0 0 0 ${x1 + rr},${y + h}H${x0}Z`;
}

// Vertical bar from the baseline y0 up to y1, rounded at the top.
export function vBarPath(x, w, y0, y1, r = 2) {
  const len = y0 - y1;
  if (len < 0.5) return '';
  const rr = Math.min(r, len, w / 2);
  return `M${x},${y0}V${y1 + rr}A${rr},${rr} 0 0 1 ${x + rr},${y1}H${x + w - rr}` +
    `A${rr},${rr} 0 0 1 ${x + w},${y1 + rr}V${y0}Z`;
}

export function linePath(points) {
  return points.map(([x, y], i) => `${i ? 'L' : 'M'}${x.toFixed(2)},${y.toFixed(2)}`).join('');
}

// Motion -------------------------------------------------------------------

const reduceQuery = matchMedia('(prefers-reduced-motion: reduce)');
export const reducedMotion = () => reduceQuery.matches;

export const easeInOut = (t) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2);
export const easeOut = (t) => 1 - (1 - t) ** 3;

// Runs onFrame(t) from 0 to 1. With reduced motion it jumps straight to the end.
export function tween(duration, onFrame, ease = easeInOut) {
  return new Promise((resolve) => {
    if (reducedMotion() || duration <= 0 || document.hidden) {
      onFrame(1);
      resolve();
      return;
    }
    const start = performance.now();
    const tick = (now) => {
      const t = Math.min(1, (now - start) / duration);
      onFrame(ease(t));
      if (t < 1) requestAnimationFrame(tick);
      else resolve();
    };
    requestAnimationFrame(tick);
  });
}

// One animator per chart: a new animation replaces the one still running.
export function animator() {
  let current = 0;
  return (duration, onFrame, ease) => {
    const id = ++current;
    return tween(duration, (t) => { if (id === current) onFrame(t); }, ease);
  };
}

// Draw a line in, using the dash trick. Needs a real path length. A dotted line already uses
// the dash pattern for its dots, so it just appears.
export function drawIn(path, duration = 900) {
  if (reducedMotion()) return;
  if (getComputedStyle(path).strokeDasharray !== 'none') return;
  const length = path.getTotalLength();
  if (!length) return;
  path.style.strokeDasharray = `${length} ${length}`;
  path.style.strokeDashoffset = length;
  tween(duration, (t) => { path.style.strokeDashoffset = length * (1 - t); }, easeOut)
    .then(() => { path.style.strokeDasharray = ''; path.style.strokeDashoffset = ''; });
}

// Observers ----------------------------------------------------------------

// Calls back once when the element comes into view.
export function onVisible(el, callback, rootMargin = '0px 0px -15% 0px') {
  if (!el) return;
  const observer = new IntersectionObserver((entries) => {
    if (entries.some((entry) => entry.isIntersecting)) {
      observer.disconnect();
      callback();
    }
  }, { rootMargin });
  observer.observe(el);
}

// Redraws when the element's width changes (and once at the start).
export function onResize(el, draw) {
  let width = 0;
  let frame = 0;
  const observer = new ResizeObserver((entries) => {
    const next = Math.round(entries[0].contentRect.width);
    if (!next || next === width) return;
    width = next;
    cancelAnimationFrame(frame);
    frame = requestAnimationFrame(() => draw(width));
  });
  observer.observe(el);
  return () => width;
}

// Scrollytelling: the active step is the last one whose top edge has passed a trigger line,
// halfway down the screen. On narrow screens the step cards float over the chart, so the line
// sits lower (72% down) and a new card starts below the chart. The positions are checked on
// every scroll (once per frame), so the chart is also right after a reload, a jump to a link,
// Tab focus, find-in-page or a fast fling, and after a resize across the breakpoint.
export function scrolly(container, onStep) {
  const steps = [...container.querySelectorAll('.step')];
  const narrow = matchMedia('(max-width: 859.98px)');
  let current = -1;
  let frame = 0;
  const activate = (index) => {
    if (index === current) return;
    current = index;
    steps.forEach((step, i) => step.classList.toggle('is-active', i === index));
    onStep(index);
  };
  const pick = () => {
    frame = 0;
    const line = innerHeight * (narrow.matches ? 0.72 : 0.5);
    let index = 0;
    steps.forEach((step, i) => {
      if (step.getBoundingClientRect().top < line) index = i;
    });
    activate(index);
  };
  const schedule = () => {
    if (!frame) frame = requestAnimationFrame(pick);
  };
  addEventListener('scroll', schedule, { passive: true });
  addEventListener('resize', schedule);
  pick();
  return { get current() { return current; } };
}

// Text measuring ------------------------------------------------------------

// One hidden SVG text, styled like the chart labels, measures label widths before drawing.
let ruler = null;

export function textWidth(text, cls = 'lbl') {
  if (!ruler) {
    const svg = svgEl('svg', { class: 'svg-ruler', width: 1, height: 1, 'aria-hidden': 'true' });
    document.body.append(svg);
    ruler = svgEl('text', { x: 0, y: 10 }, svg);
  }
  ruler.setAttribute('class', cls);
  ruler.textContent = text;
  return ruler.getComputedTextLength();
}

// Shortens a label with an ellipsis until it fits the room (in pixels).
export function fitLabel(text, room, cls = 'lbl') {
  if (room <= 0 || textWidth(text, cls) <= room) return text;
  let lo = 0;
  let hi = text.length;
  while (lo < hi) {
    const mid = Math.ceil((lo + hi) / 2);
    if (textWidth(`${text.slice(0, mid).trimEnd()}…`, cls) <= room) lo = mid;
    else hi = mid - 1;
  }
  return `${text.slice(0, lo).trimEnd()}…`;
}

// Splits a label into two lines of similar width, at a space.
export function twoLines(text, cls = 'lbl') {
  const words = text.split(' ');
  let best = [text, ''];
  let widest = Infinity;
  for (let i = 1; i < words.length; i += 1) {
    const a = words.slice(0, i).join(' ');
    const b = words.slice(i).join(' ');
    const w = Math.max(textWidth(a, cls), textWidth(b, cls));
    if (w < widest) {
      widest = w;
      best = [a, b];
    }
  }
  return best;
}

// A plain patch behind a text label, so a line that crosses the label passes behind the words.
export function textBg(text, pad = 3) {
  const box = text.getBBox();
  if (!box.width) return null;
  const rect = svgEl('rect', {
    x: fixed(box.x - pad, 1), y: fixed(box.y - 1, 1),
    width: fixed(box.width + 2 * pad, 1), height: fixed(box.height + 2, 1),
    rx: 2, class: 'note-bg',
  });
  text.parentNode.insertBefore(rect, text);
  return rect;
}

// Scroll regions ------------------------------------------------------------

// A table that is wider than its box gets a tab stop, so keyboard users can scroll it.
// One that fits gets none, since a tab stop that does nothing is just noise.
const scrollWatch = new ResizeObserver((entries) => {
  for (const { target } of entries) {
    const box = target.closest('.table-scroll');
    if (!box) continue;
    if (box.scrollWidth > box.clientWidth + 1) box.setAttribute('tabindex', '0');
    else box.removeAttribute('tabindex');
  }
});

export function watchScroll(box) {
  scrollWatch.observe(box);
  if (box.firstElementChild) scrollWatch.observe(box.firstElementChild);
}

// Tooltip ------------------------------------------------------------------

const tip = document.getElementById('tooltip');

export function showTip(lines, x, y) {
  if (!tip) return;
  tip.replaceChildren();
  lines.forEach((line, i) => {
    const row = document.createElement(i === 0 ? 'strong' : 'span');
    row.textContent = noDash(line);
    tip.appendChild(row);
  });
  tip.hidden = false;
  const box = tip.getBoundingClientRect();
  let left = x + 14;
  let top = y + 14;
  if (left + box.width > innerWidth - 8) left = x - box.width - 14;
  if (top + box.height > innerHeight - 8) top = y - box.height - 14;
  tip.style.left = `${Math.max(8, left)}px`;
  tip.style.top = `${Math.max(8, top)}px`;
}

export function hideTip() {
  if (tip) tip.hidden = true;
}

// Hover tooltips enhance a chart; the same numbers are always in a table too.
export function attachTip(node, getLines) {
  node.addEventListener('pointerenter', (e) => showTip(getLines(), e.clientX, e.clientY));
  node.addEventListener('pointermove', (e) => showTip(getLines(), e.clientX, e.clientY));
  node.addEventListener('pointerleave', hideTip);
}

addEventListener('scroll', hideTip, { passive: true });

// Data ---------------------------------------------------------------------

export async function loadJSON(url) {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`${url}: ${response.status}`);
  return response.json();
}

// Table twin for a chart: a closed <details> with one or more tables inside.
// Each table: { label, caption, head: [...], rows: [[rowHeader, ...cells]] }.
export function tableView(summary, tables, className = 'table-view') {
  const details = htmlEl('details', { class: className });
  htmlEl('summary', { text: summary }, details);
  tables.forEach(({ label, caption, head, rows }) => {
    const scroll = htmlEl('div', { class: 'table-scroll', tabindex: '0', role: 'region', 'aria-label': label }, details);
    const table = htmlEl('table', {}, scroll);
    watchScroll(scroll);
    if (caption) htmlEl('caption', { text: caption }, table);
    const headRow = htmlEl('tr', {}, htmlEl('thead', {}, table));
    head.forEach((text) => htmlEl('th', { scope: 'col', text }, headRow));
    const body = htmlEl('tbody', {}, table);
    rows.forEach((row) => {
      const tr = htmlEl('tr', {}, body);
      row.forEach((text, i) => htmlEl(i ? 'td' : 'th', i ? { text } : { scope: 'row', text }, tr));
    });
  });
  return details;
}

// Legend made of HTML (text stays in ink; only the swatch carries color).
export function legend(container, items) {
  if (!container) return;
  container.replaceChildren();
  for (const item of items) {
    const row = htmlEl('span', { class: 'legend__item' }, container);
    htmlEl('span', { class: `legend__swatch ${item.swatch}`, 'aria-hidden': 'true' }, row);
    htmlEl('span', { text: item.label }, row);
  }
}
