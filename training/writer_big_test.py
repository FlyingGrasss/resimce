"""A larger test for writer.py with emoji strings from outside the project.

  300 strings from Text2Emoji (KomeijiForce, EmojiLM paper). ChatGPT made them for English sentences.
  200 strings that people typed in the Turkish tweets of data/raw/toygar, two or more emojis in a row.

Neither source has a Turkish answer, so every written sentence is read and scored 2, 1 or 0.
The strings and scores stay in work/, because the sources may not be passed on.

  writer_big_test.py make FOLDER    FOLDER holds text2emoji.csv; writes work/writer_big/part-N.tsv
  writer_big_test.py score          reads work/writer_big/score-N.tsv (id, score, reason)

Second round, on the 300 strings that writer_inputs.py set aside. The old and the new model answer the same
strings, and the judges see the sentences mixed, without the model's name.

  writer_big_test.py blind NAME     NAME is the new model's folder in work/; writes work/writer_v2/blind-N.tsv
  writer_big_test.py result         reads work/writer_v2/judged-N.tsv (id, score, reason)
"""

import csv
import math
import random
import sys
from collections import defaultdict
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import common as c  # noqa: E402
import writer as W  # noqa: E402
import writer_data as D  # noqa: E402

FOLDER = c.WORK / "writer_big"
PART = 100


def english(path, count, taken):
    """The same number of strings from every topic."""
    by_topic = defaultdict(list)
    with open(path, encoding="utf-8", newline="") as f:
        for row in csv.DictReader(f):
            if row["text"] and row["emoji"] and len(row["text"]) <= 90 and len(row["emoji"]) <= 24:
                by_topic[row["topic"]].append(row)
    rng = random.Random(28)
    topics = sorted(by_topic)
    print("topics", len(topics))
    chosen, turn = [], 0
    for t in topics:
        rng.shuffle(by_topic[t])
    pool = [by_topic[t][n] for n in range(40) for t in topics if n < len(by_topic[t])]
    for row, ids in zip(pool, D.emoji_ids([r["emoji"].strip() for r in pool])):
        turn += 1
        if ids and 2 <= len(ids) <= 6 and frozenset(ids) not in taken:
            taken.add(frozenset(ids))
            chosen.append({"source": "text2emoji", "emoji": row["emoji"].strip(), "ids": ids, "hint": row["text"]})
        if len(chosen) == count:
            break
    return chosen


def typed(count, taken):
    texts = []
    for name in ("train.csv", "valid.csv", "test.csv"):
        with open(c.RAW / name, encoding="utf-8", newline="") as f:
            texts += [row["text"] for row in csv.DictReader(f) if row.get("text")]
    found = []
    for text, occ in zip(texts, c.parse_texts(texts)):
        run = []
        for o in [*occ, None]:
            joined = o and run and not o["before"][len(run[-1]["before"]) + len(run[-1]["glyph"]):].strip()
            if joined:
                run.append(o)
                continue
            ids = [x["emojiId"] for x in run]
            if 2 <= len(set(ids)) and len(ids) <= 6 and all(ids):
                found.append((ids, "".join(x["glyph"] for x in run)))
            run = [o] if o else []
    random.Random(29).shuffle(found)
    chosen = []
    for ids, glyphs in found:
        if frozenset(ids) not in taken:
            taken.add(frozenset(ids))
            chosen.append({"source": "tweet", "emoji": glyphs, "ids": ids, "hint": ""})
    print("different strings in tweets", len(chosen))
    return chosen[:count]


