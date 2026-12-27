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
import nonsense  # noqa: E402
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
    """The parts are cut with the labels of version 2, so its test rows were never trained on in any version."""
    first = {d["id"]: d["sense"] for d in c.read_jsonl(c.WORK / "silver_v2.jsonl") if d["sense"]}
    silver = {d["id"]: d["sense"] for d in c.read_jsonl(c.WORK / "silver.jsonl") if d["sense"]}
    pool = c.read_jsonl(c.WORK / "pool.jsonl")
    rows = [r for r in pool if r["id"] in first]
    labels = [first[r["id"]] for r in rows]
    train_at, score_at = next(split(rows, labels, 5))
    away = {rows[i]["group"] for i in score_at}
    if not test:
        rows, labels = [rows[i] for i in train_at], [labels[i] for i in train_at]
        train_at, score_at = next(split(rows, labels, 5))
        away |= {rows[i]["group"] for i in score_at}
    score = [rows[i] for i in score_at if rows[i]["id"] in silver]
    train = [r for r in pool if r["id"] in silver and r["group"] not in away]
    checked = {d["id"]: d["sense"] for d in c.read_jsonl(c.WORK / "synthetic_silver_qwen359b.jsonl")}
    checked |= {d["id"]: d["sense"] for d in c.read_jsonl(c.WORK / "synthetic_silver_deepseek.jsonl")}
    extra = [r for r in c.read_jsonl(c.WORK / "synthetic.jsonl")
             if checked.get(r["id"]) == r["intended"] and r["group"] not in away]
    unlabelled = [r for r in pool if r["id"] not in silver and r["group"] not in away]
    assert not away & {r["group"] for r in train + extra + unlabelled}
    return (train, [silver[r["id"]] for r in train], extra, [r["intended"] for r in extra], unlabelled, score,
            np.array([silver[r["id"]] for r in score]))


def upper(text):
    return text.replace("i", "İ").replace("ı", "I").upper()


def plain(text):
    return text.replace("İ", "i").replace("I", "ı").lower().translate(str.maketrans("çğıöşüâîû", "cgiosuaiu"))


def rewritten(rows, labels):
    """Copies of a part of the training rows in capitals or without Turkish letters."""
    out, y = [], []
    for r, label in zip(rows, labels):
        turn = c.stable_hash("form" + r["id"])
        turn = int(turn[:8], 16) % 100 if isinstance(turn, str) else turn % 100
        change = upper if turn < 20 else plain if turn < 28 else None
        if change:
            out.append(r | {"marked": change(r["marked"])})
            y.append(label)
    return out, y


def checks(test):
    """Written sentences: name -> (texts, rows, accepted senses). The test file is read only by --test."""
    pairs = [line.split("\t") for line in
             (c.ROOT / ("contrast3.tsv" if test else "contrast2.tsv")).read_text(encoding="utf-8").splitlines()[1:]]
    held = nonsense.HELD_TEST if test else nonsense.HELD
    sets = {"written": [(t, t, e) for e, t in pairs], "written, capitals": [(t, upper(t), e) for e, t in pairs],
            "nonsense": [(t, t, "belirsiz") for t in held]}
    old = "test" if test else "dev"
    sets["version 2 sentences"] = [(t, t, e) for t, e in ((t, ",".join(e)) for t, e in contrast(old)[0])]
    return {n: ([t for _, t, _ in v], [c.rows_from_text(t, o)[0] for (_, t, _), o in zip(v, c.parse_texts([t for _, t, _ in v]))],
                [e.split(",") for _, _, e in v]) for n, v in sets.items()}


def fresh():
    """Real rows set aside before the first training and never scored: those on which both labellers agree."""
    a, b = ({d["id"]: d["sense"] for d in c.read_jsonl(c.WORK / f"gold_silver_{n}.jsonl")} for n in ("gemma4e4b", "qwen359b"))
    rows = [r for r in c.read_jsonl(c.WORK / "gold_rows.jsonl") if a.get(r["id"]) and a[r["id"]] == b.get(r["id"])]
    return rows, np.array([a[r["id"]] for r in rows])


