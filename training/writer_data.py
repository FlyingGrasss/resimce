"""Pairs of an emoji-only message and its Turkish sentence, for writer.py.

Three sources, used for training only:
  writer_pairs/*.tsv   written one by one by Claude, by theme
  work/writer_v2/      sentences by Claude for the strings of writer_inputs.py; not in Git, the strings are not ours
  grammar()            short sentences built from the word lists below, so emoji and word always match
writer_test.tsv is the test. Nothing close to it stays in the training pairs.

  writer_data.py       counts and samples
"""

import json
import random
import re
import sys
from collections import Counter
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import common as c  # noqa: E402
from generate import grams, near  # noqa: E402

FOLDER = c.ROOT / "writer_pairs"
TEST = c.ROOT / "writer_test.tsv"
STRINGS = c.WORK / "writer_v2"
# Emoji strings of the larger tests. They have no expected sentence.
LATER_TESTS = [c.WORK / "writer_big" / "all.jsonl", STRINGS / "test.jsonl"]
GRAMMAR_ROWS = 4000

# --- What the model reads for an emoji --------------------------------------

EMOJI = json.loads((c.ROOT.parent / "src" / "generated" / "emoji.json").read_text(encoding="utf-8"))
TONE = re.compile(r"-1F3F[B-F]")
BY_BARE_ID = {e["id"].replace("-FE0F", ""): e["id"] for e in EMOJI}
KEYWORDS = 5


def plain_id(emoji_id):
    """The same emoji without a skin tone, when there is one."""
    return BY_BARE_ID.get(TONE.sub("", emoji_id).replace("-FE0F", ""), emoji_id)


def input_text(emoji):
    """The Turkish name without the skin tone, and keywords that say something new."""
    name = re.sub(r":?\s*(orta )?(açık|koyu|orta) cilt tonu( sağa dönük)?", "", emoji["trName"]).strip(" ,:")
    known = set(name.lower().split()) | {"el", "yüz", "işaret", "hareket", "sembol"}
    words = [k for k in emoji["trKeywords"] if "cilt" not in k and not set(k.lower().split()) <= known and re.search(r"[^\W\d]", k)]
    return f"{name} ({', '.join(words[:KEYWORDS])})" if words else name


BY_ID = {e["id"]: e for e in EMOJI}
INPUT = {i: input_text(BY_ID[plain_id(i)]) for i in BY_ID}


def source(ids):
    """The model's input. A repeated emoji counts once, or the sentence repeats itself too."""
    return "; ".join(dict.fromkeys(INPUT[i] for i in ids))


# --- Turkish verb forms -----------------------------------------------------

BACK, ROUND = "aıou", "oöuü"


def last_vowel(word):
    return next(ch for ch in reversed(word) if ch in "aeıioöuü")


def two(word):
    return "a" if last_vowel(word) in BACK else "e"


def four(word):
    v = last_vowel(word)
    return ("u" if v in ROUND else "ı") if v in BACK else ("ü" if v in ROUND else "i")


def soft(stem):
    return "gid" if stem == "git" else stem


def past(stem, who):
    d = "t" if stem[-1] in "çfhkpsşt" else "d"
    return stem + d + four(stem) + {"ben": "m", "biz": "k", "o": ""}[who]


def present(stem, who):
    if stem == "ye":
        base = "yi"
    elif stem[-1] in "ae":
        base = stem[:-1] + four(stem[:-1])
    elif stem[-1] in "ıiuü":
        base = stem
    else:
        base = soft(stem) + four(stem)
    return base + "yor" + {"ben": "um", "biz": "uz", "o": ""}[who]


def joined(stem):
    """The stem before an ending that starts with a vowel."""
    return "yiy" if stem == "ye" else stem + "y" if stem[-1] in "aeıiuü" else soft(stem)


def future(stem, who):
    v = two(stem)
    return joined(stem) + v + "c" + v + {"ben": "ğ" + four(v) + "m", "biz": "ğ" + four(v) + "z", "o": "k"}[who]


def shall_we(stem):
    v = two(stem)
    return joined(stem) + v + "l" + four(v) + "m " + "m" + four(v) + "?"


