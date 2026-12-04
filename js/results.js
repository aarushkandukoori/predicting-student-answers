// Figures 11 to 14 and A1: results, per-student differences, combined models,
// the Python course, and confidence ratings.
import {
  animator, attachTip, clamp, fixed, hBarPath, htmlEl, int, legend, lerp, linePath, onResize,
  onVisible, pct, reducedMotion, scaleLinear, scrolly, svgEl, textBg, textWidth, vBarPath,
} from './lib.js';

// The widest of some labels, in pixels, so a label column fits its longest name.
const widest = (labels, cls) => Math.ceil(Math.max(...labels.map((text) => textWidth(text, cls))));

const KIND = {
  'Always guess the share right': 'base',
  'Student average': 'ours',
  'LO model': 'ours',
  'Question model': 'ours',
  'Student + LO': 'ours',
  'Student + Question': 'ours',
  PFA: 'paper',
  BKT: 'paper',
  'PFA + Question': 'paper',
  'BKT + Question': 'paper',
};

/* ---------- Figure 11: every model, revealed step by step ---------- */

export function initResults(results) {
  const host = document.getElementById('chart-results');
  const container = document.getElementById('scrolly-results');
  if (!host || !container) return;
  const brier = results.eedi.brier;
  const rows = [
    { name: 'Always guess the share right', step: 0 },
    { name: 'Student average', step: 0 },
    { name: 'LO model', step: 1 },
    { name: 'Student + LO', step: 1 },
    { name: 'PFA', step: 2 },
    { name: 'BKT', step: 2 },
    { name: 'Question model', step: 3 },
    { name: 'Student + Question', step: 3 },
    { name: 'PFA + Question', step: 4 },
    { name: 'BKT + Question', step: 4 },
  ].map((row) => ({ ...row, value: brier[row.name], kind: KIND[row.name], shown: 0 }));
  const BASE = 0.25;
  const animate = animator();
  let step = 0;
  let parts = null;

  legend(document.getElementById('legend-results'), [
    { label: 'simple averages and blends', swatch: 'sw-dot sw-ours' },
    { label: 'PFA and BKT (our basic versions)', swatch: 'sw-dot sw-paper' },
    { label: 'baseline', swatch: 'sw-dot sw-base' },
  ]);

  function draw(width) {
    const narrow = width < 520;
    // Names sit left of the bars in a column as wide as the longest one (in bold, since the
    // newest rows are bold). Narrow screens put each name above its bar instead.
    const labelW = narrow ? 0 : widest(rows.map((row) => row.name), 'lbl-strong') + 4;
    const rowH = narrow ? 40 : 30;
    const barH = 16;
    // The right margin leaves room for the value at the end of the longest bar (0.2571).
    const m = { left: labelW + 12, right: 40, top: 38, bottom: 46 };
    const height = m.top + rows.length * rowH + m.bottom;
    const x = scaleLinear([0.195, 0.262], [m.left, width - m.right]);
    host.replaceChildren();
    const svg = svgEl('svg', {
      width, height, viewBox: `0 0 ${width} ${height}`, role: 'img',
      'aria-label': 'Brier score of every model on all Eedi answers, as bars measured from always guessing 50% (0.25). The table below the chart has every number.',
    }, host);
    [0.2, 0.21, 0.22, 0.23, 0.24, 0.25, 0.26].forEach((v) => {
      svgEl('line', { class: 'gridline', x1: x(v), x2: x(v), y1: m.top - 8, y2: height - m.bottom }, svg);
      svgEl('text', { class: 'tick', x: x(v), y: height - m.bottom + 16, 'text-anchor': 'middle', text: fixed(v, 2) }, svg);
    });
    svgEl('text', { class: 'axis-title', x: x(0.2) , y: height - 8, text: '← better (lower Brier)' }, svg);
    svgEl('text', { class: 'axis-title', x: x(0.262), y: height - 8, 'text-anchor': 'end', text: 'worse →' }, svg);
    svgEl('line', { class: 'refline', x1: x(BASE), x2: x(BASE), y1: m.top - 14, y2: height - m.bottom }, svg);
    svgEl('text', { class: 'lbl-small halo', x: x(BASE), y: m.top - 20, 'text-anchor': 'middle', text: 'always 50% = 0.250' }, svg);

    const layer = svgEl('g', {}, svg);
    rows.forEach((row, i) => {
      const top = m.top + i * rowH;
      const barY = narrow ? top + 18 : top + (rowH - barH) / 2;
      const g = svgEl('g', { class: 'fade' }, layer);
      const label = narrow
        ? svgEl('text', { class: 'lbl', x: m.left, y: top + 13, text: row.name }, g)
        : svgEl('text', { class: 'lbl', x: labelW, y: barY + barH / 2 + 4, 'text-anchor': 'end', text: row.name }, g);
      const bar = svgEl('path', { class: `f-${row.kind}` }, g);
      const value = svgEl('text', { class: 'lbl' }, g);
      attachTip(bar, () => [row.name, `Brier ${fixed(row.value)}`]);
      row.parts = { g, label, bar, value, barY, barH };
    });
    parts = { x, svg };
    render(step, false);
  }

  function place(row, t) {
    const { x } = parts;
    const { bar, value, barY, barH } = row.parts;
    const end = lerp(BASE, row.value, t);
    bar.setAttribute('d', hBarPath(x(BASE), x(end), barY, barH, 4));
    const left = row.value < BASE;
    value.setAttribute('x', x(end) + (left ? -6 : 6));
    value.setAttribute('y', barY + barH / 2 + 4);
    value.setAttribute('text-anchor', left ? 'end' : 'start');
    value.textContent = t > 0.02 ? fixed(row.value) : '';
  }

  function render(s, animated) {
    if (!parts) return;
    const growing = [];
    rows.forEach((row) => {
      const visible = row.step <= s;
      row.parts.g.setAttribute('opacity', visible ? 1 : 0);
      row.parts.label.setAttribute('class', row.step === s ? 'lbl-strong' : 'lbl');
      if (!visible) { row.shown = 0; place(row, 0); return; }
      if (row.shown < 1 && animated && !reducedMotion()) growing.push(row);
      else { row.shown = 1; place(row, 1); }
    });
    if (growing.length) {
      animate(800, (t) => growing.forEach((row) => { row.shown = t; place(row, t); }));
    }
  }

  scrolly(container, (s) => {
    step = s;
    render(s, true);
  });
  onResize(host, draw);
}

