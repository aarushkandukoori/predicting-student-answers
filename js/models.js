// Figures 6 to 10: the simple models, the M slider, question difficulty,
// the question models, and the PFA / BKT explainer.
import {
  attachTip, clamp, drawIn, fitLabel, fixed, htmlEl, int, legend, linePath, onResize, onVisible,
  pct, reducedMotion, scaleLinear, scrolly, sigmoid, svgEl, tableView, textBg, textWidth,
} from './lib.js';

// Helpers for the table twins.
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const shortDate = (text) => `${+text.slice(8, 10)} ${MONTHS[+text.slice(5, 7) - 1]} ${text.slice(0, 4)}`;
const result = (right) => (right ? 'right' : 'wrong');
// Whole numbers 0 to 15 plus the best value(s), in order.
function sweepRows(sweeps, extra, cells) {
  const keep = sweeps.values
    .map((v, i) => [v, i])
    .filter(([v]) => Number.isInteger(v) || extra.includes(v));
  return keep.map(([v, i]) => [String(v), ...cells(i)]);
}

const LABELS = {
  student_avg: 'Student average',
  class_avg: 'LO model',
  question_avg: 'Question model',
  student_lo: 'Student + LO',
  student_question: 'Student + Question',
  pfa: 'PFA',
  bkt: 'BKT',
};

/* ---------- A reusable timeline: answers on top, each model's guess below ---------- */

// The line style for each model: the model in focus is teal, the others gray, and the student
// average is dotted so it never looks like the LO model when both are gray.
const lineStyle = (key, focus) => {
  if (key === focus) return { line: 's-ours', swatch: 'sw-ours' };
  if (key === 'student_avg') return { line: 's-base s-dash', swatch: 'sw-base sw-dash' };
  return { line: 's-base', swatch: 'sw-base' };
};

// End label for a line: the model's name, plus its Brier score on all answers once a step
// shows it.
const endLabel = (key, state) => {
  const score = state.scores?.[key];
  if (score !== undefined) return `${LABELS[key]} ${fixed(score)}`;
  return state.names?.[key] || LABELS[key];
};

