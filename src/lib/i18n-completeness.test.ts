import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

function loadMessages(locale: string): Record<string, unknown> {
  return JSON.parse(
    readFileSync(path.resolve(__dirname, "../..", "messages", `${locale}.json`), "utf8"),
  );
}

/** Toutes les clés feuilles, en notation pointée (ex: "landing.heroTitle").
 *  Les tableaux (ex: chat.suggestions, landing.faqItems) sont traités comme
 *  une seule feuille : leur longueur/structure peut légitimement différer
 *  d'une langue à l'autre (ex: nombre de suggestions), seule leur présence
 *  est vérifiée. */
function leafKeys(obj: unknown, prefix = ""): string[] {
  if (Array.isArray(obj) || typeof obj !== "object" || obj === null) {
    return [prefix];
  }
  return Object.entries(obj as Record<string, unknown>).flatMap(([key, value]) =>
    leafKeys(value, prefix ? `${prefix}.${key}` : key),
  );
}

describe("i18n key parity between fr.json and en.json", () => {
  const fr = loadMessages("fr");
  const en = loadMessages("en");
  const frKeys = new Set(leafKeys(fr));
  const enKeys = new Set(leafKeys(en));

  it("has no key present in fr.json but missing from en.json", () => {
    const missing = [...frKeys].filter((k) => !enKeys.has(k));
    expect(missing).toEqual([]);
  });

  it("has no key present in en.json but missing from fr.json", () => {
    const missing = [...enKeys].filter((k) => !frKeys.has(k));
    expect(missing).toEqual([]);
  });
});
