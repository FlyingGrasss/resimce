"""Experiment: a small model that writes one Turkish sentence for an emoji-only message.

VBART-Medium (vngrs-ai, CC BY-NC-SA 4.0, non-commercial) is fine-tuned on the pairs of writer_data.py.
It knows no emoji, so it reads their Turkish names and keywords from the site's dictionary.

  writer.py train [--base Large] [--out writer-large] [--batch 16] [--epochs 8]   keeps the best epoch by the validation pairs
  writer.py test [--out ...]             the 40 test rows; run once per version
  writer.py ask [--out ...] 🍕🎬❤️ ...
"""

import argparse
import json
import math
import random
import sys
import time
from collections import Counter
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import common as c  # noqa: E402
import torch  # noqa: E402
import writer_data as D  # noqa: E402
from transformers import AutoTokenizer, MBartForConditionalGeneration  # noqa: E402
from transformers.optimization import Adafactor  # noqa: E402

OUT = c.WORK / "writer-v2"
NAMES = {e["id"]: e["trName"] for e in D.EMOJI}
EPOCHS, RATE, SEED = 12, 5e-5, 1
# The input text of every emoji, saved with the weights so that the server reads the same.
INPUT_FILE = "emoji-input.json"
DEVICE = "cuda" if torch.cuda.is_available() else "cpu"


def chrf(guess, truth, order=6):
    """Character n-gram F-score (beta 2), 0 to 100. A higher score means closer wording, not a correct meaning."""
    scores = []
    for n in range(1, order + 1):
        a, b = (Counter(t[i : i + n] for i in range(len(t) - n + 1)) for t in (guess.replace(" ", ""), truth.replace(" ", "")))
        if a and b:
            same = sum((a & b).values())
            p, r = same / sum(a.values()), same / sum(b.values())
            scores.append(5 * p * r / (4 * p + r) if same else 0)
    return 100 * sum(scores) / len(scores) if scores else 0


def split(rows):
    """A tenth of the written pairs for validation. Pairs with the same emoji set stay together."""
    def held(r):
        return int(c.stable_hash("writer" + "-".join(sorted(set(r["ids"]))))[:8], 16) % 10 == 0
    return [r for r in rows if not held(r)], [r for r in rows if held(r) and r["source"] != "grammar"]


def batch_of(tokenizer, model, rows):
    enc = tokenizer([D.source(r["ids"]) for r in rows], return_tensors="pt", padding=True, truncation=True, max_length=96)
    start, eos = model.config.decoder_start_token_id, model.config.eos_token_id
    targets = [tokenizer(r["text"], add_special_tokens=False)["input_ids"][:60] for r in rows]
    width = max(map(len, targets)) + 1
    pad = model.config.pad_token_id
    # Written out by hand, because the MBart default would start the decoder with the last token instead.
    inputs = torch.tensor([[start, *t] + [pad] * (width - 1 - len(t)) for t in targets])
    labels = torch.tensor([[*t, eos] + [-100] * (width - 1 - len(t)) for t in targets])
    return {"input_ids": enc["input_ids"].to(DEVICE), "attention_mask": enc["attention_mask"].to(DEVICE),
            "decoder_input_ids": inputs.to(DEVICE), "labels": labels.to(DEVICE)}


@torch.no_grad()
def write(tokenizer, model, ids_list, beams=4, source=D.source, **options):
    model.eval()
    out = []
    for at in range(0, len(ids_list), 32):
        enc = tokenizer([source(i) for i in ids_list[at : at + 32]], return_tensors="pt", padding=True, truncation=True, max_length=96)
        done = model.generate(input_ids=enc["input_ids"].to(DEVICE), attention_mask=enc["attention_mask"].to(DEVICE),
                              **{"max_new_tokens": 48, "num_beams": beams, "no_repeat_ngram_size": 3, **options})
        out += [t.strip() for t in tokenizer.batch_decode(done, skip_special_tokens=True)]
    return out


def mean_chrf(guesses, rows):
    return sum(chrf(g, r["text"]) for g, r in zip(guesses, rows)) / len(rows)


