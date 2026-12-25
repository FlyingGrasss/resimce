"""Writes model.json for TypeScript and parity.json, a fixture made only of invented sentences."""

import argparse
import base64
import json
import pickle
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import common as c  # noqa: E402
from model import EMOJI_SCALE  # noqa: E402
import numpy as np  # noqa: E402

INVENTED = [s["example"] for s in c.SENSES["senses"]] + [
    "İyi ki doğdun canım arkadaşım!!! 🎉🎂❤️",
    "IŞIK yine gitti, 3. kez... 😡😡",
    "Bugün çoooook güldük 😂😂😂 ama sonra ağladık 😭",
    "😂",
    "Yeni sayfamız https://ornek.example/a?b=1 burada 👉 @ornek_hesap bak 😍",
    "Türkiye 🇹🇷 maçı 2️⃣ gün sonra ⚽",
    "Ders bitti mi 🤔 yoksa ben mi yanlış duydum 🙈",
    "Rüzgâr çok sert 👨‍👩‍👧 evde kaldık 👍🏽",
]


def main():
    c.utf8_output()
    parser = argparse.ArgumentParser()
    parser.add_argument("--model", type=Path, default=c.WORK / "model")
    args = parser.parse_args()
    with open(args.model / "model.pkl", "rb") as f:
        saved = pickle.load(f)
    model = saved["model"]

    names = [n for v in model.vectorizers.values() for n in v.get_feature_names_out()]
    leaks = [n for n in names if "@" in n or any(c.profane(t) for t in c.tokens(n) if len(t) > 3)]
    leaks += [n for n in model.vectorizers["word"].get_feature_names_out()
              if any(c.profane(t.lstrip("<")) for t in n.split())]
    if leaks:
        sys.exit(f"{len(leaks)} exported features look like handles or profanity; nothing was written.")

    coef, intercept = model.classifier.coef_, model.classifier.intercept_
    if len(model.classes) == 2:  # scikit-learn keeps one row here; softmax over (0, x) is the same model.
        coef, intercept = np.vstack([0 * coef, coef]), np.array([0, intercept[0]])
    factors = [np.full(len(v.get_feature_names_out()), EMOJI_SCALE if name == "emoji" else 1.0)
               for name, v in model.vectorizers.items()]
    coef = coef * np.concatenate(factors)
    scale = float(np.abs(coef).max() / 32767)
    packed = np.round(coef.T / scale).astype("<i2")  # feature by class
    exported = {
        "format": 1, "senses": c.SENSES["version"], "labeller": saved["labeller"], "classes": model.classes,
        "blocks": {
            name: {"features": list(map(str, v.get_feature_names_out())),
                   **({"idf": [round(float(x), 4) for x in v.idf_]} if v.use_idf else {})}
            for name, v in model.vectorizers.items()
        },
        "intercept": [round(float(x), 5) for x in intercept],
        "scale": scale, "coef": base64.b64encode(packed.tobytes()).decode(),
    }

    cases = []
    for text, occ in zip(INVENTED, c.parse_texts(INVENTED)):
        for row in c.rows_from_text(text, occ):
            p = model.probabilities([row])[0]
            cases.append({"text": text, "ordinal": row["ordinal"], "emojiId": row["emojiId"],
                          "sense": model.classes[int(p.argmax())], "probabilities": [round(float(x), 5) for x in p]})
    for name, value in (("model.json", exported), ("parity.json", {"tolerance": 0.002, "cases": cases})):
        path = args.model / name
        path.write_text(json.dumps(value, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
        print(f"{path}  {path.stat().st_size / 1024:.0f} KB")
    print(f"features {len(names)}  classes {len(model.classes)}  parity cases {len(cases)}")


if __name__ == "__main__":
    main()
