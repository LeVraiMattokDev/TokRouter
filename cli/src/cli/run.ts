import { bus } from "../bus/bus.js";
import { permission } from "../permission/permission.js";
import { runPrompt } from "../session/prompt.js";
import { addUserMessage, createSession, getSession } from "../session/session.js";
import type { Part } from "../session/types.js";
import { createRuntime, resolveAuth } from "../runtime.js";
import { expandSlashCommand, loadSlashCommands, parseSlashInvocation } from "../commands/slash/registry.js";
import { homedir } from "node:os";

export type RunOptions = {
  message: string;
  model?: string;
  agent?: string;
  /** Auto-approuve les demandes de permission (usage scripté assumé) — sinon elles sont refusées. */
  yes?: boolean;
};

/**
 * Mode non-interactif (`tokcode run "…"`). Même cœur que le TUI — seul le
 * rendu diffère : on s'abonne au bus et on imprime les parts en direct sur
 * stdout. Sans TTY, aucune permission ne peut être demandée à un humain :
 * on refuse par défaut (fermé), ou on auto-approuve avec `--yes`.
 */
export async function runCommand(opts: RunOptions): Promise<void> {
  const auth = await resolveAuth();
  if (!auth.apiKey) {
    console.error("Aucune clé API configurée. Lance `tokcode auth`.");
    process.exitCode = 1;
    return;
  }
  const model = opts.model || auth.defaultModel;
  if (!model) {
    console.error("Aucun modèle par défaut. Utilise `--model <id>` ou configure-le.");
    process.exitCode = 1;
    return;
  }

  const runtime = await createRuntime({ apiKey: auth.apiKey, baseUrl: auth.baseUrl, defaultModel: model, hooks: auth.hooks });

  const slashCommands = await loadSlashCommands(runtime.cwd, homedir());
  let text = opts.message;
  const invocation = parseSlashInvocation(text);
  if (invocation) {
    const command = slashCommands.get(invocation.name);
    if (command) text = expandSlashCommand(command, invocation.args);
  }

  const info = await createSession(runtime.cwd, text.slice(0, 60));
  const data = await getSession(runtime.cwd, info.id);
  if (!data) {
    console.error("Impossible de créer la session.");
    process.exitCode = 1;
    return;
  }

  const printedText = new Map<string, number>();
  const unsubscribe = bus.subscribe((event) => {
    if (event.type === "permission.updated" && event.properties.permission.sessionID === info.id) {
      const p = event.properties.permission;
      if (opts.yes) {
        permission.respond(p.id, "once");
      } else {
        process.stderr.write(`\n[permission refusée en mode non-interactif : ${p.toolName} — relance avec --yes pour approuver]\n`);
        permission.respond(p.id, "reject");
      }
      return;
    }
    if (event.type === "message.part.updated" && event.properties.part.sessionID === info.id) {
      renderPart(event.properties.part, printedText);
    }
    if (event.type === "session.error" && event.properties.sessionID === info.id) {
      process.stderr.write(`\nErreur : ${event.properties.error}\n`);
    }
  });

  try {
    addUserMessage(data, [{ type: "text", text }]);
    const agent = runtime.resolveAgent(opts.agent ?? "build", model);
    const disableTools = agent.tools.length > 0 && !runtime.supportsTools(agent.model);
    if (disableTools) {
      process.stderr.write(`Avertissement : "${agent.model}" ne supporte pas les outils — mode conversation seule.\n`);
    }
    await runPrompt(data, text, { client: runtime.client, agent, hooks: runtime.hooks, disableTools });
    process.stdout.write("\n");

    const assistant = [...data.messages].reverse().find((m) => m.info.role === "assistant");
    if (assistant && assistant.info.role === "assistant" && assistant.info.cost > 0) {
      const t = assistant.info.tokens;
      process.stderr.write(`\n[coût amont ≈ $${assistant.info.cost.toFixed(4)} · ${t.input}→${t.output} tokens · crédits ≈ coût × (1+marge)]\n`);
    }
  } finally {
    unsubscribe();
    await runtime.close();
  }
}

function renderPart(part: Part, printedText: Map<string, number>): void {
  if (part.type === "text") {
    const printed = printedText.get(part.id) ?? 0;
    if (part.text.length > printed) {
      process.stdout.write(part.text.slice(printed));
      printedText.set(part.id, part.text.length);
    }
    return;
  }
  if (part.type === "tool") {
    if (part.state.status === "running") {
      process.stderr.write(`\n  ⚙ ${part.tool}${part.state.title ? ` — ${part.state.title}` : ""}\n`);
    } else if (part.state.status === "error") {
      process.stderr.write(`  ✗ ${part.tool} : ${part.state.error}\n`);
    }
  }
}
