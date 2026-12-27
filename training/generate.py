"""Synthetic messages for emoji whose uses are rare or one-sided in the collected texts.

A local Ollama model writes short messages for an emoji and an intended sense. label.py then
labels them without seeing the intended sense; only rows where both agree are used, and only
for training, never in the test part. Resumable: every finished request is saved.

  generate.py --model NAME [--rounds 6]
"""

import argparse
import json
import random
import re
import sys
import time
from collections import Counter
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import common as c  # noqa: E402
import label as L  # noqa: E402

# Uses to cover, not labels of any sentence.
USES = {
    "😭": "mizah uzuntu sevgi kutlama", "💀": "mizah", "👏": "kutlama onay alay", "🙏": "rica_dua tesekkur",
    "🙃": "alay uzuntu", "🔥": "sevgi onay nesne", "😂": "mizah alay", "🤣": "mizah alay", "😅": "mizah uzuntu",
    "😊": "sevgi tesekkur onay", "🙂": "alay onay", "👍": "onay alay", "❤️": "sevgi tesekkur", "😍": "sevgi",
    "😢": "uzuntu", "💔": "uzuntu", "😡": "ofke", "😤": "ofke", "😒": "ofke alay", "🙄": "alay ofke",
    "😏": "alay", "🤡": "alay", "😳": "saskinlik", "😱": "saskinlik", "🤔": "saskinlik alay", "👀": "saskinlik",
    "🎉": "kutlama alay", "🥳": "kutlama", "💪": "onay kutlama", "🥺": "rica_dua uzuntu sevgi", "😎": "onay kutlama",
    "💯": "onay", "🤝": "onay tesekkur", "🌹": "sevgi tesekkur nesne", "🎂": "kutlama nesne", "☕": "nesne",
    "🌊": "nesne", "🐱": "nesne sevgi", "⚽": "nesne", "🍕": "nesne", "🚗": "nesne", "📚": "nesne", "☀️": "nesne",
    "😴": "uzuntu nesne", "🤦": "ofke uzuntu", "🤷": "saskinlik", "😘": "sevgi", "🤗": "sevgi tesekkur",
}
TOPICS = [
    "sınav ve notlar", "geç kalan arkadaş", "aile yemeği", "evcil hayvan", "otobüs ve trafik", "maç sonucu", "komik bir video",
    "unutulan eşya", "doğum günü", "hastalık", "yeni telefon", "ödev", "tatil planı", "hava durumu", "alışveriş", "dizi ve film",
    "kardeşle kavga", "iş yeri", "internetin kesilmesi", "yemek yapma", "eski fotoğraflar", "sakarlık", "yarışma", "şarkı ve konser",
    "erken kalkmak", "komşular", "bir vedalaşma", "grup projesi", "saç kesimi", "kargo", "spor yapmak", "oyun oynamak",
]
STYLES = [
    "bir lise öğrencisi arkadaşına", "bir anne ailesine", "bir üniversite öğrencisi gruba", "bir baba çocuğuna",
    "bir iş arkadaşı diğerine", "biri sosyal medyada herkese", "bir kuzen diğerine",
]
COUNT = 8
SCHEMA = {
    "type": "object",
    "properties": {"mesajlar": {"type": "array", "items": {"type": "string"}, "minItems": COUNT, "maxItems": COUNT}},
    "required": ["mesajlar"],
}


# Uses the first rounds covered badly: the sense did not show in the words, so the labeller refused most rows.
FOCUS = {
    ("😭", "mizah"): "Yazan çok gülüyor. Gülünç bir olay anlatsın veya komik bir şeye tepki versin; güldüğü sözcüklerden belli olsun.",
    ("😭", "sevgi"): "Yazan bir şeyi çok sevimli veya çok güzel bulup duygulanıyor. Beğendiği şey sözcüklerden belli olsun.",
    ("👍", "alay"): "Yazan kötü bir davranışı veya sonucu över gibi yapıyor. Neyin kötü olduğu cümlede açıkça geçsin.",
    ("👏", "alay"): "Yazan kötü bir davranışı veya sonucu över gibi yapıyor. Neyin kötü olduğu cümlede açıkça geçsin.",
    ("👏", "onay"): "Yazan gerçekten başarılı bir işi içtenlikle övüyor. Neyin iyi yapıldığı cümlede geçsin.",
    ("😂", "alay"): "Yazan karşısındaki kişinin söylediğiyle dalga geçiyor ve ona inanmıyor. Bu, sözcüklerden belli olsun.",
    ("👏", "kutlama"): "Yazan birini içtenlikle tebrik ediyor. Tebrikler, tebrik ederim veya hayırlı olsun gibi bir söz geçsin; bazı mesajlar iki üç sözcük olsun.",
    ("🌹", "nesne"): "Yazan çiçeğin kendisinden söz ediyor; bahçe, saksı, satış veya bakım gibi. Kimseye sevgi bildirmesin.",
}
FOCUS_ROUNDS = 40


