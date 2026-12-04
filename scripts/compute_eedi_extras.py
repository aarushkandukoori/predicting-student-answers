"""Aggregate Eedi numbers for the website's interactive figures.

Run it with a Python environment that has pandas, numpy, scipy and scikit-learn:

    python3 site/scripts/compute_eedi_extras.py [EEDI_DATA_DIR]

EEDI_DATA_DIR is the folder with the public Eedi files from the NeurIPS 2020 Education
Challenge, task 3/4 (it defaults to the author's local copy). The script reads ONLY those
public files. It never touches the Python course data.

The model code below is copied from the main notebook so the numbers line up with it. Before writing anything, the script checks its Brier scores and
t values against the notebook's printed results and stops if any of them differ.

It writes these files into site/data/:
    overview.json        counts, dates, answers per month, answers per student, the hero dot field,
                         and the example student's whole year (one public, anonymous Eedi id)
    sweeps.json          Brier score for every M (Student + LO) and every Q (Student + Question)
    lo_questions.json    each question's share answered right, grouped by learning objective (LO)
    student_diffs.json   per-student differences behind each paired t-test (histogram bins only)
    timeline.json        the example student's answers on one LO, with every model's guess before
                         each answer, plus that LO's fitted PFA weights and BKT settings

Memory: about 1.5 GB. Time: under a minute.
"""

import itertools
import json
import math
import os
import sys

import numpy as np
import pandas as pd
from scipy import stats
from sklearn.linear_model import LogisticRegression

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.normpath(os.path.join(HERE, "..", "data"))
DATA = sys.argv[1] if len(sys.argv) > 1 else os.path.expanduser("~/random/bogart-week1/data")

# Same settings as the notebook (cell 0).
START_GUESS = 0.25
VALUES_TO_TRY = np.arange(0, 15.01, 0.25)
BKT_START = [0.3, 0.5]
BKT_LEARN = [0, 0.01, 0.05]
BKT_SLIP = [0.1, 0.2, 0.3]
BKT_GUESS = [0.3, 0.4, 0.5]

# The notebook's printed results (notebook_outputs.txt / results_snapshot). Checked below.
EXPECTED_BRIER = {
    "student_avg": 0.25705100767883654,
    "class_avg": 0.24426856196440877,
    "question_avg": 0.22672476091794724,
    "student_lo": 0.22159787750770923,
    "student_question": 0.20810934534745562,
    "pfa": 0.2229414294298609,
    "bkt": 0.22400481417279308,
    "pfa_question": 0.20422720956729298,
    "bkt_question": 0.204474987255046,
    "guess_share": 0.2486063468504491,
}
EXPECTED_T = {
    ("student_lo", "pfa"): -11.813624615030337,
    ("student_lo", "bkt"): -27.65506937525071,
    ("student_question", "pfa"): -80.90842823264664,
    ("student_question", "bkt"): -67.8562580862055,
    ("student_question", "student_lo"): -58.22531394988553,
    ("pfa_question", "pfa"): -60.35401757195271,
    ("pfa_question", "student_question"): -25.015388963217283,
    ("bkt_question", "bkt"): -59.68481086662681,
    ("bkt_question", "student_question"): -26.762877595627117,
}
NAMES = {
    "student_avg": "Student average",
    "class_avg": "LO model",
    "question_avg": "Question model",
    "student_lo": "Student + LO",
    "student_question": "Student + Question",
    "pfa": "PFA",
    "bkt": "BKT",
    "pfa_question": "PFA + Question",
    "bkt_question": "BKT + Question",
}

# The example student for the timeline figures. Rule (picked before looking at any model):
# on the LO with the most answers (211, Adding and Subtracting Negative Numbers), among students
# with 20 to 30 answers on it, take the one whose share right is closest to the whole class's.
EXAMPLE_LO = 211
HERO_STUDENTS = 40
HERO_ANSWERS = 80


def say(*parts):
    print(*parts, flush=True)


# ----- load and prepare, as in notebook cells 1-3 -----
answers = pd.read_csv(f"{DATA}/train_data/train_task_3_4.csv",
                      usecols=["UserId", "QuestionId", "AnswerId", "IsCorrect"])
