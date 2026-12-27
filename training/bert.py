"""Fine-tunes pretrained Turkish encoders on the same labels and the same test part as train.py.

The encoder is chosen on a validation part cut from the training rows.
The test part is scored once, with the chosen setting only. Scores are agreement with
machine labels, not accuracy.

  bert.py            choose, then test
  bert.py --quick    one epoch on few rows, no test; only checks that everything runs
"""

import argparse
import json
import os
import re
import sys
import time
from collections import defaultdict
from pathlib import Path

os.environ["USE_HUB_KERNELS"] = "NO"  # Otherwise transformers looks for extra kernels online in every epoch.
sys.path.insert(0, str(Path(__file__).resolve().parent))
import common as c  # noqa: E402
import numpy as np  # noqa: E402
import torch  # noqa: E402
from model import SenseModel, macro_f1  # noqa: E402
from train import split  # noqa: E402
from transformers import AutoModelForSequenceClassification, AutoTokenizer, get_linear_schedule_with_warmup  # noqa: E402

ENCODERS = {  # Pinned commits, both MIT.
    "berturk": ("dbmdz/bert-base-turkish-cased", "b6e1de16c983e0f2c70664591ea3f22810072608"),
    "bertweet": ("VRLLAB/TurkishBERTweet", "b7a3f263649e6f7889d665555762a9aa827c860b"),
}
EPOCHS, BATCH, RATE, MAX_LENGTH = 6, 32, 3e-5, 128
TEST_SEEDS = (1, 2, 3)


def emoji_names():
    data = json.loads((c.ROOT.parent / "data" / "raw" / "tr-annotations.json").read_text(encoding="utf-8"))
    derived = json.loads((c.ROOT.parent / "data" / "raw" / "tr-derived.json").read_text(encoding="utf-8"))
    found = {}
    for block in (data["annotations"]["annotations"], derived["annotationsDerived"]["annotations"]):
        for glyph, entry in block.items():
            if entry.get("tts"):
                found[glyph.replace("\ufe0f", "")] = entry["tts"][0]
    return found


NAMES = emoji_names()
GLYPH = re.compile("|".join(re.escape(g) for g in sorted(NAMES, key=len, reverse=True) if ord(g[0]) > 0x2000))


def named(text):
    """The encoders do not know most emoji, so each one is written with its Turkish name."""
    return re.sub(r"\s+", " ", GLYPH.sub(lambda m: f" ({NAMES[m.group()]}) ", text.replace("\ufe0f", ""))).strip()


def pair(row, lower):
    a, b = named(row["marked"].replace("⟦", " [ ").replace("⟧", " ] ")), named(row["glyph"])
    if lower:
        a, b = (t.replace("I", "ı").replace("İ", "i").lower() for t in (a, b))
    return a, b


