"use client"; // Search, filters and paging run in the browser.

import { useDeferredValue, useEffect, useMemo, useRef, useState } from "react";
import type { EmojiEntry } from "@/lib/contracts";
import { parseOccurrences } from "@/lib/emoji";
import { buildSearchIndex, searchEmoji, type SearchIndex } from "@/lib/search";
import { EmojiDetail } from "./emoji-detail";

const PAGE_SIZE = 30;

const GROUP_LABELS: Record<string, string> = {
  "Smileys & Emotion": "Yüzler ve duygular",
  "People & Body": "İnsanlar ve beden",
  "Animals & Nature": "Hayvanlar ve doğa",
  "Food & Drink": "Yiyecek ve içecek",
  "Travel & Places": "Yolculuk ve yerler",
  Activities: "Etkinlikler",
  Objects: "Nesneler",
  Symbols: "Simgeler",
  Flags: "Bayraklar",
  Component: "Ten rengi ve saç parçaları",
};

const fieldClass =
  "mt-2 h-11 w-full rounded-field border border-border-strong bg-surface px-3 text-base";
const buttonClass =
  "h-11 rounded-field border border-border px-4 text-sm font-medium hover:bg-subtle disabled:opacity-50";

type LoadState = { status: "loading" } | { status: "error" } | { status: "ready"; index: SearchIndex };

export function DictionaryBrowser() {
  const [load, setLoad] = useState<LoadState>({ status: "loading" });
  const [attempt, setAttempt] = useState(0);
  const [query, setQuery] = useState("");
  const [group, setGroup] = useState("");
  const [page, setPage] = useState(0);
  const [openId, setOpenId] = useState<string | null>(null);
  const summaryRef = useRef<HTMLParagraphElement>(null);

  // The home page links here with a search, e.g. /sozluk?ara=gülen
  useEffect(() => {
    const initial = new URLSearchParams(window.location.search).get("ara");
    if (initial) setQuery(initial);
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    fetch("/sozluk/veri", { signal: controller.signal })
      .then((response) => {
        if (!response.ok) throw new Error(`HTTP ${response.status}`);
        return response.json() as Promise<EmojiEntry[]>;
      })
      .then((entries) => {
        if (!controller.signal.aborted) setLoad({ status: "ready", index: buildSearchIndex(entries) });
      })
      .catch(() => {
        if (!controller.signal.aborted) setLoad({ status: "error" });
      });
    return () => controller.abort();
  }, [attempt]);

  const deferredQuery = useDeferredValue(query);
  const index = load.status === "ready" ? load.index : null;
  const results = useMemo(
    () => (index ? searchEmoji(index, deferredQuery, group || null) : []),
    [index, deferredQuery, group],
  );

  const pageCount = Math.max(1, Math.ceil(results.length / PAGE_SIZE));
  const currentPage = Math.min(page, pageCount - 1);
  const visible = results.slice(currentPage * PAGE_SIZE, (currentPage + 1) * PAGE_SIZE);

  function resetList() {
    setPage(0);
    setOpenId(null);
  }

  function goToPage(next: number) {
    setPage(next);
    setOpenId(null);
    summaryRef.current?.focus();
  }

  return (
    <section aria-label="Sözlükte arama" className="mt-8">
      <div className="grid gap-4 sm:grid-cols-[1fr_16rem]">
        <div>
          <label htmlFor="emoji-arama" className="text-sm font-medium">
            Ad, anahtar sözcük veya resimce
          </label>
          <input
            id="emoji-arama"
            type="search"
            autoComplete="off"
            value={query}
            onChange={(event) => {
              setQuery(event.target.value);
              resetList();
            }}
            placeholder="Örneğin: gülen yüz"
            className={fieldClass}
          />
        </div>
        <div>
          <label htmlFor="emoji-kategori" className="text-sm font-medium">
            Kategori
          </label>
          <select
            id="emoji-kategori"
            value={group}
            onChange={(event) => {
              setGroup(event.target.value);
              resetList();
            }}
            className={fieldClass}
          >
            <option value="">Tüm kategoriler</option>
            {Object.entries(GROUP_LABELS).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Always mounted, so focus and announcements survive every state change. */}
      <p
        ref={summaryRef}
        tabIndex={-1}
        role="status"
        className={`mt-8 text-sm ${load.status === "error" ? "text-danger" : "text-muted"}`}
      >
        {load.status === "loading"
          ? "Sözlük yükleniyor…"
          : load.status === "error"
            ? "Sözlük yüklenemedi. Bağlantınızı denetleyip yeniden deneyin."
            : `${results.length.toLocaleString("tr")} sonuç${pageCount > 1 ? `, sayfa ${currentPage + 1} / ${pageCount}` : ""}`}
      </p>
      {load.status === "error" && (
        <button
          type="button"
          className={`${buttonClass} mt-4`}
          onClick={() => {
            setLoad({ status: "loading" });
            setAttempt((value) => value + 1);
            // This button is about to disappear.
            summaryRef.current?.focus();
          }}
        >
          Yeniden dene
        </button>
      )}

      {load.status === "ready" && results.length === 0 && (
        <EmptyState query={deferredQuery} filtered={group !== ""} />
      )}

      {visible.length > 0 && (
        <ul className="mt-3 divide-y divide-border border-y border-border">
          {visible.map((entry) => {
            const open = openId === entry.id;
            const panelId = `ayrinti-${entry.id}`;
            return (
              <li key={entry.id}>
                <button
                  type="button"
                  aria-expanded={open}
                  aria-controls={open ? panelId : undefined}
                  onClick={() => setOpenId(open ? null : entry.id)}
                  className="flex w-full items-center gap-4 px-2 py-3 text-left hover:bg-subtle"
                >
                  <span aria-hidden="true" className="w-10 shrink-0 text-center text-3xl leading-none">
                    {entry.glyph}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block font-medium break-words">{entry.trName}</span>
                    <span className="block text-sm text-muted">{GROUP_LABELS[entry.group]}</span>
                  </span>
                  <span aria-hidden="true" className="shrink-0 text-sm text-muted">
                    {open ? "Kapat" : "Ayrıntı"}
                  </span>
                </button>
                {open && <EmojiDetail id={panelId} entry={entry} />}
              </li>
            );
          })}
        </ul>
      )}

      {pageCount > 1 && (
        <nav aria-label="Sonuç sayfaları" className="mt-6 flex items-center justify-between gap-4">
          <button
            type="button"
            className={buttonClass}
            disabled={currentPage === 0}
            onClick={() => goToPage(currentPage - 1)}
          >
            Önceki
          </button>
          <span className="text-sm text-muted">
            {currentPage + 1} / {pageCount}
          </span>
          <button
            type="button"
            className={buttonClass}
            disabled={currentPage === pageCount - 1}
            onClick={() => goToPage(currentPage + 1)}
          >
            Sonraki
          </button>
        </nav>
      )}
    </section>
  );
}

function EmptyState({ query, filtered }: { query: string; filtered: boolean }) {
  const pastedEmoji = parseOccurrences(query).length > 0;
  const message = filtered
    ? pastedEmoji
      ? "Bu resimce seçili kategoride bulunamadı. Tüm kategorilerde aramayı deneyin."
      : "Seçili kategoride aramanızla eşleşen resimce yok. Tüm kategorilerde aramayı deneyin."
    : pastedEmoji
      ? "Bu resimce sözlükte bulunamadı."
      : "Aramanızla eşleşen resimce yok. Daha kısa bir sözcük deneyin.";
  return <p className="mt-3 rounded-container border border-border p-4">{message}</p>;
}
