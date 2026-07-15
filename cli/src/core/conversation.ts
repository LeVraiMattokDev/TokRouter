import { randomUUID } from "node:crypto";
import { mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
import type { ChatCompletionMessage } from "../api/client.js";

export type ToolCall = {
  id: string;
  type: "function";
  function: { name: string; arguments: string };
};

export type ConversationMessage =
  | { role: "system"; content: string }
  | { role: "user"; content: string }
  | { role: "assistant"; content: string | null; toolCalls?: ToolCall[] }
  | { role: "tool"; content: string; toolCallId: string };

export type ConversationState = {
  id: string;
  model: string;
  messages: ConversationMessage[];
  createdAt: string;
  updatedAt: string;
};

export function createConversation(model: string, systemPrompt?: string): ConversationState {
  const now = new Date().toISOString();
  return {
    id: randomUUID(),
    model,
    messages: systemPrompt ? [{ role: "system", content: systemPrompt }] : [],
    createdAt: now,
    updatedAt: now,
  };
}

export function appendMessage(state: ConversationState, message: ConversationMessage): ConversationState {
  return { ...state, messages: [...state.messages, message], updatedAt: new Date().toISOString() };
}

export function toApiMessages(state: ConversationState): ChatCompletionMessage[] {
  return state.messages.map((m) => {
    if (m.role === "tool") {
      return { role: "tool", content: m.content, tool_call_id: m.toolCallId };
    }
    if (m.role === "assistant") {
      return {
        role: "assistant",
        content: m.content,
        ...(m.toolCalls && m.toolCalls.length > 0 ? { tool_calls: m.toolCalls } : {}),
      };
    }
    return { role: m.role, content: m.content };
  });
}

function sessionsDir(cwd: string): string {
  return join(cwd, ".tokcode", "sessions");
}

export function sessionFilePath(state: ConversationState, cwd: string = process.cwd()): string {
  return join(sessionsDir(cwd), `${state.id}.json`);
}

/** Persiste la conversation dans .tokcode/sessions/<id>.json (utilisé pour --resume dans une prochaine phase). */
export async function saveSession(state: ConversationState, cwd: string = process.cwd()): Promise<void> {
  await mkdir(sessionsDir(cwd), { recursive: true });
  await writeFile(sessionFilePath(state, cwd), `${JSON.stringify(state, null, 2)}\n`);
}
