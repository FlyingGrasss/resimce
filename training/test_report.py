"""Agreement with the machine labels on two unseen sets, with confidence intervals. Not accuracy.

test: the held-out fifth of the pool, scored by a model trained on the rest.
extra: the 300 separately sampled rows, never used for training or settings, scored by the final model.
"""

import json
import pickle
import sys
from collections import defaultdict
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import common as c  # noqa: E402
import numpy as np  # noqa: E402
from model import SenseModel, macro_f1  # noqa: E402
from train import majority, per_emoji_majority, split  # noqa: E402

MIN_PROBABILITY = 0.4  # Same as src/lib/project-model.ts


def score(name, model, table, common, rows, truth):
    p = model.probabilities(rows)
    ours = np.array([model.classes[i] for i in p.argmax(1)])
    base = np.array([table.get(r["emojiId"], common) for r in rows])
    truth = np.array(truth)
    a, b = ours == truth, base == truth
    groups = defaultdict(list)
    for i, r in enumerate(rows):
        groups[r["group"]].append(i)
    groups = [np.array(g) for g in groups.values()]
    rng = np.random.default_rng(7)
    draws = []
    for _ in range(4000):
        at = np.concatenate([groups[i] for i in rng.integers(0, len(groups), len(groups))])
        draws.append((a[at].mean(), b[at].mean(), a[at].mean() - b[at].mean()))
    low, high = np.percentile(np.array(draws), [2.5, 97.5], axis=0)
    shown = (p.max(1) >= MIN_PROBABILITY) & (ours != "belirsiz")
    result = {
        "rows": len(rows),
        "model": {"agreement": a.mean(), "ci95": [low[0], high[0]], "macro_f1": macro_f1(truth, ours)},
        "emoji_majority": {"agreement": b.mean(), "ci95": [low[1], high[1]], "macro_f1": macro_f1(truth, base)},
        "difference_ci95": [low[2], high[2]],
        "interpreted_share": shown.mean(), "agreement_when_interpreted": a[shown].mean(),
        "where_they_differ": {"rows": int((ours != base).sum()), "only_model_right": int((a & ~b).sum()),
                              "only_majority_right": int((b & ~a).sum())},
    }
    print(name, json.dumps(result, indent=1, default=lambda x: round(float(x), 4)))
    return result


def main():
    c.utf8_output()
    silver = {d["id"]: d["sense"] for d in c.read_jsonl(c.WORK / "silver.jsonl") if d["sense"]}
    rows = [r for r in c.read_jsonl(c.WORK / "pool.jsonl") if r["id"] in silver]
    labels = [silver[r["id"]] for r in rows]
    train_at, test_at = next(split(rows, labels, 5))
    train, y = [rows[i] for i in train_at], [labels[i] for i in train_at]
    strength = json.loads((c.WORK / "model" / "metrics.json").read_text(encoding="utf-8"))["C"]
    held = SenseModel(strength).fit(train, y)
    out = {"test": score("test", held, per_emoji_majority(train, y), majority(y),
                         [rows[i] for i in test_at], [labels[i] for i in test_at])}
    saved = pickle.loads((c.WORK / "model" / "model.pkl").read_bytes())
    extra_labels = {d["id"]: d["sense"] for d in c.read_jsonl(c.WORK / "gold_silver.jsonl") if d["sense"]}
    extra = [r for r in c.read_jsonl(c.WORK / "gold_rows.jsonl") if r["id"] in extra_labels]
    assert not {r["group"] for r in extra} & {r["group"] for r in rows}
    out["extra"] = score("extra", saved["model"], saved["emoji"], saved["global"], extra,
                         [extra_labels[r["id"]] for r in extra])
    (c.WORK / "model" / "test_report.json").write_text(json.dumps(out, indent=1, default=float), encoding="utf-8")


if __name__ == "__main__":
    main()