/* ---------- Figure 12: per-student differences and the paired t-test ---------- */

export function initSure(diffs) {
  const host = document.getElementById('chart-sure');
  const picker = document.getElementById('sure-picker');
  const stats = document.getElementById('sure-stats');
  if (!host || !picker) return;
  const list = diffs.comparisons;
  let index = 0;
  let width = 0;
  let previous = null;
  const animate = animator();
  const buttons = list.map((c, i) => {
    const button = htmlEl('button', {
      type: 'button', class: 'chip', 'aria-pressed': i === 0 ? 'true' : 'false',
      text: `${c.first} vs ${c.second}`,
    }, picker);
    button.addEventListener('click', () => {
      if (i === index) return;
      index = i;
      buttons.forEach((b, j) => b.setAttribute('aria-pressed', j === i ? 'true' : 'false'));
      update(true);
    });
    return button;
  });

  function fillStats(c) {
    stats.replaceChildren();
    const add = (term, detail) => {
      const row = htmlEl('div', {}, stats);
      htmlEl('dt', { text: term }, row);
      htmlEl('dd', { text: detail }, row);
    };
    add('Average difference per student', `${fixed(c.mean, 2)} (95% CI ${fixed(c.ci95[0], 2)} to ${fixed(c.ci95[1], 2)})`);
    add('Paired t-test', `t = ${fixed(c.t, 2)}, p ${c.p_text}`);
    add(`Better with ${c.first}`, `${int(c.first_better)} students`);
    add(`Better with ${c.second}`, `${int(c.second_better)} students`);
    if (c.beyond_edge_low || c.beyond_edge_high) {
      add('Outside the chart', `${int(c.beyond_edge_low)} below -${c.edge}, ${int(c.beyond_edge_high)} above +${c.edge}`);
    }
  }

  function chartFor(c, w) {
    const narrow = w < 520;
    const height = narrow ? 250 : 290;
    const m = { left: 46, right: 14, top: 44, bottom: 46 };
    const x = scaleLinear([-c.edge, c.edge], [m.left, w - m.right]);
    const top = Math.max(...c.counts);
    const yMax = top <= 500 ? Math.ceil(top / 100) * 100 : Math.ceil(top / 200) * 200;
    const y = scaleLinear([0, yMax], [height - m.bottom, m.top]);
    return { narrow, height, m, x, y, yMax };
  }

  function update(animated) {
    const c = list[index];
    fillStats(c);
    if (!width) return;
    const geo = chartFor(c, width);
    const { narrow, height, m, x, y } = geo;
    host.replaceChildren();
    const svg = svgEl('svg', {
      width, height, viewBox: `0 0 ${width} ${height}`, role: 'img',
      'aria-label': `Histogram of each student's total squared error under ${c.first} minus under ${c.second}. ${int(c.first_better)} students did better with ${c.first} and ${int(c.second_better)} with ${c.second}. Average difference ${fixed(c.mean, 2)}, t = ${fixed(c.t, 2)}.`,
    }, host);
    y.ticks(4).forEach((v) => {
      svgEl('line', { class: 'gridline', x1: m.left, x2: width - m.right, y1: y(v), y2: y(v) }, svg);
      svgEl('text', { class: 'tick', x: m.left - 7, y: y(v) + 4, 'text-anchor': 'end', text: int(v) }, svg);
    });
    svgEl('text', { class: 'axis-title', x: 2, y: m.top - 30, text: 'students' }, svg);
    x.ticks(narrow ? 4 : 8).forEach((v) => {
      svgEl('text', { class: 'tick', x: x(v), y: height - m.bottom + 16, 'text-anchor': 'middle', text: v > 0 ? `+${v}` : String(v) }, svg);
    });
    svgEl('text', {
      class: 'axis-title', x: (m.left + width - m.right) / 2, y: height - 8, 'text-anchor': 'middle',
      text: narrow ? 'total squared error, first minus second' : 'difference in a student\'s total squared error (first model minus second)',
    }, svg);

    const bars = svgEl('g', {}, svg);
    const binW = x(-c.edge + c.bin_width) - x(-c.edge);
    const paths = c.counts.map((count, i) => {
      const mid = -c.edge + (i + 0.5) * c.bin_width;
      return svgEl('path', { class: mid < 0 ? 'f-ink' : 'f-base' }, bars);
    });
    const from = previous && previous.counts.length === c.counts.length ? previous.counts : c.counts.map(() => 0);
    const setBars = (t) => {
      c.counts.forEach((count, i) => {
        const value = lerp(from[i], count, t);
        const x0 = x(-c.edge + i * c.bin_width) + 1;
        paths[i].setAttribute('d', vBarPath(x0, Math.max(1, binW - 2), y(0), y(value), 2));
      });
    };
    if (animated && !reducedMotion()) animate(650, setBars);
    else setBars(1);
    previous = c;

    svgEl('line', { class: 'axisline', x1: m.left, x2: width - m.right, y1: y(0), y2: y(0) }, svg);
    // Zero is a thin dashed line and the average a solid black one with a plain edge, so the two
    // stay apart even when they are a few pixels away. The 95% interval of the average is only
    // a few pixels wide, so it is listed next to the chart instead of drawn.
    svgEl('line', { class: 'refline refline--zero', x1: x(0), x2: x(0), y1: m.top - 8, y2: y(0) }, svg);
    svgEl('line', { class: 'mean-halo', x1: x(c.mean), x2: x(c.mean), y1: m.top - 8, y2: y(0) }, svg);
    svgEl('line', { class: 'mean-line', x1: x(c.mean), x2: x(c.mean), y1: m.top - 8, y2: y(0) }, svg);
    const meanLeft = c.mean < 0;
    svgEl('text', {
      class: 'lbl-strong halo', x: x(c.mean) + (meanLeft ? -6 : 6), y: m.top + 6,
      'text-anchor': meanLeft ? 'end' : 'start', text: `average ${fixed(c.mean, 2)}`,
    }, svg);
    svgEl('text', { class: 'lbl-small', x: m.left, y: m.top - 16, text: `← better with ${c.first}` }, svg);
    svgEl('text', { class: 'lbl-small', x: width - m.right, y: m.top - 16, 'text-anchor': 'end', text: `better with ${c.second} →` }, svg);
  }

  onResize(host, (w) => {
    width = w;
    previous = null;
    update(false);
  });
  fillStats(list[0]);
}

