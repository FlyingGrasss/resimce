import { useEffect, useMemo, useState } from "react";
import { parseOccurrences } from "@/lib/emoji";
import {
  loadModel,
  translateWithProjectModel,
  type ExportedModel,
  type ProjectModel,
} from "@/lib/project-model";
import { ResultView } from "./result-view";

const MODEL_URL = "/model/resimce-1.json";
let pending: Promise<ProjectModel> | null = null;

/** Downloaded once, on the first translation; a failed download can be retried. */
function getModel(): Promise<ProjectModel> {
  pending ??= fetch(MODEL_URL)
    .then((response) => {
      if (!response.ok) throw new Error(`Model: ${response.status}`);
      return response.json() as Promise<ExportedModel>;
    })
    .then(loadModel)
    .catch((error: unknown) => {
      pending = null;
      throw error;
    });
  return pending;
}

/** Runs in the browser; the text is not sent anywhere by this panel. */
export function ProjectModelPanel({
  submittedText,
}: {
  submittedText: string | null;
}) {
  const [model, setModel] = useState<ProjectModel | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    if (submittedText === null || model) return;
    let active = true;
    getModel().then(
      (loaded) => {
        if (!active) return;
        setFailed(false);
        setModel(loaded);
      },
      () => active && setFailed(true),
    );
    return () => {
      active = false;
    };
  }, [submittedText, model]);

  const output = useMemo(
    () =>
      model && submittedText !== null
        ? {
            occurrences: parseOccurrences(submittedText),
            result: translateWithProjectModel(model, submittedText),
          }
        : null,
    [model, submittedText],
  );

  if (submittedText === null) {
    return (
      <p className="mt-4 leading-7 text-muted">
        Bizim eğittiğimiz model, her resimcenin cümledeki anlamını 11 anlam
        arasından seçer. Cümleyi yeniden yazmaz, seçtiği anlamı ayraç içinde
        gösterir.
      </p>
    );
  }
  if (output) {
    return (
      <ResultView
        text={submittedText}
        occurrences={output.occurrences}
        result={output.result}
      />
    );
  }
  return (
    <p role="status" className="mt-4 leading-7 text-muted">
      {failed
        ? "Model yüklenemedi. Bağlantınızı kontrol edip sayfayı yenileyin."
        : "Model yükleniyor."}
    </p>
  );
}
