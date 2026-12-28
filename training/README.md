# Contextual sense model

Given a Turkish text and one emoji in it, predicts one of the 12 senses in `LABELS.md`.

Silver labels come from `gemma4:e4b` and `qwen3.5:9b` (both Apache 2.0) on a local Ollama, and only rows where the two
agree are used (4,401 of 6,250). **All scores measure agreement with those machine labels, not accuracy.** Only `evaluate_gold.py`, on labels written by students, measures accuracy.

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
- Training (version 3): 3,521 real rows and 6,548 synthetic, swapped or meaningless rows whose intended sense a second
  model confirmed blind: `qwen3.5:9b`, or DeepSeek V4.1 Flash for the 600 meaningless texts and the written
  congratulations. 2,807 rows were added again in capitals or without Turkish letters. The small model also saw 1,717
  real rows without an agreed label.

Test on 27 Dec 2026, run once for version 3. `contrast3.tsv` (110 sentences, also in capitals) and the 12 meaningless
texts were written by an AI and never used for tuning. The 878 real rows were already the test rows of version 2.
Version 2 was scored again on the same rows, with the new labels:

| Shipped file | Agreement | Macro F1 | New sentences | In capitals | Meaningless | Old sentences (48) |
|---|---|---|---|---|---|---|
| Large, version 2 | 92.1% | 0.841 | 101 | 94 | 0 of 12 | 44 |
| **Large, version 3** | **92.1%** | 0.836 | 106 | 98 | 12 of 12 | 45 |
| Small, version 2 | 90.0% | 0.805 | 95 | 83 | 0 of 12 | 42 |
| **Small, version 3** | **90.4%** | 0.807 | 105 | 99 | 12 of 12 | 44 |
| Most common sense of the emoji | 81.8% | 0.641 | 70 | 70 | 0 of 12 | 28 |
| TF-IDF and logistic regression | 86.9% | 0.739 | 79 | 79 | 0 of 12 | 34 |

So the large model did not gain on real rows; the gain is in congratulations, capitals and meaningless texts. Three
BERTurk seeds gave 91.8, 91.1 and 92.7%; seed 1 ships, as fixed before the test.

Version 2, for the record, on its own 879 rows and the 48 sentences of `contrast.tsv`:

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

## Experiment: a model that writes sentences

`writer.py` fine-tunes [VBART-Large](https://huggingface.co/vngrs-ai/VBART-Large-Base) (CC BY-NC-SA 4.0,
non-commercial) to write one Turkish sentence for an emoji-only message. It reads the emojis' Turkish names and
keywords, without skin tones and repeats. `writer-server/` runs it for the site, labelled "Deneysel".

- Training pairs (`writer_data.py`): about 5,200 in `writer_pairs/` and 4,172 for strings of Text2Emoji and the tweets,
  all written by Claude, and 3,976 built in code from word lists. No pair was written or checked by a person. The 4,172
  stay in `work/`, because their emoji strings may not be passed on. Without them the result cannot be repeated exactly.
- Large, 8 epochs, batch 32, seed 1: validation chrF 37.4. Medium, 12 epochs, same pairs: 32.1. chrF compares wording
  with one expected sentence. **It is not accuracy.**
- First version (28 Dec 2026, VBART-Medium, 7,127 pairs, names only): 41.8 chrF on the 40 rows of `writer_test.tsv`, but
  only 21% right on 500 outside strings. 😉 and 💜 were in one pair each, and the 40 rows were too much like the pairs.
- Blind test (29 Dec 2026, used once, `writer_big_test.py`): 299 strings set aside before the new pairs were written, 180
  from Text2Emoji and 119 from tweets. Claude scored both versions' sentences mixed, without the version's name.

| | Right | Partly right | Wrong |
| --- | --- | --- | --- |
| First version | 16% | 44% | 40% |
| **As shipped** | **72%** | 26% | 2% |
| As shipped, tweets only | 82% | 16% | 2% |

Claude wrote the pairs and Claude scored the answers, so a test with people could give another result.

```powershell
$py = "training\work\bertenv\Scripts\python.exe"
& $py -I training\writer_data.py            # counts and samples
& $py -I training\writer.py train --base Large --out writer-large --epochs 8
& $py -I training\writer.py ask --out writer-large 🍕🎬❤️
```

## Decisions

- Emoji are found by `src/lib/emoji.ts` itself, through `parse.mjs`.
- A run of the same emoji (😂😂😂) is one example, so repeats do not multiply its weight.
- Near-duplicates (character 4-gram Jaccard of at least 0.7) share a group, and a group is never split between training,
  test and gold.
- A feature is exported only if it occurs in at least 8 (words), 12 (characters) or 3 (emoji) separate groups. Handles
  are masked and profanity is blocked by a stem list.
- The gold sheet uses semicolons because Turkish Excel expects them. Its filters for names and personal details are
  heuristics; an adult should skim it before students see it.