/* ---------- Dumbbells: Figure 13 (Eedi) and Figure 14 (both datasets) ---------- */

export function initCombine(results) {
  const host = document.getElementById('chart-combine');
  if (!host) return;
  const b = results.eedi.brier;
  const rows = [
    { from: 'Student + LO', to: 'Student + Question', kind: 'ours' },
    { from: 'PFA', to: 'PFA + Question', kind: 'paper' },
    { from: 'BKT', to: 'BKT + Question', kind: 'paper' },
  ];
  let t = reducedMotion() ? 1 : 0;
  let played = false;

  const labelOf = (row) => `${row.from} → ${row.to}`;
  const draw = (width) => {
    const narrow = width < 560;
    const labelW = narrow ? 0 : widest(rows.map(labelOf), 'lbl') + 4;
    const rowH = narrow ? 62 : 48;
    const m = { left: labelW + 16, right: 30, top: 36, bottom: 44 };
    const height = m.top + rows.length * rowH + m.bottom;
    const x = scaleLinear([0.2, 0.226], [m.left, width - m.right]);
    host.replaceChildren();
    const svg = svgEl('svg', {
      width, height, viewBox: `0 0 ${width} ${height}`, role: 'img',
      'aria-label': 'Brier score before and after adding the question\'s class average: Student + LO 0.2216 to Student + Question 0.2081, PFA 0.2229 to 0.2042, BKT 0.2240 to 0.2045.',
    }, host);
    x.ticks(narrow ? 3 : 6).forEach((v) => {
      svgEl('line', { class: 'gridline', x1: x(v), x2: x(v), y1: m.top - 10, y2: height - m.bottom }, svg);
      svgEl('text', { class: 'tick', x: x(v), y: height - m.bottom + 16, 'text-anchor': 'middle', text: fixed(v, 3) }, svg);
    });
    svgEl('text', { class: 'axis-title', x: m.left, y: height - 8, text: '← better (lower Brier)' }, svg);
    rows.forEach((row, i) => {
      const top = m.top + i * rowH;
      const cy = narrow ? top + 42 : top + rowH / 2;
      const a = b[row.from];
      const z = b[row.to];
      const label = labelOf(row);
      if (narrow) svgEl('text', { class: 'lbl halo', x: m.left, y: top + 12, text: label }, svg);
      else svgEl('text', { class: 'lbl', x: labelW, y: cy + 4, 'text-anchor': 'end', text: label }, svg);
      const end = lerp(a, z, t);
      svgEl('line', { x1: x(a), x2: x(end), y1: cy, y2: cy, class: `line s-${row.kind}`, opacity: 0.45 }, svg);
      svgEl('circle', { cx: x(a), cy, r: 6, class: 'f-base ring' }, svg);
      svgEl('circle', { cx: x(end), cy, r: 7, class: `f-${row.kind} ring` }, svg);
      svgEl('text', { class: 'lbl-small', x: x(a) + 10, y: cy - 10, text: fixed(a) }, svg);
      if (t > 0.98) svgEl('text', { class: 'lbl-strong', x: x(z) - 10, y: cy - 11, 'text-anchor': 'end', text: fixed(z) }, svg);
    });
  };

  legend(document.getElementById('legend-combine'), [
    { label: 'without question difficulty', swatch: 'sw-dot sw-base' },
    { label: 'with it - simple blend', swatch: 'sw-dot sw-ours' },
    { label: 'with it - PFA and BKT', swatch: 'sw-dot sw-paper' },
  ]);
  let width = 0;
  onResize(host, (w) => { width = w; draw(w); });
  onVisible(host, () => {
    if (played || reducedMotion()) return;
    played = true;
    animator()(1000, (v) => { t = v; if (width) draw(width); });
  });
}

