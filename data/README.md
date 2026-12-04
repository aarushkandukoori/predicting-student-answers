# Data files behind the page

Every number on the page comes from one of these files. They hold only aggregates or rows from
the public Eedi data. Nothing row-level from the Python course is here, or anywhere in the site.

| File | What it holds | Made by |
|---|---|---|
| `results.json` | Brier scores of every model on both datasets, % lower than always guessing the share right, every paired t-test, the topic-level table and the confidence tables. Full precision; the page rounds for display. | `scripts/build_results_json.py`, which copies the notebook's `results/` CSV files (full tested run). Python course numbers are aggregates only. |
| `overview.json` | Size of the Eedi data, answers per month and per student, the 40 x 80 grid of right and wrong answers in Figure 1, the example answer (Figure 3) and that student's school year (Figure 4). | `scripts/compute_eedi_extras.py` (public Eedi files only) |
| `timeline.json` | Student 3920's 23 answers on Adding and Subtracting Negative Numbers, with every model's guess before each answer, the fitted PFA weights and BKT setting for that LO. | `scripts/compute_eedi_extras.py` |
| `sweeps.json` | Brier score of Student + LO for every M from 0 to 15 (steps of 0.25), and of Student + Question for every Q. | `scripts/compute_eedi_extras.py` |
| `lo_questions.json` | Share of answers right for every Eedi question, grouped by LO (Figure 8). | `scripts/compute_eedi_extras.py` |
| `student_diffs.json` | For each pair of models, the histogram of per-student differences in total squared error, with counts, mean, 95% CI and the t value (Figure 12). | `scripts/compute_eedi_extras.py` |
| `best_model.json` | Section 10, "Pushing further" - the best-model search's test Brier scores on four test sets (new students and later answers, on Eedi and the Python course), % lower than always guessing the share right, test sizes, and the section's text. Aggregates only. | `scripts/build_best_model_json.py`, which copies the search's summary file, `best_model_results.json` (the search code is private and available on request) |

`scripts/compute_eedi_extras.py` copies the notebook's model code, reruns it on the public Eedi
files, and stops with an error unless every Brier score and t value matches the notebook. Run it
with a Python environment that has pandas, numpy, scipy and scikit-learn:
`python3 site/scripts/compute_eedi_extras.py path/to/eedi/data`. It needs about 1.5 GB of memory
and under a minute.

## Section 10 - `best_model.json`

Section 10, "Pushing further", shows only while `section#further` in `index.html` has
`data-ready="true"` (it does now; with `"false"` the page never asks for the file, so the console
stays clean). The section, its contents entry, Table 3, the chart and its table then appear on
their own. If the file does not match the shape below, the section stays hidden and the console
shows one warning.

```json
{
  "status": "final",
  "updated": "2026-12-08",
  "headline": "One plain sentence with the main result.",
  "intro": "Optional. Replaces the first paragraph of the section.",
  "caption": "Optional. Replaces the figure caption.",
  "table_note": "Optional. One sentence under Table 3.",
  "datasets": [
    {
      "name": "Eedi math",
      "split": "last 20% of answers in time order",
      "test_answers": 276545,
      "test_students": 3061,
      "baseline": { "name": "Always guess the share right", "brier": 0.2492 },
      "models": [
        { "name": "PFA + Question (main study's best)", "brier": 0.2061, "role": "poster" },
        { "name": "Another model we tried", "brier": 0.2079, "role": "tried" },
        { "name": "Best: the new model", "brier": 0.1979, "pct_lower": 20.6, "role": "best" }
      ]
    }
  ],
  "what_helped": [
    { "label": "Short label", "text": "One sentence on what helped." }
  ],
  "protocol": [
    { "label": "Split", "text": "One sentence on how the test was kept honest." }
  ],
  "limits": [
    { "label": "Short label", "text": "One sentence on a limit." }
  ]
}
```

Rules:

- `status` must be `"final"` for the real site. `"sample"` is shown only on `localhost`,
  `127.0.0.1` or `[::1]`, never on the published page.
- `datasets` needs at least one entry. Each needs `name`, `baseline.brier` and at least one model
  with `name` and `brier`. `split`, `test_answers`, `test_students`, `pct_lower`, `intro`,
  `caption`, `headline`, `table_note`, `what_helped`, `protocol` and `limits` are optional, and
  `note` is never shown.
- `role` colors the bar: `"best"` = teal (ours), `"poster"` = vermillion (the main study's best
  model, PFA + Question, the poster's best), `"tried"` or anything else = gray.
- Table 3 puts the `"best"` and `"poster"` models of each test set on one row. It is left out
  unless every test set has both.
- "% lower than always guessing the share right" is `pct_lower` when given (the real file copies
  it from the search's results, worked out from unrounded scores), otherwise
  `100 * (1 - brier / baseline.brier)`. Either way, give every Brier score on the same test
  answers as its baseline.
- The tables show each Brier score with 5 decimals, as stored, so no value is rounded twice
  (the real file stores 5 decimals).
- Text is inserted as plain text (never as HTML), and em or en dashes are turned into hyphens.
- Python course numbers must be aggregates only (Brier scores, counts, shares, p-values).

A sample file with made-up numbers in this shape is kept outside the site, in
`site_dev/best_model.sample.json` next to `site/`, so it is never published. To preview the
layout with it, serve the folder that holds both and open `http://localhost:PORT/site/?sample`
(this works only on localhost).
