import React, { useEffect, useState } from "react";
import { Box, Text, useInput } from "ink";
import TextInput from "ink-text-input";
import { homedir } from "node:os";
import { bus } from "../../bus/bus.js";
import { permission } from "../../permission/permission.js";
import { runPrompt } from "../../session/prompt.js";
import { addUserMessage, createSession, getSession } from "../../session/session.js";
import type { PermissionInfo, PermissionResponse } from "../../session/types.js";
import type { SessionData } from "../../session/store.js";
import type { Runtime } from "../../runtime.js";
import { expandSlashCommand, loadSlashCommands, parseSlashInvocation, type SlashCommand } from "../../commands/slash/registry.js";
import { MessageList } from "./MessageList.js";
import { StatusBar } from "./StatusBar.js";
import { PermissionView } from "./PermissionView.js";
import { ModelPicker } from "./ModelPicker.js";

export function App({ runtime, initialModel }: { runtime: Runtime; initialModel: string }) {
  const [data, setData] = useState<SessionData | null>(null);
  // Les helpers de session mutent `data.messages` en place ; ce compteur force
  // un re-render à chaque événement du bus qui nous concerne.
  const [, setTick] = useState(0);
  const rerender = () => setTick((t) => t + 1);

  const [busy, setBusy] = useState(false);
  const [input, setInput] = useState("");
  const [agent, setAgent] = useState("build");
  const [model, setModel] = useState(initialModel);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pendingPermission, setPendingPermission] = useState<PermissionInfo | null>(null);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [slashCommands, setSlashCommands] = useState<Map<string, SlashCommand>>(new Map());

  useEffect(() => {
    let mounted = true;
    (async () => {
      const info = await createSession(runtime.cwd, "Session TUI");
      const loaded = await getSession(runtime.cwd, info.id);
      if (!mounted) return;
      setData(loaded);
      setSlashCommands(await loadSlashCommands(runtime.cwd, homedir()));
    })();
    return () => {
      mounted = false;
    };
  }, [runtime]);

  useEffect(() => {
    if (!data) return;
    const sid = data.info.id;
    const unsubscribe = bus.subscribe((event) => {
      switch (event.type) {
        case "message.updated":
        case "message.part.updated":
        case "session.updated":
          rerender();
          break;
        case "session.idle":
          if (event.properties.sessionID === sid) setBusy(false);
          break;
        case "session.error":
          if (event.properties.sessionID === sid) setError(event.properties.error);
          break;
        case "permission.updated":
          if (event.properties.permission.sessionID === sid) setPendingPermission(event.properties.permission);
          break;
        default:
          break;
      }
    });
    return unsubscribe;
  }, [data]);

  useInput(
    (_input, key) => {
      if (key.tab && !busy && !pickerOpen && !pendingPermission) {
        setAgent((a) => (a === "build" ? "plan" : "build"));
        setNotice(null);
      }
    },
    { isActive: data !== null },
  );

  function respondPermission(response: PermissionResponse) {
    if (!pendingPermission) return;
    permission.respond(pendingPermission.id, response);
    setPendingPermission(null);
  }

  function send(text: string) {
    if (!data) return;
    setError(null);
    setNotice(null);
    setBusy(true);
    addUserMessage(data, [{ type: "text", text }]);
    const resolved = runtime.resolveAgent(agent, model);
    const disableTools = resolved.tools.length > 0 && !runtime.supportsTools(resolved.model);
    if (disableTools) setNotice(`"${resolved.model}" ne supporte pas les outils — mode conversation seule.`);
    void runPrompt(data, text, { client: runtime.client, agent: resolved, hooks: runtime.hooks, disableTools }).catch((err) => {
      setError(err instanceof Error ? err.message : String(err));
      setBusy(false);
    });
  }

  function handleSubmit(raw: string) {
    const text = raw.trim();
    setInput("");
    if (!text || busy) return;

    if (text === "/help") {
      setNotice("Commandes : /model [id] · /agent build|plan · Tab bascule agent · Ctrl+C quitte");
      return;
    }
    if (text.startsWith("/model")) {
      const requested = text.replace(/^\/model\s*/, "").trim();
      if (!requested) {
        setPickerOpen(true);
        return;
      }
      if (runtime.catalog.length > 0 && !runtime.catalog.some((m) => m.id === requested)) {
        setNotice(`Modèle "${requested}" absent du catalogue.`);
        return;
      }
      setModel(requested);
      setNotice(`Modèle : ${requested}`);
      return;
    }
    if (text.startsWith("/agent")) {
      const requested = text.replace(/^\/agent\s*/, "").trim();
      if (!runtime.agents.has(requested)) {
        setNotice(`Agent inconnu : "${requested}". Disponibles : ${[...runtime.agents.keys()].join(", ")}`);
        return;
      }
      setAgent(requested);
      setNotice(`Agent : ${requested}`);
      return;
    }

    const invocation = parseSlashInvocation(text);
    if (invocation && slashCommands.has(invocation.name)) {
      const command = slashCommands.get(invocation.name);
      if (command) send(expandSlashCommand(command, invocation.args));
      return;
    }
    if (text.startsWith("/")) {
      setNotice(`Commande inconnue : ${text.split(/\s/)[0]}`);
      return;
    }

    send(text);
  }

  const messages = data?.messages ?? [];

  return (
    <Box flexDirection="column" padding={1}>
      <Text dimColor>TokCode — Tab: agent · /model · /help · Ctrl+C: quitter</Text>
      <MessageList messages={messages} />
      {notice && <Text color="cyan">{notice}</Text>}
      {error && <Text color="red">Erreur : {error}</Text>}
      <Box marginTop={1} flexDirection="column">
        <StatusBar agent={agent} model={model} messages={messages} busy={busy} />
        {pickerOpen ? (
          <ModelPicker
            catalog={runtime.catalog}
            current={model}
            onSelect={(id) => {
              setModel(id);
              setPickerOpen(false);
              setNotice(`Modèle : ${id}`);
            }}
            onCancel={() => setPickerOpen(false)}
          />
        ) : pendingPermission ? (
          <PermissionView permission={pendingPermission} onChoice={respondPermission} />
        ) : (
          <Box>
            <Text color={busy ? "yellow" : "green"}>{busy ? "… " : "› "}</Text>
            <TextInput value={input} onChange={setInput} onSubmit={handleSubmit} focus={data !== null && !busy} placeholder="Écris un message…" />
          </Box>
        )}
      </Box>
    </Box>
  );
}