export function initPython(results) {
  const host = document.getElementById('chart-python');
  if (!host) return;
  const eedi = results.eedi.pct_better_than_share;
  const python = results.python_course.pct_better_than_share;
  const names = ['Student average', 'LO model', 'Question model', 'Student + LO', 'PFA', 'BKT',
    'Student + Question', 'PFA + Question', 'BKT + Question'];
  legend(document.getElementById('legend-python'), [
    { label: 'Eedi math', swatch: 'sw-dot sw-ink' },
    { label: 'Python course', swatch: 'sw-ring' },
  ]);

  onResize(host, (width) => {
    const narrow = width < 560;
    const labelW = narrow ? 0 : widest(names, 'lbl') + 4;
    const rowH = narrow ? 44 : 30;
    const lo = -10;
    const hi = 20;
    // On narrow screens a row whose Python dot is off the scale gets room under it for the note.
    const noteGap = narrow ? 14 : 0;
    const offScale = (name) => python[name] < lo;
    const m = { left: labelW + 16, right: 46, top: 30, bottom: 46 };
    const height = m.top + names.length * rowH + names.filter(offScale).length * noteGap + m.bottom;
    const x = scaleLinear([lo, hi], [m.left, width - m.right]);
    host.replaceChildren();
    const svg = svgEl('svg', {
      width, height, viewBox: `0 0 ${width} ${height}`, role: 'img',
      'aria-label': 'Percent lower Brier score than always guessing the share right, for each model on Eedi and on the Python course. PFA + Question is best on both: 17.9% on Eedi and 16.5% on the Python course.',
    }, host);
    [-10, -5, 0, 5, 10, 15, 20].forEach((v) => {
      svgEl('line', { class: v === 0 ? 'refline' : 'gridline', x1: x(v), x2: x(v), y1: m.top - 8, y2: height - m.bottom }, svg);
      svgEl('text', { class: 'tick', x: x(v), y: height - m.bottom + 16, 'text-anchor': 'middle', text: `${v}%` }, svg);
    });
    svgEl('text', { class: 'lbl-small halo', x: x(0) + 5, y: m.top - 14, text: 'always guess the share right' }, svg);
    svgEl('text', { class: 'axis-title', x: width - m.right, y: height - 8, 'text-anchor': 'end', text: 'better →' }, svg);
    let top = m.top;
    names.forEach((name) => {
      const cy = narrow ? top + 28 : top + rowH / 2;
      const kind = KIND[name];
      const a = eedi[name];
      const p = python[name];
      const pa = clamp(p, lo, hi);
      if (narrow) {
        // The name sits above the dots, on a plain patch so the 0% line passes behind it.
        textBg(svgEl('text', { class: 'lbl', x: m.left, y: top + 12, text: name }, svg));
      } else {
        svgEl('text', { class: 'lbl', x: labelW, y: cy + 4, 'text-anchor': 'end', text: name }, svg);
      }
      svgEl('line', { x1: x(a), x2: x(pa), y1: cy, y2: cy, class: 'line s-base', 'stroke-width': 2 }, svg);
      const eDot = svgEl('circle', { cx: x(a), cy, r: 6, class: `f-${kind} ring` }, svg);
      attachTip(eDot, () => [name, `Eedi math - ${fixed(a, 1)}% lower`]);
      let pDot;
      if (offScale(name)) {
        // Off the scale: an arrow at the left edge stands in for the open dot, with the real value
        // next to it (under the line on narrow screens, where the name sits above).
        svgEl('path', { d: `M${x(lo) + 9},${cy - 6}L${x(lo)},${cy}L${x(lo) + 9},${cy + 6}`, class: `line s-${kind}` }, svg);
        pDot = svgEl('circle', { cx: x(lo) + 4, cy, r: 9, fill: 'transparent' }, svg);
        svgEl('text', { class: 'lbl-small halo', x: x(lo) + 14, y: narrow ? cy + 17 : cy - 9, text: `${fixed(p, 1)}% on the Python course, off the scale` }, svg);
      } else {
        pDot = svgEl('circle', { cx: x(pa), cy, r: 5, class: `open s-${kind}` }, svg);
      }
      attachTip(pDot, () => [name, `Python course - ${fixed(p, 1)}% lower`]);
      if (name === 'PFA + Question') {
        svgEl('text', {
          class: 'lbl-strong halo', x: Math.min(x(a), x(pa)) - 12, y: cy + 4, 'text-anchor': 'end',
          text: `${fixed(a, 1)}% and ${fixed(p, 1)}%`,
        }, svg);
      }
      top += rowH + (offScale(name) ? noteGap : 0);
    });
  });
}

