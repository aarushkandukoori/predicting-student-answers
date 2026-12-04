// Section 10, "Pushing further": filled from data/best_model.json. It only loads while
// section#further in index.html carries data-ready="true" (it does now). With "false" the page
// never asks for the file, so the console stays clean. The section also stays hidden if the
// file does not match the shape in data/README.md.
// A sample file with made-up numbers lives outside the site, in ../site_dev/, so it is never
// published. It only loads on a local server with ?sample in the address (serve the folder above
// site/), and a file marked "status": "sample" is never shown anywhere else.
import { fixed, hBarPath, htmlEl, loadJSON, noDash, onResize, scaleLinear, svgEl } from './lib.js';

const LOCAL_HOSTS = new Set(['localhost', '127.0.0.1', '[::1]', '::1']);

function isNumber(value) {
  return typeof value === 'number' && Number.isFinite(value);
}

function valid(data) {
  if (!data || typeof data !== 'object') return false;
  if (!['final', 'sample'].includes(data.status)) return false;
  if (!Array.isArray(data.datasets) || !data.datasets.length) return false;
  return data.datasets.every((set) => typeof set.name === 'string'
    && set.baseline && isNumber(set.baseline.brier) && set.baseline.brier > 0
    && Array.isArray(set.models) && set.models.length
    && set.models.every((model) => typeof model.name === 'string' && isNumber(model.brier)));
}

const lower = (brier, base) => 100 * (1 - brier / base);
// "% lower than always guessing the share right": the value from the results file when the JSON
// gives one (pct_lower, worked out there from unrounded scores), else from the Brier scores here.
const pctOf = (model, set) => (isNumber(model.pct_lower) ? model.pct_lower : lower(model.brier, set.baseline.brier));

export async function initFurther() {
  const section = document.getElementById('further');
  if (!section) return;
  const local = LOCAL_HOSTS.has(location.hostname);
  const sample = local && new URLSearchParams(location.search).has('sample');
  if (!sample && section.dataset.ready !== 'true') return;
  let data;
  try {
    data = await loadJSON(sample ? '../site_dev/best_model.sample.json' : 'data/best_model.json');
  } catch {
    return; // no results yet: the section stays hidden
  }
  if (!valid(data)) {
    console.warn('data/best_model.json does not match the shape in data/README.md, so section 10 stays hidden.');
    return;
  }
  if (data.status === 'sample' && !local) return;
  render(section, data);
  section.hidden = false;
  document.querySelectorAll('[data-further]').forEach((item) => { item.hidden = false; });
}

