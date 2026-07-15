"use client";

import { useState } from "react";

export function CodeSnippet({
  code,
  copyLabel,
  copiedLabel,
}: {
  code: string;
  copyLabel: string;
  copiedLabel: string;
}) {
  const [copied, setCopied] = useState(false);

  async function copy() {
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Presse-papier indisponible (contexte non sécurisé, permission refusée) : ignoré.
    }
  }

  return (
    <div className="rounded-md border-2 border-ink shadow-[5px_5px_0_var(--ink)] bg-ink text-left relative overflow-hidden">
      <button
        type="button"
        onClick={copy}
        aria-label={copied ? copiedLabel : copyLabel}
        className="absolute top-3 right-3 nb-tag bg-yellow text-ink text-xs px-2 py-1 hover:-translate-y-0.5 transition-transform"
      >
        {copied ? copiedLabel : copyLabel}
      </button>
      <pre className="overflow-x-auto p-5 pt-12 text-xs sm:text-sm leading-relaxed">
        <code className="font-mono text-[#f5f5f0]">{code}</code>
      </pre>
    </div>
  );
}
