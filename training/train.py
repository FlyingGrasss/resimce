"""Trains on silver labels, measures on held-out groups, then refits on every labelled row."""

import argparse
import json
import pickle
import sys
from collections import Counter, defaultdict
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import common as c  # noqa: E402
import numpy as np  # noqa: E402
from model import C_VALUES, SenseModel, macro_f1  # noqa: E402
from sklearn.metrics import accuracy_score, confusion_matrix, f1_score  # noqa: E402
from sklearn.model_selection import StratifiedGroupKFold  # noqa: E402

WARNING = (
    "WARNING: labels come from a language model (qwen3:8b). These scores measure agreement with "
    "machine labels, NOT accuracy. Only evaluate_gold.py, on hand labels, measures accuracy."
)
MIN_GROUPS_PER_CLASS = 25


def majority(labels):
    return Counter(labels).most_common(1)[0][0]


def per_emoji_majority(rows, labels):
    table = defaultdict(list)
    for row, label in zip(rows, labels):
        table[row["emojiId"]].append(label)
    return {emoji: majority(found) for emoji, found in table.items()}


def split(rows, labels, folds):
    groups = [r["group"] for r in rows]
    return StratifiedGroupKFold(folds, shuffle=True, random_state=7).split(rows, labels, groups)


def main():
    c.utf8_output()
    parser = argparse.ArgumentParser()
    parser.add_argument("--pool", type=Path, default=c.WORK / "pool.jsonl")
    parser.add_argument("--silver", type=Path, default=c.WORK / "silver.jsonl")
    parser.add_argument("--out", type=Path, default=c.WORK / "model")
    args = parser.parse_args()

    silver = {d["id"]: d for d in c.read_jsonl(args.silver) if d["sense"]}
    versions = {(d["model"], d["digest"], d["prompt"]) for d in silver.values()}
    if len(versions) != 1:
        sys.exit(f"Expected labels from exactly one model and prompt version, found {versions or 'none'}.")
    rows = [r for r in c.read_jsonl(args.pool) if r["id"] in silver]
    groups = defaultdict(set)
    for r in rows:
        groups[silver[r["id"]]["sense"]].add(r["group"])
    dropped = {s: len(groups[s]) for s in c.SENSE_IDS if len(groups[s]) < MIN_GROUPS_PER_CLASS}
    rows = [r for r in rows if silver[r["id"]]["sense"] not in dropped]
    labels = [silver[r["id"]]["sense"] for r in rows]
    if len(set(labels)) < 2:
        sys.exit("Not enough labels yet.")

    train_at, test_at = next(split(rows, labels, 5))
    train, test = [rows[i] for i in train_at], [rows[i] for i in test_at]
    y_train, y_test = [labels[i] for i in train_at], [labels[i] for i in test_at]
    assert not {r["group"] for r in train} & {r["group"] for r in test}

    scores = {}
    for strength in C_VALUES:  # Chosen inside the training part only.
        found = []
        for a, b in split(train, y_train, 3):
            fold = SenseModel(strength).fit([train[i] for i in a], [y_train[i] for i in a])
            found.append(macro_f1([y_train[i] for i in b], fold.predict([train[i] for i in b])))
        scores[strength] = float(np.mean(found))
    strength = max(scores, key=scores.get)
    predicted = SenseModel(strength).fit(train, y_train).predict(test)

    common_sense, table = majority(y_train), per_emoji_majority(train, y_train)
    predictions = {
        "model": predicted,
        "baseline_global_majority": [common_sense] * len(test),
        "baseline_emoji_majority": [table.get(r["emojiId"], common_sense) for r in test],
    }
    names = [s for s in c.SENSE_IDS if s in set(labels)]
    by_class = f1_score(y_test, predicted, labels=names, average=None, zero_division=0)
    support = Counter(y_test)
    result = {
        "warning": WARNING,
        "labeller": list(versions.pop()),
        "rows": len(rows), "train": len(train), "test": len(test),
        "classes_dropped_too_few_groups": dropped,
        "C": strength, "inner_cv_macro_f1": scores,
        "agreement_with_machine_labels": {
            name: {"macro_f1": macro_f1(y_test, p), "accuracy": accuracy_score(y_test, p)}
            for name, p in predictions.items()
        },
        "per_class": {s: {"f1": float(f), "support": support[s]} for s, f in zip(names, by_class)},
        "confusion": {"order": names, "rows_true_columns_predicted":
                      confusion_matrix(y_test, predicted, labels=names).tolist()},
    }

    final = SenseModel(strength).fit(rows, labels)
    args.out.mkdir(parents=True, exist_ok=True)
    with open(args.out / "model.pkl", "wb") as f:
        pickle.dump({"model": final, "global": majority(labels), "emoji": per_emoji_majority(rows, labels),
                     "labeller": result["labeller"]}, f)
    (args.out / "metrics.json").write_text(json.dumps(result, ensure_ascii=False, indent=2), encoding="utf-8")

    print(WARNING)
    print(f"rows {len(rows)}  train {len(train)}  test {len(test)}  C {strength}  dropped {dropped}")
    for name, s in result["agreement_with_machine_labels"].items():
        print(f"  {name:<26} macro-F1 {s['macro_f1']:.3f}  accuracy {s['accuracy']:.3f}")
    for s, v in result["per_class"].items():
        print(f"  {s:<10} F1 {v['f1']:.3f}  support {v['support']}")
    print("confusion (rows: machine label, columns: model)", names)
    for name, line in zip(names, result["confusion"]["rows_true_columns_predicted"]):
        print(f"  {name:<10}", " ".join(f"{n:>4}" for n in line))


if __name__ == "__main__":
    main()
