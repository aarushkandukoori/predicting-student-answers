"""Copy the best-model search's summary into site/data/best_model.json (section 10).

    python3 site/scripts/build_best_model_json.py [BEST_MODEL_RESULTS_JSON]

BEST_MODEL_RESULTS_JSON is the search's summary file, best_model_results.json (it defaults to
the author's local copy). Every number in section 10 comes from it: the Brier scores and test
sizes from its "website" block, the "% lower than always guessing" values and test student
counts from its "results" block. The text below is the page's wording; the numbers in it are
copied from that file's text (headline, limits) and checked where the file has them as numbers.

The Python course part holds ONLY aggregate numbers (Brier scores, counts, p-values). No answer
file is read here. The search code itself is private and available on request.
"""

import json
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.normpath(os.path.join(HERE, "..", "data", "best_model.json"))
SRC = sys.argv[1] if len(sys.argv) > 1 else os.path.expanduser(
    "~/random/bogart-final/best_model_results.json")

with open(SRC) as f:
    source = json.load(f)
web = source["website"]
assert web["status"] == "final"

# Display names: the page calls PFA + Question "the main study's best model", and the course
# mixes use 8 and 20 models, so "all models" would not be right for every test set.
RENAME = {
    "Weighted mix of all models (best)": "Weighted mix of models (best)",
    "PFA + Question (poster's best)": "PFA + Question (main study's best)",
}

datasets = []
for shown, full in zip(web["datasets"], source["results"]):
    assert shown["test_answers"] == full["test_answers"]
    assert shown["baseline"]["brier"] == full["always_guess_brier"]
    models = []
    for model in shown["models"]:
        # The % lower printed in the results block for the same model (matched by its Brier
        # score). It was worked out from unrounded scores, so it can differ in the last digit
        # from one worked out from the rounded scores here.
        match = [m for m in full["models"] if abs(m["test_brier"] - model["brier"]) < 1e-12]
        assert len(match) == 1, (shown["name"], model["name"])
        models.append({
            "name": RENAME.get(model["name"], model["name"]),
            "brier": model["brier"],
            "pct_lower": match[0]["pct_lower_than_always_guessing"],
            "role": model["role"],
        })
    best = next(m for m in models if m["role"] == "best")
    poster = next(m for m in models if m["role"] == "poster")
    assert best["brier"] == full["best_model"]["test_brier"]
    assert poster["brier"] == full["poster_best_same_answers"]["test_brier"]
    datasets.append({
        "name": shown["name"],
        "split": shown["split"],
        "test_answers": shown["test_answers"],
        "test_students": full["test_students"],
        "baseline": shown["baseline"],
        "models": models,
    })

# The table note says p < 0.001 in all four test sets: check it.
assert {r["poster_best_same_answers"]["p"] for r in source["results"]} == {"< 0.001"}

