import { CircleAlert, CircleCheck } from "lucide-react";

export function Notice({ error, message }: { error?: string; message?: string }) {
  if (!error && !message) return null;
  return (
    <p
      role={error ? "alert" : "status"}
      className={`flex items-start gap-2.5 rounded-xl border px-3.5 py-3 text-sm font-medium ${
        error
          ? "border-red-200 bg-red-50 text-red-800"
          : "border-brand-200 bg-brand-50 text-brand-800"
      }`}
    >
      {error ? (
        <CircleAlert className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
      ) : (
        <CircleCheck className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
      )}
      <span>{error || message}</span>
    </p>
  );
}