function timelineChart(host, timeline, ariaLabel, allLabels) {
  const answers = timeline.answers;
  const n = answers.length;
  const splitAt = answers.findIndex((a) => a.date.slice(0, 10) !== answers[0].date.slice(0, 10));
  const xPos = (i) => i + (i >= splitAt ? 0.9 : 0);
  const shown = new Set();
  let state = { visible: [], focus: null, badge: '', notes: [] };
  let parts = null;

  function draw(width) {
    const narrow = width < 560;
    const height = narrow ? 280 : 330;
    // Wide screens name each line at its right end, so the margin fits the longest end label.
    const labelRoom = narrow ? 0 : Math.ceil(Math.max(...allLabels.map((t) => textWidth(t, 'lbl-strong'))));
    const m = { left: 40, right: narrow ? 12 : labelRoom + 18, top: 62, bottom: 36 };
    const x = scaleLinear([-0.7, xPos(n - 1) + 0.7], [m.left, width - m.right]);
    const y = scaleLinear([0, 1], [height - m.bottom, m.top]);
    host.replaceChildren();
    const svg = svgEl('svg', { width, height, viewBox: `0 0 ${width} ${height}`, role: 'img', 'aria-label': ariaLabel }, host);

    [0, 0.25, 0.5, 0.75, 1].forEach((v) => {
      svgEl('line', { class: 'gridline', x1: m.left, x2: width - m.right, y1: y(v), y2: y(v) }, svg);
      svgEl('text', { class: 'tick', x: m.left - 7, y: y(v) + 4, 'text-anchor': 'end', text: `${v * 100}%` }, svg);
    });
    const splitX = x((xPos(splitAt - 1) + xPos(splitAt)) / 2);
    svgEl('line', { class: 'axisline', x1: splitX, x2: splitX, y1: m.top - 26, y2: height - m.bottom }, svg);
    const groupMid = (a, b) => (x(xPos(a)) + x(xPos(b))) / 2;
    svgEl('text', { class: 'tick', x: groupMid(0, splitAt - 1), y: height - m.bottom + 18, 'text-anchor': 'middle', text: narrow ? '30 Oct 2019' : 'Answers 1 to 11, 30 Oct 2019' }, svg);
    svgEl('text', { class: 'tick', x: groupMid(splitAt, n - 1), y: height - m.bottom + 18, 'text-anchor': 'middle', text: narrow ? '11 Dec 2019' : 'Answers 12 to 23, 11 Dec 2019' }, svg);

    // The real answers, as a strip above the plot.
    const stripY = m.top - 30;
    const r = narrow ? 3.6 : 4.6;
    answers.forEach((a, i) => {
      const dot = svgEl('circle', {
        cx: x(xPos(i)), cy: stripY, r: a.right ? r : r - 0.75,
        class: a.right ? 'dot-right' : 'dot-wrong',
      }, svg);
      attachTip(dot, () => [`Answer ${a.n}, ${a.right ? 'right' : 'wrong'}`, `question ${a.question}, ${a.date}`]);
    });

    const lines = svgEl('g', {}, svg);
    const markers = svgEl('g', {}, svg);
    const labels = svgEl('g', {}, svg);
    const notes = svgEl('g', {}, svg);
    const badge = svgEl('text', { class: 'lbl-strong', x: width - m.right, y: 14, 'text-anchor': 'end' }, svg);
    parts = { x, y, m, width, height, narrow, lines, markers, labels, notes, badge, paths: new Map() };
    shown.clear();
    apply(false);
  }

  const valueOf = (key, i) => answers[i].guess[key];

  function apply(animated) {
    if (!parts) return;
    const { x, y, m, width, narrow, lines, markers, labels, notes, badge, paths } = parts;
    markers.replaceChildren();
    labels.replaceChildren();
    notes.replaceChildren();
    const keys = new Set(state.visible);

    for (const [key, path] of paths) {
      if (!keys.has(key)) { path.remove(); paths.delete(key); shown.delete(key); }
    }
    for (const key of state.visible) {
      const points = answers.map((a, i) => [x(xPos(i)), y(valueOf(key, i))]);
      let path = paths.get(key);
      if (!path) {
        path = svgEl('path', { d: linePath(points) }, lines);
        paths.set(key, path);
      }
      path.setAttribute('class', `line ${lineStyle(key, state.focus).line}`);
      if (key === state.focus) lines.appendChild(path);
      if (!shown.has(key)) {
        shown.add(key);
        if (animated) drawIn(path, 1100);
      }
    }

    if (state.focus && keys.has(state.focus)) {
      answers.forEach((a, i) => {
        const dot = svgEl('circle', {
          cx: x(xPos(i)), cy: y(valueOf(state.focus, i)), r: narrow ? 3 : 3.5, class: 'f-ours ring',
        }, markers);
        attachTip(dot, () => [`${LABELS[state.focus]}, before answer ${a.n}`, `guess ${pct(valueOf(state.focus, i))}`]);
      });
    }

    if (!narrow) {
      const items = state.visible.map((key) => ({ key, y: y(valueOf(key, n - 1)) }))
        .sort((a, b) => a.y - b.y);
      for (let i = 1; i < items.length; i += 1) {
        if (items[i].y - items[i - 1].y < 15) items[i].y = items[i - 1].y + 15;
      }
      items.forEach((item) => {
        svgEl('text', {
          class: item.key === state.focus ? 'lbl-strong' : 'lbl-muted',
          x: x(xPos(n - 1)) + 10, y: item.y + 4, text: endLabel(item.key, state),
        }, labels);
      });
    }

    // Notes can run over two lines, and each gets a plain patch behind it, so a line that
    // crosses a note passes behind the words.
    (state.notes || []).forEach((note) => {
      const px = x(xPos(note.i));
      const py = y(valueOf(note.key, note.i));
      const dx = note.dx || 10;
      const dy = note.dy || -10;
      if (note.leader) {
        svgEl('line', {
          class: 'axisline', x1: px + 4, y1: py + 5, x2: px + dx - 3, y2: py + dy - 13,
        }, notes);
      }
      const text = svgEl('text', { class: 'lbl', x: px + dx, y: py + dy, 'text-anchor': note.anchor || 'start' }, notes);
      note.lines.forEach((line, k) => {
        svgEl('tspan', { x: px + dx, y: py + dy + k * 15, text: line }, text);
      });
      textBg(text);
    });

    // The badge heads the column of end labels on wide screens, and sits top right on narrow ones.
    badge.textContent = state.badge || '';
    badge.setAttribute('x', narrow ? width - m.right : x(xPos(n - 1)) + 10);
    badge.setAttribute('text-anchor', narrow ? 'end' : 'start');
  }

  return {
    draw,
    get narrow() { return parts ? parts.narrow : false; },
    set(next, animated = true) {
      state = { ...state, ...next };
      apply(animated);
    },
  };
}

/* ---------- Figure 6: three simple models, step by step ---------- */

