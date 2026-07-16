import { bus } from "../bus/bus.js";
import { createID } from "./id.js";
import { listSessions, readSession, removeSession, writeSession, type SessionData } from "./store.js";
import type { AssistantMessage, MessageInfo, MessageWithParts, Part, PartInput, SessionInfo, TokenUsage } from "./types.js";

/**
 * Conteneur d'état des sessions + API de mutation qui émet les événements du
 * bus. La boucle d'agent (`prompt.ts`) ne touche jamais au disque ni au bus
 * directement : elle passe par ces helpers, garantissant qu'un changement d'état
 * est toujours accompagné de son événement. Le cache en mémoire est la source
 * de vérité d'une session active ; le disque n'est écrit qu'aux frontières
 * d'étape (pas à chaque delta de texte — ce serait des milliers d'écritures).
 */
const cache = new Map<string, SessionData>();
const aborts = new Map<string, AbortController>();

export async function createSession(directory: string, title = "Nouvelle session"): Promise<SessionInfo> {
  const now = Date.now();
  const info: SessionInfo = { id: createID("ses"), title, directory, created: now, updated: now };
  const data: SessionData = { info, messages: [] };
  cache.set(info.id, data);
  await writeSession(data);
  bus.publish({ type: "session.updated", properties: { info } });
  return info;
}

/** Charge une session (cache puis disque) — null si inconnue. */
export async function getSession(directory: string, id: string): Promise<SessionData | null> {
  const cached = cache.get(id);
  if (cached) return cached;
  const data = await readSession(directory, id);
  if (data) cache.set(id, data);
  return data;
}

export function listAll(directory: string): Promise<SessionInfo[]> {
  return listSessions(directory);
}

export async function deleteSession(directory: string, id: string): Promise<void> {
  cache.delete(id);
  aborts.delete(id);
  await removeSession(directory, id);
  bus.publish({ type: "session.deleted", properties: { sessionID: id } });
}

export function getMessages(id: string): MessageWithParts[] {
  return cache.get(id)?.messages ?? [];
}

// --- Abort ----------------------------------------------------------------

export function beginRun(sessionID: string): AbortController {
  const controller = new AbortController();
  aborts.set(sessionID, controller);
  return controller;
}

export function endRun(sessionID: string): void {
  aborts.delete(sessionID);
}

export function abort(sessionID: string): boolean {
  const controller = aborts.get(sessionID);
  if (!controller) return false;
  controller.abort();
  return true;
}

export function isBusy(sessionID: string): boolean {
  return aborts.has(sessionID);
}

// --- Mutations émettant des événements ------------------------------------

function touch(data: SessionData): void {
  data.info.updated = Date.now();
  bus.publish({ type: "session.updated", properties: { info: data.info } });
}

export function addUserMessage(data: SessionData, parts: PartInput[]): MessageWithParts {
  const id = createID("msg");
  const info: MessageInfo = { id, sessionID: data.info.id, role: "user", time: { created: Date.now() } };
  const built: Part[] = parts.map((p) => ({ ...p, id: createID("prt"), sessionID: data.info.id, messageID: id }) as Part);
  const message: MessageWithParts = { info, parts: built };
  data.messages.push(message);
  bus.publish({ type: "message.updated", properties: { info } });
  for (const part of built) bus.publish({ type: "message.part.updated", properties: { part } });
  touch(data);
  return message;
}

export function createAssistantMessage(data: SessionData, modelID: string, agent: string): AssistantMessage {
  const info: AssistantMessage = {
    id: createID("msg"),
    sessionID: data.info.id,
    role: "assistant",
    modelID,
    agent,
    time: { created: Date.now() },
    cost: 0,
    tokens: { input: 0, output: 0 },
  };
  data.messages.push({ info, parts: [] });
  bus.publish({ type: "message.updated", properties: { info } });
  return info;
}

export function updateMessage(data: SessionData, info: MessageInfo): void {
  const msg = data.messages.find((m) => m.info.id === info.id);
  if (msg) msg.info = info;
  bus.publish({ type: "message.updated", properties: { info } });
}

/** Ajoute ou remplace une part (par id) sur son message, et émet l'événement. */
export function upsertPart(data: SessionData, part: Part): void {
  const msg = data.messages.find((m) => m.info.id === part.messageID);
  if (msg) {
    const idx = msg.parts.findIndex((p) => p.id === part.id);
    if (idx === -1) msg.parts.push(part);
    else msg.parts[idx] = part;
  }
  bus.publish({ type: "message.part.updated", properties: { part } });
}

export function newPartID(): string {
  return createID("prt");
}

export function accumulateUsage(target: TokenUsage, add: TokenUsage): TokenUsage {
  return { input: target.input + add.input, output: target.output + add.output };
}

/** Persiste l'état courant (frontières d'étape et fin de tour uniquement). */
export async function persist(data: SessionData): Promise<void> {
  await writeSession(data);
}
