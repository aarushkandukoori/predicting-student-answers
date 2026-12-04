// Figures 1, 4 and 5: the hero dot field, one student's year, and the Brier score widget.
import {
  animator, clamp, fitLabel, fixed, lerp, linePath, onResize, reducedMotion, scaleLinear, scrolly, svgEl,
  tableView, textWidth, twoLines,
} from './lib.js';

/* ---------- Figure 1: forty students and their first answers ---------- */

export function initHero(overview) {
  const field = document.getElementById('hero-field');
  const svg = field?.querySelector('.hero-svg');
  const replay = document.getElementById('hero-replay');
  const countEl = document.getElementById('hero-count');
  if (!svg) return;
  const rows = overview.hero.rows;
  let cols = rows[0].length;
  let played = false;
  let timer = 0;

  function play() {
    played = true;
    if (reducedMotion()) return;
    svg.classList.remove('is-playing');
    void svg.getBoundingClientRect();
    svg.classList.add('is-playing');
    clearTimeout(timer);
    timer = setTimeout(() => {
      svg.classList.remove('is-playing');
      if (replay) replay.hidden = false;
    }, (cols + 8) * 26 + 600);
  }

  function draw(width) {
    // The stylesheet picks how many answers to show (80, or 40 in a narrow column, so the dots
    // stay big enough to read) and reserves the drawing's height before this runs, so the page
    // doesn't jump when the dots appear. One more column holds the question marks.
    const want = Number.parseInt(getComputedStyle(svg).getPropertyValue('--hero-cols'), 10);
    cols = Math.min(rows[0].length, want || rows[0].length);
    if (countEl) countEl.textContent = String(cols);
    const size = Math.min(11, width / (cols + 1));
    const radius = size * 0.36;
    const stroke = Math.max(0.8, size * 0.11);
    const w = (cols + 1) * size;
    const h = rows.length * size;
    svg.setAttribute('viewBox', `0 0 ${fixed(w, 1)} ${fixed(h, 1)}`);
    svg.setAttribute('width', fixed(w, 1));
    svg.setAttribute('height', fixed(h, 1));
    svg.replaceChildren();
    for (let c = 0; c < cols; c += 1) {
      const column = svgEl('g', { class: 'hero-col', style: `--i:${c}` }, svg);
      rows.forEach((row, i) => {
        const right = row[c] === '1';
        svgEl('circle', {
          cx: fixed((c + 0.5) * size, 2),
          cy: fixed((i + 0.5) * size, 2),
          r: fixed(right ? radius : radius - stroke / 2, 2),
          class: right ? 'dot-right' : 'dot-wrong',
          'stroke-width': right ? null : fixed(stroke, 2),
        }, column);
      });
    }
    const next = svgEl('g', { class: 'hero-col hero-next', style: `--i:${cols + 8}` }, svg);
    rows.forEach((row, i) => {
      svgEl('text', {
        x: fixed((cols + 0.5) * size, 2),
        y: fixed((i + 0.5) * size + size * 0.3, 2),
        'font-size': fixed(size * 0.85, 1),
        'text-anchor': 'middle',
        text: '?',
      }, next);
    });
    if (!played) play();
  }

  replay?.addEventListener('click', () => {
    replay.hidden = true;
    play();
  });
  onResize(field, draw);
}

/* ---------- Figure 4: one student's school year ---------- */

const MONTHS = ['Sep', 'Oct', 'Nov', 'Dec', 'Jan', 'Feb', 'Mar', 'Apr', 'May'];
const dayOf = (text) => Date.UTC(+text.slice(0, 4), +text.slice(5, 7) - 1, +text.slice(8, 10));
const longDate = (text) => {
  const names = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August',
    'September', 'October', 'November', 'December'];
  return `${+text.slice(8, 10)} ${names[+text.slice(5, 7) - 1]} ${text.slice(0, 4)}`;
};
const shortDate = (text) => longDate(text).replace(/^(\d+) (\w{3})\w* /, '$1 $2 ');