out = {
    "status": "final",
    "updated": web["updated"],
    "note": ("Not shown on the page. Copied from best_model_results.json, the summary of the "
             "best-model search (its website block, with the % lower values and test student "
             "counts from its results block). The search code is private and available on "
             "request. Aggregate numbers only."),
    "headline": ("On Eedi students it never saw, the best model's Brier score was 0.173 (30% lower "
                 "than always guessing the share right), against 0.202 (18% lower) for PFA + "
                 "Question on the same students. On new Python course students it was 0.0791 "
                 "against 0.0835 (21% against 16% lower)."),
    "intro": ("After the main study, we searched for the most accurate model we could build, with a "
              "stricter test. Every model was fit on one part of the data, its settings were picked "
              "on a second part, and it was scored on a third part it never trained on. We tried "
              "over 100 models, from chess-style ratings for students and questions to boosted "
              "trees (hundreds of small yes-or-no trees, each one fixing the mistakes of the ones "
              "before it) and small neural nets that read each student's answers in order. The "
              "best was a weighted mix of many of these models, with the weights learned on the "
              "second part."),
    "caption": ("How much lower each model's Brier score is than always guessing the share right, "
                "on each test set. Teal - the best model from this search, a weighted mix of many "
                "models. Vermillion - the main study's best model (PFA + Question), scored on the "
                "same test answers. Gray - other models tried."),
    "table_note": ("In all four test sets the best model beat PFA + Question (p < 0.001, the paired "
                   "t-test from the main study, on each test student's total squared error)."),
    "datasets": datasets,
    "what_helped": [
        {"label": "Running counts in a tree model", "text": web["what_helped"][0]["text"]},
        {"label": "Ratings that update after every answer",
         "text": ("Elo-style ratings for each student, question and topic, with a floor for lucky "
                  "guesses on multiple choice, beat PFA + Question on their own (Eedi new students "
                  "0.180 against 0.202).")},
        {"label": "Recent answers and habits", "text": web["what_helped"][2]["text"]},
        {"label": "Reading answers in order", "text": web["what_helped"][3]["text"]},
        {"label": "Mixing models",
         "text": ("Mixing the models beat the best single model by a small but clear margin for new "
                  "students (0.002 on Eedi, 0.001 on the course) and by little or nothing for later "
                  "answers.")},
    ],
    "protocol": [
        *web["protocol"],
        # The thresholds are the search's own picks (params.min_rows of pfa_question_guarded in
        # best_model/results/results.jsonl): 3,000 on Eedi and 1,000 on the course for later
        # answers, 0 (a model for every LO) for new students.
        {"label": "The main study's best model, scored the same way",
         "text": ("PFA + Question was also fit without the test answers and scored on the same test "
                  "answers as the best model, so its numbers here differ from the rest of this page "
                  "(0.2042 on Eedi there, fit and scored on every answer). For later answers it fits "
                  "a separate model only for LOs with enough training answers (at least 3,000 on "
                  "Eedi and 1,000 on the course, picked on the second part), because LOs taught "
                  "late in the year have few of them.")},
    ],
    "limits": [
        {"label": "Small course test sets",
         "text": ("The Python course test sets are small (118 and 134 students), so differences "
                  "under about 0.002 are noise there. For later answers the best model ties the "
                  "tuned tree model (0.07419 against 0.07421).")},
        {"label": "One pick did not carry over",
         "text": ("On Eedi later answers, the way of mixing picked on the second part did slightly "
                  "worse on the test answers than simpler ways (0.18295 against 0.18242 for a mix "
                  "of the top 20 models). It is also less well calibrated there than the untuned "
                  "tree model (its chances sit a little further from how often students were "
                  "actually right).")},
        {"label": "A late change",
         "text": ("Two ways of mixing were added after a first run had already printed test "
                  "numbers. That changed both Eedi picks (new students 0.17302 to 0.17266, later "
                  "answers 0.18242 to 0.18295). The Python course picks stayed the same.")},
        {"label": "Same-minute answers on Eedi",
         "text": ("Eedi times are whole minutes, so the order of a student's answers inside one "
                  "minute is arbitrary, and an input that looks at the previous answer can "
                  "sometimes see one given later in that minute. The best model still beats PFA + "
                  "Question clearly on answers whose previous answer came in an earlier minute (by "
                  "0.025 for new students and 0.028 for later answers).")},
        {"label": "Complexity",
         "text": ("The Eedi mixes need all 68 or 69 models for each prediction (the course mixes "
                  "use 8 and 20). One untuned tree model gets most of the gain and is far simpler "
                  "to run and explain.")},
        {"label": "What a learner knows",
         "text": ("The mix only gives a chance of a right answer. The Elo-style rating models keep "
                  "a readable ability for each student on each topic, and they come within 0.007 "
                  "(Eedi) and 0.001 (course) of the mix on new students.")},
        {"label": "No model can predict exactly",
         "text": ("Students slip on questions they know, guess right on multiple choice, and learn "
                  "or forget between answers. Even a model that says 80% and is exactly right about "
                  "the odds still sees a miss 1 time in 5, so its Brier score averages 0.16.")},
    ],
}

text = json.dumps(out, indent=2, ensure_ascii=False) + "\n"
assert "\u2014" not in text and "\u2013" not in text, "no em or en dashes on the page"
with open(OUT, "w") as f:
    f.write(text)
print(f"wrote {OUT}")
