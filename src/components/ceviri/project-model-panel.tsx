import { useEffect, useState } from "react";
import { parseOccurrences } from "@/lib/emoji";
import { translateWithPredictions } from "@/lib/project-model";
import { MODEL_VERSIONS, readWith, type ModelSize, type Reading } from "./project-models";
import { ResultView } from "./result-view";

const choices: { size: ModelSize; name: string; note: string }[] = [
  { size: "large", name: "Büyük model", note: "Bizim sunucumuzda çalışır." },
  { size: "small", name: "Küçük model", note: "Tarayıcınızda çalışır, ilk kullanımda indirilir." },
];

type State = { key: string; reading: Reading | null };

export function ProjectModelPanel({ submittedText }: { submittedText: string }) {
  const [size, setSize] = useState<ModelSize>("large");
  const [state, setState] = useState<State | null>(null);
  const key = `${size}:${submittedText}`;

  useEffect(() => {
    let active = true;
    readWith(size, submittedText).then(
      (reading) => active && setState({ key, reading }),
      () => active && setState({ key, reading: null }),
    );
    return () => {
      active = false;
    };
  }, [key, size, submittedText]);

  const current = state?.key === key ? state : null;
  const reading = current?.reading;

  return (
    <>
      <fieldset className="mt-4">
        <legend className="text-sm font-medium">Model seçin</legend>
        <div className="mt-2 grid gap-2 sm:grid-cols-2">
          {choices.map((choice) => (
            <label
              key={choice.size}
              className="flex min-h-11 cursor-pointer items-start gap-3 rounded-field border border-border p-3 text-sm has-checked:border-text has-checked:bg-accent-soft has-focus-visible:outline-2 has-focus-visible:outline-offset-2"
            >
              <input
                type="radio"
                name="model-boyutu"
                value={choice.size}
                checked={size === choice.size}
                onChange={() => setSize(choice.size)}
                className="mt-0.5 size-4 accent-text"
              />
              <span>
                <span className="block font-bold">{choice.name}</span>
                <span className="block leading-5 text-muted">{choice.note}</span>
              </span>
            </label>
          ))}
        </div>
      </fieldset>
      <div role="status">
        {!current && <p className="mt-4 leading-7 text-muted">Model cümleyi okuyor…</p>}
        {current && !reading && (
          <p className="mt-4 leading-7 text-danger">
            Model yüklenemedi. İnternet bağlantınızı kontrol edip yeniden deneyin.
          </p>
        )}
        {reading && reading.used !== size && (
          <p className="mt-4 text-sm leading-6 text-muted">
            Büyük model şu anda yanıt vermiyor. Bu sonucu küçük model verdi.
          </p>
        )}
      </div>
      {reading && (
        <ResultView
          text={submittedText}
          occurrences={parseOccurrences(submittedText)}
          result={translateWithPredictions(
            submittedText,
            reading.predictions,
            MODEL_VERSIONS[reading.used],
            reading.sentences,
          )}
        />
      )}
    </>
  );
}