export function initSimple(timeline, results) {
  const host = document.getElementById('chart-simple');
  const container = document.getElementById('scrolly-simple');
  if (!host || !container) return;
  const brier = results.eedi.brier;
  const all = { student_avg: brier['Student average'], class_avg: brier['LO model'], student_lo: brier['Student + LO'] };
  const three = ['student_avg', 'class_avg', 'student_lo'];
  const scoreTitle = 'Brier score on all answers';
  // Each step adds a line or a score. Scores sit at the line ends (in the legend on narrow
  // screens), and the last step shows all three, with the best in bold.
  const steps = [
    {
      visible: ['student_avg'], focus: 'student_avg', badge: '', scores: {}, names: {},
      notes: [{ i: 1, key: 'student_avg', lines: ['0% after one wrong answer'], dx: 10, dy: 4 }],
    },
    {
      visible: ['student_avg'], focus: 'student_avg', badge: scoreTitle, names: {},
      scores: { student_avg: all.student_avg }, notes: [],
    },
    {
      visible: ['student_avg', 'class_avg'], focus: 'class_avg', badge: scoreTitle, names: {},
      scores: { student_avg: all.student_avg, class_avg: all.class_avg }, notes: [],
    },
    {
      visible: three, focus: 'student_lo', badge: scoreTitle,
      scores: { student_avg: all.student_avg, class_avg: all.class_avg },
      names: { student_lo: 'Student + LO, M = 4.5' },
      notes: [{ i: 1, key: 'student_lo', lines: ['61% → 50% after', 'one wrong answer'], dx: 26, dy: 46, leader: true }],
    },
    { visible: three, focus: 'student_lo', badge: scoreTitle, scores: all, names: {}, notes: [] },
  ];
  // Every label a line end can show (and the badge that heads them), so the chart keeps one
  // right margin through all steps.
  const allLabels = [scoreTitle, ...new Set(steps.flatMap((step) => step.visible.map((key) => endLabel(key, step))))];
  const chart = timelineChart(host, timeline,
    "Student 3920's 23 answers on Adding and Subtracting Negative Numbers, with the guesses of the student average, the LO model and Student + LO before each answer.",
    allLabels);
  const legendEl = document.getElementById('legend-simple');
  const updateLegend = (s) => legend(legendEl, steps[s].visible.map((key) => ({
    label: endLabel(key, steps[s]), swatch: `sw-line ${lineStyle(key, steps[s].focus).swatch}`,
  })));
  let current = 0;
  scrolly(container, (s) => {
    current = s;
    chart.set(steps[s], true);
    updateLegend(s);
  });
  onResize(host, (width) => {
    chart.draw(width);
    chart.set(steps[current], false);
  });

  container.after(tableView('Show the numbers behind Figure 6', [{
    label: "Each model's guess before each of student 3920's answers",
    caption: "Student 3920's 23 answers on Adding and Subtracting Negative Numbers, and each model's guess before each one",
    head: ['Answer', 'Date', 'Result', 'Student average', 'LO model', 'Student + LO'],
    rows: timeline.answers.map((a) => [String(a.n), shortDate(a.date), result(a.right),
      pct(a.guess.student_avg), pct(a.guess.class_avg), pct(a.guess.student_lo)]),
  }], 'table-view l-body'));
}

/* ---------- Brier score against the number of pretend answers ---------- */

function curveChart(host, sweeps, opts) {
  const xs = sweeps.values;
  let marker = null;
  let parts = null;

  function draw(width) {
    const height = opts.height || 210;
    const m = { left: 50, right: 14, top: 14, bottom: 40 };
    const x = scaleLinear([0, 15], [m.left, width - m.right]);
    const y = scaleLinear(opts.domain, [height - m.bottom, m.top]);
    host.replaceChildren();
    const svg = svgEl('svg', { width, height, viewBox: `0 0 ${width} ${height}`, role: 'img', 'aria-label': opts.ariaLabel }, host);
    y.ticks(4).forEach((v) => {
      svgEl('line', { class: 'gridline', x1: m.left, x2: width - m.right, y1: y(v), y2: y(v) }, svg);
      svgEl('text', { class: 'tick', x: m.left - 7, y: y(v) + 4, 'text-anchor': 'end', text: fixed(v, 2) }, svg);
    });
    [0, 5, 10, 15].forEach((v) => {
      svgEl('text', { class: 'tick', x: x(v), y: height - m.bottom + 16, 'text-anchor': 'middle', text: String(v) }, svg);
    });
    svgEl('text', { class: 'axis-title', x: (m.left + width - m.right) / 2, y: height - 4, 'text-anchor': 'middle', text: opts.xTitle }, svg);
    (opts.refs || []).forEach((ref) => {
      svgEl('line', { class: 'axisline', x1: m.left, x2: width - m.right, y1: y(ref.value), y2: y(ref.value) }, svg);
      svgEl('text', { class: 'lbl-small halo', x: width - m.right, y: y(ref.value) - 5, 'text-anchor': 'end', text: ref.label }, svg);
    });
    opts.series.forEach((series) => {
      const path = svgEl('path', {
        class: `line ${series.cls}`,
        d: linePath(xs.map((v, i) => [x(v), y(sweeps[series.key][i])])),
      }, svg);
      series.path = path;
      if (series.label) {
        const at = xs.indexOf(series.labelAt);
        svgEl('text', {
          class: 'lbl halo', x: x(series.labelAt), y: y(sweeps[series.key][at]) + series.labelDy,
          'text-anchor': series.labelAnchor || 'middle', text: series.label,
        }, svg);
      }
      (series.best ? [series.best] : []).forEach((best) => {
        const at = xs.indexOf(best);
        svgEl('circle', { cx: x(best), cy: y(sweeps[series.key][at]), r: 5, class: `${series.fill} ring` }, svg);
        svgEl('text', {
          class: 'lbl-small halo', x: x(best), y: y(sweeps[series.key][at]) + (series.bestDy || 18),
          'text-anchor': 'middle', text: `${series.symbol} = ${best} (${fixed(sweeps[series.key][at])})`,
        }, svg);
      });
    });
    if (opts.marker) {
      const guide = svgEl('line', { class: 'axisline', y1: m.top, y2: height - m.bottom }, svg);
      const dot = svgEl('circle', { r: 6, class: 'f-ours ring' }, svg);
      const label = svgEl('text', { class: 'lbl-strong halo', 'text-anchor': 'middle' }, svg);
      marker = { guide, dot, label };
    }
    parts = { x, y, svg };
  }

  function setMarker(value) {
    if (!parts || !marker) return;
    const { x, y } = parts;
    const i = xs.findIndex((v) => Math.abs(v - value) < 1e-9);
    const b = sweeps[opts.marker][i];
    marker.guide.setAttribute('x1', x(value));
    marker.guide.setAttribute('x2', x(value));
    marker.dot.setAttribute('cx', x(value));
    marker.dot.setAttribute('cy', y(b));
    marker.label.setAttribute('x', clamp(x(value), parts.x(0) + 40, parts.x(15) - 40));
    marker.label.setAttribute('y', y(b) - 12);
    marker.label.textContent = fixed(b);
  }

  return { draw, setMarker, get paths() { return opts.series.map((s) => s.path).filter(Boolean); } };
}