export function initYear(overview) {
  const host = document.getElementById('chart-year');
  const container = document.getElementById('scrolly-year');
  if (!host || !container) return;
  const year = overview.example_year;
  const first = overview.example_answer;
  const loOrder = year.los.map(([lo]) => lo);
  const loInfo = new Map(year.los.map(([lo, name, count]) => [lo, { name, count }]));

  const groupSize = new Map();
  const perLo = new Map();
  const dots = year.answers.map(([date, lo, right]) => {
    const key = `${lo}|${date}`;
    const k = groupSize.get(key) || 0;
    groupSize.set(key, k + 1);
    const seq = (perLo.get(lo) || 0) + 1;
    perLo.set(lo, seq);
    return { date, t: dayOf(date), lo, right: right === 1, key, k, seq };
  });
  dots.forEach((dot) => { dot.size = groupSize.get(dot.key); });
  const focusDots = dots.filter((dot) => dot.lo === first.lo);
  const firstDot = focusDots[0];
  const rightCount = focusDots.filter((dot) => dot.right).length;
  const splitAt = focusDots.findIndex((dot) => dot.date !== focusDots[0].date);

  const animate = animator();
  let step = 0;
  let parts = null;

  function draw(width) {
    const narrow = width < 560;
    const left = narrow ? 4 : Math.min(205, Math.round(width * 0.33));
    const right = 10;
    const top = 42;
    const bottom = 46;
    const rowH = narrow ? 19 : 23;
    const height = top + loOrder.length * rowH + bottom;
    const x = scaleLinear([dayOf('2019-09-01'), dayOf('2020-05-25')], [left + 10, width - right - 8]);
    const rowY = (lo) => top + loOrder.indexOf(lo) * rowH + rowH / 2;
    const r = narrow ? 2.3 : 2.9;
    const gap = r * 2 + (narrow ? 1.1 : 1.5);

    for (const dot of dots) {
      const rowsInGroup = Math.ceil(dot.size / 6);
      const sub = Math.floor(dot.k / 6);
      const inThisRow = sub < rowsInGroup - 1 ? 6 : dot.size - 6 * (rowsInGroup - 1);
      dot.dateX = x(dot.t) + ((dot.k % 6) - (inThisRow - 1) / 2) * gap;
      dot.dateY = rowY(dot.lo) + (sub - (rowsInGroup - 1) / 2) * gap;
      dot.r = r;
    }

    // Step 4 lines the 23 answers up across the whole width, in the middle.
    const seqLeft = 18;
    const seqRight = width - 18;
    const extra = 0.9;
    const pitch = (seqRight - seqLeft) / (focusDots.length - 1 + extra);
    const seqR = Math.min(9, pitch * 0.36);
    const seqY = Math.round(height / 2 + 4);
    focusDots.forEach((dot, i) => {
      dot.seqX = seqLeft + (i + (i >= splitAt ? extra : 0)) * pitch;
      dot.seqY = seqY;
      dot.seqR = seqR;
    });

    host.replaceChildren();
    const svg = svgEl('svg', {
      width, height, viewBox: `0 0 ${width} ${height}`, role: 'img',
      'aria-label': `Every answer by student 3920 over the 2019 to 2020 school year: ${dots.length} answers on ${loOrder.length} learning objectives, answered on a few days.`,
    }, host);

    const band = svgEl('rect', {
      class: 'f-band fade', x: narrow ? 0 : 0, y: rowY(first.lo) - rowH / 2,
      width, height: rowH, opacity: 0,
    }, svg);

    const axis = svgEl('g', { class: 'fade' }, svg);
    MONTHS.forEach((name, i) => {
      const t = Date.UTC(2019, 8 + i, 1);
      const px = x(t);
      svgEl('line', { class: 'gridline', x1: px, x2: px, y1: top - 4, y2: height - bottom }, axis);
      if (narrow && i % 2) return;
      svgEl('text', { class: 'tick', x: px + 3, y: height - bottom + 16, text: name }, axis);
      if (i === 0 || i === 4) {
        svgEl('text', { class: 'tick', x: px + 3, y: height - bottom + 31, text: i === 0 ? '2019' : '2020' }, axis);
      }
    });

    // LO names sit left of the rows on wide screens. The followed LO is never cut short: it
    // wraps onto two lines when it doesn't fit. Other long names end in an ellipsis (the full
    // name is in the hover title and the table under the figure).
    const labels = svgEl('g', {}, svg);
    const labelEls = new Map();
    if (!narrow) {
      const room = left - 8;
      loOrder.forEach((lo) => {
        const info = loInfo.get(lo);
        const isFocus = lo === first.lo;
        const cls = isFocus ? 'lbl-strong' : 'lbl-small';
        const text = svgEl('text', {
          class: `${cls} fade`, x: left - 4, y: rowY(lo) + 4, 'text-anchor': 'end',
        }, labels);
        if (isFocus && textWidth(info.name, cls) > room) {
          twoLines(info.name, cls).forEach((line, k) => {
            svgEl('tspan', {
              x: left - 4, y: fixed(rowY(lo) + (k ? 11 : -2), 1), text: fitLabel(line, room, cls),
            }, text);
          });
        } else {
          text.textContent = fitLabel(info.name, room, cls);
        }
        svgEl('title', { text: `${info.name} (${info.count} answers)` }, text);
        labelEls.set(lo, text);
      });
    }

    // Narrow screens have no row names, so the followed LO is named above its row.
    const focusName = svgEl('text', {
      class: 'lbl-strong halo fade', x: 8, y: rowY(first.lo) - rowH / 2 - 6, opacity: 0,
      text: fitLabel(loInfo.get(first.lo).name, width - 16, 'lbl-strong'),
    }, svg);

    const dotLayer = svgEl('g', {}, svg);
    dots.forEach((dot) => {
      dot.el = svgEl('circle', {
        class: dot.right ? 'dot-right' : 'dot-wrong',
        cx: dot.dateX, cy: dot.dateY, r: dot.r,
      }, dotLayer);
      dot.cur = null;
    });

    // Step 1 names the one answer. Wide: above the chart, with a short leader line.
    // Narrow: on the dot's own row, right of the dot (the row's name sits above it).
    const note0 = svgEl('g', { class: 'fade', opacity: 0 }, svg);
    const long0 = `${longDate(first.date)}, question ${first.question} (wrong)`;
    const short0 = `${shortDate(first.date)}, question ${first.question} (wrong)`;
    if (narrow) {
      const nx = firstDot.dateX + firstDot.r * 2 + 6;
      svgEl('text', {
        class: 'lbl halo', x: nx, y: firstDot.dateY + 4,
        text: fitLabel(short0, width - nx - 4, 'lbl'),
      }, note0);
    } else {
      const noteX = firstDot.dateX + 12;
      const room = width - noteX - 4;
      svgEl('line', {
        class: 'axisline', x1: firstDot.dateX + 5, y1: firstDot.dateY - 5, x2: noteX - 2, y2: top - 18,
      }, note0);
      svgEl('text', {
        class: 'lbl halo', x: noteX, y: top - 20,
        text: textWidth(long0, 'lbl') <= room ? long0 : fitLabel(short0, room, 'lbl'),
      }, note0);
    }

    const note3 = svgEl('g', { class: 'fade', opacity: 0 }, svg);
    const groupMid = (from, to) => (focusDots[from].seqX + focusDots[to].seqX) / 2;
    const dayLabel = (date, count) => (narrow ? shortDate(date) : `${longDate(date)}, ${count} answers`);
    svgEl('text', {
      class: 'lbl-small', x: groupMid(0, splitAt - 1), y: seqY - 22, 'text-anchor': 'middle',
      text: dayLabel(focusDots[0].date, splitAt),
    }, note3);
    svgEl('text', {
      class: 'lbl-small', x: groupMid(splitAt, focusDots.length - 1), y: seqY - 22, 'text-anchor': 'middle',
      text: dayLabel(focusDots[splitAt].date, focusDots.length - splitAt),
    }, note3);
    svgEl('text', { class: 'tick', x: focusDots[0].seqX, y: seqY + seqR + 16, 'text-anchor': 'middle', text: '1' }, note3);
    svgEl('text', {
      class: 'tick', x: focusDots[focusDots.length - 1].seqX, y: seqY + seqR + 16, 'text-anchor': 'middle',
      text: String(focusDots.length),
    }, note3);
    svgEl('text', {
      class: 'lbl-strong', x: (seqLeft + seqRight) / 2, y: seqY + seqR + 46, 'text-anchor': 'middle',
      text: `${rightCount} of ${focusDots.length} right`,
    }, note3);
    svgEl('text', {
      class: 'lbl-small', x: (seqLeft + seqRight) / 2, y: seqY - 52, 'text-anchor': 'middle',
      text: loInfo.get(first.lo).name,
    }, note3);

    parts = { band, axis, labelEls, focusName, note0, note3, narrow };
    render(step, false);
  }

  function targetFor(dot, s) {
    const isFocus = dot.lo === first.lo;
    if (s === 0) {
      return dot === firstDot
        ? { x: dot.dateX, y: dot.dateY, r: dot.r * 2, o: 1 }
        : { x: dot.dateX, y: dot.dateY, r: dot.r, o: 0 };
    }
    if (s === 1) return { x: dot.dateX, y: dot.dateY, r: dot.r, o: 1 };
    if (s === 2) return { x: dot.dateX, y: dot.dateY, r: dot.r, o: isFocus ? 1 : 0.16 };
    return isFocus
      ? { x: dot.seqX, y: dot.seqY, r: dot.seqR, o: 1 }
      : { x: dot.dateX, y: dot.dateY, r: dot.r, o: 0 };
  }

  function setDot(dot, v) {
    dot.el.setAttribute('cx', fixed(v.x, 2));
    dot.el.setAttribute('cy', fixed(v.y, 2));
    const stroke = dot.right ? 0 : clamp(v.r * 0.28, 1, 2);
    dot.el.setAttribute('r', fixed(Math.max(0.5, v.r - stroke / 2), 2));
    if (!dot.right) dot.el.setAttribute('stroke-width', fixed(stroke, 2));
    dot.el.setAttribute('opacity', fixed(v.o, 3));
    dot.cur = v;
  }

  function render(s, animated) {
    if (!parts) return;
    const { band, axis, labelEls, focusName, note0, note3, narrow } = parts;
    axis.setAttribute('opacity', s === 3 ? 0 : 1);
    band.setAttribute('opacity', s === 2 ? 1 : 0);
    note0.setAttribute('opacity', s === 0 ? 1 : 0);
    note3.setAttribute('opacity', s === 3 ? 1 : 0);
    // Narrow screens name the followed LO in the steps that point at its row.
    focusName.setAttribute('opacity', narrow && (s === 0 || s === 2) ? 1 : 0);
    // Row names stay at full strength (fading them made them too faint to read); the bold
    // name and the shaded row mark the followed LO.
    labelEls.forEach((el) => el.setAttribute('opacity', s === 3 ? 0 : 1));
    const targets = dots.map((dot) => targetFor(dot, s));
    if (!animated || reducedMotion()) {
      dots.forEach((dot, i) => setDot(dot, targets[i]));
      return;
    }
    const starts = dots.map((dot, i) => dot.cur || targets[i]);
    animate(750, (t) => {
      dots.forEach((dot, i) => {
        const a = starts[i];
        const b = targets[i];
        setDot(dot, { x: lerp(a.x, b.x, t), y: lerp(a.y, b.y, t), r: lerp(a.r, b.r, t), o: lerp(a.o, b.o, t) });
      });
    });
  }

  scrolly(container, (s) => {
    step = s;
    render(s, true);
  });
  onResize(host, draw);

  // Table twin, placed after the scrolly so it is never stuck under the sticky chart.
  container.after(tableView('Show the numbers behind Figure 4', [{
    label: "Student 3920's answers by LO",
    caption: `Student 3920's ${dots.length} answers in the 2019 to 2020 school year, by LO`,
    head: ['LO', 'Answers', 'Right', 'Days answered'],
    rows: loOrder.map((lo) => {
      const mine = dots.filter((dot) => dot.lo === lo);
      const days = [...new Set(mine.map((dot) => dot.date))].map(shortDate).join(', ');
      return [loInfo.get(lo).name, String(mine.length), String(mine.filter((dot) => dot.right).length), days];
    }),
  }], 'table-view l-body'));
}

