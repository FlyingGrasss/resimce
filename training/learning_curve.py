"""Shows how agreement grows with training size, using the same held-out test part as train.py."""

import sys
import warnings
from pathlib import Path

warnings.filterwarnings("ignore")
sys.path.insert(0, str(Path(__file__).resolve().parent))
import common as c  # noqa: E402
import numpy as np  # noqa: E402
from model import SenseModel, macro_f1  # noqa: E402
from sklearn.metrics import accuracy_score  # noqa: E402
from train import majority, per_emoji_majority, split  # noqa: E402

SIZES = (625, 1250, 2500, 3750, 5000)
STRENGTH = 1.0  # The value train.py chose.


def main():
    c.utf8_output()
    silver = {d["id"]: d for d in c.read_jsonl(c.WORK / "silver.jsonl") if d["sense"]}
    seconds = [d["seconds"] for d in silver.values()]
    print(f"labelling pace: median {np.median(seconds):.2f} s, mean {np.mean(seconds):.2f} s per example")
    rows = [r for r in c.read_jsonl(c.WORK / "pool.jsonl") if r["id"] in silver]
    labels = [silver[r["id"]]["sense"] for r in rows]
    train_at, test_at = next(split(rows, labels, 5))
    test, y_test = [rows[i] for i in test_at], [labels[i] for i in test_at]
    for size in SIZES:
        found = []
        for seed in range(1 if size >= len(train_at) else 3):
            at = np.random.default_rng(seed).permutation(train_at)[:size]
            x, y = [rows[i] for i in at], [labels[i] for i in at]
            predicted = SenseModel(STRENGTH).fit(x, y).predict(test)
            table, common_sense = per_emoji_majority(x, y), majority(y)
            simple = [table.get(r["emojiId"], common_sense) for r in test]
            found.append((accuracy_score(y_test, predicted), macro_f1(y_test, predicted), accuracy_score(y_test, simple)))
        a, f, b = np.mean(found, axis=0)
        print(f"train {size:>5}  agreement {a:.3f}  macro-F1 {f:.3f}  emoji majority {b:.3f}")


if __name__ == "__main__":
    main()
