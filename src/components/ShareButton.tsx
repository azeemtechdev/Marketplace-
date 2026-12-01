"use client";

import { useState } from "react";
import { Check, Copy, Share2 } from "lucide-react";

/** Opens the phone's share sheet; on computers it copies the link. */
export function ShareButton({
  url,
  title,
  className = "btn-outline",
  label = "Share",
  copyOnly,
}: {
  url: string;
  title: string;
  className?: string;
  label?: string;
  copyOnly?: boolean;
}) {
  const [copied, setCopied] = useState(false);

  async function share() {
    if (!copyOnly && navigator.share) {
      try {
        await navigator.share({ title, url });
      } catch {
        // the person closed the share sheet
      }
      return;
    }
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      window.prompt("Copy this link", url);
    }
  }

  const Icon = copied ? Check : copyOnly ? Copy : Share2;
  return (
    <button type="button" onClick={share} className={className}>
      <Icon className="h-[18px] w-[18px]" aria-hidden />
      <span aria-live="polite">{copied ? "Copied" : label}</span>
    </button>
  );
}
