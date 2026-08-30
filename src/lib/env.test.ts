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
    delete env.BETTER_AUTH_URL;
    const variables = collectProductionEnvProblems(env).map((p) => p.variable);
    expect(variables).toContain("DATABASE_URL");
    expect(variables).toContain("BETTER_AUTH_URL");
  });

  // Régression : une première version rangeait le secret PinLLM parmi les
  // variables obligatoires. Le processus s'arrêtait en boucle sous PM2 et le
  // site entier tombait, alors que seule /api/v1/pinllm/* en dépend.
  it("ne bloque pas le démarrage sur une intégration optionnelle non configurée", () => {
    const env = validEnv();
    delete env.PINLLM_ENTITLEMENT_SUBJECT_SECRET;
    delete env.STRIPE_SECRET_KEY;
    delete env.STRIPE_WEBHOOK_SECRET;
    delete env.OPENROUTER_API_KEY;
    delete env.ADMIN_EMAIL;

    expect(collectProductionEnvProblems(env)).toEqual([]);

    const warned = collectProductionEnvWarnings(env).map((w) => w.variable);
    expect(warned).toContain("PINLLM_ENTITLEMENT_SUBJECT_SECRET");
    expect(warned).toContain("STRIPE_SECRET_KEY");
    expect(warned).toContain("OPENROUTER_API_KEY");
    expect(warned).toContain("ADMIN_EMAIL");
  });

  it("ne bloque que sur ce qui empêche de servir la moindre page", () => {
    // La liste bloquante doit rester courte et justifiable : tout ajout ici
    // transforme une configuration incomplète en site hors ligne.
    const blocking = ["DATABASE_URL", "NEXT_PUBLIC_APP_URL", "BETTER_AUTH_URL", "BETTER_AUTH_SECRET"];
    for (const variable of blocking) {
      const env = validEnv();
      delete env[variable];
      expect(collectProductionEnvProblems(env).map((p) => p.variable)).toContain(variable);
    }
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

  it("avertit d'une clé Stripe de test sans arrêter le site", () => {
    const env = validEnv();
    env.STRIPE_SECRET_KEY = "sk_test_abcdef";
    expect(collectProductionEnvProblems(env)).toEqual([]);
    const warning = collectProductionEnvWarnings(env).find(
      (w) => w.variable === "STRIPE_SECRET_KEY",
    );
    expect(warning?.reason).toContain("clé de test");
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

  it("signale DEV_MODE laissé actif, en avertissement", () => {
    const env = validEnv();
    env.DEV_MODE = "true";
    expect(collectProductionEnvProblems(env)).toEqual([]);
    expect(collectProductionEnvWarnings(env).map((w) => w.variable)).toContain("DEV_MODE");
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
