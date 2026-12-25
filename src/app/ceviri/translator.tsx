"use client"; // Form state and the Gemini request live in the browser.

import { useEffect, useRef, useState, type FormEvent } from "react";
import type { Occurrence, TranslationResult } from "@/lib/contracts";
import { parseOccurrences } from "@/lib/emoji";
import { MAX_CODE_POINTS, MAX_EMOJI } from "@/lib/server/translation-limits";
import { translateWithGemini } from "./gemini-client";
import { ProjectModelPanel } from "./project-model-panel";
import { ResultView } from "./result-view";

const maxCharacters = MAX_CODE_POINTS.toLocaleString("tr-TR");
/** Beyond this the translation can take long enough to need a notice. */
const LONG_TEXT = 1_000;

const examples = [
  "Sınavdan 95 aldım 🎉",
  "Yarın denize gidiyoruz 🌊☀️",
  "Otobüsü yine kaçırdım 🤦",
  "Bu akşam 🍕 yiyip 🎬 izleyelim mi?",
];

type GeminiState =
  | { status: "idle" }
  | { status: "loading" }
  | {
      status: "success";
      text: string;
      occurrences: Occurrence[];
      result: TranslationResult;
    }
  | { status: "error"; message: string };

const announcements: Record<GeminiState["status"], string> = {
  idle: "",
  loading: "Yapay zekâ metni çeviriyor.",
  success: "Yapay zekâ yorumu hazır.",
  error: "Yapay zekâ yorumu alınamadı.",
};

function validate(text: string): string | null {
  if (text.trim() === "") return "Çevrilecek bir metin yazın.";
  if ([...text].length > MAX_CODE_POINTS) {
    return `Metin en fazla ${maxCharacters} karakter olabilir.`;
  }
  const emojiCount = parseOccurrences(text).length;
  if (emojiCount === 0) return "Metne en az bir resimce ekleyin.";
  if (emojiCount > MAX_EMOJI) {
    return `Metinde en fazla ${MAX_EMOJI} resimce olabilir.`;
  }
  return null;
}