dates = pd.read_csv(f"{DATA}/metadata/answer_metadata_task_3_4.csv",
                    usecols=["AnswerId", "DateAnswered", "Confidence"])
questions = pd.read_csv(f"{DATA}/metadata/question_metadata_task_3_4.csv")
subjects = pd.read_csv(f"{DATA}/metadata/subject_metadata.csv", encoding="utf-8-sig")
subject_name = subjects.set_index("SubjectId")["Name"]

tags = questions["SubjectId"].str.strip("[]").str.split(",")
questions["Most specific LO"] = tags.str[-1].astype(int)

data = answers.merge(dates, on="AnswerId").merge(questions, on="QuestionId")
data = data.sort_values("DateAnswered")
data["rated"] = data["Confidence"].notna()
data["rating"] = (data["Confidence"] / 100).fillna(0)
say("Answers:", len(data))


def add_history(table, lo):
    table = table.assign(LO=table[lo])
    student = table.groupby(["UserId", "LO"])
    topic = table.groupby("LO")

    table["student_right"] = student["IsCorrect"].cumsum() - table["IsCorrect"]
    table["student_total"] = student.cumcount()
    table["class_right"] = topic["IsCorrect"].cumsum() - table["IsCorrect"]
    table["class_total"] = topic.cumcount()
    table["last_answer"] = student["IsCorrect"].shift().fillna(START_GUESS)

    table["student_avg"] = (table["student_right"] / table["student_total"]).fillna(START_GUESS)
    table["class_avg"] = (table["class_right"] / table["class_total"]).fillna(START_GUESS)
    return table


data = add_history(data, "Most specific LO")


def brier(table, guess):
    return ((guess - table["IsCorrect"]) ** 2).mean()


def blend(table, M):
    top = table["student_right"] + M * table["class_avg"]
    bottom = table["student_total"] + M
    return (top / bottom).fillna(START_GUESS)


# notebook cell 22
question = data.groupby("QuestionId")
data["question_right"] = question["IsCorrect"].cumsum() - data["IsCorrect"]
data["question_total"] = question.cumcount()
data["question_avg"] = (data["question_right"] / data["question_total"]).fillna(START_GUESS)


def blend_question(table, M, Q):
    top = table["student_right"] + M * table["class_avg"] + Q * table["question_avg"]
    bottom = table["student_total"] + M + Q
    return (top / bottom).fillna(START_GUESS)


# ----- sweeps over M and Q (notebook cells 10 and 24 take the minimum of these) -----
say("Sweeping M and Q ...")
sweep_M = [brier(data, blend(data, M)) for M in VALUES_TO_TRY]
sweep_Q = [brier(data, blend_question(data, 0, Q)) for Q in VALUES_TO_TRY]
best_M = float(VALUES_TO_TRY[int(np.argmin(sweep_M))])
best_Q = float(VALUES_TO_TRY[int(np.argmin(sweep_Q))])
say("best M", best_M, min(sweep_M), " best Q", best_Q, min(sweep_Q))
assert best_M == 4.5 and best_Q == 7.75, "best M or Q differs from the notebook"

data["student_lo"] = blend(data, best_M)
data["student_question"] = blend_question(data, 0, best_Q)

# ----- PFA and PFA + Question (notebook cells 13 and 28) -----
say("Fitting PFA ...")
data["student_wrong"] = data["student_total"] - data["student_right"]
data["pfa"] = 0.0
data["pfa_question"] = 0.0
pfa_weights = {}
for lo, rows in data.groupby("LO"):
    counts = rows[["student_right", "student_wrong"]]
    model = LogisticRegression().fit(counts, rows["IsCorrect"])
    data.loc[rows.index, "pfa"] = model.predict_proba(counts)[:, 1]
    features = rows[["student_right", "student_wrong", "question_avg"]]
    model_q = LogisticRegression().fit(features, rows["IsCorrect"])
    data.loc[rows.index, "pfa_question"] = model_q.predict_proba(features)[:, 1]
    if lo == EXAMPLE_LO:
        pfa_weights = {
            "intercept": float(model.intercept_[0]),
            "per_right": float(model.coef_[0][0]),
            "per_wrong": float(model.coef_[0][1]),
        }