def fit(name, rows, y, epochs, seed, watch=None, soft=None, rate=None, squared=False):
    """Trains one encoder. `watch` gets the model after every epoch.

    `soft` holds the probabilities of a larger model for each row; the encoder then learns from
    both. A label of None means that only `soft` is used for that row.
    `squared` replaces cross entropy by the squared error of the probabilities.
    """
    torch.manual_seed(seed)
    path, commit = ENCODERS[name]
    tok = AutoTokenizer.from_pretrained(path, revision=commit)
    net = AutoModelForSequenceClassification.from_pretrained(path, revision=commit, num_labels=len(c.SENSE_IDS)).cuda()
    lower = name == "bertweet"
    target = torch.tensor([-100 if v is None else c.SENSE_IDS.index(v) for v in y])
    counts = np.bincount(target[target >= 0].numpy(), minlength=len(c.SENSE_IDS)).clip(1)
    weight = torch.tensor(np.sqrt(counts.max() / counts), dtype=torch.float32)
    loss_of = torch.nn.CrossEntropyLoss(weight=(weight / weight.mean()).cuda(), label_smoothing=0.1)
    steps = epochs * -(-len(rows) // BATCH)
    optimiser = torch.optim.AdamW(net.parameters(), lr=rate or RATE, weight_decay=0.01)
    schedule = get_linear_schedule_with_warmup(optimiser, steps // 10, steps)
    for epoch in range(epochs):
        net.train()
        for at in torch.randperm(len(rows)).split(BATCH):
            x = encode(tok, [rows[i] for i in at], lower)
            with torch.autocast("cuda", dtype=torch.bfloat16):
                logits = net(**x).logits
            here = target[at].cuda()
            loss = loss_of(logits.float(), here) if (here >= 0).any() else 0
            if squared:
                gap = logits.float().softmax(-1) - torch.nn.functional.one_hot(here, len(c.SENSE_IDS))
                w = loss_of.weight[here]
                loss = (w * gap.square().sum(-1)).sum() / w.sum()
            if soft is not None:
                aim = torch.as_tensor(soft)[at].cuda().float()
                loss = 0.5 * loss - (aim * logits.float().log_softmax(-1)).sum(-1).mean()
            loss.backward()
            torch.nn.utils.clip_grad_norm_(net.parameters(), 1.0)
            optimiser.step()
            schedule.step()
            optimiser.zero_grad()
        if watch:
            watch(epoch + 1, lambda r: probabilities(net, tok, r, lower))
    predict = lambda r: probabilities(net, tok, r, lower)  # noqa: E731
    predict.net = net
    return predict


def encode(tok, rows, lower):
    a, b = zip(*(pair(r, lower) for r in rows))
    return tok(list(a), list(b), truncation="only_first", max_length=MAX_LENGTH, padding=True, return_tensors="pt").to("cuda")


@torch.no_grad()
def probabilities(net, tok, rows, lower):
    net.eval()
    out = []
    for i in range(0, len(rows), 64):
        with torch.autocast("cuda", dtype=torch.bfloat16):
            out.append(net(**encode(tok, rows[i : i + 64], lower)).logits.float().softmax(-1).cpu())
    return torch.cat(out).numpy()


def senses(p):
    return np.array(c.SENSE_IDS)[p.argmax(1)]


def compare(rows, truth, ours, other):
    """Agreement of both and a 95% interval of the difference, resampling whole text groups."""
    a, b = ours == truth, other == truth
    groups = defaultdict(list)
    for i, r in enumerate(rows):
        groups[r["group"]].append(i)
    groups = [np.array(g) for g in groups.values()]
    rng = np.random.default_rng(7)
    draws = []
    for _ in range(4000):
        at = np.concatenate([groups[i] for i in rng.integers(0, len(groups), len(groups))])
        draws.append(a[at].mean() - b[at].mean())
    return {"bert": a.mean(), "tfidf": b.mean(), "difference_ci95": list(np.percentile(draws, [2.5, 97.5])),
            "bert_macro_f1": macro_f1(truth, ours), "tfidf_macro_f1": macro_f1(truth, other)}


def main():
    c.utf8_output()
    parser = argparse.ArgumentParser()
    parser.add_argument("--quick", action="store_true")
    quick = parser.parse_args().quick
    silver = {d["id"]: d["sense"] for d in c.read_jsonl(c.WORK / "silver.jsonl") if d["sense"]}
    rows = [r for r in c.read_jsonl(c.WORK / "pool.jsonl") if r["id"] in silver]
    labels = [silver[r["id"]] for r in rows]
    train_at, test_at = next(split(rows, labels, 5))
    train, y = [rows[i] for i in train_at], [labels[i] for i in train_at]
    fit_at, val_at = next(split(train, y, 5))
    if quick:
        fit_at, val_at = fit_at[:320], val_at[:128]
    x_fit, y_fit = [train[i] for i in fit_at], [y[i] for i in fit_at]
    x_val, y_val = [train[i] for i in val_at], np.array([y[i] for i in val_at])
    print("example input:", pair(x_fit[0], False)[1], "| tokens unknown to berturk are written as names")

    base = np.array(SenseModel(1.0).fit(x_fit, y_fit).predict(x_val))
    print(f"validation  tfidf     agreement {(base == y_val).mean():.3f}  macro-F1 {macro_f1(y_val, base):.3f}")
    tried = {}
    for name in ENCODERS:
        started = time.time()

        def watch(epoch, predict):
            q = senses(predict(x_val))
            tried[name, epoch] = macro_f1(y_val, q)
            print(f"validation  {name:<9} epoch {epoch}  agreement {(q == y_val).mean():.3f}  "
                  f"macro-F1 {tried[name, epoch]:.3f}  {time.time() - started:.0f} s")

        fit(name, x_fit, y_fit, 1 if quick else EPOCHS, 0, watch)
        torch.cuda.empty_cache()
    if quick:
        return
    # The learning rate falls to zero at the last epoch, so the schedule always spans EPOCHS and only the encoder is chosen.
    name = max(ENCODERS, key=lambda n: tried[n, EPOCHS])
    print("chosen:", name)

    test, y_test = [rows[i] for i in test_at], np.array([labels[i] for i in test_at])
    assert not {r["group"] for r in train} & {r["group"] for r in test}
    each = []
    for seed in TEST_SEEDS:
        each.append(fit(name, train, y, EPOCHS, seed)(test))
        torch.cuda.empty_cache()
        q = senses(each[-1])
        print(f"test  seed {seed}  agreement {(q == y_test).mean():.3f}  macro-F1 {macro_f1(y_test, q):.3f}")
    other = np.array(SenseModel(1.0).fit(train, y).predict(test))
    q = senses(np.mean(each, axis=0))
    result = {"encoder": ENCODERS[name], "test_rows": len(test),
              "single_seed_agreement": [float((senses(p) == y_test).mean()) for p in each],
              "single_seed_macro_f1": [float(macro_f1(y_test, senses(p))) for p in each],
              "seed1": compare(test, y_test, senses(each[0]), other), "three_averaged": compare(test, y_test, q, other),
              "per_class_agreement": {s: [int((y_test == s).sum()), float((q[y_test == s] == s).mean()),
                                          float((other[y_test == s] == s).mean())] for s in c.SENSE_IDS if (y_test == s).any()}}
    (c.WORK / "model" / "bert_report.json").write_text(json.dumps(result, indent=1, default=float), encoding="utf-8")
    print(json.dumps(result, indent=1, default=lambda v: round(float(v), 4)))


if __name__ == "__main__":
    main()