/* ---------- Figure 7: the M slider ---------- */

export function initM(sweeps) {
  const input = document.getElementById('m-slider');
  if (!input) return;
  const out = document.getElementById('m-out');
  const math = document.getElementById('m-math');
  const readout = document.getElementById('m-readout');
  const pretend = document.getElementById('pretend-svg');
  const chips = [...document.querySelectorAll('#fig-m [data-m]')];
  const RIGHT = 8;
  const TOTAL = 10;
  const SHARE = 0.58;
  const best = sweeps.best_M;

  const curve = curveChart(document.getElementById('chart-m-curve'), sweeps, {
    domain: [0.215, 0.26],
    xTitle: 'M, the number of pretend answers',
    ariaLabel: `Brier score of Student + LO on all answers for every M from 0 to 15. It is lowest at M = ${best}.`,
    series: [{ key: 'student_lo', cls: 's-ink' }],
    refs: [{ value: sweeps.lo_model, label: `LO model (huge M) = ${fixed(sweeps.lo_model)}` }],
    marker: 'student_lo',
  });
  onResize(document.getElementById('chart-m-curve'), (w) => {
    curve.draw(w);
    curve.setMarker(Number(input.value));
  });

  // Real and pretend answers, drawn once and updated in place.
  const rowA = 34;
  const rowB = 96;
  const R = 8.5;
  const pitch = 25;
  svgEl('text', { class: 'lbl-small', x: 2, y: 12, text: `Real answers - ${RIGHT} of ${TOTAL} right` }, pretend);
  for (let i = 0; i < TOTAL; i += 1) {
    const right = i < RIGHT;
    svgEl('circle', { cx: 12 + i * pitch, cy: rowA, r: right ? R : R - 0.75, class: right ? 'dot-right' : 'dot-wrong' }, pretend);
  }
  svgEl('text', { class: 'lbl-small', x: 2, y: 72, text: `Pretend answers, each ${pct(SHARE)} right like the class` }, pretend);
  const defs = svgEl('defs', {}, pretend);
  const clip = svgEl('clipPath', { id: 'pretend-clip' }, defs);
  const clipRect = svgEl('rect', { x: 0, y: 0, width: 420, height: 130 }, clip);
  const pretendLayer = svgEl('g', {}, pretend);
  const level = (cx, cy) => {
    const h = SHARE * 2 * R;
    const yc = cy + R - h;
    const w = Math.sqrt(Math.max(0, R * R - (yc - cy) ** 2));
    return `M${fixed(cx - w, 2)},${fixed(yc, 2)}A${R},${R} 0 ${h > R ? 1 : 0} 0 ${fixed(cx + w, 2)},${fixed(yc, 2)}Z`;
  };

  function drawPretend(M) {
    pretendLayer.replaceChildren();
    const whole = Math.floor(M);
    const frac = M - whole;
    const count = Math.ceil(M);
    for (let i = 0; i < count; i += 1) {
      const cx = 12 + i * pitch;
      const g = svgEl('g', {}, pretendLayer);
      if (i === whole && frac > 0) {
        clipRect.setAttribute('x', cx - R - 2);
        clipRect.setAttribute('width', 2 * R * frac + 2);
        g.setAttribute('clip-path', 'url(#pretend-clip)');
      }
      svgEl('path', { d: level(cx, rowB), class: 'f-base' }, g);
      svgEl('circle', { cx, cy: rowB, r: R - 0.75, class: 's-base', fill: 'none', 'stroke-width': 1.5 }, g);
    }
    if (M === 0) {
      svgEl('text', { class: 'lbl-small', x: 2, y: rowB + 4, text: 'none, just the student average' }, pretendLayer);
    }
  }

  const formatM = (M) => String(Number(M.toFixed(2)));
  function update() {
    const M = Number(input.value);
    const guess = M === 0 ? RIGHT / TOTAL : (RIGHT + M * SHARE) / (TOTAL + M);
    const i = sweeps.values.findIndex((v) => Math.abs(v - M) < 1e-9);
    const b = sweeps.student_lo[i];
    out.textContent = formatM(M);
    input.setAttribute('aria-valuetext', `M = ${formatM(M)}`);
    // The preset that matches the slider shows as pressed.
    chips.forEach((chip) => chip.setAttribute('aria-pressed', String(Math.abs(Number(chip.dataset.m) - M) < 1e-9)));
    input.style.setProperty('--control-value', input.value);
    input.style.setProperty('--attr-min', input.min);
    input.style.setProperty('--attr-max', input.max);
    math.textContent = M === 0
      ? `${RIGHT} / ${TOTAL} = ${pct(guess)}`
      : `(${RIGHT} + ${formatM(M)} × ${SHARE}) / (${TOTAL} + ${formatM(M)}) = ${pct(guess)}`;
    if (M === 0) {
      readout.textContent = `With M = 0 the blend is just the student average. The guess is ${pct(guess)} and the Brier score over all answers is ${fixed(b)}.`;
    } else {
      readout.textContent = `With M = ${formatM(M)}, the guess is ${pct(guess)} and the Brier score over all answers is ${fixed(b)}${Math.abs(M - best) < 1e-9 ? ', the best of any M.' : '.'}`;
    }
    drawPretend(M);
    curve.setMarker(M);
  }
  input.addEventListener('input', update);
  chips.forEach((chip) => {
    chip.addEventListener('click', () => { input.value = chip.dataset.m; update(); });
  });
  update();

  document.getElementById('fig-m')?.append(tableView('Show the numbers', [{
    label: 'Brier score of Student + LO for each M',
    caption: 'Brier score of Student + LO on all Eedi answers, for each M (every value from 0 to 15 in steps of 0.25 was tried)',
    head: ['M', 'Brier'],
    rows: sweepRows(sweeps, [best], (i) => [fixed(sweeps.student_lo[i])]),
  }]));
}