function render(section, data) {
  if (data.status === 'sample') {
    const banner = htmlEl('p', {
      class: 'sample-banner l-body', role: 'note',
      text: 'Sample data for checking the layout on a local preview. These are not real results.',
    });
    section.querySelector('h2').after(banner);
  }
  if (data.intro) document.getElementById('further-intro').textContent = noDash(data.intro);
  const headline = document.getElementById('further-headline');
  if (data.headline) headline.textContent = noDash(data.headline);
  else headline.remove();
  if (data.caption) document.getElementById('further-caption').textContent = noDash(data.caption);

  const list = (id, items) => {
    const ul = document.getElementById(id);
    ul.replaceChildren();
    (items || []).forEach((item) => {
      const li = htmlEl('li', {}, ul);
      if (item.label) {
        htmlEl('b', { text: noDash(item.label) }, li);
        li.append(` - ${noDash(item.text || '')}`);
      } else {
        li.textContent = noDash(item.text || '');
      }
    });
    const heading = ul.previousElementSibling;
    if (!ul.children.length) { ul.remove(); if (heading?.tagName === 'H3') heading.remove(); }
  };
  list('further-better', data.what_helped);
  list('further-protocol', data.protocol);
  list('further-limits', data.limits);

  // Head to head: the best model and the main study's best model (PFA + Question) on the same
  // rows, one row per test set. Left out if any test set lacks either one.
  const vsBox = document.getElementById('further-vs');
  const pairs = data.datasets.map((set) => ({
    set,
    best: set.models.find((model) => model.role === 'best'),
    poster: set.models.find((model) => model.role === 'poster'),
  }));
  if (vsBox && pairs.every(({ best, poster }) => best && poster)) {
    const vs = vsBox.querySelector('table');
    const headRow = htmlEl('tr', {}, vs.tHead);
    [['Test set', ''], ['Best model', 'col-ours'], ['PFA + Question', 'col-paper'], ['Always guess the share right', '']]
      .forEach(([text, cls]) => htmlEl('th', { scope: 'col', class: cls || undefined, text }, headRow));
    // Brier scores are stored with 5 decimals and shown with all 5, so they are never rounded
    // twice (0.20235 is 0.202349 rounded; rounding it again to 4 decimals would show 0.2024).
    const cell = (tr, brier, pctLower, cls) => {
      const td = htmlEl('td', { class: cls }, tr);
      htmlEl('span', { class: 'cell-main', text: fixed(brier, 5) }, td);
      if (pctLower !== undefined) htmlEl('span', { class: 'cell-sub', text: `${fixed(pctLower, 1)}% lower` }, td);
    };
    pairs.forEach(({ set, best, poster }) => {
      const tr = htmlEl('tr', {}, vs.tBodies[0]);
      const th = htmlEl('th', { scope: 'row' }, tr);
      htmlEl('span', { class: 'cell-main', text: noDash(set.name) }, th);
      const size = [
        isNumber(set.test_answers) ? `${set.test_answers.toLocaleString('en-US')} answers` : '',
        isNumber(set.test_students) ? `${set.test_students.toLocaleString('en-US')} students` : '',
      ].filter(Boolean).join(', ');
      if (size) htmlEl('span', { class: 'cell-sub', text: size }, th);
      cell(tr, best.brier, pctOf(best, set), 'col-ours');
      cell(tr, poster.brier, pctOf(poster, set), 'col-paper');
      cell(tr, set.baseline.brier);
    });
    const note = document.getElementById('further-vs-note');
    if (data.table_note) note.textContent = noDash(data.table_note);
    else note.remove();
  } else {
    vsBox?.remove();
    document.getElementById('further-vs-note')?.remove();
  }

  // Table twin
  const table = document.getElementById('further-table');
  const head = htmlEl('tr', {}, table.tHead);
  ['Test set', 'Model', 'Test answers', 'Brier', '% lower than guessing the share right'].forEach((t) => {
    htmlEl('th', { scope: 'col', text: t, style: t === 'Model' ? 'text-align:left' : undefined }, head);
  });
  data.datasets.forEach((set) => {
    const rows = [{ name: set.baseline.name || 'Always guess the share right', brier: set.baseline.brier, pct_lower: 0, role: 'baseline' }, ...set.models];
    rows.forEach((model) => {
      const tr = htmlEl('tr', {}, table.tBodies[0]);
      htmlEl('th', { scope: 'row', text: noDash(set.name) }, tr);
      htmlEl('td', { text: noDash(model.name), style: 'text-align:left;white-space:normal' }, tr);
      htmlEl('td', { text: isNumber(set.test_answers) ? set.test_answers.toLocaleString('en-US') : '' }, tr);
      htmlEl('td', { text: fixed(model.brier, 5) }, tr);
      htmlEl('td', { text: `${fixed(pctOf(model, set), 1)}%` }, tr);
    });
  });

  // One small bar chart per dataset
  const host = document.getElementById('chart-further');
  const legendEl = document.getElementById('legend-further');
  legendEl.replaceChildren();
  [['sw-dot sw-ours', 'best model from this search'], ['sw-dot sw-paper', 'the main study\'s best model (PFA + Question)'], ['sw-dot sw-base', 'other models tried']]
    .forEach(([swatch, label]) => {
      const item = htmlEl('span', { class: 'legend__item' }, legendEl);
      htmlEl('span', { class: `legend__swatch ${swatch}`, 'aria-hidden': 'true' }, item);
      htmlEl('span', { text: label }, item);
    });

  const blocks = data.datasets.map((set) => {
    const block = htmlEl('div', {}, host);
    // The name, then the kind of test set on its own line, so panels side by side line up.
    const title = htmlEl('h4', { text: noDash(set.name) }, block);
    if (set.split) htmlEl('span', { class: 'further-split', text: noDash(set.split) }, title);
    const chart = htmlEl('div', { class: 'chart' }, block);
    return { set, chart };
  });

  const maxPct = Math.max(5, ...data.datasets.flatMap((set) => set.models.map((m) => pctOf(m, set))));
  const minPct = Math.min(0, ...data.datasets.flatMap((set) => set.models.map((m) => pctOf(m, set))));
  blocks.forEach(({ set, chart }) => {
    onResize(chart, (width) => {
      const models = [...set.models].sort((a, b) => a.brier - b.brier);
      const narrow = width < 520;
      // Long model names go above their bars, so they never run off the left edge.
      const longest = Math.max(...models.map((model) => noDash(model.name).length));
      const stacked = narrow || longest * 6.8 > Math.min(260, Math.round(width * 0.38)) - 8;
      const labelW = stacked ? 0 : Math.min(260, Math.round(width * 0.38));
      const rowH = stacked ? 40 : 28;
      const m = { left: labelW + 12, right: 56, top: 8, bottom: 30 };
      const height = m.top + models.length * rowH + m.bottom;
      const x = scaleLinear([Math.floor(minPct / 5) * 5, Math.ceil(maxPct / 5) * 5], [m.left, width - m.right]);
      chart.replaceChildren();
      const svg = svgEl('svg', {
        width, height, viewBox: `0 0 ${width} ${height}`, role: 'img',
        'aria-label': `${noDash(set.name)}: percent lower Brier score than always guessing the share right, for each model. The table below has every number.`,
      }, chart);
      x.ticks(width < 300 ? 3 : 5).forEach((v) => {
        svgEl('line', { class: v === 0 ? 'refline' : 'gridline', x1: x(v), x2: x(v), y1: m.top, y2: height - m.bottom }, svg);
        svgEl('text', { class: 'tick', x: x(v), y: height - m.bottom + 16, 'text-anchor': 'middle', text: `${v}%` }, svg);
      });
      models.forEach((model, i) => {
        const top = m.top + i * rowH;
        const barY = stacked ? top + 18 : top + 6;
        const value = pctOf(model, set);
        const kind = model.role === 'best' ? 'ours' : model.role === 'poster' ? 'paper' : 'base';
        if (stacked) svgEl('text', { class: 'lbl halo', x: m.left + 4, y: top + 13, text: noDash(model.name) }, svg);
        else svgEl('text', { class: 'lbl', x: labelW, y: barY + 12, 'text-anchor': 'end', text: noDash(model.name) }, svg);
        svgEl('path', { class: `f-${kind}`, d: hBarPath(x(0), x(value), barY, 16, 4) }, svg);
        svgEl('text', { class: 'lbl', x: x(Math.max(0, value)) + 6, y: barY + 12, text: `${fixed(value, 1)}%` }, svg);
      });
    });
  });
}
