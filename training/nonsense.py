"""Meaningless texts with an emoji, so that the models learn to answer "belirsiz" instead of guessing.

Random letters are common laughter in Turkish chats, so emoji that laugh or cry are left out. The rows go
to label.py --synthetic like the other written rows and are used only if the labeller also says "belirsiz".
"""

import random
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import common as c  # noqa: E402

GLYPHS = "🙃 🙂 😊 👏 🙏 👍 🔥 😏 🙄 😒 😳 🤔 👀 🎉 💪 🥺 😎 💯 🤝 🌹 ❤️ 😍 😡 😤 😢 💔 ☀️ ⚽ 🚗 📚".split()
KEYBOARD = ("qwertyuıopğü", "asdfghjklşi", "zxcvbnmöç")
COUNT = 600
# Only for checking; never trained on.
HELD = ["zxcvb 👏", "qweqwe 😊", "hjklş 🙄", "mnbvc 🔥", "ghjk ghjk 🙂", "plokij ❤️", "asdfgh 🙃", "wertyu 👍",
        "xcvxcv 😡", "rtyrty 🎉", "bnmbnm 🙏", "fghfgh 😢"]
HELD_TEST = ["dfghj 👏", "poıuy 😊", "vbnvbn 🙄", "kjhgf 🔥", "tyuı tyuı 🙂", "lkjhg ❤️", "sdfsdf 🙃", "ertert 👍",
             "cvbcvb 😡", "uıouıo 🎉", "nbvcx 🙏", "gfdgfd 😢"]


def word(rng):
    kind = rng.randrange(4)
    if kind == 0:  # A run of neighbouring keys.
        row = rng.choice(KEYBOARD)
        size = rng.randint(4, 7)
        start = rng.randrange(len(row) - size + 1)
        return row[start : start + size]
    if kind == 1:
        row = rng.choice(KEYBOARD)
        return "".join(rng.choice(row) for _ in range(rng.randint(4, 8)))
    if kind == 2:
        return "".join(rng.choice("bcdfghjklmnprstvyz") for _ in range(rng.randint(3, 7)))
    part = "".join(rng.choice("qwxzjğf") + rng.choice("aeıioöuü") for _ in range(2))
    return part * rng.randint(1, 2)


def rows():
    rng, texts = random.Random(7), {}
    held = {w for t in HELD + HELD_TEST for w in t.split()[:-1]}
    while len(texts) < COUNT:
        words = [word(rng) for _ in range(rng.choice((1, 1, 1, 2, 2, 3)))]
        if held.isdisjoint(words):
            texts[f"{' '.join(words)} {rng.choice(GLYPHS)}"] = None
    out = []
    for text, occ in zip(texts, c.parse_texts(list(texts))):
        for r in c.rows_from_text(text, occ):
            key = "n" + c.stable_hash(text)[:15]
            out.append(r | {"id": key, "group": key, "intended": "belirsiz"})
    return out
