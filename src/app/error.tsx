"use client"; // Error boundaries must be Client Components.

import { useEffect } from "react";

export default function ErrorPage({
  error,
  retry,
}: {
  error: unknown;
  retry: () => void;
}) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <div role="alert" className="max-w-reading">
      <h1 className="text-3xl font-bold">Sayfa yüklenemedi</h1>
      <p className="mt-4">Beklenmeyen bir hata oluştu. Yeniden deneyebilirsiniz.</p>
      <button
        type="button"
        onClick={() => retry()}
        className="mt-6 h-11 rounded-field bg-primary px-4 text-sm font-medium text-primary-text"
      >
        Yeniden dene
      </button>
    </div>
  );
}