/* ---------- Figure A1: confidence ratings ---------- */

export function initConfidence(results) {
  const host = document.getElementById('chart-confidence');
  if (!host) return;
  const points = results.confidence.share_right_by_rating;
  onResize(host, (width) => {
    const height = 230;
    const m = { left: 46, right: 20, top: 20, bottom: 44 };
    const x = scaleLinear([0, 100], [m.left + 22, width - m.right - 14]);
    const y = scaleLinear([0.2, 0.8], [height - m.bottom, m.top]);
    host.replaceChildren();
    const svg = svgEl('svg', {
      width, height, viewBox: `0 0 ${width} ${height}`, role: 'img',
      'aria-label': 'Share of answers right rises with the confidence rating: 33% at 0, 39% at 25, 48% at 50, 65% at 75 and 73% at 100.',
    }, host);
    [0.2, 0.4, 0.6, 0.8].forEach((v) => {
      svgEl('line', { class: 'gridline', x1: m.left, x2: width - m.right, y1: y(v), y2: y(v) }, svg);
      svgEl('text', { class: 'tick', x: m.left - 7, y: y(v) + 4, 'text-anchor': 'end', text: pct(v) }, svg);
    });
    points.forEach(([rating]) => {
      svgEl('text', { class: 'tick', x: x(rating), y: height - m.bottom + 16, 'text-anchor': 'middle', text: String(rating) }, svg);
    });
    svgEl('text', { class: 'axis-title', x: (m.left + width - m.right) / 2, y: height - 6, 'text-anchor': 'middle', text: 'confidence rating the student gave' }, svg);
    svgEl('path', { class: 'line s-ink', d: linePath(points.map(([r, s]) => [x(r), y(s)])) }, svg);
    points.forEach(([rating, share]) => {
      svgEl('circle', { cx: x(rating), cy: y(share), r: 5, class: 'dot-right ring' }, svg);
      // The first label sits to the right of its dot, clear of the axis labels.
      const first = rating === points[0][0];
      svgEl('text', {
        class: 'lbl halo', x: first ? x(rating) + 9 : x(rating), y: first ? y(share) - 9 : y(share) - 12,
        'text-anchor': first ? 'start' : 'middle', text: pct(share),
      }, svg);
    });
  });
}
