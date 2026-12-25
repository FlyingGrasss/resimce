"""Raw CSV -> pool.jsonl (to be machine labelled) and the blank gold sheet.

Refuses to replace an existing gold sheet, because students may have filled it in.
"""

import csv
import json
import re
import sys
from collections import Counter, defaultdict
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import common as c  # noqa: E402

GOLD_SIZE = 300
SIMILARITY = 0.7
NAME = re.compile(r"\b[A-ZÇĞİÖŞÜ][a-zçğıöşü]+\s+[A-ZÇĞİÖŞÜ][a-zçğıöşü]+\b")


def load_raw(counts):
    texts = []
    csv.field_size_limit(10_000_000)
    for split in ("train", "valid", "test"):
        with open(c.RAW / f"{split}.csv", encoding="utf-8-sig", newline="") as f:
            for row in csv.DictReader(f):
                counts["rows_total"] += 1
                counts[f"rows_{split}"] += 1
                label = (row.get("label") or "").strip()
                if label not in {"0", "0.0"}:
                    counts["rows_dropped_offensive" if label in {"1", "1.0"} else "rows_dropped_bad_label"] += 1
                    continue
                texts.append(c.normalise(row.get("text") or ""))
    counts["rows_not_offensive"] = len(texts)
    return texts


def group_texts(texts):
    """Union of texts whose character 4-gram sets have Jaccard >= SIMILARITY."""
    import numpy as np
    from sklearn.feature_extraction.text import CountVectorizer

    keys = [" ".join(c.tokens(re.sub(r"[^\w\s]", " ", t))) for t in texts]
    x = CountVectorizer(analyzer="char_wb", ngram_range=(4, 4), binary=True, dtype=np.int32).fit_transform(
        [k or "boş" for k in keys]
    )
    sizes = np.asarray(x.sum(axis=1)).ravel()
    parent = list(range(len(texts)))

    def find(i):
        while parent[i] != i:
            parent[i] = parent[parent[i]]
            i = parent[i]
        return i

    for start in range(0, len(texts), 500):
        common = (x[start : start + 500] @ x.T).tocoo()
        a, b = common.row + start, common.col
        close = (a < b) & (common.data >= SIMILARITY * (sizes[a] + sizes[b] - common.data))
        for i, j in zip(a[close], b[close]):
            parent[find(int(i))] = find(int(j))
    return [find(i) for i in range(len(texts))]


def safe_for_students(row):
    text = row["before"] + " " + row["after"]
    toks = c.tokens(text)
    return (
        3 <= len(toks)
        and not any(c.profane(t) for t in toks)
        and not NAME.search(text)
        and "#" not in text
        and "@" not in text.replace("@USER", "")
        and len(re.findall(r"\b0\b", text)) < 4
    )


def pick_gold(rows):
    """One occurrence per group; emoji quotas follow the square root of frequency."""
    by_emoji, used = defaultdict(list), set()
    for row in sorted(rows, key=lambda r: c.stable_hash("gold" + r["id"])):
        if safe_for_students(row):
            by_emoji[row["emojiId"]].append(row)
    total = sum(len(v) ** 0.5 for v in by_emoji.values())
    order = sorted(by_emoji, key=lambda e: (len(by_emoji[e]), e))
    picked = []

    def take(emoji, amount):
        for row in by_emoji[emoji]:
            if amount <= 0 or len(picked) >= GOLD_SIZE:
                return
            if row["group"] not in used:
                used.add(row["group"])
                picked.append(row)
                amount -= 1

    for emoji in reversed(order):
        take(emoji, max(1, round(GOLD_SIZE * len(by_emoji[emoji]) ** 0.5 / total)))
    for emoji in reversed(order):  # Fill what rounding or shared groups left open.
        take(emoji, 2)
    return sorted(picked, key=lambda r: c.stable_hash("order" + r["id"])), used


def excel_safe(text):
    return "'" + text if text.lstrip()[:1] in {"=", "+", "-", "@"} else text


def main():
    c.utf8_output()
    gold_csv = c.GOLD / "gold_blank.csv"
    if gold_csv.exists() and "--replace-gold" not in sys.argv:
        sys.exit(f"{gold_csv} exists. Pass --replace-gold only if no one has started labelling.")
    counts = Counter()
    texts = load_raw(counts)
    parsed = c.parse_texts(texts)
    kept = [(t, o) for t, o in zip(texts, parsed) if o]
    counts["texts_with_emoji"] = len(kept)
    counts["occurrences_all"] = sum(len(o) for _, o in kept)
    counts["occurrences_not_in_dictionary"] = sum(not e["emojiId"] for _, o in kept for e in o)

    unique = {}
    for text, occ in kept:
        unique.setdefault(text, occ)
    counts["texts_unique"] = len(unique)
    groups = group_texts([re.sub(r"\s+", " ", c.strip_emoji(t, o)) for t, o in unique.items()])
    counts["groups"] = len(set(groups))

    rows = []
    for (text, occ), group in zip(unique.items(), groups):
        for row in c.rows_from_text(text, occ):
            row["id"] = c.stable_hash(f"{text}|{row['ordinal']}")[:16]
            row["group"] = group
            rows.append(row)
    counts["rows_after_merging_runs"] = len(rows)

    gold, gold_groups = pick_gold(rows)
    pool = [r for r in rows if r["group"] not in gold_groups]
    pool.sort(key=lambda r: c.stable_hash("pool" + r["id"]))  # A partial run is then a random sample.
    assert not {r["group"] for r in pool} & {r["group"] for r in gold}
    counts["gold"] = len(gold)
    counts["gold_distinct_emoji"] = len({r["emojiId"] for r in gold})
    counts["pool"] = len(pool)
    counts["pool_groups"] = len({r["group"] for r in pool})
    counts["pool_distinct_emoji"] = len({r["emojiId"] for r in pool})
    counts["held_out_with_gold_groups"] = len(rows) - len(pool) - len(gold)

    c.write_jsonl(c.WORK / "pool.jsonl", pool)
    c.write_jsonl(c.WORK / "gold_rows.jsonl", gold)
    c.GOLD.mkdir(exist_ok=True)
    # Turkish Excel splits columns on semicolons, not commas.
    with open(gold_csv, "w", encoding="utf-8-sig", newline="") as f:
        out = csv.writer(f, delimiter=";", quoting=csv.QUOTE_ALL)
        out.writerow(["id", "metin", "resimce", "etiketleyen_1", "etiketleyen_2"])
        for r in gold:
            out.writerow(["g" + r["id"], excel_safe(r["marked"]), r["glyph"], "", ""])
    top = Counter(r["glyph"] for r in pool).most_common(15)
    report = {"counts": dict(counts), "pool_top_emoji": top}
    (c.WORK / "counts.json").write_text(json.dumps(report, ensure_ascii=False, indent=2), encoding="utf-8")
    print(json.dumps(report, ensure_ascii=False, indent=2))


if __name__ == "__main__":
    main()
