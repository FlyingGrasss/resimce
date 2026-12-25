"""Scores the trained model on the sheet that two students labelled by hand."""

import argparse
import csv
import json
import pickle
import sys
from collections import Counter
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import common as c  # noqa: E402
from model import macro_f1  # noqa: E402
from sklearn.metrics import accuracy_score, cohen_kappa_score, f1_score  # noqa: E402

NAMES = {s["name"].casefold(): s["id"] for s in c.SENSES["senses"]} | {s: s for s in c.SENSE_IDS}


def read_sheet(path):
    data = path.read_bytes()
    try:
        text = data.decode("utf-8-sig")
    except UnicodeDecodeError:
        text = data.decode("cp1254")  # Older Excel "CSV" saves in Turkey. Only the ids and labels matter.
    lines = text.splitlines(keepends=True)
    delimiter = max(";,\t", key=lines[0].count)
    return list(csv.DictReader(lines, delimiter=delimiter))


def clean(value, row_id, problems):
    value = (value or "").strip().casefold()
    if value and value not in NAMES:
        problems.append(f"{row_id}: {value!r}")
    return NAMES.get(value)


def main():
    c.utf8_output()
    parser = argparse.ArgumentParser()
    parser.add_argument("sheet", type=Path, nargs="?", default=c.GOLD / "gold_blank.csv")
    parser.add_argument("--rows", type=Path, default=c.WORK / "gold_rows.jsonl")
    parser.add_argument("--model", type=Path, default=c.WORK / "model")
    args = parser.parse_args()

    source = {"g" + r["id"]: r for r in c.read_jsonl(args.rows)}
    problems, both, unknown = [], [], 0
    for line in read_sheet(args.sheet):
        row = source.get(line["id"])
        unknown += row is None
        a = clean(line["etiketleyen_1"], line["id"], problems)
        b = clean(line["etiketleyen_2"], line["id"], problems)
        if row and a and b:
            both.append((row, a, b))
    if problems or unknown:
        sys.exit(f"Fix the sheet first. Unknown ids: {unknown}. Labels not in LABELS.md:\n" + "\n".join(problems))
    if len(both) < 2:
        sys.exit("No row has a label from both people yet.")

    first, second = [a for _, a, _ in both], [b for _, _, b in both]
    agreed = [(row, a) for row, a, b in both if a == b]
    kappa = cohen_kappa_score(first, second) if len(set(first + second)) > 1 else None
    print(f"labelled by both {len(both)}  same label {len(agreed)} ({len(agreed) / len(both):.1%})  "
          f"Cohen kappa {'undefined' if kappa is None else f'{kappa:.3f}'}")
    if not agreed:
        sys.exit("The two people never agree; there is nothing to score.")

    with open(args.model / "model.pkl", "rb") as f:
        saved = pickle.load(f)
    rows, truth = [r for r, _ in agreed], [t for _, t in agreed]
    predictions = {
        "model": saved["model"].predict(rows),
        "baseline_global_majority": [saved["global"]] * len(rows),
        "baseline_emoji_majority": [saved["emoji"].get(r["emojiId"], saved["global"]) for r in rows],
    }
    silver = {d["id"]: d["sense"] for d in c.read_jsonl(c.WORK / "gold_silver.jsonl")}
    if all(silver.get(r["id"]) for r in rows):
        predictions["silver_labeller"] = [silver[r["id"]] for r in rows]

    result = {"both": len(both), "agreed": len(agreed), "kappa": kappa, "scores": {}}
    print("Scores on rows where both people agree (disputed rows are left out, so this is the easier part):")
    for name, p in predictions.items():
        result["scores"][name] = {"macro_f1": macro_f1(truth, p), "accuracy": accuracy_score(truth, p)}
        print(f"  {name:<26} macro-F1 {macro_f1(truth, p):.3f}  accuracy {accuracy_score(truth, p):.3f}")
    names = [s for s in c.SENSE_IDS if s in set(truth)]
    support = Counter(truth)
    values = f1_score(truth, predictions["model"], labels=names, average=None, zero_division=0)
    result["per_class"] = {s: {"f1": float(v), "support": support[s]} for s, v in zip(names, values)}
    for s, v in result["per_class"].items():
        print(f"  {s:<10} F1 {v['f1']:.3f}  support {v['support']}")
    (args.model / "gold_metrics.json").write_text(json.dumps(result, indent=2), encoding="utf-8")


if __name__ == "__main__":
    main()