# ----- BKT (notebook cells 14 and 25) -----
def bkt(start, learn, slip, guess):
    known = {}
    guesses = []
    for student, lo, correct in zip(data["UserId"], data["LO"], data["IsCorrect"]):
        k = known.get((student, lo), start)
        guesses.append(k * (1 - slip) + (1 - k) * guess)
        if correct:
            k = k * (1 - slip) / (k * (1 - slip) + (1 - k) * guess)
        else:
            k = k * slip / (k * slip + (1 - k) * (1 - guess))
        known[(student, lo)] = k + (1 - k) * learn
    return pd.Series(guesses, index=data.index)


say("Running BKT over 54 settings ...")
errors = {}
for setting in itertools.product(BKT_START, BKT_LEARN, BKT_SLIP, BKT_GUESS):
    squared_error = (bkt(*setting) - data["IsCorrect"]) ** 2
    errors[setting] = squared_error.groupby(data["LO"]).sum()
errors = pd.DataFrame(errors)
best_setting = errors.idxmin(axis=1)

data["bkt"] = 0.0
for setting in sorted(set(best_setting)):
    guesses = bkt(*setting)
    rows = data["LO"].isin(best_setting[best_setting == setting].index)
    data.loc[rows, "bkt"] = guesses[rows]
bkt_setting = dict(zip(["start", "learn", "slip", "guess"], map(float, best_setting[EXAMPLE_LO])))
say("Distinct BKT settings picked:", len(set(best_setting)), " example LO:", bkt_setting)

# notebook cell 29
data["bkt_question"] = 0.0
for lo, rows in data.groupby("LO"):
    features = rows[["bkt", "question_avg"]]
    model = LogisticRegression().fit(features, rows["IsCorrect"])
    data.loc[rows.index, "bkt_question"] = model.predict_proba(features)[:, 1]

# ----- check every Brier score against the notebook -----
found = {key: brier(data, data[key]) for key in NAMES}
found["guess_share"] = brier(data, data["IsCorrect"].mean())
for key, value in found.items():
    say(f"  {key:18s} {value:.17f}  notebook {EXPECTED_BRIER[key]:.17f}")
    assert math.isclose(value, EXPECTED_BRIER[key], rel_tol=0, abs_tol=1e-12), f"{key} differs"
say("All Brier scores match the notebook.")


# ----- per-student differences behind the paired t-tests (notebook cells 26 and 30) -----
def per_student(first, second):
    gap = (data[first] - data["IsCorrect"]) ** 2 - (data[second] - data["IsCorrect"]) ** 2
    return gap.groupby(data["UserId"]).sum()


def nice_ceiling(x):
    exponent = math.floor(math.log10(x))
    for step in (1, 2, 2.5, 5, 10):
        if step * 10 ** exponent >= x:
            return step * 10 ** exponent
    return 10 ** (exponent + 1)


comparisons = []
for (first, second), t_expected in EXPECTED_T.items():
    values = per_student(first, second)
    t, p = stats.ttest_1samp(values, 0)
    assert math.isclose(t, t_expected, rel_tol=0, abs_tol=1e-9), f"t for {first} vs {second} differs"
    edge = nice_ceiling(np.percentile(values.abs(), 99))
    bins = 48
    # Bars show only the students inside the chart; the rest are counted in beyond_edge_*.
    inside = values[(values >= -edge) & (values <= edge)]
    counts, edges = np.histogram(inside, bins=bins, range=(-edge, edge))
    comparisons.append({
        "first": NAMES[first],
        "second": NAMES[second],
        "students": int(len(values)),
        "mean": float(values.mean()),
        "sd": float(values.std(ddof=1)),
        "median": float(values.median()),
        "ci95": [float(values.mean() - 1.96 * values.std(ddof=1) / math.sqrt(len(values))),
                 float(values.mean() + 1.96 * values.std(ddof=1) / math.sqrt(len(values)))],
        "first_better": int((values < 0).sum()),
        "second_better": int((values > 0).sum()),
        "tied": int((values == 0).sum()),
        "t": float(t),
        "p_text": "< 0.001" if p < 0.001 else str(round(p, 3)),
        "edge": float(edge),
        "beyond_edge_low": int((values < -edge).sum()),
        "beyond_edge_high": int((values > edge).sum()),
        "bin_width": float(edges[1] - edges[0]),
        "counts": [int(c) for c in counts],
    })
