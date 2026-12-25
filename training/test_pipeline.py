"""Runs the whole path on synthetic data. Its scores mean nothing and are never results."""

import csv
import json
import random
import subprocess
import sys
import tempfile
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import common as c  # noqa: E402
import prepare  # noqa: E402

FILL = "bugün yarın ev okul kitap yol deniz masa akşam sabah kapı pencere çay ekmek defter sokak".split()
CUES = {"sevgi": ("özledim", "❤️"), "tesekkur": ("sağol", "🙏"), "rica_dua": ("lütfen", "🙏"),
        "mizah": ("güldüm", "😂"), "uzuntu": ("üzüldüm", "😢")}


def rules():
    assert c.normalise("@ali_veli bak https://a.example/x😂 12.500 2️⃣") == "@USER bak 😂 0 2️⃣"
    assert c.tokens("IŞIK İyi çoooook 45 gün...") == ["ışık", "iyi", "çook", "0", "gün", ".."]
    text = "a 😂😂 b 😂 c ❤️"
    rows = c.rows_from_text(text, c.parse_texts([text])[0])
    assert [(r["ordinal"], r["run"]) for r in rows] == [(0, 2), (2, 1), (3, 1)]
    assert c.word_features(rows[0]) == ["a", "b", "c", "a b", "b c", "<a"]
    assert prepare.excel_safe("=1+1") == "'=1+1" and prepare.excel_safe("merhaba") == "merhaba"
    g = prepare.group_texts(["bugün hava çok güzel oldu", "bugün hava çok güzel oldu!!", "kedi masada uyuyor"])
    assert g[0] == g[1] != g[2]
    assert not prepare.safe_for_students({"before": "dün Ayşe Örnekoğlu geldi", "after": ""})


def main():
    c.utf8_output()
    rules()
    rng = random.Random(7)
    texts, senses = [], []
    for i in range(700):
        sense = rng.choice(list(CUES))
        word, glyph = CUES[sense]
        texts.append(" ".join(rng.sample(FILL, 4) + [word, glyph]))
        senses.append(sense)
    rows, silver = [], []
    for i, (text, occ) in enumerate(zip(texts, c.parse_texts(texts))):
        row = c.rows_from_text(text, occ)[0] | {"id": f"s{i}", "group": i}
        rows.append(row)
        silver.append({"id": row["id"], "sense": senses[i], "model": "synthetic", "digest": "-", "prompt": "-"})
    with tempfile.TemporaryDirectory(dir=c.WORK) as folder:
        tmp = Path(folder)
        c.write_jsonl(tmp / "pool.jsonl", rows[:600])
        c.write_jsonl(tmp / "silver.jsonl", silver[:600])
        c.write_jsonl(tmp / "gold.jsonl", rows[600:])
        with open(tmp / "sheet.csv", "w", encoding="utf-8-sig", newline="") as f:
            out = csv.writer(f, delimiter=";")
            out.writerow(["id", "metin", "resimce", "etiketleyen_1", "etiketleyen_2"])
            for i, r in enumerate(rows[600:]):
                other = "belirsiz" if i % 10 == 0 else senses[600 + i]
                out.writerow(["g" + r["id"], r["marked"], r["glyph"], senses[600 + i], other])
        py, here = [sys.executable, "-I"], c.ROOT
        for command in (
            [*py, here / "train.py", "--pool", tmp / "pool.jsonl", "--silver", tmp / "silver.jsonl", "--out", tmp / "m"],
            [*py, here / "evaluate_gold.py", tmp / "sheet.csv", "--rows", tmp / "gold.jsonl", "--model", tmp / "m"],
            [*py, here / "export.py", "--model", tmp / "m"],
            ["node", here / "infer.mjs", tmp / "m"],
        ):
            done = subprocess.run(list(map(str, command)), capture_output=True, encoding="utf-8")
            assert done.returncode == 0, done.stdout + done.stderr
        metrics = json.loads((tmp / "m" / "metrics.json").read_text(encoding="utf-8"))["agreement_with_machine_labels"]
        gold = json.loads((tmp / "m" / "gold_metrics.json").read_text(encoding="utf-8"))
        assert metrics["model"]["macro_f1"] > 0.95 > metrics["baseline_emoji_majority"]["macro_f1"]
        assert gold["both"] == 100 and gold["agreed"] == 90 and 0.8 < gold["kappa"] < 0.95
        print(done.stdout.strip())
    print("Pipeline test passed on synthetic data (its scores are not results).")


if __name__ == "__main__":
    main()
