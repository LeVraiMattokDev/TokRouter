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
    <div className="code-snippet">
      <button
        type="button"
        onClick={copy}
        aria-label={copied ? copiedLabel : copyLabel}
        className="code-copy-button"
      >
        {copied ? copiedLabel : copyLabel}
      </button>
      <pre>
        <code>{code}</code>
      </pre>
    </div>
  );
}
