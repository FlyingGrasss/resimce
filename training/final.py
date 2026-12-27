"""Trains and exports the two models of the site.

Large: BERTurk. Small: ELECTRA-small, taught by the mean of three BERTurk runs.
Synthetic and swapped rows are used for training only, and only where the labeller agreed with
the intended sense. The exported small files are scored too, because they are what the site uses.
Scores are agreement with machine labels, not accuracy.

  final.py            the same steps on the validation part; may be repeated
  final.py --test     the test part; runs once and writes the files for the site
"""

import inspect
import json
import sys
import time
from collections import Counter
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import bert as B  # noqa: E402
import common as c  # noqa: E402
import numpy as np  # noqa: E402
import onnx  # noqa: E402
import onnxruntime  # noqa: E402
import torch  # noqa: E402
from model import SenseModel, macro_f1  # noqa: E402
from onnxruntime.quantization import QuantType, quantize_dynamic  # noqa: E402
from onnxruntime.quantization.matmul_nbits_quantizer import (  # noqa: E402
    DefaultWeightOnlyQuantConfig,
    MatMulNBitsQuantizer,
)
from train import per_emoji_majority, split  # noqa: E402
from transformers import AutoTokenizer  # noqa: E402

SMALL = "electra-small"
B.ENCODERS[SMALL] = ("dbmdz/electra-small-turkish-cased-discriminator", "6e0249165ebce3a4c15aae466387cb2127a7f076")
SMALL_EPOCHS, SMALL_RATE = 20, 2e-4
INVENTED = [
    "Gülmekten öldüm 😭", "Yine geç kaldın, bravo 👏", "Ders bitti mi 🤔 yoksa ben mi yanlış duydum 🙈",
    "Bugün çoooook güldük 😂😂😂 ama sonra ağladık 😭", "IŞIK yine gitti, 3. kez... 😡😡", "😂",
    "Yeni sayfamız https://ornek.example/a?b=1 burada 👉 @ornek_hesap bak 😍", "Türkiye 🇹🇷 maçı 2️⃣ gün sonra ⚽",
    "Rüzgâr çok sert 👨‍👩‍👧 evde kaldık 👍🏽", "İyi ki doğdun canım arkadaşım!!! 🎉🎂❤️",
]


def load(test):
    silver = {d["id"]: d["sense"] for d in c.read_jsonl(c.WORK / "silver.jsonl") if d["sense"]}
    pool = c.read_jsonl(c.WORK / "pool.jsonl")
    rows = [r for r in pool if r["id"] in silver]
    labels = [silver[r["id"]] for r in rows]
    train_at, score_at = next(split(rows, labels, 5))
    away = {rows[i]["group"] for i in score_at}
    if not test:
        rows, labels = [rows[i] for i in train_at], [labels[i] for i in train_at]
        train_at, score_at = next(split(rows, labels, 5))
        away |= {rows[i]["group"] for i in score_at}
    checked = {d["id"]: d["sense"] for d in c.read_jsonl(c.WORK / "synthetic_silver_qwen359b.jsonl")}
    extra = [r for r in c.read_jsonl(c.WORK / "synthetic.jsonl")
             if checked.get(r["id"]) == r["intended"] and r["group"] not in away]
    train = [rows[i] for i in train_at]
    y = [labels[i] for i in train_at]
    unlabelled = [r for r in pool if r["id"] not in silver and r["group"] not in away]
    score = [rows[i] for i in score_at]
    assert not away & {r["group"] for r in train + extra + unlabelled}
    return train, y, extra, [r["intended"] for r in extra], unlabelled, score, np.array([labels[i] for i in score_at])


def contrast(part):
    lines = [t.split("\t") for t in (c.ROOT / "contrast.tsv").read_text(encoding="utf-8").splitlines()[1:]]
    pairs = [(t[1], t[2].split(",")) for t in lines if t[0] == part]
    return pairs, [c.rows_from_text(t, o)[0] for (t, _), o in zip(pairs, c.parse_texts([t for t, _ in pairs]))]


def export(net, name, path):
    """Writes the model with 4-bit weights and returns a function that runs the written file."""
    source, commit = B.ENCODERS[name]
    tok = AutoTokenizer.from_pretrained(source, revision=commit)
    net = net.cpu().float().eval()
    x = dict(tok(["bir", "iki sözcük"], ["a", "b"], padding=True, return_tensors="pt"))
    # The exporter names the inputs by position, so they must be in the order of `forward`.
    x = {n: x[n] for n in inspect.signature(net.forward).parameters if n in x}
    assert len(x) == 3
    full = path.with_suffix(".full.onnx")
    torch.onnx.export(
        net, (), str(full), kwargs=x, input_names=list(x), output_names=["logits"], opset_version=17, dynamo=False,
        dynamic_axes={n: {0: "batch", 1: "tokens"} for n in x} | {"logits": {0: "batch"}},
    )
    # 8-bit embeddings, 4-bit weights elsewhere; activations stay in full precision.
    quantize_dynamic(str(full), str(path), weight_type=QuantType.QInt8, op_types_to_quantize=["Gather"])
    packed = MatMulNBitsQuantizer(
        onnx.load(str(path)), algo_config=DefaultWeightOnlyQuantConfig(block_size=32, is_symmetric=True, bits=4))
    packed.process()
    packed.model.save_model_to_file(str(path), False)
    full.unlink()
    session = onnxruntime.InferenceSession(str(path))

    def predict(rows):
        out = []
        for i in range(0, len(rows), 8):
            a, b = zip(*(B.pair(r, False) for r in rows[i : i + 8]))
            q = tok(list(a), list(b), truncation="only_first", max_length=B.MAX_LENGTH, padding=True, return_tensors="np")
            z = session.run(None, {k: q[k].astype(np.int64) for k in x})[0]
            z = np.exp(z - z.max(1, keepdims=True))
            out.append(z / z.sum(1, keepdims=True))
        return np.concatenate(out)

    return predict, tok


