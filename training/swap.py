"""Real messages with the emoji replaced, for emoji whose uses are one-sided in the collected texts.

"Çorabımı buzdolabında buldum 😂" is still a joke with 😭. The wording stays real; only the emoji
changes. label.py --synthetic then labels the new message without seeing the source label, and only
rows where both agree are used. A row keeps the group of its source, so a message and its copies can
never be on both sides of a split.

  swap.py [--each 60]
"""

import argparse
import re
import sys
from collections import Counter, defaultdict
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import common as c  # noqa: E402
from generate import USES, grams, near  # noqa: E402


LAUGH = re.compile(r"\b(?:[ah]*haha\w*|komik\w*|gül(?:dü|üyo|mek|erek|me kriz)\w*|kahkaha\w*|şaka\w*|[sjdkghfşa]{7,})\b")


def main():
    c.utf8_output()
    parser = argparse.ArgumentParser()
    parser.add_argument("--each", type=int, default=60, help="copies per emoji and sense")
    each = parser.parse_args().each
    silver = {d["id"]: d["sense"] for d in c.read_jsonl(c.WORK / "silver.jsonl")}
    held = [grams(line.split("\t")[1]) for line in (c.ROOT / "contrast.tsv").read_text(encoding="utf-8").splitlines()[1:]]
    source = defaultdict(list)
    for r in c.read_jsonl(c.WORK / "pool.jsonl"):
        words = c.tokens(r["before"] + " " + r["after"])
        # "nesne" needs the drawn thing in the sentence, so a swap would only make wrong rows.
        if (silver.get(r["id"]) not in (None, "belirsiz", "nesne") and len(r["others"]) == 1 and 2 <= len(words) <= 25
                and not any(c.profane(w) for w in words)):
            source[silver[r["id"]]].append(r)

    out, seen, used = [], set(), Counter()
    for glyph, uses in USES.items():
        for sense in uses.split():
            made = 0
            # Least used sources first, so the copies are spread over many messages.
            order = sorted(source[sense], key=lambda r: (used[r["id"]], c.stable_hash(glyph + r["id"])))
            for r in order:
                if made == each:
                    break
                if r["glyph"].replace("\ufe0f", "") == glyph.replace("\ufe0f", ""):
                    continue
                text = c.normalise(f"{r['before']} {glyph} {r['after']}")
                if text in seen or any(near(grams(text), h) for h in held):
                    continue
                seen.add(text)
                out.append((text, r, sense))
                used[r["id"]] += 1
                made += 1
    # 😭 for laughing is almost absent from the collected texts. Only messages whose words show the laugh are copied.
    for r in source["mizah"]:
        text = c.normalise(f"{r['before']} 😭 {r['after']}")
        if (LAUGH.search((r["before"] + " " + r["after"]).lower()) and r["glyph"] != "😭" and text not in seen
                and not any(near(grams(text), h) for h in held)):
            seen.add(text)
            out.append((text, r, "mizah"))
    rows = []
    for (text, r, sense), occ in zip(out, c.parse_texts([t for t, _, _ in out])):
        found = c.rows_from_text(text, occ)
        if len(found) == 1:
            rows.append(found[0] | {"id": "w" + c.stable_hash(text)[:15], "group": r["group"], "source": r["id"],
                                    "intended": sense})
    c.write_jsonl(c.WORK / "swapped.jsonl", rows)
    written = c.read_jsonl(c.WORK / "written.jsonl")
    c.write_jsonl(c.WORK / "synthetic.jsonl", written + rows)
    print("sources", {s: len(v) for s, v in source.items()})
    print("rows", len(rows), dict(Counter(r["intended"] for r in rows)))


if __name__ == "__main__":
    main()
