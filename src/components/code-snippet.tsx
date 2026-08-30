"use client";

import { useState } from "react";

export function CodeSnippet({
  code,
  copyLabel,
  copiedLabel,
  failedLabel,
}: {
  code: string;
  copyLabel: string;
  copiedLabel: string;
  failedLabel: string;
}) {
  const [copyState, setCopyState] = useState<"idle" | "copied" | "failed">("idle");

  function showCopyState(state: "copied" | "failed") {
    setCopyState(state);
    setTimeout(() => setCopyState("idle"), 2000);
  }

  async function copy() {
    try {
      await navigator.clipboard.writeText(code);
      showCopyState("copied");
    } catch {
      const textarea = document.createElement("textarea");
      textarea.value = code;
      textarea.setAttribute("readonly", "");
      textarea.style.position = "fixed";
      textarea.style.opacity = "0";
      document.body.appendChild(textarea);
      textarea.focus();
      textarea.select();
      textarea.setSelectionRange(0, textarea.value.length);
      const copiedWithFallback = document.execCommand("copy");
      textarea.remove();
      if (copiedWithFallback) {
        showCopyState("copied");
      } else {
        showCopyState("failed");
      }
    }
  }

  return (
    <div className="code-snippet">
      <button
        type="button"
        onClick={copy}
        aria-label={copyState === "copied" ? copiedLabel : copyState === "failed" ? failedLabel : copyLabel}
        aria-live="polite"
        className="code-copy-button"
      >
        {copyState === "copied" ? copiedLabel : copyState === "failed" ? failedLabel : copyLabel}
      </button>
      <pre>
        <code>{code}</code>
      </pre>
    </div>
  );
}
