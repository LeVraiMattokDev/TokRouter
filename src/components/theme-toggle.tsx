"use client";

type Theme = "light" | "dark";

export function ThemeToggle({ label }: { label: string }) {
  function toggle() {
    const root = document.documentElement;
    const current = (root.dataset.theme as Theme | undefined)
      ?? (window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light");
    const next = current === "dark" ? "light" : "dark";
    root.dataset.theme = next;
    window.localStorage.setItem("tokrouter-theme", next);
  }

  return (
    <button type="button" onClick={toggle} className="theme-toggle" aria-label={label} title={label}>
      <span aria-hidden="true">◐</span>
    </button>
  );
}
