"""Second labels for the machine-written rows that the local labeller handled badly.

DeepSeek V4.1 Flash (free, through OpenCode) labels the meaningless texts and the written congratulations.
Only written texts are sent, never a collected message. The intended sense is not shown. Resumable.

  label_deepseek.py --opens-chats [--limit N]

Done once, on 27 Dec 2026; the labels are saved. Every batch opens a chat in the OpenCode history, so do not run it again.
"""

import argparse
import json
import re
import shutil
import subprocess
import sys
import tempfile
import time
from collections import Counter
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import common as c  # noqa: E402
import label as L  # noqa: E402

MODEL = "opencode/deepseek-v4.1-flash-free"
OUT = c.WORK / "synthetic_silver_deepseek.jsonl"
BATCH = 80
TASK = (
    L.SYSTEM.split("\nYalnızca bir anlam")[0] + "\n" + L.WISH_RULE
    + "- Metin rastgele harflerden oluşuyorsa resimcenin alışılmış anlamını seçme: belirsiz.\n\n"
    "Araç kullanma. Her satır ayrı bir metindir. Yalnızca şu biçimde bir JSON nesnesi yaz: "
    '{"satır numarası": "anlam"}. Satırların hepsini yanıtla.\n\n'
)


def wanted(row):
    """Machine-written rows only: "n" is meaningless text, "s" is a written message. "w" rows hold real wording."""
    return row["id"][0] == "n" or (row["id"][0] == "s" and row["intended"] == "kutlama")


def ask(rows):
    prompt = TASK + "\n".join(f"{i}. {r['marked']}" for i, r in enumerate(rows, 1))
    empty = Path(tempfile.gettempdir()) / "opencode" / "resimce-label"  # Outside the project, so no file is read.
    empty.mkdir(parents=True, exist_ok=True)
    started = time.time()
    try:
        reply = subprocess.run([shutil.which("opencode"), "run", "--model", MODEL, "--format", "json"], input=prompt,
                               cwd=empty, capture_output=True, text=True, encoding="utf-8", timeout=900)
    except subprocess.TimeoutExpired:
        print("no answer in 900 s", flush=True)
        return []
    print(f"{len(rows)} rows, {time.time() - started:.0f} s", flush=True)
    text = ""
    for line in reply.stdout.splitlines():
        try:
            event = json.loads(line)
        except ValueError:
            continue
        if event.get("type") == "text":
            text += event["part"]["text"]
    found = re.search(r"\{[^{}]*\}", text)
    if not found:
        print("no answer:", (reply.stderr or reply.stdout)[-400:], flush=True)
        return []
    answer = json.loads(found.group())
    return [{"id": r["id"], "sense": answer[str(i)], "model": MODEL, "prompt": "p4-batch"}
            for i, r in enumerate(rows, 1) if answer.get(str(i)) in c.SENSE_IDS]


def main():
    c.utf8_output()
    parser = argparse.ArgumentParser()
    parser.add_argument("--limit", type=int)
    parser.add_argument("--opens-chats", action="store_true", required=True)
    limit = parser.parse_args().limit
    done = {d["id"] for d in c.read_jsonl(OUT)} if OUT.exists() else set()
    rows = sorted((r for r in c.read_jsonl(c.WORK / "synthetic.jsonl") if wanted(r)), key=lambda r: c.stable_hash("ds" + r["id"]))
    todo = [r for r in rows if r["id"] not in done][:limit]
    started = time.time()
    with open(OUT, "a", encoding="utf-8", newline="\n") as out, ThreadPoolExecutor(5) as pool:
        for got in pool.map(ask, [todo[i : i + BATCH] for i in range(0, len(todo), BATCH)]):
            out.writelines(json.dumps(d, ensure_ascii=False) + "\n" for d in got)
            out.flush()
    sense = {d["id"]: d["sense"] for d in c.read_jsonl(OUT)}
    print(f"{len(sense)}/{len(rows)} labelled, {time.time() - started:.0f} s")
    for kind, name in (("n", "meaningless"), ("s", "congratulation")):
        print(name, Counter(sense[r["id"]] for r in rows if r["id"][0] == kind and r["id"] in sense).most_common())


if __name__ == "__main__":
    main()
