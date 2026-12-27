# Contextual sense model

Given a Turkish text and one emoji in it, predicts one of the 12 senses in `LABELS.md`.

Silver labels come from `gemma4:e4b` and `qwen3.5:9b` (both Apache 2.0) on a local Ollama, and only rows where the two
agree are used (4,392 of 6,250). **All scores measure agreement with those machine labels, not accuracy.** Only `evaluate_gold.py`, on labels written by students, measures accuracy.

## Data

[Toygar/turkish-offensive-language-detection](https://huggingface.co/datasets/Toygar/turkish-offensive-language-detection),
tagged CC BY 2.0. T. Tanyel, B. Alkurdi, S. Ayvaz, "Linguistic-based Data Augmentation Approach for Offensive Language
Detection", UBMK 2022, doi:10.1109/UBMK55850.2022.9919562. The files go to `data/raw/toygar/`.

Raw text stays in git-ignored folders: `data/raw/`, `training/work/`, `training/gold/`.

## Commands (from the project root, PowerShell)

```powershell
uv venv training\.venv --python 3.14
uv pip install --python training\.venv\Scripts\python.exe -r training\requirements.txt
$py = "training\.venv\Scripts\python.exe"

& $py -I training\test_pipeline.py          # whole path on synthetic data
& $py -I training\prepare.py                # pool, gold sheet, work\counts.json
& $py -I training\label.py --limit 150      # pilot
& $py -I training\label.py                  # all missing labels (gemma4:e4b); the same command resumes
& $py -I training\label.py --model qwen3.5:9b
& $py -I training\merge.py                  # silver.jsonl: rows where both agree
& $py -I training\generate.py               # synthetic messages for rare senses
& $py -I training\swap.py                   # real messages with another emoji
& $py -I training\label.py --synthetic --model qwen3.5:9b
& $py -I training\label.py --report         # progress and label distribution
& $py -I training\train.py                  # work\model\metrics.json and model.pkl
& $py -I training\learning_curve.py         # agreement by training size
& $py -I training\evaluate_gold.py <sheet>  # optional; not used so far
```

`prepare.py` refuses to replace an existing gold sheet. Changing `senses.json` or the prompt in `label.py` needs a new
`PROMPT_VERSION`; `train.py` refuses to mix versions.

## The models on the site

`final.py` trains both and writes the site files. It needs its own environment with `torch`, `transformers` and `onnx`,
and a GPU. Without `--test` it uses the validation part. `--test` runs once.

- Large: [BERTurk](https://huggingface.co/dbmdz/bert-base-turkish-cased) (MIT), run by `model-server/`.
- Small: [ELECTRA-small](https://huggingface.co/dbmdz/electra-small-turkish-cased-discriminator) (MIT), taught by the mean
  of three BERTurk runs, run in the browser.
- Training: 3,513 real rows and 5,453 synthetic or swapped rows whose intended sense `qwen3.5:9b` confirmed blind.
  The small model also saw 1,725 real rows without an agreed label.

Test, 879 real rows, and 48 invented sentences from `contrast.tsv`:

| Method | Agreement | Macro F1 | Invented sentences |
|---|---|---|---|
| Most common sense of the emoji | 81.7% | 0.645 | 28 |
| TF-IDF and logistic regression | 86.6% | 0.724 | 33 |
| **Large, as shipped** | **92.0%** | 0.836 | 44 |
| **Small, as shipped** | **89.9%** | 0.804 | 42 |

Three BERTurk seeds gave 92.3, 91.4 and 90.7%. The rows are easier than average because both labellers agreed on them, so
these numbers cannot be compared with the 71.4% of the first model, which was tested on all rows.

The exported weights are 4-bit (8-bit embeddings). `token_type_ids` and `attention_mask` must keep the order of the
model's `forward` when exporting, or the file silently mixes them up.

## Decisions

- Emoji are found by `src/lib/emoji.ts` itself, through `parse.mjs`.
- A run of the same emoji (😂😂😂) is one example, so repeats do not multiply its weight.
- Near-duplicates (character 4-gram Jaccard of at least 0.7) share a group, and a group is never split between training,
  test and gold.
- A feature is exported only if it occurs in at least 8 (words), 12 (characters) or 3 (emoji) separate groups. Handles
  are masked and profanity is blocked by a stem list.
- The gold sheet uses semicolons because Turkish Excel expects them. Its filters for names and personal details are
  heuristics; an adult should skim it before students see it.