say("All t values match the notebook.")

# ----- question difficulty inside each LO (notebook cell 23) -----
question_share = data.groupby(["LO", "QuestionId"])["IsCorrect"].agg(["mean", "size"])
lo_rows = []
for lo, group in question_share.groupby(level="LO"):
    shares = group["mean"]
    lo_rows.append({
        "lo": int(lo),
        "name": str(subject_name.get(lo, f"LO {lo}")),
        "answers": int(group["size"].sum()),
        "share_right": float(data.loc[data["LO"] == lo, "IsCorrect"].mean()),
        "gap": float(shares.max() - shares.min()),
        "questions": [[int(q), round(float(s), 4), int(n)]
                      for (_, q), s, n in zip(group.index, group["mean"], group["size"])],
    })
enough = [row["gap"] for row in lo_rows if len(row["questions"]) >= 5]
median_gap = float(np.median(enough))
say("LOs with 5+ questions:", len(enough), " median gap:", round(median_gap, 3))
assert len(enough) == 44 and round(median_gap, 3) == 0.479

# ----- the example student -----
lo_share = data.loc[data["LO"] == EXAMPLE_LO, "IsCorrect"].mean()
on_lo = data[data["LO"] == EXAMPLE_LO].groupby("UserId")["IsCorrect"].agg(["size", "mean"])
pool = on_lo[(on_lo["size"] >= 20) & (on_lo["size"] <= 30)].copy()
pool["distance"] = (pool["mean"] - lo_share).abs()
example_student = int(pool.sort_values(["distance"], kind="stable").index[0])
say("Example student:", example_student, "on LO", EXAMPLE_LO)

mine = data[(data["UserId"] == example_student) & (data["LO"] == EXAMPLE_LO)]
final_share = data.groupby("QuestionId")["IsCorrect"].mean()
timeline_rows = []
for i, row in enumerate(mine.itertuples(index=False)):
    timeline_rows.append({
        "n": i + 1,
        "date": str(row.DateAnswered)[:16],
        "question": int(row.QuestionId),
        "right": int(row.IsCorrect),
        "student_right": int(row.student_right),
        "student_total": int(row.student_total),
        "class_avg": round(float(row.class_avg), 6),
        "question_avg": round(float(row.question_avg), 6),
        "question_share_final": round(float(final_share[row.QuestionId]), 4),
        "guess": {key: round(float(getattr(row, key)), 6) for key in NAMES},
        "last_answer": float(row.last_answer),
    })

example_brier = {NAMES[key]: float(((mine[key] - mine["IsCorrect"]) ** 2).mean()) for key in NAMES}

timeline = {
    "note": "One real Eedi student (anonymous id from the public data) on one learning objective. "
            "Every guess was made before that answer, from earlier answers only.",
    "student": example_student,
    "lo": EXAMPLE_LO,
    "lo_name": str(subject_name[EXAMPLE_LO]),
    "lo_share_right": float(lo_share),
    "selection_rule": "On the LO with the most answers, among students with 20 to 30 answers on it, "
                      "the one whose share right is closest to the whole class's.",
    "best_M": best_M,
    "best_Q": best_Q,
    "start_guess": START_GUESS,
    "pfa_weights": pfa_weights,
    "bkt_setting": bkt_setting,
    "brier_for_this_student": example_brier,
    "answers": timeline_rows,
}

# The example student's whole school year (all LOs), for the data section.
year = data[data["UserId"] == example_student]
year_rows = [[str(d)[:10], int(lo), int(c)] for d, lo, c in zip(year["DateAnswered"], year["LO"], year["IsCorrect"])]
first = mine.iloc[0]
answer_meta = pd.read_csv(f"{DATA}/train_data/train_task_3_4.csv",
                          usecols=["AnswerId", "CorrectAnswer", "AnswerValue"]).set_index("AnswerId")