/* ---------- Figure 8: questions inside one LO differ ---------- */

export function initDifficulty(loq) {
  const host = document.getElementById('chart-difficulty');
  const toggle = document.getElementById('difficulty-toggle');
  if (!host) return;
  const rows = loq.los.filter((lo) => lo.questions.length >= 5).sort((a, b) => b.answers - a.answers);
  const FEW = 12;
  let showAll = false;

  const tbody = document.querySelector('#difficulty-table tbody');
  rows.forEach((lo) => {
    const shares = lo.questions.map((q) => q[1]);
    const tr = htmlEl('tr', {}, tbody);
    htmlEl('th', { scope: 'row', text: lo.name }, tr);
    htmlEl('td', { text: String(lo.questions.length) }, tr);
    htmlEl('td', { text: pct(Math.min(...shares)) }, tr);
    htmlEl('td', { text: pct(Math.max(...shares)) }, tr);
    htmlEl('td', { text: `${fixed(lo.gap * 100, 0)} points` }, tr);
  });

  function draw(width) {
    const list = showAll ? rows : rows.slice(0, FEW);
    // Row names sit left of the rows when there is room for the first LO's full name (it is the
    // one the text follows, so it is never cut short). Otherwise each name goes above its row.
    const labelW = Math.min(300, Math.round(width * 0.38));
    const narrow = width < 600 || textWidth(list[0].name, 'lbl-strong') > labelW - 6;
    const rowH = narrow ? 38 : 24;
    // The first row gets extra room below it for its "hardest" and "easiest" labels.
    const gap = narrow ? 12 : 16;
    const m = { left: narrow ? 10 : labelW + 10, right: 18, top: 26, bottom: 10 };
    const height = m.top + list.length * rowH + gap + m.bottom;
    const x = scaleLinear([0, 1], [m.left, width - m.right]);
    host.replaceChildren();
    const svg = svgEl('svg', {
      width, height, viewBox: `0 0 ${width} ${height}`, role: 'img',
      'aria-label': `Share of answers right for every question, in the ${list.length} LOs with the most answers among those with 5 or more questions. Questions in the same LO range widely, from hard to easy.`,
    }, host);
    [0, 0.25, 0.5, 0.75, 1].forEach((v) => {
      svgEl('line', { class: 'gridline', x1: x(v), x2: x(v), y1: m.top - 6, y2: height - m.bottom }, svg);
      svgEl('text', { class: 'tick', x: x(v), y: m.top - 12, 'text-anchor': 'middle', text: `${v * 100}%` }, svg);
    });
    list.forEach((lo, i) => {
      const top = m.top + i * rowH + (i > 0 ? gap : 0);
      const cy = narrow ? top + rowH - 11 : top + rowH / 2;
      const isFirst = i === 0;
      const cls = isFirst ? 'lbl-strong' : 'lbl';
      if (narrow) {
        const t = svgEl('text', {
          class: `${isFirst ? 'lbl-strong' : 'lbl-small'} halo`, x: m.left, y: top + 12,
          text: fitLabel(lo.name, width - m.left - m.right, isFirst ? 'lbl-strong' : 'lbl-small'),
        }, svg);
        svgEl('title', { text: lo.name }, t);
      } else {
        const t = svgEl('text', {
          class: cls, x: labelW, y: cy + 4, 'text-anchor': 'end', text: fitLabel(lo.name, labelW - 6, cls),
        }, svg);
        svgEl('title', { text: lo.name }, t);
      }
      svgEl('line', { class: 'gridline', x1: m.left, x2: width - m.right, y1: cy, y2: cy }, svg);
      lo.questions.forEach(([id, share, count]) => {
        svgEl('circle', { cx: x(share), cy, r: narrow ? 3.2 : 3.6, class: 'qdot' }, svg);
        const hit = svgEl('circle', { cx: x(share), cy, r: 9, fill: 'transparent' }, svg);
        attachTip(hit, () => [`Question ${id}`, `${pct(share)} right, from ${int(count)} answers`, lo.name]);
      });
      svgEl('line', { class: 'refline', x1: x(lo.share_right), x2: x(lo.share_right), y1: cy - 8, y2: cy + 8 }, svg);
      if (isFirst) {
        const shares = lo.questions.map((q) => q[1]);
        const lo2 = Math.min(...shares);
        const hi = Math.max(...shares);
        svgEl('text', { class: 'lbl-small halo', x: x(lo2), y: cy + (narrow ? 15 : 18), 'text-anchor': 'middle', text: `hardest ${pct(lo2)}` }, svg);
        svgEl('text', { class: 'lbl-small halo', x: x(hi), y: cy + (narrow ? 15 : 18), 'text-anchor': 'middle', text: `easiest ${pct(hi)}` }, svg);
      }
    });
  }

  let width = 0;
  onResize(host, (w) => { width = w; draw(w); });
  toggle?.addEventListener('click', () => {
    showAll = !showAll;
    toggle.setAttribute('aria-expanded', String(showAll));
    toggle.textContent = showAll ? `Show the ${FEW} largest LOs` : `Show all ${rows.length} LOs`;
    if (width) draw(width);
  });
}