def write(model, glyph, sense, topic, style, seed, hint=""):
    prompt = (
        f"Türkçe yazışmalardan {COUNT} farklı kısa mesaj yaz. Yazan: {style}. Konu: {topic}.\n"
        f"Her mesajda {glyph} resimcesi tam bir kez geçsin ve şu anlamda kullanılsın: {sense['name']}. "
        f"{sense['definition']} {hint}\n"
        "Mesajlar gerçek insanların yazdığı gibi doğal ve günlük olsun, 2 ile 15 sözcük arasında kalsın. "
        "Bazıları çok kısa olsun. Cümle kalıpları birbirine benzemesin. Anlamın adını veya açıklamasını yazma. "
        "Küfür, gerçek kişi adı ve başka resimce kullanma."
    )
    reply = L.call("/api/chat", {
        "model": model, "stream": False, "think": False, "keep_alive": "30m", "format": SCHEMA,
        "messages": [{"role": "user", "content": prompt}],
        "options": {"temperature": 0.9, "seed": seed, "num_ctx": 2048, "num_predict": 700},
    }, timeout=300)
    try:
        return [m for m in json.loads(reply["message"]["content"])["mesajlar"] if isinstance(m, str)]
    except (ValueError, KeyError, TypeError):
        return []


def grams(text):
    key = " " + " ".join(re.findall(r"\w+", text.lower())) + " "
    return {key[i : i + 4] for i in range(len(key) - 3)}


def near(a, b):
    return len(a & b) >= 0.6 * len(a | b)


def held_out():
    files = ("contrast.tsv", "contrast2.tsv", "contrast3.tsv")
    return [grams(line.split("\t")[1]) for f in files for line in (c.ROOT / f).read_text(encoding="utf-8").splitlines()[1:]]


def main():
    c.utf8_output()
    parser = argparse.ArgumentParser()
    parser.add_argument("--model", required=True)
    parser.add_argument("--rounds", type=int, default=6)
    args = parser.parse_args()
    raw = c.WORK / "synthetic_raw.jsonl"
    senses = {s["id"]: s for s in c.SENSES["senses"]}
    done = {d["key"] for d in c.read_jsonl(raw)}
    jobs = [(g, s, n) for n in range(args.rounds) for g, u in USES.items() for s in u.split()]
    jobs += [(g, s, f"focus{n}") for n in range(FOCUS_ROUNDS) for g, s in FOCUS]
    started = time.time()
    with open(raw, "a", encoding="utf-8", newline="\n") as out:
        for i, (glyph, sense, n) in enumerate(jobs, 1):
            key = f"{glyph}|{sense}|{n}"
            if key in done:
                continue
            rng = random.Random(c.stable_hash(key))
            topic, style = rng.choice(TOPICS), rng.choice(STYLES)
            texts = write(args.model, glyph, senses[sense], topic, style, rng.randrange(10**6),
                          FOCUS[glyph, sense] if str(n).startswith("focus") else "")
            out.write(json.dumps({"key": key, "glyph": glyph, "sense": sense, "model": args.model, "texts": texts},
                                 ensure_ascii=False) + "\n")
            out.flush()
            if i % 50 == 0:
                print(f"{i}/{len(jobs)}  {time.time() - started:.0f} s", flush=True)

    # The hand-written check sentences must not leak into training.
    held = held_out()
    drop, texts, kept = Counter(), [], {}
    for d in c.read_jsonl(raw):
        for text in d["texts"]:
            text = c.normalise(text)
            g = grams(text)
            if re.search(r"[{}\[\]*<>]", text):
                drop["broken"] += 1
            elif any(c.profane(t) for t in c.tokens(text)):
                drop["profane"] += 1
            elif any(near(g, h) for h in held):
                drop["like a check sentence"] += 1
            elif any(near(g, h) for h in kept.setdefault(d["glyph"], [])):
                drop["repeated"] += 1
            else:
                kept[d["glyph"]].append(g)
                texts.append((text, d))
    rows = []
    for (text, d), occ in zip(texts, c.parse_texts([t for t, _ in texts])):
        found = c.rows_from_text(text, occ)
        if len(found) != 1 or found[0]["glyph"].replace("\ufe0f", "") != d["glyph"].replace("\ufe0f", ""):
            drop["wrong emoji"] += 1
            continue
        row = found[0]
        row["id"] = "s" + c.stable_hash(text)[:15]
        row["group"] = row["id"]
        row["intended"] = d["sense"]
        rows.append(row)
    c.write_jsonl(c.WORK / "written.jsonl", rows)
    print(f"kept {len(rows)}  dropped {dict(drop)}")


if __name__ == "__main__":
    main()