def main():
    c.utf8_output()
    test = "--test" in sys.argv
    out = c.WORK / ("site" if test else "site_check")
    if test and (out / "metrics.json").exists():
        sys.exit("The test part has already been scored.")
    out.mkdir(exist_ok=True)
    train, y, extra, y_extra, unlabelled, score, truth = load(test)
    pairs, rows = contrast("test" if test else "dev")
    x, labels = train + extra, y + y_extra
    result = {
        "note": "agreement with machine labels, not accuracy", "part": "test" if test else "validation",
        "rows": {"real_train": len(train), "extra_train": len(extra), "unlabelled_for_small": len(unlabelled),
                 "scored": len(score), "contrast": len(pairs)},
        "support": Counter(truth.tolist()), "scores": {},
    }
    print(result["rows"], flush=True)

    def report(name, on_real, on_contrast):
        found = np.array(on_real)
        ok = [p in e for p, (_, e) in zip(on_contrast, pairs)]
        result["scores"][name] = {
            "agreement": float((found == truth).mean()), "macro_f1": macro_f1(truth, list(found)),
            "contrast_right": sum(ok), "per_class": {s: float((found[truth == s] == s).mean()) for s in result["support"]},
            "contrast_wrong": [[t, str(p)] for (t, _), p, o in zip(pairs, on_contrast, ok) if not o],
        }
        s = result["scores"][name]
        print(f"RESULT {name:<22} agreement {s['agreement']:.3f}  F1 {s['macro_f1']:.3f}  contrast {sum(ok)}/{len(ok)}", flush=True)

    table, common = per_emoji_majority(train, y), Counter(y).most_common(1)[0][0]
    report("emoji only", [table.get(r["emojiId"], common) for r in score], [table.get(r["emojiId"], common) for r in rows])
    old = SenseModel(1.0).fit(train, y)
    report("tf-idf", old.predict(score), old.predict(rows))

    soft, large = 0, None
    for seed in B.TEST_SEEDS:
        started = time.time()
        model = B.fit("berturk", x, labels, B.EPOCHS, seed)
        soft = soft + model(x + unlabelled) / len(B.TEST_SEEDS)
        report(f"berturk seed {seed}", B.senses(model(score)), B.senses(model(rows)))
        print(f"{time.time() - started:.0f} s", flush=True)
        if seed == B.TEST_SEEDS[0]:
            large = model.net.cpu()
        del model
        torch.cuda.empty_cache()
    small = B.fit(SMALL, x + unlabelled, labels + [None] * len(unlabelled), SMALL_EPOCHS, 1, soft=soft, rate=SMALL_RATE)
    report("small", B.senses(small(score)), B.senses(small(rows)))

    parity = {"tolerance": 0.02, "cases": []}
    invented = [r | {"text": t} for t, o in zip(INVENTED, c.parse_texts(INVENTED)) for r in c.rows_from_text(c.normalise(t), c.parse_texts([c.normalise(t)])[0])]
    for name, net, encoder in (("large", large, "berturk"), ("small", small.net, SMALL)):
        predict, tok = export(net, encoder, out / f"{name}.onnx")
        report(f"{name} exported", B.senses(predict(score)), B.senses(predict(rows)))
        if name == "small":
            for r in invented:
                a, b = B.pair(r, False)
                parity["cases"].append({
                    "text": r["text"], "ordinal": r["ordinal"], "ids": tok(a, b)["input_ids"],
                    "probabilities": [round(float(p), 5) for p in predict([r])[0]]})
    vocab = [w for w, _ in sorted(tok.get_vocab().items(), key=lambda q: q[1])]
    for file, value in (("encoder.json", {"classes": c.SENSE_IDS, "vocab": vocab, "names": B.NAMES}), ("parity.json", parity),
                        ("metrics.json", result)):
        (out / file).write_text(json.dumps(value, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    print(json.dumps(result, ensure_ascii=False, indent=1))
    print({p.name: round(p.stat().st_size / 1e6, 1) for p in out.iterdir()})


if __name__ == "__main__":
    main()
