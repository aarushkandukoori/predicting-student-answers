# Do a Student's Past Answers on a Topic Predict Their Next One?

The project page for Aarush Kandukoori's 15-591 Independent Study (Fall 2026, School of Computer
Science, Carnegie Mellon University), advised by Dr. Chris Bogart. It walks through the whole
project as a scrolling article: the data, the Brier score, the simple models, question
difficulty, PFA and BKT, the results, the Python course, a search for the most accurate model,
and what it all means.

Address - https://aarushkandukoori.github.io/predicting-student-answers/

## What is in this folder

- `index.html` - the article.
- `css/style.css` - all styles.
- `js/` - small modules, one per group of figures (`story.js`, `models.js`, `results.js`,
  `further.js`), the page chrome (`nav.js`), shared helpers (`lib.js`) and the entry point
  (`main.js`). No third-party code. Every chart is hand-written SVG.
- `data/` - the numbers behind every figure. See `data/README.md`.
- `img/` - the Eedi example question, the poster preview, the social card and the favicon.
- `files/poster.pdf` and `files/report.pdf` - the poster and the final report.
- `scripts/` - the Python scripts that rebuild `data/`.
- `vendor/` - empty on purpose.
- `.nojekyll` - tells GitHub Pages to serve the files as they are.

It is plain static HTML, CSS and JavaScript with no build step. All paths are relative, so it
works from any folder on GitHub Pages.

## View it locally

The page loads its data with `fetch`, so serve it with a local server:

```sh
cd path/to/the/folder/that/holds/site
python3 -m http.server 8000
```

Then open http://localhost:8000/site/

To check section 10 with made-up numbers, put `site_dev/best_model.sample.json` next to `site/`
(it is kept out of `site/` on purpose, so it is never published), serve the folder that holds
both, and open http://localhost:8000/site/?sample. This only works on localhost.

## Section 10 and the report card

Both sit behind a flag in `index.html`, so the page never asks for a file that is not there and
the console stays clean. Both flags are on.

- `data/best_model.json` - the numbers for section 10, "Pushing further" (shape in
  `data/README.md`). The section shows because `section#further` has `data-ready="true"`. With
  `"false"` it stays hidden and the section numbers close up.
- `files/report.pdf` - the final report. Its download card shows because `#report-link` has
  `data-ready="true"`.

## Rebuild the data

```sh
# Notebook result tables -> data/results.json
python3 site/scripts/build_results_json.py

# Public Eedi files -> overview, timeline, sweeps, lo_questions, student_diffs
# (needs pandas, numpy, scipy and scikit-learn)
python3 site/scripts/compute_eedi_extras.py path/to/eedi/data

# The best-model search's summary (best_model_results.json) -> data/best_model.json
python3 site/scripts/build_best_model_json.py path/to/best_model_results.json
```

The second script reruns the notebook's models and stops unless every Brier score and t value
matches the notebook.

## Credits and data

- Eedi data - NeurIPS 2020 Education Challenge (Wang et al., 2020), CC BY-NC-ND 4.0. The example
  question image is Eedi's, shown with attribution.
- The Python course data is private. Only summary numbers appear on the page.
- The main project notebook and the best-model search code are private and available on
  request. The three scripts that rebuild `data/` are in `scripts/`.