def file_predictor(path, name):
    """Runs an exported file."""
    source, commit = B.ENCODERS[name]
    tok, session = AutoTokenizer.from_pretrained(source, revision=commit), onnxruntime.InferenceSession(str(path))
    names = [i.name for i in session.get_inputs()]

    def predict(rows):
        out = []
        for i in range(0, len(rows), 8):
            a, b = zip(*(B.pair(r, False) for r in rows[i : i + 8]))
            q = tok(list(a), list(b), truncation="only_first", max_length=B.MAX_LENGTH, padding=True, return_tensors="np")
            z = session.run(None, {k: q[k].astype(np.int64) for k in names})[0]
            z = np.exp(z - z.max(1, keepdims=True))
            out.append(z / z.sum(1, keepdims=True))
        return np.concatenate(out)

    return predict, tok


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
    return file_predictor(path, name)


def main():
    c.utf8_output()
    test = "--test" in sys.argv
    out = c.WORK / ("site3" if test else "site3_check")
    if test and (out / "metrics.json").exists():
        sys.exit("The test part has already been scored.")
    out.mkdir(exist_ok=True)
    train, y, extra, y_extra, unlabelled, score, truth = load(test)
    written = checks(test)
    forms, y_forms = rewritten(train + extra, y + y_extra)
    x, labels = train + extra + forms, y + y_extra + y_forms
    new_rows, new_truth = fresh() if test else ([], np.array([]))
    result = {
        "note": "agreement with machine labels, not accuracy", "part": "test" if test else "validation",
        "rows": {"real_train": len(train), "extra_train": len(extra), "unlabelled_for_small": len(unlabelled),
                 "rewritten": len(forms), "scored": len(score), "fresh": len(new_rows)},
        "support": Counter(truth.tolist()), "scores": {},
    }
    print(result["rows"], flush=True)

    def report(name, predict):
        found = np.array(predict(score))
        s = result["scores"][name] = {
            "agreement": float((found == truth).mean()), "macro_f1": macro_f1(truth, list(found)),
            "per_class": {k: float((found[truth == k] == k).mean()) for k in result["support"]}, "written": {},
        }
        line = f"RESULT {name:<16} agreement {s['agreement']:.3f}  F1 {s['macro_f1']:.3f}"
        if new_rows:
            g = np.array(predict(new_rows))
            s["fresh"] = {"agreement": float((g == new_truth).mean()), "macro_f1": macro_f1(new_truth, list(g))}
            line += f"  fresh {s['fresh']['agreement']:.3f} F1 {s['fresh']['macro_f1']:.3f}"
        for part, (texts, rows, expected) in written.items():
            got = predict(rows)
            wrong = [[t, str(p)] for t, p, e in zip(texts, got, expected) if p not in e]
            s["written"][part] = {"right": len(rows) - len(wrong), "of": len(rows), "wrong": wrong}
            line += f"  {part} {len(rows) - len(wrong)}/{len(rows)}"
        print(line, flush=True)

    table, common = per_emoji_majority(train, y), Counter(y).most_common(1)[0][0]
    report("emoji only", lambda rows: [table.get(r["emojiId"], common) for r in rows])
    old = SenseModel(1.0).fit(train, y)
    report("tf-idf", old.predict)
    for name, encoder in (("large", "berturk"), ("small", SMALL)):  # The files of version 2, on the same rows.
        predict = file_predictor(c.WORK / "site" / f"{name}.onnx", encoder)[0]
        report(f"{name} version 2", lambda rows: B.senses(predict(rows)))

    soft, large = 0, None
    for seed in B.TEST_SEEDS:
        started = time.time()
        model = B.fit("berturk", x, labels, B.EPOCHS, seed)
        soft = soft + model(x + unlabelled) / len(B.TEST_SEEDS)
        report(f"berturk seed {seed}", lambda rows: B.senses(model(rows)))
        print(f"{time.time() - started:.0f} s", flush=True)
        if seed == B.TEST_SEEDS[0]:
            large = model.net.cpu()
        del model
        torch.cuda.empty_cache()
    small = B.fit(SMALL, x + unlabelled, labels + [None] * len(unlabelled), SMALL_EPOCHS, 1, soft=soft, rate=SMALL_RATE)
    report("small", lambda rows: B.senses(small(rows)))

    parity = {"tolerance": 0.02, "cases": []}
    invented = [r | {"text": t} for t, o in zip(INVENTED, c.parse_texts(INVENTED)) for r in c.rows_from_text(c.normalise(t), c.parse_texts([c.normalise(t)])[0])]
    for name, net, encoder in (("large", large, "berturk"), ("small", small.net, SMALL)):
        predict, tok = export(net, encoder, out / f"{name}.onnx")
        report(f"{name} exported", lambda rows: B.senses(predict(rows)))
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