def and_then(stem):
    return joined(stem) + four(stem) + "p"


# --- word lists ---------------------------------------------------------------

EAT = {
    "🍕": "pizza", "🍔": "hamburger", "🍟": "patates kızartması", "🌭": "sosisli sandviç", "🥪": "sandviç", "🍗": "tavuk",
    "🥚": "yumurta", "🥗": "salata", "🍝": "makarna", "🍚": "pilav", "🍣": "suşi", "🥟": "mantı", "🍞": "ekmek", "🥯": "simit",
    "🧀": "peynir", "🍿": "patlamış mısır", "🍎": "elma", "🍐": "armut", "🍊": "mandalina", "🍌": "muz", "🍉": "karpuz",
    "🍇": "üzüm", "🍓": "çilek", "🍒": "kiraz", "🍑": "şeftali", "🍦": "dondurma", "🍪": "kurabiye", "🍰": "pasta",
    "🍫": "çikolata", "🐟": "balık", "🍩": "donut", "🥞": "krep", "🌽": "mısır", "🥜": "fıstık", "🌰": "kestane",
}
DRINK = {"☕": "kahve", "🍵": "çay", "🥛": "süt", "💧": "su", "🧃": "meyve suyu", "🥤": "kola"}
# emoji: (object, verb stem)
DO = {
    "🎬": ("film", "izle"), "📺": ("televizyon", "izle"), "📖": ("kitap", "oku"), "📚": ("ders", "çalış"),
    "📰": ("gazete", "oku"), "🎮": ("oyun", "oyna"), "⚽": ("futbol", "oyna"), "🏀": ("basketbol", "oyna"),
    "🏐": ("voleybol", "oyna"), "🎾": ("tenis", "oyna"), "♟️": ("satranç", "oyna"), "🎧": ("müzik", "dinle"),
    "🎶": ("müzik", "dinle"), "🎸": ("gitar", "çal"), "🎹": ("piyano", "çal"), "🎻": ("keman", "çal"),
    "🥁": ("davul", "çal"), "🎤": ("şarkı", "söyle"), "🎨": ("resim", "yap"), "📷": ("fotoğraf", "çek"),
    "🧹": ("temizlik", "yap"), "🛒": ("alışveriş", "yap"), "💃": ("", "dans et"), "🏊": ("", "yüz"), "🏃": ("", "koş"),
    "🚶": ("", "yürü"), "📝": ("ödev", "yap"), "🧘": ("yoga", "yap"), "🎣": ("balık", "tut"), "🏋️": ("spor", "yap"),
}
WHO = {
    "👦": ("Çocuk", "Oğlan"), "👧": ("Kız",), "👨": ("Babam", "Adam"), "👩": ("Annem", "Kadın"), "👴": ("Dedem",),
    "👵": ("Anneannem", "Büyükannem"), "👨‍🏫": ("Öğretmen",), "👩‍🏫": ("Öğretmen",), "👩‍⚕️": ("Doktor",), "👨‍⚕️": ("Doktor",),
    "👮": ("Polis",), "👨‍🌾": ("Çiftçi",), "👩‍🎓": ("Öğrenci",), "👨‍🎓": ("Öğrenci",), "👨‍🍳": ("Aşçı",), "👨‍🚒": ("İtfaiyeci",),
}
PLACE = {
    "🏠": ("evde", "eve"), "🏫": ("okulda", "okula"), "🏖️": ("sahilde", "sahile"), "🌊": ("denizde", "denize"),
    "🌳": ("parkta", "parka"), "🌲": ("ormanda", "ormana"), "⛰️": ("dağda", "dağa"), "🏥": ("hastanede", "hastaneye"),
    "🏢": ("iş yerinde", "işe"), "🏕️": ("kampta", "kampa"), "🏨": ("otelde", "otele"), "🏟️": ("stadyumda", "stadyuma"),
    "🏙️": ("şehirde", "şehre"),
}
RIDE = {
    "🚗": "arabayla", "🚌": "otobüsle", "🚆": "trenle", "✈️": "uçakla", "🚲": "bisikletle", "🚇": "metroyla", "🚕": "taksiyle",
    "🚢": "gemiyle", "🏍️": "motosikletle", "🚶": "yürüyerek", "🏃": "koşarak",
}
WHEN = {"🌙": "gece", "🌅": "sabah erkenden", "🌧️": "yağmurda", "☀️": "güneşli havada", "❄️": "karda", "🎂": "doğum günümde"}
WITH = {"👨‍👩‍👧": "ailemle", "👫": "arkadaşımla", "🐶": "köpeğimle", "👶": "bebekle", "👭": "arkadaşımla"}
FEEL = {
    "😊": ("çok mutluyum", "çok mutluyuz", "çok mutlu"), "😴": ("çok uykum var", "çok uykumuz var", "çok uykusu var"),
    "😡": ("çok kızgınım", "çok kızgınız", "çok kızgın"), "😢": ("çok üzgünüm", "çok üzgünüz", "çok üzgün"),
    "😍": ("bayıldım", "bayıldık", "bayıldı"), "🥳": ("çok eğlendim", "çok eğlendik", "çok eğlendi"),
    "😩": ("çok yoruldum", "çok yorulduk", "çok yoruldu"), "😒": ("canım sıkkın", "canımız sıkkın", "canı sıkkın"),
    "😂": ("çok güldüm", "çok güldük", "çok güldü"), "😌": ("çok huzurluyum", "çok huzurluyuz", "çok huzurlu"),
    "🥶": ("çok üşüdüm", "çok üşüdük", "çok üşüdü"), "🥵": ("çok sıcakladım", "çok sıcakladık", "çok sıcakladı"),
}
TASTE = {"😋": ("çok lezzetliydi", "çok lezzetliydi", "çok beğendi"), "🤢": ("midem bulandı", "midemiz bulandı", "midesi bulandı")}
AT = {"ben": 0, "biz": 1, "o": 2}


