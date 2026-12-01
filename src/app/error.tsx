"use client"; // Error boundaries must be Client Components

import { useEffect } from "react";
import { CloudOff } from "lucide-react";

export default function ErrorPage({ error, retry }: { error: unknown; retry: () => void }) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <div className="mx-auto flex max-w-md flex-col items-center py-16 text-center">
      <span className="flex h-16 w-16 items-center justify-center rounded-3xl bg-red-50 text-red-600">
        <CloudOff className="h-8 w-8" aria-hidden />
      </span>
      <h1 className="mt-5 text-2xl font-extrabold">Something went wrong</h1>
      <p className="mt-2 text-[15px] leading-relaxed text-slate-500">
        Check your connection and try again.
      </p>
      <button onClick={() => retry()} className="btn mt-6">
        Try again
      </button>
    </div>
  );
}
