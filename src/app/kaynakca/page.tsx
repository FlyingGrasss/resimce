import sources from "@/content/sources.json";
import type { SourceRecord } from "@/lib/contracts";
import { pageMetadata } from "@/lib/site";

export const metadata = pageMetadata({
  title: "Kaynakça",
  description:
    "Resimce (emoji) projesinde kullanılan veriler, yararlanılan araştırmalar ve lisansları.",
  path: "/kaynakca",
});

/** The licence is left out of sources.json when it could not be verified. */
type Source = Omit<SourceRecord, "licence"> & { licence?: string };

const used: Source[] = sources.used;
const research: Source[] = sources.research;

function SourceList({ items }: { items: Source[] }) {
  return (
    <ul className="mt-6 divide-y divide-border border-y border-border">
      {items.map(({ id, title, authors, url, version, licence, usage }) => (
        <li key={id} className="py-6">
          <h3 className="font-medium leading-7">
            <a
              href={url}
              className="underline underline-offset-4 hover:text-muted"
            >
              {title}
            </a>
          </h3>
          <p className="mt-1 text-sm leading-6 text-muted">
            {authors.join(", ")}
          </p>
          <dl className="mt-3 grid gap-x-4 gap-y-1 text-sm leading-6 sm:grid-cols-[7rem_1fr]">
            <dt className="font-medium">Sürüm</dt>
            <dd>{version}</dd>
            <dt className="font-medium">Lisans</dt>
            <dd>{licence ?? "Doğrulayamadık"}</dd>
            <dt className="font-medium">Kullanım</dt>
            <dd>{usage}</dd>
          </dl>
        </li>
      ))}
    </ul>
  );
}

export default function SourcesPage() {
  return (
    <div className="max-w-reading wrap-anywhere">
      <h1 className="text-4xl font-bold leading-tight tracking-tight">
        Kaynakça
      </h1>

      <section aria-labelledby="kullanilan" className="mt-12">
        <h2 id="kullanilan" className="text-2xl font-bold">
          Kullanılan kaynaklar
        </h2>
        <SourceList items={used} />
      </section>

      <section aria-labelledby="arastirmalar" className="mt-16">
        <h2 id="arastirmalar" className="text-2xl font-bold">
          Yararlanılan araştırmalar / kullanılması planlanan veriler
        </h2>
        <p className="mt-4 leading-7">
          Bu bölümdeki verilerle henüz bir model eğitmedik ve bir sonuç elde
          etmedik.
        </p>
        <SourceList items={research} />
      </section>
    </div>
  );
}