def grammar(count, seed=11):
    """Random but always matching sentences. The hand-written pairs give the variety."""
    rng = random.Random(seed)
    pick = lambda d: rng.choice(list(d.items()))  # noqa: E731
    rows = set()

    def action():
        kind = rng.random()
        if kind < 0.35:
            e, noun = pick(EAT)
            return e, noun, "ye"
        if kind < 0.45:
            e, noun = pick(DRINK)
            return e, noun, "iç"
        e, (noun, stem) = pick(DO)
        if stem == "dans et":
            return e, "dans", "et"
        return e, noun, stem

    def verb(form, stem, *who):
        # "et" is the only verb here that softens before a vowel, like "git".
        text = form(stem, *who)
        return re.sub(r"^et(?=[aeıiuü])", "ed", text) if stem == "et" else text

    while len(rows) < count:
        emoji, words = "", []
        who = rng.choice(["ben", "ben", "biz", "o", "o"])
        if who == "o":
            e, names = pick(WHO)
            emoji += e
            words.append(rng.choice(names))
        elif rng.random() < 0.15:
            e, text = pick(WITH)
            emoji += e
            words.append(text)
            who = "ben"
        if rng.random() < 0.15 and who != "o":
            e, text = pick(WHEN)
            emoji += e
            words.append(text)
        tense = rng.choice([past, present, present, future])
        travel = rng.random() < 0.25
        food = False
        if travel:
            e, (_, to) = pick(PLACE)
            if rng.random() < 0.7:
                r, ride = pick(RIDE)
                emoji += r
                words.append(ride)
            emoji += e
            words.append(to)
            stem = "git"
            noun = ""
        else:
            if rng.random() < 0.3:
                e, (at, _) = pick(PLACE)
                emoji += e
                words.append(at)
            if rng.random() < 0.25:
                e, first, first_stem = action()
                emoji += e
                words += [first, verb(and_then, first_stem)]
            e, noun, stem = action()
            if e in emoji:
                continue
            emoji += e
            food = stem in ("ye", "iç")
        words.append(noun)
        if rng.random() < 0.12 and who != "o":
            emoji += rng.choice("❓🤔")
            words.append(verb(shall_we, stem))
            end = ""
        else:
            words.append(verb(tense, stem, who))
            end = "."
            if rng.random() < 0.45 and tense is not future:
                # "gidiyor, çok güldü" mixes tenses, so the present only takes feelings that last.
                lasting = {k: v for k, v in FEEL.items() if tense is past or k in "😊😴😡😢😒😌"}
                e, forms = pick(TASTE if food and tense is past and rng.random() < 0.6 else lasting)
                emoji += e
                words[-1] += ","
                words.append(forms[AT[who]])
        text = " ".join(w for w in words if w) + end
        rows.add((emoji, ("İ" if text[0] == "i" else text[0].upper()) + text[1:]))
    return sorted(rows)


