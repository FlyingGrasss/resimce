# Contextual sense model

Given a Turkish text and one emoji in it, predicts one of the 12 senses in `LABELS.md`.

Silver labels come from `qwen3:8b` (Apache 2.0) on a local Ollama. **Scores from `train.py` measure agreement with those
machine labels, not accuracy.** Only `evaluate_gold.py`, on labels written by students, measures accuracy.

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
& $py -I training\label.py                  # all missing labels; the same command resumes
& $py -I training\label.py --report         # progress and label distribution
& $py -I training\train.py                  # work\model\metrics.json and model.pkl
& $py -I training\learning_curve.py         # agreement by training size
& $py -I training\export.py                 # work\model\model.json and parity.json
node training\infer.mjs training\work\model # parity of the JavaScript inference
& $py -I training\evaluate_gold.py <sheet>  # optional; not used so far
```

`prepare.py` refuses to replace an existing gold sheet. Changing `senses.json` or the prompt in `label.py` needs a new
`PROMPT_VERSION`; `train.py` refuses to mix versions.

## BERTurk experiment (not used on the site)

`bert.py` fine-tunes [BERTurk](https://huggingface.co/dbmdz/bert-base-turkish-cased) and
[TurkishBERTweet](https://huggingface.co/VRLLAB/TurkishBERTweet) (both MIT) on the same rows. It needs its own environment
with `torch` and `transformers`, and a GPU. BERTurk won on the validation part. On the same 1,250 test rows it agrees with
the machine labels in 75.2% of cases (mean of three seeds: 75.6, 74.9, 75.0), against 71.4% for the site's model.

## Decisions

- Emoji are found by `src/lib/emoji.ts` itself, through `parse.mjs`.
- A run of the same emoji (😂😂😂) is one example, so repeats do not multiply its weight.
- Near-duplicates (character 4-gram Jaccard of at least 0.7) share a group, and a group is never split between training,
  test and gold.
- A feature is exported only if it occurs in at least 8 (words), 12 (characters) or 3 (emoji) separate groups. Handles
  are masked and profanity is blocked by a stem list.
- The gold sheet uses semicolons because Turkish Excel expects them. Its filters for names and personal details are
  heuristics; an adult should skim it before students see it.
