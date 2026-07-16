import { Command } from "commander";
import { createRequire } from "node:module";
import { runAuth } from "./commands/auth.js";
import { runModels } from "./commands/models.js";
import { resolveAuth } from "./runtime.js";
import { tuiCommand } from "./cli/tui.js";
import { runCommand } from "./cli/run.js";
import { serveCommand } from "./cli/serve.js";

const { version } = createRequire(import.meta.url)("../package.json") as { version: string };

const program = new Command();

program
  .name("tokcode")
  .description("Agent de code en ligne de commande, propulsé par TokRouter — n'importe quel modèle, un seul système de crédits. Architecture serveur/client inspirée d'opencode.")
  .version(version);

program
  .command("auth")
  .description("Enregistre ta clé API TokRouter (Paramètres → Clés API sur le site)")
  .option("--key <key>", "Fournir la clé directement (sinon saisie masquée)")
  .option("--base-url <url>", "Surcharger l'URL de l'API TokRouter")
  .action(async (opts: { key?: string; baseUrl?: string }) => {
    await runAuth(opts);
  });

program
  .command("models")
  .description("Liste les modèles disponibles (prix, contexte, capacités outils/images)")
  .action(async () => {
    const auth = await resolveAuth();
    if (!auth.apiKey) {
      console.error("Aucune clé API configurée. Lance `tokcode auth`.");
      process.exitCode = 1;
      return;
    }
    await runModels({ apiKey: auth.apiKey, baseUrl: auth.baseUrl });
  });

program
  .command("run <message...>")
  .description("Mode non-interactif : envoie un message, streame la réponse, puis quitte")
  .option("-m, --model <model>", "Modèle à utiliser")
  .option("-a, --agent <agent>", "Agent à utiliser (build, plan, …)", "build")
  .option("-y, --yes", "Auto-approuve les demandes de permission (usage scripté)")
  .action(async (messageParts: string[], opts: { model?: string; agent?: string; yes?: boolean }) => {
    await runCommand({ message: messageParts.join(" "), model: opts.model, agent: opts.agent, yes: opts.yes });
  });

program
  .command("serve")
  .description("Démarre le cœur d'agent comme service HTTP+SSE (clients distants, intégration web)")
  .option("-p, --port <port>", "Port d'écoute (défaut 4096)", (v) => Number.parseInt(v, 10))
  .option("--host <host>", "Adresse d'écoute (défaut 127.0.0.1)")
  .option("-m, --model <model>", "Modèle par défaut du serveur")
  .action(async (opts: { port?: number; host?: string; model?: string }) => {
    await serveCommand(opts);
  });

program
  .command("tui", { isDefault: true })
  .description("Lance le REPL interactif (par défaut)")
  .option("-m, --model <model>", "Modèle à utiliser")
  .action(async (opts: { model?: string }) => {
    await tuiCommand(opts);
  });

program.parseAsync(process.argv);