# --- files --------------------------------------------------------------------


def read_pairs(path):
    lines = path.read_text(encoding="utf-8-sig").splitlines()[1:]
    return [tuple(p.strip() for p in line.split("\t")) for line in lines if line.count("\t") == 1]


def emoji_ids(strings):
    """The emoji ids of every string, or None when it holds a word or an unknown emoji."""
    out = []
    for text, occ in zip(strings, c.parse_texts(strings)):
        rest = re.sub(r"[\s\ufe0f]", "", c.strip_emoji(text, occ))
        out.append(None if rest or not occ or any(not o["emojiId"] for o in occ) else [o["emojiId"] for o in occ])
    return out


def string_pairs():
    """The strings of writer_inputs.py with the sentence that was written for each id."""
    out = []
    for path in sorted(STRINGS.glob("strings-*.tsv")):
        emoji = dict(read_pairs(path))
        for part in sorted(STRINGS.glob(f"pairs-{path.stem}*.tsv")):
            out += [{"emoji": emoji[i], "text": t, "source": "strings"} for i, t in read_pairs(part) if t != "-" and i in emoji]
    return out


def load():
    """Training pairs of both sources and the test rows, each as {ids, text, source}."""
    test = [{"emoji": e, "text": t, "source": "test"} for e, t in read_pairs(TEST)]
    for row, ids in zip(test, emoji_ids([r["emoji"] for r in test])):
        assert ids, row
        row["ids"] = ids
    later = [r for path in LATER_TESTS if path.exists() for r in c.read_jsonl(path)]
    test_sets = {frozenset(map(plain_id, r["ids"])) for r in [*test, *later]}
    test_grams = [grams(r["text"]) for r in test]

    rows = [{"emoji": e, "text": t, "source": p.stem} for p in sorted(FOLDER.glob("*.tsv")) for e, t in read_pairs(p)]
    rows += string_pairs()
    rows += [{"emoji": e, "text": t, "source": "grammar"} for e, t in grammar(GRAMMAR_ROWS)]
    drop, kept, seen = Counter(), [], set()
    for row, ids in zip(rows, emoji_ids([r["emoji"] for r in rows])):
        row["ids"] = ids
        key = (tuple(ids or ()), row["text"].lower())
        if not ids or len(ids) > 7:
            drop["emoji string"] += 1
        elif not re.fullmatch(r"[\w\s.,!?…'’:;%-]{2,120}", row["text"]):
            drop["sentence"] += 1
        elif any(c.profane(t) for t in c.tokens(row["text"])):
            drop["profane"] += 1
        elif frozenset(map(plain_id, ids)) in test_sets or any(near(grams(row["text"]), g) for g in test_grams):
            drop["like a test row"] += 1
        elif key in seen:
            drop["repeated"] += 1
        else:
            seen.add(key)
            kept.append(row)
    return kept, test, drop


def main():
    c.utf8_output()
    rows, test, drop = load()
    print(f"{len(rows)} pairs, {len(test)} test rows, dropped {dict(drop)}")
    print(dict(Counter(r["source"] for r in rows)))
    written = [r for r in rows if r["source"] != "grammar"]
    print("different emojis, written:", len({i for r in written for i in r["ids"]}), " all:", len({i for r in rows for i in r["ids"]}))
    for name in sorted({r["source"] for r in rows}):
        print(name)
        part = [r for r in rows if r["source"] == name]
        for r in random.Random(3).sample(part, min(14, len(part))):
            print("  ", r["emoji"], "=", r["text"])


if __name__ == "__main__":
    main()
