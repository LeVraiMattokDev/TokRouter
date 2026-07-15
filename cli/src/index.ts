import { Command } from "commander";
import { createRequire } from "node:module";
import { homedir } from "node:os";
import React from "react";
import { render } from "ink";
import { ApiClient, TokRouterApiError } from "./api/client.js";
import { fetchCatalog, type CatalogEntry } from "./api/catalog.js";
import { runAuth } from "./commands/auth.js";
import { runModels } from "./commands/models.js";
import { runPrint } from "./commands/print.js";
import { loadSlashCommands } from "./commands/slash/registry.js";
import { loadConfig } from "./config/load.js";
import { buildSystemPrompt } from "./core/system-prompt.js";
import { isValidPermissionMode, type PermissionMode } from "./permissions/engine.js";
import { loadAgentDefinitions } from "./tools/agent-definitions.js";
import { createNativeToolRegistry } from "./tools/registry.js";
import { loadSkillIndex } from "./tools/skill.js";
import { loadMcpConfig } from "./mcp/config.js";
import { loadMcpTools } from "./mcp/client.js";
import { App } from "./ui/App.js";

const { version } = createRequire(import.meta.url)("../package.json") as { version: string };

const program = new Command();

program
  .name("tokcode")
  .description(
    "Agent de code en ligne de commande, propulsé par TokRouter — n'importe quel modèle, un seul système de crédits.",
  )
  .version(version)
  .option("-p, --print <message>", "Mode non-interactif : envoie un message et affiche la réponse, puis quitte")
  .option("-m, --model <model>", "Modèle à utiliser (remplace le modèle par défaut de la config)")
  .option(
    "--permission-mode <mode>",
    "default (demande à chaque outil mutant), acceptEdits (auto-approuve les éditions de fichiers), plan (lecture seule), bypassPermissions (tout auto-approuvé, dangereux)",
  );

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
  .description("Liste les modèles disponibles avec prix, contexte et capacités (images/outils)")
  .action(async () => {
    const config = await loadConfig();
    if (!config.apiKey) {
      console.error("Aucune clé API configurée. Lance `tokcode auth` pour t'authentifier.");
      process.exitCode = 1;
      return;
    }
    await runModels({ apiKey: config.apiKey, baseUrl: config.baseUrl });
  });

async function loadCatalogSafely(apiKey: string, baseUrl: string): Promise<CatalogEntry[]> {
  try {
    return await fetchCatalog(new ApiClient({ apiKey, baseUrl }));
  } catch (err) {
    const detail = err instanceof TokRouterApiError ? err.message : err instanceof Error ? err.message : String(err);
    console.error(`Avertissement : catalogue de modèles indisponible (${detail}) — contrôle de capacité outils désactivé pour cette session.`);
    return [];
  }
}

program.action(async (opts: { print?: string; model?: string; permissionMode?: string }) => {
  const config = await loadConfig();

  if (!config.apiKey) {
    console.error("Aucune clé API configurée. Lance `tokcode auth` pour t'authentifier.");
    process.exitCode = 1;
    return;
  }

  const model = opts.model || config.defaultModel;
  if (!model) {
    console.error(
      "Aucun modèle par défaut configuré. Utilise `--model <id>` ou `tokcode models` pour voir le catalogue disponible.",
    );
    process.exitCode = 1;
    return;
  }

  const requestedMode = opts.permissionMode || config.permissionMode || "default";
  if (!isValidPermissionMode(requestedMode)) {
    console.error(
      `Mode de permission inconnu : "${requestedMode}". Valeurs possibles : default, acceptEdits, plan, bypassPermissions.`,
    );
    process.exitCode = 1;
    return;
  }
  const permissionMode: PermissionMode = requestedMode;

  const cwd = process.cwd();
  const home = homedir();
  const [skillIndex, slashCommands, agentDefinitions] = await Promise.all([
    loadSkillIndex(cwd, home),
    loadSlashCommands(cwd, home),
    loadAgentDefinitions(cwd, home),
  ]);
  const registry = createNativeToolRegistry(skillIndex);
  const mcpServers = await loadMcpConfig(cwd);
  // close() doit être appelé avant la fin du processus : un serveur MCP
  // stdio est un sous-processus enfant qui, sinon, garde le CLI ouvert
  // indéfiniment après la fin de la conversation.
  let closeMcp = async () => {};
  if (Object.keys(mcpServers).length > 0) {
    const mcpSession = await loadMcpTools(mcpServers);
    for (const tool of mcpSession.tools) registry.set(tool.name, tool);
    closeMcp = mcpSession.close;
  }
  const systemPrompt = buildSystemPrompt(skillIndex);
  const catalog = await loadCatalogSafely(config.apiKey, config.baseUrl);

  if (opts.print) {
    try {
      await runPrint(opts.print, {
        apiKey: config.apiKey,
        baseUrl: config.baseUrl,
        model,
        registry,
        permissionMode,
        catalog,
        systemPrompt,
        slashCommands,
        agentDefinitions,
        hooks: config.hooks,
      });
    } finally {
      await closeMcp();
    }
    return;
  }

  if (!process.stdin.isTTY) {
    console.error(
      "Le mode interactif nécessite un vrai terminal. Utilise `tokcode -p \"message\"` pour un usage scripté/non-interactif.",
    );
    process.exitCode = 1;
    return;
  }

  const instance = render(
    React.createElement(App, {
      apiKey: config.apiKey,
      baseUrl: config.baseUrl,
      model,
      registry,
      permissionMode,
      catalog,
      systemPrompt,
      slashCommands,
      agentDefinitions,
      hooks: config.hooks,
    }),
  );
  await instance.waitUntilExit();
  await closeMcp();
});

program.parseAsync(process.argv);