example_answer = {
    "student": example_student,
    "question": int(first["QuestionId"]),
    "lo": EXAMPLE_LO,
    "lo_name": str(subject_name[EXAMPLE_LO]),
    "date": str(first["DateAnswered"])[:16],
    "picked": "ABCD"[int(answer_meta.loc[first["AnswerId"], "AnswerValue"]) - 1],
    "correct": "ABCD"[int(answer_meta.loc[first["AnswerId"], "CorrectAnswer"]) - 1],
    "right": int(first["IsCorrect"]),
    "confidence": None if pd.isna(first["Confidence"]) else int(first["Confidence"]),
    "subject_path": [str(subject_name.get(int(s), s)) for s in
                     questions.loc[questions["QuestionId"] == first["QuestionId"], "SubjectId"]
                     .iloc[0].strip("[]").split(",")],
}

# ----- overview numbers -----
month = pd.to_datetime(data["DateAnswered"]).dt.to_period("M").astype(str)
per_month = data.groupby(month).size()
per_student_count = data.groupby("UserId").size()
hist_counts, hist_edges = np.histogram(per_student_count, bins=np.arange(0, 901, 50))

rng = np.random.default_rng(2020)
long_enough = per_student_count[per_student_count >= HERO_ANSWERS].index.to_numpy()
hero_ids = rng.choice(long_enough, size=HERO_STUDENTS, replace=False)
hero_rows = []
for uid in hero_ids:
    bits = data.loc[data["UserId"] == uid, "IsCorrect"].head(HERO_ANSWERS)
    hero_rows.append("".join(str(int(b)) for b in bits))

overview = {
    "answers": int(len(data)),
    "students": int(data["UserId"].nunique()),
    "questions": int(data["QuestionId"].nunique()),
    "los": int(data["LO"].nunique()),
    "first_date": str(data["DateAnswered"].min())[:10],
    "last_date": str(data["DateAnswered"].max())[:10],
    "share_right": float(data["IsCorrect"].mean()),
    "share_rated": float(data["rated"].mean()),
    "answers_per_month": [[m, int(n)] for m, n in per_month.items()],
    "answers_per_student": {
        "median": float(per_student_count.median()),
        "min": int(per_student_count.min()),
        "max": int(per_student_count.max()),
        "bin_edges": [int(e) for e in hist_edges],
        "counts": [int(c) for c in hist_counts],
    },
    "hero": {
        "note": f"{HERO_STUDENTS} randomly picked students with {HERO_ANSWERS}+ answers; "
                f"their first {HERO_ANSWERS} answers in time order (1 = right, 0 = wrong).",
        "rows": hero_rows,
        "share_right": float(np.mean([int(b) for row in hero_rows for b in row])),
    },
    "example_answer": example_answer,
    "example_year": {
        "student": example_student,
        "los": [[int(lo), str(subject_name.get(lo, lo)), int(n)] for lo, n in
                year.groupby("LO").size().sort_values(ascending=False).items()],
        "answers": year_rows,
    },
}

sweeps = {
    "values": [float(v) for v in VALUES_TO_TRY],
    "student_lo": [float(v) for v in sweep_M],
    "student_question": [float(v) for v in sweep_Q],
    "best_M": best_M,
    "best_Q": best_Q,
    "student_average": found["student_avg"],
    "lo_model": found["class_avg"],
    "question_model": found["question_avg"],
}

lo_questions = {
    "note": "Share of all answers that were right, for each question, grouped by LO.",
    "median_gap_5plus": median_gap,
    "los_5plus": len(enough),
    "los": sorted(lo_rows, key=lambda row: -row["answers"]),
}

student_diffs = {
    "note": "Each student's total squared error under the first model minus under the second "
            "(summed over all of that student's answers). Negative = the first model did better. "
            "Only histogram counts are stored.",
    "comparisons": comparisons,
}

os.makedirs(OUT, exist_ok=True)
for name, payload in [("overview", overview), ("sweeps", sweeps), ("lo_questions", lo_questions),
                      ("student_diffs", student_diffs), ("timeline", timeline)]:
    with open(os.path.join(OUT, f"{name}.json"), "w") as f:
        json.dump(payload, f, separators=(",", ":"))
    say("wrote", name)