/* ---------- Figure 9: question-level models ---------- */

export function initQuestionModels(timeline, sweeps) {
  const host = document.getElementById('chart-question');
  const curveHost = document.getElementById('chart-q-curve');
  if (!host || !curveHost) return;
  const chart = timelineChart(host, timeline,
    "Student 3920's 23 answers with the guesses of Student + LO and Student + Question before each answer. Student + Question moves with each question's difficulty.",
    [LABELS.student_lo, LABELS.student_question]);
  const state = { visible: ['student_lo', 'student_question'], focus: 'student_question', badge: '', notes: [] };
  legend(document.getElementById('legend-question'), [
    { label: 'Student + Question', swatch: 'sw-line sw-ours' },
    { label: 'Student + LO', swatch: 'sw-line sw-base' },
  ]);
  let seen = false;
  onResize(host, (w) => {
    chart.draw(w);
    chart.set(state, false);
  });
  onVisible(host, () => {
    if (seen) return;
    seen = true;
    host.querySelectorAll('path.line').forEach((path) => drawIn(path, 1200));
  });

  const curve = curveChart(curveHost, sweeps, {
    domain: [0.2, 0.26],
    height: 250,
    xTitle: 'pretend answers (M or Q)',
    ariaLabel: `Brier score on all answers for every number of pretend answers. Blending with the question's average (best Q = ${sweeps.best_Q}, ${fixed(sweeps.student_question[sweeps.values.indexOf(sweeps.best_Q)])}) beats blending with the LO's average (best M = ${sweeps.best_M}, ${fixed(sweeps.student_lo[sweeps.values.indexOf(sweeps.best_M)])}) at every value above 0.`,
    series: [
      // Names sit at the right end of each line, right-aligned, so they stay inside the chart.
      { key: 'student_lo', cls: 's-base', fill: 'f-base', best: sweeps.best_M, symbol: 'M', bestDy: -12, label: 'Student + LO', labelAt: 15, labelAnchor: 'end', labelDy: -10 },
      { key: 'student_question', cls: 's-ours', fill: 'f-ours', best: sweeps.best_Q, symbol: 'Q', bestDy: 20, label: 'Student + Question', labelAt: 15, labelAnchor: 'end', labelDy: -10 },
    ],
  });
  onResize(curveHost, (w) => curve.draw(w));

  host.closest('figure')?.append(tableView('Show the numbers', [
    {
      label: 'Student + LO and Student + Question guesses for student 3920',
      caption: "A - the guess before each of student 3920's answers",
      head: ['Answer', 'Result', 'Student + LO', 'Student + Question'],
      rows: timeline.answers.map((a) => [String(a.n), result(a.right), pct(a.guess.student_lo), pct(a.guess.student_question)]),
    },
    {
      label: 'Brier score for each number of pretend answers',
      caption: 'B - Brier score on all Eedi answers for each number of pretend answers (M for the LO, Q for the question)',
      head: ['Pretend answers', 'Student + LO', 'Student + Question'],
      rows: sweepRows(sweeps, [sweeps.best_M, sweeps.best_Q], (i) => [fixed(sweeps.student_lo[i]), fixed(sweeps.student_question[i])]),
    },
  ]));
}

/* ---------- Figure 10: PFA and BKT, answer by answer ---------- */

