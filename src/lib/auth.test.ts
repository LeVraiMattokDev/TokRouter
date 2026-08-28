import { describe, expect, it } from "vitest";
import { auth } from "./auth";

/**
 * `setUserPasswordAction` (réinitialisation par un admin) délègue le hachage à
 * `auth.$context.password`. Ce test verrouille ce contrat : si une mise à jour
 * de Better Auth déplaçait ces helpers, la réinitialisation produirait un
 * hachage que la connexion ne saurait plus vérifier — panne silencieuse que
 * seul un test comme celui-ci attrape avant la production.
 */
describe("auth.$context password helpers", () => {
  it("hashes a password in a format Better Auth can verify", async () => {
    const ctx = await auth.$context;
    const hash = await ctx.password.hash("motdepasse123");
    expect(typeof hash).toBe("string");
    expect(await ctx.password.verify({ hash, password: "motdepasse123" })).toBe(true);
    expect(await ctx.password.verify({ hash, password: "mauvais" })).toBe(false);
  });
});
