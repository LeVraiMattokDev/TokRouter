import { z } from "zod";
import type { ToolDefinition } from "./types.js";

export type TodoStatus = "pending" | "in_progress" | "completed" | "cancelled";
export type Todo = { content: string; status: TodoStatus };

/**
 * Liste de tâches par session, en mémoire. Comme opencode, l'agent tient une
 * todo-list pour découper un travail multi-étapes et rester cohérent. Elle est
 * scopée par sessionID (fourni par la boucle) — deux sessions n'interfèrent pas.
 */
const store = new Map<string, Todo[]>();

export function getTodos(sessionID: string): Todo[] {
  return store.get(sessionID) ?? [];
}

const STATUS_ICON: Record<TodoStatus, string> = {
  pending: "☐",
  in_progress: "▶",
  completed: "☑",
  cancelled: "✗",
};

function render(todos: Todo[]): string {
  if (todos.length === 0) return "(aucune tâche)";
  return todos.map((t) => `${STATUS_ICON[t.status]} ${t.content}`).join("\n");
}

const writeSchema = z.object({
  todos: z.array(
    z.object({
      content: z.string().min(1),
      status: z.enum(["pending", "in_progress", "completed", "cancelled"]),
    }),
  ),
});

export const todoWriteTool: ToolDefinition = {
  name: "TodoWrite",
  description: "Crée ou met à jour la liste de tâches de la session (remplace entièrement la liste courante).",
  inputSchema: {
    type: "object",
    properties: {
      todos: {
        type: "array",
        description: "Liste complète des tâches avec leur statut (pending/in_progress/completed/cancelled).",
      },
    },
    required: ["todos"],
    additionalProperties: false,
  },
  mutatesFilesystem: false,
  mutatesSystem: false,
  async execute(rawInput, ctx) {
    const input = writeSchema.parse(rawInput);
    const sessionID = ctx.sessionID ?? "default";
    store.set(sessionID, input.todos);
    const done = input.todos.filter((t) => t.status === "completed").length;
    return {
      output: render(input.todos),
      title: `${done}/${input.todos.length} terminées`,
      metadata: { todos: input.todos },
    };
  },
};

export const todoReadTool: ToolDefinition = {
  name: "TodoRead",
  description: "Lit la liste de tâches courante de la session.",
  inputSchema: { type: "object", properties: {}, required: [], additionalProperties: false },
  mutatesFilesystem: false,
  mutatesSystem: false,
  async execute(_rawInput, ctx) {
    const todos = getTodos(ctx.sessionID ?? "default");
    return { output: render(todos), metadata: { todos } };
  },
};