def train(base, out, size, epochs):
    random.seed(SEED)
    torch.manual_seed(SEED)
    rows, _, _ = D.load()
    train_rows, held = split(rows)
    print(f"train {len(train_rows)}  validation {len(held)}  {DEVICE}")
    tokenizer = AutoTokenizer.from_pretrained(base)
    model = MBartForConditionalGeneration.from_pretrained(base, dtype=torch.float32).to(DEVICE)
    print("input:", tokenizer.convert_ids_to_tokens(tokenizer(D.source(held[0]["ids"]))["input_ids"]))
    steps = epochs * math.ceil(len(train_rows) / size)
    warm = steps // 20
    # The large model needs an optimizer with little memory to fit into 8 GB.
    if "Large" in base:
        optimizer = Adafactor(model.parameters(), lr=RATE, weight_decay=0.01, scale_parameter=False, relative_step=False)
    else:
        optimizer = torch.optim.AdamW(model.parameters(), lr=RATE, weight_decay=0.01)
    schedule = torch.optim.lr_scheduler.LambdaLR(
        optimizer, lambda s: min((s + 1) / warm, max(0.0, (steps - s) / (steps - warm))))
    loss_of = torch.nn.CrossEntropyLoss(ignore_index=-100, label_smoothing=0.1)
    best, log, started = -1.0, [], time.time()
    for epoch in range(1, epochs + 1):
        model.train()
        random.shuffle(train_rows)
        total = 0.0
        for n, at in enumerate(range(0, len(train_rows), size), 1):
            b = batch_of(tokenizer, model, train_rows[at : at + size])
            labels = b.pop("labels")
            with torch.autocast(DEVICE, dtype=torch.bfloat16):
                logits = model(**b).logits
            loss = loss_of(logits.float().flatten(0, 1), labels.flatten())
            loss.backward()
            torch.nn.utils.clip_grad_norm_(model.parameters(), 1.0)
            optimizer.step()
            schedule.step()
            optimizer.zero_grad(set_to_none=True)
            total += loss.item()
            if epoch == 1 and n % 50 == 0:
                print(f"  step {n}  loss {total / n:.3f}  {time.time() - started:.0f} s")
        guesses = write(tokenizer, model, [r["ids"] for r in held], beams=1)
        score = mean_chrf(guesses, held)
        log.append({"epoch": epoch, "loss": total / n, "chrf": score, "seconds": time.time() - started})
        print(f"epoch {epoch}  loss {total / n:.3f}  validation chrF {score:.1f}  {time.time() - started:.0f} s")
        for r, g in list(zip(held, guesses))[:3]:
            print(f"    {r['emoji']} = {g}   [{r['text']}]")
        if score > best:
            best = score
            model.save_pretrained(out)
            tokenizer.save_pretrained(out)
            (out / INPUT_FILE).write_text(json.dumps(D.INPUT, ensure_ascii=False), encoding="utf-8")
    (out / "log.json").write_text(json.dumps(log, indent=1), encoding="utf-8")
    print(f"best validation chrF {best:.1f}")


def load_writer(out=OUT):
    return AutoTokenizer.from_pretrained(out), MBartForConditionalGeneration.from_pretrained(out).to(DEVICE)


def test(out):
    _, rows, _ = D.load()
    guesses = write(*load_writer(out), [r["ids"] for r in rows])
    for r, g in zip(rows, guesses):
        print(f"{r['emoji']}\t{g}\t[{r['text']}]")
    print(f"chrF {mean_chrf(guesses, rows):.1f}   emoji names only {mean_chrf([', '.join(NAMES[i] for i in r['ids']) for r in rows], rows):.1f}")
    c.write_jsonl(out / "test.jsonl", [{"emoji": r["emoji"], "expected": r["text"], "written": g} for r, g in zip(rows, guesses)])


def main():
    c.utf8_output()
    parser = argparse.ArgumentParser()
    parser.add_argument("step", choices=["train", "test", "ask"])
    parser.add_argument("emoji", nargs="*")
    parser.add_argument("--base", choices=["Medium", "Large"], default="Medium")
    parser.add_argument("--out", default=OUT.name)
    parser.add_argument("--batch", type=int, default=32)
    parser.add_argument("--epochs", type=int, default=EPOCHS)
    args = parser.parse_args()
    out = c.WORK / args.out
    if args.step == "ask":
        for text, ids in zip(args.emoji, D.emoji_ids(args.emoji)):
            print(text, "=", write(*load_writer(out), [ids])[0] if ids else "?")
    elif args.step == "train":
        train(f"vngrs-ai/VBART-{args.base}-Base", out, args.batch, args.epochs)
    else:
        test(out)


if __name__ == "__main__":
    main()
