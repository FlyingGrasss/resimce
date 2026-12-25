"""Shared text rules, feature extraction and small I/O helpers."""

import codecs
import hashlib
import html
import json
import re
import subprocess
import sys
import unicodedata
from pathlib import Path

ROOT = Path(__file__).resolve().parent
WORK = ROOT / "work"
GOLD = ROOT / "gold"
RAW = ROOT.parent / "data" / "raw" / "toygar"
SENSES = json.loads((ROOT / "senses.json").read_text(encoding="utf-8"))
SENSE_IDS = [s["id"] for s in SENSES["senses"]]

# --- text -----------------------------------------------------------------

URL = re.compile(r"(?:https?://|www\.)[!-~]+", re.I)
EMAIL = re.compile(r"[A-Za-z0-9._%+-]+@[A-Za-z0-9-]+\.[A-Za-z.]{2,}")
MENTION = re.compile(r"@[A-Za-z0-9_]+")
# A digit that starts a keycap emoji must survive.
NUMBER = re.compile(r"[0-9]+(?:[.,:][0-9]+)*(?!\ufe0f?\u20e3)(?![0-9])")
TOKEN = re.compile(r"[a-zçğıöşüâîû]+|0|[!?]|\.{2,}")
REPEAT = re.compile(r"([a-zçğıöşüâîû])\1{2,}")


def normalise(text):
    """Masks identifiers. Emoji and wording stay as they are."""
    text = unicodedata.normalize("NFC", html.unescape(text))
    text = URL.sub(" ", EMAIL.sub(" ", text))
    text = NUMBER.sub("0", MENTION.sub("@USER", text))
    return re.sub(r"\s+", " ", text).strip()


def tokens(text):
    """Turkish-aware tokens. infer.mjs repeats these steps exactly."""
    text = unicodedata.normalize("NFC", text)
    text = MENTION.sub(" ", URL.sub(" ", EMAIL.sub(" ", text)))
    text = text.replace("İ", "i").replace("I", "ı").lower()
    text = re.sub(r"[0-9]+", "0", text)
    return [".." if t[0] == "." else t for t in TOKEN.findall(REPEAT.sub(r"\1\1", text))]


# Profanity stems, ROT13 so that nobody has to read them here. Plain ASCII folding is used.
_STEMS = codecs.decode(
    "fvxgv fvxre fvxvz fvxvl fvxra fvxvf fvxz fvxr bebfch behfch nzvan nzpvx nzxblv lneenx lnenx "
    "vor xnucr xnygnx crmrirax tning chfg fhegh lnifnx frersfvm gnfnx qnylnen cbeab frxf fvpgv fvpne "
    "trevmrx tbgbf tbghar tbghah tbgyrx",
    "rot13",
).split()
_EXACT = set(codecs.decode("nzx nd zx bp cvp fvx nz tbg obx fvxv frk fvxr lneent bebfcv", "rot13").split())
_FOLD = str.maketrans("çğıöşüâîû", "cgiosuaiu")


def profane(token):
    folded = token.translate(_FOLD)
    return folded in _EXACT or any(folded.startswith(s) for s in _STEMS)


# --- features -------------------------------------------------------------


def word_features(row):
    toks = [t for t in tokens(row["before"] + " " + row["after"]) if not profane(t)]
    near = [t for t in tokens(row["before"]) if not profane(t)][-3:]
    return toks + [f"{a} {b}" for a, b in zip(toks, toks[1:])] + [f"<{t}" for t in near]


def char_features(row):
    out = []
    for t in tokens(row["before"] + " " + row["after"]):
        if profane(t) or len(t) < 2 or t == "..":
            continue
        padded = f" {t} "
        out += [padded[i : i + n] for n in (3, 4) for i in range(len(padded) - n + 1)]
    # A harmless word can contain a blocked piece ("sıkıntı"); that piece is not exported either.
    return [g for g in out if len(g.strip()) < 4 or not profane(g.strip())]


def emoji_features(row):
    """Own identity plus the other emoji ids in the same text."""
    others = sorted(set(row["others"]) - {row["emojiId"]})
    return [f"e={row['emojiId']}"] + [f"n={o}" for o in others]


# --- parsing and files ----------------------------------------------------


def parse_texts(texts):
    """Runs the site's parser. Returns one list of occurrences per text."""
    payload = "".join(json.dumps({"id": i, "text": t}) + "\n" for i, t in enumerate(texts))
    done = subprocess.run(
        ["node", str(ROOT / "parse.mjs")], input=payload.encode(), capture_output=True, check=False
    )
    if done.returncode:
        raise RuntimeError(done.stderr.decode("utf-8", "replace"))
    parsed = [json.loads(line) for line in done.stdout.decode("utf-8").splitlines()]
    assert [p["id"] for p in parsed] == list(range(len(texts)))
    return [p["occ"] for p in parsed]


def rows_from_text(text, occ):
    """One row per run of the same emoji: 😂😂😂 is one decision, not three."""
    known = [o for o in occ if o["emojiId"]]
    rows, previous = [], None
    for o in known:
        same = previous and previous["emojiId"] == o["emojiId"]
        gap = o["before"][len(previous["before"]) + len(previous["glyph"]) :] if same else "x"
        previous = o
        if same and not gap.strip():
            rows[-1]["run"] += 1
            continue
        rows.append({
            "emojiId": o["emojiId"], "glyph": o["glyph"], "ordinal": o["ordinal"], "run": 1,
            "before": strip_emoji(o["before"], occ), "after": strip_emoji(o["after"], occ),
            "marked": f"{o['before']}⟦{o['glyph']}⟧{o['after']}",
            "others": sorted({k["emojiId"] for k in known}),
        })
    return rows


def strip_emoji(text, occ):
    for glyph in sorted({o["glyph"] for o in occ}, key=len, reverse=True):
        text = text.replace(glyph, " ")
    return text


def stable_hash(value):
    return hashlib.sha256(value.encode()).hexdigest()


def read_jsonl(path):
    if not Path(path).exists():
        return []
    rows = []
    for line in Path(path).read_text(encoding="utf-8").split("\n"):
        try:
            if line:
                rows.append(json.loads(line))
        except json.JSONDecodeError:
            pass  # A killed run can leave one half-written line; that row is labelled again.
    return rows


def write_jsonl(path, rows):
    Path(path).parent.mkdir(parents=True, exist_ok=True)
    with open(path, "w", encoding="utf-8", newline="\n") as f:
        for row in rows:
            f.write(json.dumps(row, ensure_ascii=False) + "\n")


def utf8_output():
    sys.stdout.reconfigure(encoding="utf-8", line_buffering=True)
    sys.stderr.reconfigure(encoding="utf-8")