/* ---------- Figure 5: the Brier score ---------- */

export function initBrier() {
  const input = document.getElementById('brier-guess');
  if (!input) return;
  const out = document.getElementById('brier-guess-out');
  const sqRight = document.getElementById('sq-right');
  const sqWrong = document.getElementById('sq-wrong');
  const mathRight = document.getElementById('brier-right-math');
  const mathWrong = document.getElementById('brier-wrong-math');
  const readout = document.getElementById('brier-readout');
  const curve = document.getElementById('brier-curve');
  const chips = [...document.querySelectorAll('#fig-brier [data-guess]')];

  // Penalty curves for every guess (fixed 300 x 200 drawing that scales).
  const m = { left: 38, right: 18, top: 14, bottom: 34 };
  const x = scaleLinear([0, 1], [m.left, 300 - m.right]);
  const y = scaleLinear([0, 1], [200 - m.bottom, m.top]);
  [0, 0.25, 0.5, 0.75, 1].forEach((v) => {
    svgEl('line', { class: 'gridline', x1: m.left, x2: 300 - m.right, y1: y(v), y2: y(v) }, curve);
    svgEl('text', { class: 'tick', x: m.left - 6, y: y(v) + 4, 'text-anchor': 'end', text: v === 0 ? '0' : String(v) }, curve);
  });
  [0, 0.5, 1].forEach((v) => {
    svgEl('text', { class: 'tick', x: x(v), y: 200 - m.bottom + 16, 'text-anchor': 'middle', text: `${v * 100}%` }, curve);
  });
  svgEl('text', { class: 'axis-title', x: (m.left + 300 - m.right) / 2, y: 198, 'text-anchor': 'middle', text: 'guess' }, curve);
  const samples = Array.from({ length: 51 }, (_, i) => i / 50);
  svgEl('path', { class: 'line s-ink', d: linePath(samples.map((p) => [x(p), y((1 - p) ** 2)])) }, curve);
  svgEl('path', { class: 'line s-base', d: linePath(samples.map((p) => [x(p), y(p ** 2)])) }, curve);
  // The guide line goes in first, so the labels (with their halo) sit on top of it.
  const guide = svgEl('line', { class: 'axisline', y1: m.top, y2: 200 - m.bottom }, curve);
  // Labels sit above the high end of each curve, clear of both lines.
  svgEl('text', { class: 'lbl halo', x: x(0.06) + 8, y: y(0.93), text: 'if right' }, curve);
  svgEl('text', { class: 'lbl halo', x: x(0.94) - 8, y: y(0.93), 'text-anchor': 'end', text: 'if wrong' }, curve);
  const markRight = svgEl('circle', { r: 5, class: 'dot-right ring' }, curve);
  const markWrong = svgEl('circle', { r: 4.25, class: 'open s-ink' }, curve);

  function update() {
    const value = Number(input.value);
    const p = value / 100;
    const costRight = (1 - p) ** 2;
    const costWrong = p ** 2;
    out.textContent = `${value}%`;
    input.setAttribute('aria-valuetext', `${value}%`);
    // The preset that matches the slider shows as pressed.
    chips.forEach((chip) => chip.setAttribute('aria-pressed', String(Number(chip.dataset.guess) === value)));
    input.style.setProperty('--control-value', input.value);
    input.style.setProperty('--attr-min', input.min);
    input.style.setProperty('--attr-max', input.max);

    const side = 120;
    const a = (1 - p) * side;
    const b = p * side;
    sqRight.setAttribute('x', 0);
    sqRight.setAttribute('y', fixed(side - a, 2));
    sqRight.setAttribute('width', fixed(a, 2));
    sqRight.setAttribute('height', fixed(a, 2));
    sqWrong.setAttribute('x', 0);
    sqWrong.setAttribute('y', fixed(side - b, 2));
    sqWrong.setAttribute('width', fixed(b, 2));
    sqWrong.setAttribute('height', fixed(b, 2));

    mathRight.textContent = `(1 - ${p.toFixed(2)})² = ${costRight.toFixed(3)}`;
    mathWrong.textContent = `(${p.toFixed(2)} - 0)² = ${costWrong.toFixed(3)}`;
    readout.textContent = value === 50
      ? 'A guess of 50% costs 0.250 either way.'
      : `A guess of ${value}% costs ${costRight.toFixed(3)} if the student is right and ${costWrong.toFixed(3)} if they are wrong.`;

    guide.setAttribute('x1', x(p));
    guide.setAttribute('x2', x(p));
    markRight.setAttribute('cx', x(p));
    markRight.setAttribute('cy', y(costRight));
    markWrong.setAttribute('cx', x(p));
    markWrong.setAttribute('cy', y(costWrong));
  }

  input.addEventListener('input', update);
  chips.forEach((chip) => {
    chip.addEventListener('click', () => {
      input.value = chip.dataset.guess;
      update();
    });
  });
  update();
}
