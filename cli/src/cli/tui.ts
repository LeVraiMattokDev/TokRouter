import React from "react";
import { render } from "ink";
import { createRuntime, resolveAuth } from "../runtime.js";
import { App } from "./tui/App.js";

export type TuiOptions = { model?: string };

/** Lance le REPL interactif (Ink) — client in-process du bus et du cœur d'agent. */
export async function tuiCommand(opts: TuiOptions): Promise<void> {
  const auth = await resolveAuth();
  if (!auth.apiKey) {
    console.error("Aucune clé API configurée. Lance `tokcode auth`.");
    process.exitCode = 1;
    return;
  }
  const model = opts.model || auth.defaultModel;
  if (!model) {
    console.error("Aucun modèle par défaut. Utilise `--model <id>` ou `tokcode models`.");
    process.exitCode = 1;
    return;
  }
  if (!process.stdin.isTTY) {
    console.error('Le mode interactif nécessite un terminal. Utilise `tokcode run "message"` en non-interactif.');
    process.exitCode = 1;
    return;
  }

  const runtime = await createRuntime({ apiKey: auth.apiKey, baseUrl: auth.baseUrl, defaultModel: model, hooks: auth.hooks });
  const instance = render(React.createElement(App, { runtime, initialModel: model }));
  await instance.waitUntilExit();
  await runtime.close();
}
