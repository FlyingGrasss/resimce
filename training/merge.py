"""Keeps the labels on which both local models agree.

silver.jsonl then holds one label per kept row. train.py and bert.py read only that file.
"""

import sys
from collections import Counter
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import common as c  # noqa: E402

LABELLERS = ("gemma4e4b", "qwen359b")


def main():
    c.utf8_output()
    a, b = ({d["id"]: d for d in c.read_jsonl(c.WORK / f"silver_{n}.jsonl") if d["sense"]} for n in LABELLERS)
    both = [i for i in a if i in b]
    kept = [i for i in both if a[i]["sense"] == b[i]["sense"]]
    c.write_jsonl(c.WORK / "silver.jsonl", [
        {"id": i, "sense": a[i]["sense"], "model": "+".join((a[i]["model"], b[i]["model"])),
         "digest": "+".join((a[i]["digest"], b[i]["digest"])), "prompt": a[i]["prompt"]} for i in kept])
    print(f"both labelled {len(both)}, agree {len(kept)} ({len(kept) / len(both):.1%})")
    for sense, n in Counter(a[i]["sense"] for i in kept).most_common():
        print(f"  {sense:<10} {n}")


if __name__ == "__main__":
    main()
