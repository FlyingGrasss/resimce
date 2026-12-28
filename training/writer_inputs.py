"""Chooses what the second round of writer pairs is about, and sets aside a new test first.

  work/writer_v2/test.jsonl        300 strings, the same mix as writer_big_test.py, used once at the end
  work/writer_v2/strings-N.tsv     strings from Text2Emoji and the tweets, waiting for a sentence
  work/writer_v2/anchors-N.tsv     emojis that few pairs have, waiting for new messages

The strings stay in work/, because their sources may not be passed on.

  writer_inputs.py FOLDER          FOLDER holds text2emoji.csv
"""

import csv
import random
import sys
from collections import Counter
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import common as c  # noqa: E402
import writer_big_test as B  # noqa: E402
import writer_data as D  # noqa: E402

FOLDER = c.WORK / "writer_v2"
TEST_ENGLISH, TEST_TYPED = 180, 120
STRINGS, STRING_PARTS, ANCHOR_PARTS = 4200, 8, 4
LENGTHS = [1, 2, 2, 2, 2, 2, 2, 3, 3, 3, 3, 3, 3, 4, 4, 4, 4, 5, 5, 6]


def key(ids):
    return frozenset(D.plain_id(i) for i in ids)


def main(folder):
    if (FOLDER / "test.jsonl").exists():
        sys.exit("The test is already set aside. New pairs would change the choice.")
    path = Path(folder) / "text2emoji.csv"
    pairs, small_test, _ = D.load()
    old = c.read_jsonl(B.FOLDER / "all.jsonl")
    taken = {frozenset(r["ids"]) for r in [*pairs, *small_test, *old]}
    test = B.english(path, TEST_ENGLISH, taken) + B.typed(TEST_TYPED, taken)
    seen = {key(r["ids"]) for r in [*pairs, *small_test, *old]}
    test = [r for r in test if key(r["ids"]) not in seen]
    c.write_jsonl(FOLDER / "test.jsonl", test)
    print("test", Counter(r["source"] for r in test))
    # The old 500 strings may not come back as training either: they are used to compare settings.
    blocked = seen | {key(r["ids"]) for r in test}

    rng = random.Random(41)
    count = Counter(i for r in pairs if r["source"] != "grammar" for i in key(r["ids"]))
    use = Counter()
    chosen = []
    for r in B.typed(10_000, set()):
        use.update({i: 20 for i in key(r["ids"])})
        if key(r["ids"]) not in blocked:
            blocked.add(key(r["ids"]))
            chosen.append(r["emoji"])
            count.update(key(r["ids"]))
    print("from tweets", len(chosen))

    with open(path, encoding="utf-8", newline="") as f:
        strings = [row["emoji"].strip() for row in csv.DictReader(f) if row["emoji"] and len(row["emoji"]) <= 24]
    rng.shuffle(strings)
    strings = strings[:90_000]
    for occ in c.parse_texts(strings):
        if len(chosen) >= STRINGS:
            break
        ids = [o["emojiId"] for o in occ]
        if not ids or not all(ids):
            continue
        use.update(key(ids))
        size = min(rng.choice(LENGTHS), len(occ))
        at = rng.randrange(len(occ) - size + 1)
        part = occ[at : at + size]
        k = key([o["emojiId"] for o in part])
        rare = min(count[i] for i in k) < 8
        if k in blocked or max(count[i] for i in k) > 150 or not (rare or rng.random() < 0.12):
            continue
        blocked.add(k)
        count.update(k)
        chosen.append("".join(o["glyph"] for o in part))
    print("strings", len(chosen))
    rng.shuffle(chosen)
    for n in range(STRING_PARTS):
        rows = [f"{i}\t{chosen[i]}" for i in range(n, len(chosen), STRING_PARTS)]
        (FOLDER / f"strings-{n + 1}.tsv").write_text("\n".join(["id\temoji", *rows]) + "\n", encoding="utf-8", newline="\n")

    # Common emojis get many messages, the others at least three.
    common = {i for i, _ in use.most_common(100)}
    anchors = []
    for e in D.EMOJI:
        i = e["id"]
        if D.plain_id(i) != i or "cilt tonu" in e["trName"] or e["subgroup"] == "country-flag" and i not in use:
            continue
        need = 8 if i in common else max(0, 3 - count[i])
        if need:
            anchors.append((e["glyph"], e["trName"], need))
    rng.shuffle(anchors)
    print("anchors", len(anchors), "messages", sum(a[2] for a in anchors))
    for n in range(ANCHOR_PARTS):
        rows = [f"{g}\t{name}\t{need}" for g, name, need in anchors[n::ANCHOR_PARTS]]
        (FOLDER / f"anchors-{n + 1}.tsv").write_text("\n".join(["emoji\tname\tmessages", *rows]) + "\n", encoding="utf-8", newline="\n")


if __name__ == "__main__":
    c.utf8_output()
    main(sys.argv[1])
