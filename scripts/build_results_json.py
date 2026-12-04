"""Copy the notebook's result tables into site/data/results.json.

    python3 site/scripts/build_results_json.py [RESULTS_DIR]

RESULTS_DIR is a copy of the notebook's results/ folder from the full tested run (it defaults to
the author's local copy). Every number on the page's result charts comes from
these CSV files, at full precision; the page rounds them to 4 decimals for display.

The Python course part holds ONLY aggregate numbers (Brier scores, t values, p-values, counts and
shares). The private answer file is never read here.
"""

import csv
import json
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.normpath(os.path.join(HERE, "..", "data", "results.json"))
RESULTS = sys.argv[1] if len(sys.argv) > 1 else os.path.expanduser(
    "~/random/bogart-final/inputs/results_snapshot")

# Summary facts about the Python course, copied from the notebook's printed output (last cell).
# Aggregates only. On all 8 units BKT's best setting used learn 0.05 and guess 0.5, and 6 of the
# 8 picked the corner setting below.
PYTHON_COURSE = {
    "answers": 20704,
    "students": 589,
    "questions": 84,
    "units": 8,
    "share_right_text": "86.8%",
    "best_M": 5.5,
    "best_Q": 7.25,
    "bkt_edge_units": 6,
    "bkt_edge_setting": {"start": 0.5, "learn": 0.05, "slip": 0.1, "guess": 0.5},
}


def read(name):
    with open(os.path.join(RESULTS, name), newline="") as f:
        return list(csv.DictReader(f))


def number(text):
    return float(text) if text not in ("", None) else None


both = read("brier_eedi_vs_ppp.csv")
eedi = {row["Model"]: float(row["Eedi math"]) for row in both}
python = {row["Model"]: float(row["Python course"]) for row in both}

extra = {row["Model"]: float(row["Brier"]) for row in read("brier_everything.csv")}
combined = {row["Model"]: float(row["Brier"]) for row in read("brier_combined.csv")}
eedi_extra = {
    "Always 50%": extra["Always 50%"],
    "Last answer": extra["Last answer"],
    "Student + LO, M=2": extra["Student + LO, M=2"],
    "Student + LO, M=5": extra["Student + LO, M=5"],
    "Student + LO, M=10": extra["Student + LO, M=10"],
    "Student + LO + earlier confidence": combined["Student + LO + earlier Conf (no peek), M=4.5, C=1.25"],
    "Student + LO + this answer's confidence (peeks)": extra["Student + LO + Conf (peeks), best M=4.5, C=4.25"],
}


def better(table):
    base = table["Always guess the share right"]
    return {name: round(100 * (1 - value / base), 1) for name, value in table.items()
            if name != "Always guess the share right"}


def significance(name):
    rows = []
    for row in read(name):
        rows.append({
            "comparison": row["Comparison"],
            "first_brier": float(row["First Brier"]),
            "second_brier": float(row["Second Brier"]),
            "gap": float(row["Gap"]),
            "t": float(row["t"]),
            "p": row["p"],
        })
    return rows


levels = read("brier_lo_comparison.csv")
lo_levels = {
    "columns": [c for c in levels[0].keys() if c != "Model"],
    "rows": [[row["Model"]] + [float(row[c]) for c in levels[0].keys() if c != "Model"] for row in levels],
}
confidence = read("brier_confidence.csv")
accuracy = read("confidence_accuracy.csv")

result = {
    "note": "Copied from the notebook's results/ CSV files (full tested run).",
    "eedi": {"brier": eedi, "extra": eedi_extra, "pct_better_than_share": better(eedi)},
    "python_course": {"brier": python, "pct_better_than_share": better(python), "facts": PYTHON_COURSE},
    "significance": {
        "eedi_vs_paper": significance("significance_vs_paper.csv"),
        "eedi_combined": significance("significance_combined.csv"),
        "python_course": significance("significance_ppp.csv"),
    },
    "lo_levels": lo_levels,
    "confidence": {
        "blend_with_rating": [[row["Model"], number(row["All answers"]), number(row["Rated answers only"])]
                              for row in confidence],
        "share_right_by_rating": [[float(row["Confidence"]), float(row["IsCorrect"])] for row in accuracy],
    },
}

with open(OUT, "w") as f:
    json.dump(result, f, indent=1)
print("wrote", OUT)
for name in ("eedi", "python_course"):
    print(name, result[name]["pct_better_than_share"])
