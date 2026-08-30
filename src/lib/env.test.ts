import { describe, expect, it } from "vitest";
import {
  assertProductionEnv,
  collectProductionEnvProblems,
  collectProductionEnvWarnings,
} from "./env";

/** Configuration de production complète et plausible. */
function validEnv(): NodeJS.ProcessEnv {
  return {
    NODE_ENV: "production",
    DATABASE_URL: "postgresql://user:pass@db.internal:5432/tokrouter",
    NEXT_PUBLIC_APP_URL: "https://tokrouter.mattok.ch",
    BETTER_AUTH_URL: "https://tokrouter.mattok.ch",
    ADMIN_EMAIL: "contact@mattok.ch",
    OPENROUTER_API_KEY: "sk-or-v1-abcdef",
    BETTER_AUTH_SECRET: "a".repeat(48),
    PINLLM_ENTITLEMENT_SUBJECT_SECRET: "b".repeat(48),
    STRIPE_SECRET_KEY: "sk_live_abcdef",
    STRIPE_WEBHOOK_SECRET: "whsec_abcdef",
  } as NodeJS.ProcessEnv;
}

describe("validation de la configuration de production", () => {
  it("accepte une configuration complète", () => {
    expect(collectProductionEnvProblems(validEnv())).toEqual([]);
  });

  it("signale chaque variable obligatoire manquante", () => {
    const env = validEnv();
    delete env.DATABASE_URL;
    delete env.OPENROUTER_API_KEY;
    const variables = collectProductionEnvProblems(env).map((p) => p.variable);
    expect(variables).toContain("DATABASE_URL");
    expect(variables).toContain("OPENROUTER_API_KEY");
  });

  it("refuse un secret trop court", () => {
    const env = validEnv();
    env.BETTER_AUTH_SECRET = "trop-court";
    const problem = collectProductionEnvProblems(env).find(
      (p) => p.variable === "BETTER_AUTH_SECRET",
    );
    expect(problem?.reason).toContain("trop courte");
  });

  it("refuse la valeur d'exemple laissée en place", () => {
    const env = validEnv();
    env.BETTER_AUTH_SECRET = "replace-with-at-least-32-random-characters";
    const problem = collectProductionEnvProblems(env).find(
      (p) => p.variable === "BETTER_AUTH_SECRET",
    );
    expect(problem?.reason).toContain("valeur d'exemple");
  });

  it("refuse une clé Stripe de test en production", () => {
    const env = validEnv();
    env.STRIPE_SECRET_KEY = "sk_test_abcdef";
    const problem = collectProductionEnvProblems(env).find(
      (p) => p.variable === "STRIPE_SECRET_KEY",
    );
    expect(problem?.reason).toContain("clé de test");
  });

  it("refuse une URL publique en http", () => {
    const env = validEnv();
    env.NEXT_PUBLIC_APP_URL = "http://tokrouter.mattok.ch";
    const problem = collectProductionEnvProblems(env).find(
      (p) => p.variable === "NEXT_PUBLIC_APP_URL",
    );
    // Un cookie de session `Secure` n'est pas renvoyé sur une origine http.
    expect(problem?.reason).toContain("https://");
  });

  it("signale DEV_MODE laissé actif", () => {
    const env = validEnv();
    env.DEV_MODE = "true";
    expect(collectProductionEnvProblems(env).map((p) => p.variable)).toContain("DEV_MODE");
  });

  it("classe l'absence de planificateur en avertissement, pas en blocage", () => {
    const env = validEnv();
    expect(collectProductionEnvProblems(env)).toEqual([]);
    expect(collectProductionEnvWarnings(env).map((w) => w.variable)).toContain("CRON_SECRET");
  });

  it("n'impose rien hors production", () => {
    // Le développement doit rester démarrable avec un .env minimal.
    expect(() => assertProductionEnv({ NODE_ENV: "development" } as NodeJS.ProcessEnv)).not.toThrow();
  });

  it("échoue au démarrage en production incomplète, en listant les manques", () => {
    const env = validEnv();
    delete env.DATABASE_URL;
    expect(() => assertProductionEnv(env)).toThrow(/DATABASE_URL/);
  });
});
