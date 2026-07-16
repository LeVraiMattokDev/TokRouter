import { createRuntime, resolveAuth } from "../runtime.js";
import { createTokServer } from "../server/server.js";

export type ServeOptions = { port?: number; host?: string; model?: string };

/**
 * `tokcode serve` : démarre le cœur d'agent comme service HTTP+SSE et reste
 * ouvert. C'est la porte d'entrée réseau (ex. pour le site TokRouter) — le même
 * cœur que le TUI, exposé à des clients distants.
 */
export async function serveCommand(opts: ServeOptions): Promise<void> {
  const auth = await resolveAuth();
  if (!auth.apiKey) {
    console.error("Aucune clé API configurée. Lance `tokcode auth`.");
    process.exitCode = 1;
    return;
  }
  const model = opts.model || auth.defaultModel || "";
  const runtime = await createRuntime({ apiKey: auth.apiKey, baseUrl: auth.baseUrl, defaultModel: model, hooks: auth.hooks });

  const { listen } = createTokServer(runtime);
  const instance = await listen(opts.port ?? 4096, opts.host ?? "127.0.0.1");

  console.log(`TokCode serveur démarré sur ${instance.url}`);
  console.log(`  Flux d'événements : GET ${instance.url}/event`);
  console.log(`  Sessions          : POST ${instance.url}/session`);
  console.log("Ctrl+C pour arrêter.");

  const shutdown = async () => {
    await instance.close();
    await runtime.close();
    process.exit(0);
  };
  process.on("SIGINT", shutdown);
  process.on("SIGTERM", shutdown);
}
