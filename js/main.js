// Entry point: loads the small data files and starts every figure.
// Each figure starts on its own, so one problem never blanks the whole page.
import { loadJSON } from './lib.js';
import { initCounters, initReportLink, initScrollRegions, initScrollspy, initTopbar } from './nav.js';
import { initBrier, initHero, initYear } from './story.js';
import { initDifficulty, initM, initPfaBkt, initQuestionModels, initSimple } from './models.js';
import { initCombine, initConfidence, initPython, initResults, initSure } from './results.js';
import { initFurther } from './further.js';

document.documentElement.classList.add('js');

function run(name, start) {
  try {
    const result = start();
    if (result && typeof result.catch === 'function') {
      result.catch((error) => console.error(`[${name}]`, error));
    }
  } catch (error) {
    console.error(`[${name}]`, error);
  }
}

run('topbar', initTopbar);
run('scrollspy', initScrollspy);
run('counters', initCounters);
run('scroll-regions', initScrollRegions); // tables that fit lose their tab stop
run('report', initReportLink);
run('further', initFurther);
run('brier', initBrier);

const [overview, timeline, sweeps, loQuestions, diffs, results] = await Promise.all([
  'data/overview.json',
  'data/timeline.json',
  'data/sweeps.json',
  'data/lo_questions.json',
  'data/student_diffs.json',
  'data/results.json',
].map((url) => loadJSON(url)));

run('hero', () => initHero(overview));
run('year', () => initYear(overview));
run('simple', () => initSimple(timeline, results));
run('m-slider', () => initM(sweeps));
run('difficulty', () => initDifficulty(loQuestions));
run('question-models', () => initQuestionModels(timeline, sweeps));
run('pfa-bkt', () => initPfaBkt(timeline));
run('results', () => initResults(results));
run('sure', () => initSure(diffs));
run('combine', () => initCombine(results));
run('python', () => initPython(results));
run('confidence', () => initConfidence(results));
