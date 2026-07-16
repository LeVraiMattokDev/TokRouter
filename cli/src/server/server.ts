import { createServer, type IncomingMessage, type Server, type ServerResponse } from "node:http";
import { bus } from "../bus/bus.js";
import { permission } from "../permission/permission.js";
import { runPrompt } from "../session/prompt.js";
import {
  abort as abortSession,
  addUserMessage,
  createSession,
  deleteSession,
  getSession,
  isBusy,
  listAll,
} from "../session/session.js";
import type { PermissionResponse } from "../session/types.js";
import type { Runtime } from "../runtime.js";

export type TokServer = { server: Server; url: string; close: () => Promise<void> };

/**
 * Serveur HTTP + SSE exposant le cœur d'agent. C'est la surface réseau qui rend
 * l'agent réutilisable hors du TUI (ex. embarqué dans le site Next.js TokRouter) :
 * un client crée une session, poste un message, et suit la progression en direct
 * via le flux d'événements `/event` — exactement ce que fait le TUI in-process,
 * mais par-dessus HTTP. Miroir de l'API d'opencode.
 */
export function createTokServer(runtime: Runtime): { listen: (port: number, host?: string) => Promise<TokServer> } {
  const server = createServer((req, res) => {
    handle(req, res, runtime).catch((err) => sendJson(res, 500, { error: err instanceof Error ? err.message : String(err) }));
  });

  return {
    listen: (port, host = "127.0.0.1") =>
      new Promise<TokServer>((resolve) => {
        server.listen(port, host, () => {
          const address = server.address();
          const actualPort = typeof address === "object" && address ? address.port : port;
          resolve({
            server,
            url: `http://${host}:${actualPort}`,
            close: () => new Promise<void>((r) => server.close(() => r())),
          });
        });
      }),
  };
}

async function handle(req: IncomingMessage, res: ServerResponse, runtime: Runtime): Promise<void> {
  const url = new URL(req.url ?? "/", "http://localhost");
  const segments = url.pathname.split("/").filter(Boolean);
  const method = req.method ?? "GET";
  const dir = runtime.cwd;

  // --- SSE : flux d'événements du bus ------------------------------------
  if (method === "GET" && segments[0] === "event") {
    res.writeHead(200, {
      "Content-Type": "text/event-stream",
      "Cache-Control": "no-cache",
      Connection: "keep-alive",
    });
    res.write(`data: ${JSON.stringify({ type: "server.connected", properties: {} })}\n\n`);
    const unsubscribe = bus.subscribe((event) => res.write(`data: ${JSON.stringify(event)}\n\n`));
    const heartbeat = setInterval(() => res.write(": ping\n\n"), 30_000);
    req.on("close", () => {
      clearInterval(heartbeat);
      unsubscribe();
    });
    return;
  }

  if (method === "GET" && segments[0] === "app") {
    return sendJson(res, 200, { name: "tokcode", cwd: dir, model: runtime.defaultModel });
  }
  if (method === "GET" && segments[0] === "config") {
    return sendJson(res, 200, runtime.config);
  }
  if (method === "GET" && segments[0] === "agent") {
    const agents = [...runtime.agents.values()].map((a) => ({ name: a.name, description: a.description, mode: a.mode, readonly: a.readonly }));
    return sendJson(res, 200, agents);
  }
  if (method === "GET" && segments[0] === "model") {
    return sendJson(res, 200, runtime.catalog);
  }

  // --- Sessions ----------------------------------------------------------
  if (segments[0] === "session") {
    if (method === "POST" && segments.length === 1) {
      const body = await readBody(req);
      const info = await createSession(dir, typeof body.title === "string" ? body.title : undefined);
      return sendJson(res, 200, info);
    }
    if (method === "GET" && segments.length === 1) {
      return sendJson(res, 200, await listAll(dir));
    }

    const id = segments[1];
    if (!id) return sendJson(res, 404, { error: "Session non spécifiée." });

    if (method === "GET" && segments.length === 2) {
      const data = await getSession(dir, id);
      return data ? sendJson(res, 200, data) : sendJson(res, 404, { error: "Session inconnue." });
    }
    if (method === "DELETE" && segments.length === 2) {
      await deleteSession(dir, id);
      return sendJson(res, 200, { ok: true });
    }
    if (method === "GET" && segments[2] === "message") {
      const data = await getSession(dir, id);
      return data ? sendJson(res, 200, data.messages) : sendJson(res, 404, { error: "Session inconnue." });
    }
    if (method === "POST" && segments[2] === "message") {
      return handleSendMessage(req, res, runtime, id);
    }
    if (method === "POST" && segments[2] === "abort") {
      return sendJson(res, 200, { aborted: abortSession(id) });
    }
    if (method === "POST" && segments[2] === "permission") {
      const permissionID = segments[3];
      const body = await readBody(req);
      const response = body.response as PermissionResponse;
      if (!permissionID || !["once", "always", "reject"].includes(response)) {
        return sendJson(res, 400, { error: "response doit être once/always/reject." });
      }
      permission.respond(permissionID, response);
      return sendJson(res, 200, { ok: true });
    }
  }

  sendJson(res, 404, { error: `Route inconnue : ${method} ${url.pathname}` });
}

async function handleSendMessage(req: IncomingMessage, res: ServerResponse, runtime: Runtime, id: string): Promise<void> {
  const data = await getSession(runtime.cwd, id);
  if (!data) return sendJson(res, 404, { error: "Session inconnue." });
  if (isBusy(id)) return sendJson(res, 409, { error: "Session déjà occupée par un tour en cours." });

  const body = await readBody(req);
  const text = typeof body.text === "string" ? body.text : "";
  if (!text.trim()) return sendJson(res, 400, { error: "text requis." });
  const agentName = typeof body.agent === "string" ? body.agent : "build";
  const model = typeof body.model === "string" ? body.model : undefined;

  const agent = runtime.resolveAgent(agentName, model);
  const disableTools = agent.tools.length > 0 && !runtime.supportsTools(agent.model);

  addUserMessage(data, [{ type: "text", text }]);
  await runPrompt(data, text, { client: runtime.client, agent, hooks: runtime.hooks, disableTools });

  const lastAssistant = [...data.messages].reverse().find((m) => m.info.role === "assistant");
  return sendJson(res, 200, lastAssistant ?? null);
}

function sendJson(res: ServerResponse, status: number, body: unknown): void {
  const payload = JSON.stringify(body);
  res.writeHead(status, { "Content-Type": "application/json" });
  res.end(payload);
}

async function readBody(req: IncomingMessage): Promise<Record<string, unknown>> {
  const chunks: Buffer[] = [];
  for await (const chunk of req) chunks.push(chunk as Buffer);
  if (chunks.length === 0) return {};
  try {
    return JSON.parse(Buffer.concat(chunks).toString("utf8")) as Record<string, unknown>;
  } catch {
    return {};
  }
}
