import { describe, expect, it } from "vitest";
import { DEFAULT_AFTER_AUTH, safeNext } from "./safe-redirect";

describe("safeNext", () => {
  it("keeps an internal absolute path", () => {
    expect(safeNext("/chat")).toBe("/chat");
    expect(safeNext("/docs/demarrer?x=1#y")).toBe("/docs/demarrer?x=1#y");
  });

  it("falls back when nothing usable is supplied", () => {
    expect(safeNext(null)).toBe(DEFAULT_AFTER_AUTH);
    expect(safeNext(undefined)).toBe(DEFAULT_AFTER_AUTH);
    expect(safeNext("")).toBe(DEFAULT_AFTER_AUTH);
    expect(safeNext("   ")).toBe(DEFAULT_AFTER_AUTH);
  });

  it("refuses every shape that leaves the site", () => {
    // Protocol-relative : externe malgré le `/` initial.
    expect(safeNext("//evil.example")).toBe(DEFAULT_AFTER_AUTH);
    // Plusieurs navigateurs traitent l'antislash comme un séparateur.
    expect(safeNext("/\\evil.example")).toBe(DEFAULT_AFTER_AUTH);
    // Schéma explicite.
    expect(safeNext("https://evil.example")).toBe(DEFAULT_AFTER_AUTH);
    expect(safeNext("javascript:alert(1)")).toBe(DEFAULT_AFTER_AUTH);
    expect(safeNext("data:text/html,<script>")).toBe(DEFAULT_AFTER_AUTH);
    // Relatif : résolu contre la page courante, donc hors de notre contrôle.
    expect(safeNext("evil.example/x")).toBe(DEFAULT_AFTER_AUTH);
  });
});