export function Translator() {
  const [text, setText] = useState("");
  const [inputError, setInputError] = useState<string | null>(null);
  const [submittedText, setSubmittedText] = useState<string | null>(null);
  const [gemini, setGemini] = useState<GeminiState>({ status: "idle" });
  const [cooldown, setCooldown] = useState(0);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  /** The request in flight. A ref, so a second submit sees it immediately. */
  const requestRef = useRef<AbortController | null>(null);

  useEffect(
    () => () => {
      requestRef.current?.abort();
      requestRef.current = null;
    },
    [],
  );

  useEffect(() => {
    if (cooldown <= 0) return;
    const timer = setTimeout(() => setCooldown(cooldown - 1), 1000);
    return () => clearTimeout(timer);
  }, [cooldown]);

  const loading = gemini.status === "loading";
  const blocked = loading || cooldown > 0;
  const length = [...text].length;

  function changeText(next: string) {
    setText(next);
    setInputError(null);
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (requestRef.current || cooldown > 0) return;

    const input = text.trim();
    const problem = validate(input);
    setInputError(problem);
    if (problem) {
      inputRef.current?.focus();
      return;
    }

    const controller = new AbortController();
    requestRef.current = controller;
    const occurrences = parseOccurrences(input);
    setSubmittedText(input);
    setGemini({ status: "loading" });

    const outcome = await translateWithGemini(
      input,
      occurrences.length,
      controller.signal,
    );
    // Ignore a response that no longer belongs to the current request.
    if (requestRef.current !== controller) return;
    requestRef.current = null;

    if (outcome.ok) {
      setGemini({
        status: "success",
        text: input,
        occurrences,
        result: outcome.result,
      });
    } else {
      setGemini({ status: "error", message: outcome.message });
      setCooldown(outcome.retryAfterSeconds ?? 0);
    }
  }

  return (
    <>
      <form onSubmit={submit} noValidate className="mt-10 max-w-reading">
        <label htmlFor="cumle" className="font-medium">
          Resimceli metin
        </label>
        <textarea
          ref={inputRef}
          id="cumle"
          rows={8}
          required
          value={text}
          onChange={(event) => changeText(event.target.value)}
          aria-invalid={inputError !== null}
          aria-describedby="cumle-hata cumle-sinir cumle-gizlilik"
          className="mt-2 block min-h-32 w-full resize-y rounded-field border border-border-strong bg-surface px-3 py-2 text-lg leading-8 aria-invalid:border-danger"
        />
        <p id="cumle-hata" className="mt-2 text-sm text-danger empty:hidden">
          {inputError}
        </p>
        <p id="cumle-sinir" className="mt-2 text-sm text-muted">
          {length.toLocaleString("tr-TR")}/{maxCharacters} karakter, en fazla {MAX_EMOJI} resimce
        </p>
        <p id="cumle-gizlilik" className="mt-3 text-sm leading-6">
          Yazdığınız metin çevrilmek üzere Google’ın yapay zekâ hizmetine gönderilir. Ad,
          telefon numarası veya adres gibi kişisel bilgiler yazmayın. Bir
          sohbeti yapıştırıyorsanız önce adları ve telefon numaralarını silin.
        </p>
        <button
          type="submit"
          aria-disabled={blocked}
          className="mt-4 inline-flex h-11 items-center rounded-field bg-primary px-5 font-medium text-primary-text aria-disabled:cursor-not-allowed aria-disabled:opacity-60"
        >
          {loading
            ? "Çevriliyor…"
            : cooldown > 0
              ? `${cooldown} saniye bekleyin`
              : "Çevir"}
        </button>

        <h2 id="ornekler" className="mt-8 text-sm font-medium">
          Örnek cümleler
        </h2>
        <ul aria-labelledby="ornekler" className="mt-2 flex flex-wrap gap-2">
          {examples.map((example) => (
            <li key={example}>
              <button
                type="button"
                onClick={() => {
                  changeText(example);
                  inputRef.current?.focus();
                }}
                className="min-h-11 rounded-field border border-border px-3 py-2 text-left text-sm hover:bg-subtle"
              >
                {example}
              </button>
            </li>
          ))}
        </ul>
      </form>

      <p role="status" className="sr-only">
        {announcements[gemini.status]}
        {gemini.status === "error" && ` ${gemini.message}`}
      </p>

      <div className="mt-12 grid items-start gap-6 md:grid-cols-2">
        <section
          aria-labelledby="proje-modeli"
          className="min-w-0 rounded-container border border-border p-5 sm:p-6"
        >
          <h2 id="proje-modeli" className="text-xl font-bold">
            Projenin modeli
          </h2>
          <ProjectModelPanel submittedText={submittedText} />
        </section>

        <section
          aria-labelledby="yapay-zeka"
          aria-busy={loading}
          className="min-w-0 rounded-container border border-border p-5 sm:p-6"
        >
          <h2 id="yapay-zeka" className="text-xl font-bold">
            Yapay zekâ yorumu
          </h2>
          {gemini.status === "idle" && (
            <p className="mt-4 leading-7 text-muted">
              Bir metin gönderdiğinizde çevirisi burada görünecek.
            </p>
          )}
          {gemini.status === "loading" && (
            <p className="mt-4 leading-7 text-muted">
              Metin çevriliyor…
              {[...(submittedText ?? "")].length > LONG_TEXT &&
                " Uzun metinlerde bu biraz sürebilir."}
            </p>
          )}
          {gemini.status === "error" && (
            <p className="mt-4 leading-7 text-danger">{gemini.message}</p>
          )}
          {gemini.status === "success" && (
            <ResultView
              text={gemini.text}
              occurrences={gemini.occurrences}
              result={gemini.result}
            />
          )}
        </section>
      </div>
    </>
  );
}