def make(folder):
    rows, test, _ = D.load()
    taken = {frozenset(r["ids"]) for r in rows + test}
    picked = english(Path(folder) / "text2emoji.csv", 300, taken) + typed(200, taken)
    random.Random(30).shuffle(picked)
    for row, text in zip(picked, W.write(*W.load_writer(c.WORK / "writer"), [r["ids"] for r in picked], source=names_only)):
        row["written"] = text
    for n, row in enumerate(picked):
        row["id"] = n
    c.write_jsonl(FOLDER / "all.jsonl", picked)
    for part in range(math.ceil(len(picked) / PART)):
        lines = ["id\temoji\tyazılan\tingilizce"]
        lines += [f"{r['id']}\t{r['emoji']}\t{r['written']}\t{' '.join(r['hint'].split())}" for r in picked[part * PART : (part + 1) * PART]]
        (FOLDER / f"part-{part + 1}.tsv").write_text("\n".join(lines) + "\n", encoding="utf-8", newline="\n")
    for r in picked[:25]:
        print(r["emoji"], "=", r["written"], f"[{r['hint']}]")
    print(len(picked), "rows")


def score():
    rows = {r["id"]: r for r in c.read_jsonl(FOLDER / "all.jsonl")}
    scores = {}
    for path in sorted(FOLDER.glob("score-*.tsv")):
        for line in path.read_text(encoding="utf-8-sig").splitlines()[1:]:
            cells = line.split("\t")
            scores[int(cells[0])] = int(cells[1])
    print(f"scored {len(scores)} of {len(rows)}")
    for name in ("text2emoji", "tweet", "all"):
        part = [scores[i] for i, r in rows.items() if i in scores and name in (r["source"], "all")]
        shares = {s: sum(x == s for x in part) for s in (2, 1, 0)}
        print(name, len(part), {s: f"{n} ({100 * n / len(part):.0f}%)" for s, n in shares.items()})


SECOND = c.WORK / "writer_v2"


def names_only(ids):
    """The input of the first version."""
    return "; ".join(W.NAMES[i] for i in ids)


def blind(name):
    if (SECOND / "blind.jsonl").exists():
        sys.exit("The blind test was already made. It is used once.")
    test = c.read_jsonl(SECOND / "test.jsonl")
    ids = [r["ids"] for r in test]
    answers = {
        "old": W.write(*W.load_writer(c.WORK / "writer"), ids, source=names_only),
        "new": W.write(*W.load_writer(c.WORK / name), ids),
    }
    rows = [{**r, "string": n, "model": m, "written": texts[n]} for m, texts in answers.items() for n, r in enumerate(test)]
    random.Random(51).shuffle(rows)
    for n, r in enumerate(rows):
        r["id"] = n
    c.write_jsonl(SECOND / "blind.jsonl", rows)
    size = math.ceil(len(rows) / 6)
    for part in range(6):
        lines = ["id\temoji\tyazılan\tingilizce"]
        lines += [f"{r['id']}\t{r['emoji']}\t{r['written']}\t{' '.join(r['hint'].split())}" for r in rows[part * size : (part + 1) * size]]
        (SECOND / f"blind-{part + 1}.tsv").write_text("\n".join(lines) + "\n", encoding="utf-8", newline="\n")
    print(len(rows), "rows")


def result():
    rows = c.read_jsonl(SECOND / "blind.jsonl")
    scores = {}
    for path in sorted(SECOND.glob("judged-*.tsv")):
        for line in path.read_text(encoding="utf-8-sig").splitlines()[1:]:
            cells = line.split("\t")
            scores[int(cells[0])] = int(cells[1])
    print(f"scored {len(scores)} of {len(rows)}")
    groups = {
        "all": lambda r: True,
        "text2emoji": lambda r: r["source"] == "text2emoji",
        "tweet": lambda r: r["source"] == "tweet",
        **{f"{n} different": lambda r, n=n: len({D.plain_id(i) for i in r["ids"]}) == n for n in range(1, 7)},
    }
    for name, inside in groups.items():
        for model in ("old", "new"):
            part = [scores[r["id"]] for r in rows if r["model"] == model and r["id"] in scores and inside(r)]
            if part:
                print(f"{name:12} {model} {len(part):4}", {s: f"{part.count(s)} ({100 * part.count(s) / len(part):.0f}%)" for s in (2, 1, 0)})


if __name__ == "__main__":
    c.utf8_output()
    step = {"make": make, "score": score, "blind": blind, "result": result}[sys.argv[1]]
    step(*sys.argv[2:])
