"""Cross entropy against squared error for the large model, on the validation part only.

Same rows, seeds and steps for both. The test part is not read.
"""

import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import bert as B  # noqa: E402
import common as c  # noqa: E402
import final as F  # noqa: E402
import torch  # noqa: E402
from model import macro_f1  # noqa: E402

if __name__ == "__main__":
    c.utf8_output()
    train, y, extra, y_extra, _, score, truth = F.load(False)
    forms, y_forms = F.rewritten(train + extra, y + y_extra)
    sets = F.checks(False)
    saved = c.WORK / "loss_check.jsonl"  # A finished run is not repeated after a crash.
    done = {(d["name"], d["seed"]) for d in c.read_jsonl(saved)} if saved.exists() else set()
    for seed in (1, 2):
        for name, squared, rate in (("cross entropy", False, None), ("squared error", True, None), ("squared error, 2x rate", True, 2 * B.RATE)):
            if (name, seed) in done:
                continue
            model = B.fit("berturk", train + extra + forms, y + y_extra + y_forms, B.EPOCHS, seed, squared=squared, rate=rate)
            p = model(score)
            got = B.senses(p)
            line = f"LOSS {name} seed {seed}: agreement {(got == truth).mean():.3f} F1 {macro_f1(truth, list(got)):.3f} mean top probability {p.max(1).mean():.2f}"
            for part, (_, rows, expected) in sets.items():
                line += f"  {part} {sum(s in e for s, e in zip(B.senses(model(rows)), expected))}/{len(rows)}"
            print(line, flush=True)
            with open(saved, "a", encoding="utf-8") as f:
                f.write(json.dumps({"name": name, "seed": seed, "line": line}) + "\n")
            del model
            torch.cuda.empty_cache()