export function initPfaBkt(timeline) {
  const pfaSvg = document.getElementById('pfa-svg');
  const bktSvg = document.getElementById('bkt-svg');
  if (!pfaSvg || !bktSvg) return;
  const w = timeline.pfa_weights;
  const fitted = timeline.bkt_setting;
  const sequence = timeline.answers.map((a) => a.right);
  const historyEl = document.getElementById('feed-history');
  const readout = document.getElementById('pb-readout');
  const pfaMath = document.getElementById('pfa-math');
  const bktMath = document.getElementById('bkt-math');
  const playBtn = document.getElementById('feed-play');
  const playLabel = playBtn.textContent;
  let history = [];
  let learn = fitted.learn;
  let timer = 0;

  // PFA: score -> chance (an S-shaped curve).
  const P = { left: 44, right: 12, top: 16, bottom: 40, w: 360, h: 230 };
  const px = scaleLinear([-2.5, 2.5], [P.left, P.w - P.right]);
  const py = scaleLinear([0, 1], [P.h - P.bottom, P.top]);
  [0, 0.25, 0.5, 0.75, 1].forEach((v) => {
    svgEl('line', { class: 'gridline', x1: P.left, x2: P.w - P.right, y1: py(v), y2: py(v) }, pfaSvg);
    svgEl('text', { class: 'tick', x: P.left - 6, y: py(v) + 4, 'text-anchor': 'end', text: `${v * 100}%` }, pfaSvg);
  });
  [-2, -1, 0, 1, 2].forEach((v) => {
    svgEl('text', { class: 'tick', x: px(v), y: P.h - P.bottom + 16, 'text-anchor': 'middle', text: String(v) }, pfaSvg);
  });
  svgEl('text', { class: 'axis-title', x: (P.left + P.w - P.right) / 2, y: P.h - 4, 'text-anchor': 'middle', text: 'score s (right answers add, wrong ones subtract)' }, pfaSvg);
  const sCurve = Array.from({ length: 81 }, (_, i) => -2.5 + i * (5 / 80));
  svgEl('path', { class: 'line s-base', d: linePath(sCurve.map((s) => [px(s), py(sigmoid(s))])) }, pfaSvg);
  const pfaTrail = svgEl('g', {}, pfaSvg);
  const pfaGuideX = svgEl('line', { class: 'axisline' }, pfaSvg);
  const pfaGuideY = svgEl('line', { class: 'axisline' }, pfaSvg);
  const pfaDot = svgEl('circle', { r: 6.5, class: 'f-paper ring' }, pfaSvg);
  const pfaLabel = svgEl('text', { class: 'lbl-strong halo' }, pfaSvg);

  // BKT: chance the student knows the LO, and the guess it leads to.
  const B = { left: 16, right: 18, w: 360 };
  const bx = scaleLinear([0, 1], [B.left, B.w - B.right]);
  svgEl('text', { class: 'lbl-small', x: B.left, y: 16, text: 'Chance the student already knows this LO' }, bktSvg);
  svgEl('rect', { x: bx(0), y: 26, width: bx(1) - bx(0), height: 22, rx: 3, class: 'f-band' }, bktSvg);
  const knownBar = svgEl('rect', { x: bx(0), y: 26, height: 22, rx: 3, class: 'f-paper' }, bktSvg);
  const knownText = svgEl('text', { class: 'lbl-strong halo', y: 42 }, bktSvg);
  svgEl('text', { class: 'lbl-small', x: B.left, y: 92, text: 'Its guess that the next answer is right' }, bktSvg);
  const rangeBand = svgEl('rect', { y: 104, height: 26, rx: 3, class: 'f-band' }, bktSvg);
  svgEl('line', { class: 'axisline', x1: bx(0), x2: bx(1), y1: 130, y2: 130 }, bktSvg);
  [0, 0.25, 0.5, 0.75, 1].forEach((v) => {
    svgEl('line', { class: 'axisline', x1: bx(v), x2: bx(v), y1: 130, y2: 134 }, bktSvg);
    svgEl('text', { class: 'tick', x: bx(v), y: 148, 'text-anchor': 'middle', text: `${v * 100}%` }, bktSvg);
  });
  // The two limits sit outside the band, one on each side, so they never touch.
  const lowText = svgEl('text', { class: 'lbl-small', y: 172, 'text-anchor': 'end' }, bktSvg);
  const highText = svgEl('text', { class: 'lbl-small', y: 172, 'text-anchor': 'start' }, bktSvg);
  const bktDot = svgEl('circle', { cy: 117, r: 7, class: 'f-paper ring' }, bktSvg);
  svgEl('text', {
    class: 'lbl-small', x: B.left, y: 200,
    text: `Lucky guess - ${pct(fitted.guess)} right even if not known.`,
  }, bktSvg);
  svgEl('text', {
    class: 'lbl-small', x: B.left, y: 218,
    text: `Slip - ${pct(fitted.slip)} wrong even if known.`,
  }, bktSvg);

  // The widget uses PFA's weights rounded to 3 decimals (the caption says so), and counts in
  // thousandths, so the sum written under the chart adds up exactly and the guess follows it.
  const W = {
    a: Math.round(w.intercept * 1000),
    r: Math.round(w.per_right * 1000),
    n: Math.round(-w.per_wrong * 1000),
  };
  const pfaScore = (right, wrong) => (W.a + W.r * right - W.n * wrong) / 1000;

  // Writes a sum as separate terms that never break inside, so a narrow screen wraps it
  // only before a "+", "-" or "=".
  function writeTerms(el, terms) {
    el.replaceChildren();
    terms.forEach((term, i) => {
      if (i) el.append(' ');
      htmlEl('span', { class: 'nowrap', text: term }, el);
    });
  }

  function pfaNow() {
    const right = history.filter(Boolean).length;
    const wrong = history.length - right;
    const s = pfaScore(right, wrong);
    return { right, wrong, s, p: sigmoid(s) };
  }

  function bktTrace() {
    const { start, slip, guess } = fitted;
    let k = start;
    for (const correct of history) {
      if (correct) k = (k * (1 - slip)) / (k * (1 - slip) + (1 - k) * guess);
      else k = (k * slip) / (k * slip + (1 - k) * (1 - guess));
      k += (1 - k) * learn;
    }
    return { k, p: k * (1 - slip) + (1 - k) * guess };
  }

  function render() {
    const pfa = pfaNow();
    const bkt = bktTrace();

    // PFA panel
    const sx = clamp(pfa.s, -2.5, 2.5);
    pfaTrail.replaceChildren();
    let right = 0;
    let wrong = 0;
    history.slice(-40).forEach((correct, i, arr) => {
      if (i === arr.length - 1) return;
      const before = history.length - arr.length + i + 1;
      right = history.slice(0, before).filter(Boolean).length;
      wrong = before - right;
      const s = clamp(pfaScore(right, wrong), -2.5, 2.5);
      svgEl('circle', { cx: px(s), cy: py(sigmoid(s)), r: 2.5, class: 'f-paper', opacity: 0.35 }, pfaTrail);
    });
    pfaGuideX.setAttribute('x1', px(sx));
    pfaGuideX.setAttribute('x2', px(sx));
    pfaGuideX.setAttribute('y1', py(sigmoid(sx)));
    pfaGuideX.setAttribute('y2', P.h - P.bottom);
    pfaGuideY.setAttribute('x1', P.left);
    pfaGuideY.setAttribute('x2', px(sx));
    pfaGuideY.setAttribute('y1', py(sigmoid(sx)));
    pfaGuideY.setAttribute('y2', py(sigmoid(sx)));
    pfaDot.setAttribute('cx', px(sx));
    pfaDot.setAttribute('cy', py(sigmoid(sx)));
    pfaLabel.setAttribute('x', px(sx) + 10);
    pfaLabel.setAttribute('y', py(sigmoid(sx)) + 18);
    pfaLabel.textContent = pct(pfa.p);
    writeTerms(pfaMath, [
      `s = ${fixed(W.a / 1000, 3)}`,
      `+ ${fixed(W.r / 1000, 3)} × ${pfa.right} right`,
      `- ${fixed(W.n / 1000, 3)} × ${pfa.wrong} wrong`,
      `= ${fixed(pfa.s, 3)},`,
      `so the guess is ${pct(pfa.p)}`,
    ]);

    // BKT panel
    knownBar.setAttribute('width', Math.max(0, bx(bkt.k) - bx(0)));
    knownText.setAttribute('x', clamp(bx(bkt.k) + 6, bx(0) + 4, bx(1) - 40));
    knownText.setAttribute('text-anchor', 'start');
    knownText.textContent = pct(bkt.k);
    const low = fitted.guess;
    const high = 1 - fitted.slip;
    rangeBand.setAttribute('x', bx(low));
    rangeBand.setAttribute('width', bx(high) - bx(low));
    lowText.setAttribute('x', bx(low) - 2);
    lowText.textContent = `never below ${pct(low)}`;
    highText.setAttribute('x', bx(high) + 2);
    highText.textContent = `never above ${pct(high)}`;
    bktDot.setAttribute('cx', bx(bkt.p));
    writeTerms(bktMath, [
      `guess = ${pct(bkt.k)} × ${fixed(1 - fitted.slip, 1)}`,
      `+ ${pct(1 - bkt.k)} × ${fixed(fitted.guess, 1)}`,
      `= ${pct(bkt.p)}`,
    ]);

    // History and readout
    historyEl.replaceChildren();
    if (!history.length) {
      htmlEl('span', { text: 'No answers yet.' }, historyEl);
    } else {
      history.forEach((correct) => htmlEl('span', { class: `dot ${correct ? 'dot--right' : 'dot--wrong'}` }, historyEl));
    }
    readout.textContent = history.length
      ? `After ${history.length} answer${history.length === 1 ? '' : 's'} (${pfa.right} right), PFA guesses ${pct(pfa.p)} and BKT guesses ${pct(bkt.p)} for the next question.`
      : `No answers yet. PFA guesses ${pct(pfa.p)} and BKT guesses ${pct(bkt.p)} for the first question.`;
  }

  function stop() {
    clearInterval(timer);
    timer = 0;
    playBtn.textContent = playLabel;
  }

  document.getElementById('feed-right').addEventListener('click', () => { stop(); history.push(1); render(); });
  document.getElementById('feed-wrong').addEventListener('click', () => { stop(); history.push(0); render(); });
  document.getElementById('feed-reset').addEventListener('click', () => { stop(); history = []; render(); });
  playBtn.addEventListener('click', () => {
    if (timer) { stop(); return; }
    history = [];
    if (reducedMotion()) {
      history = sequence.slice();
      render();
      return;
    }
    render();
    let i = 0;
    playBtn.textContent = 'Pause';
    timer = setInterval(() => {
      history.push(sequence[i]);
      i += 1;
      render();
      if (i >= sequence.length) stop();
    }, 380);
  });
  document.querySelectorAll('input[name="bkt-learn"]').forEach((radio) => {
    radio.addEventListener('change', () => {
      learn = Number(radio.value);
      render();
    });
  });
  render();
}
