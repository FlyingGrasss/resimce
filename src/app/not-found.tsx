import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = {
  title: "Sayfa bulunamadı",
  robots: { index: false },
};

export default function NotFound() {
  return (
    <div className="max-w-reading">
      <h1 className="text-3xl font-bold">Sayfa bulunamadı</h1>
      <p className="mt-4">Bu adreste bir sayfa yok.</p>
      <p className="mt-6">
        <Link href="/" className="underline underline-offset-4 hover:text-muted">
          Ana sayfaya dön
        </Link>
      </p>
    </div>
  );
}
