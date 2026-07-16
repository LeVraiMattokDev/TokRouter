/**
 * Modèle de données du cœur, fidèle à opencode : une session contient des
 * messages, et un message n'est PAS un texte plat mais une liste ordonnée de
 * *parts* typées. C'est ce qui permet un rendu riche (texte + reasoning +
 * état d'outil + usage/coût par étape) et un flux d'événements granulaire.
 *
 * Ce fichier ne contient QUE des types (aucun import de module runtime) : il
 * est importé par le bus, le stockage, le serveur et l'UI sans jamais créer de
 * cycle de dépendances.
 */

export type TokenUsage = { input: number; output: number };

/** Machine à états d'un appel d'outil — le cœur du rendu « live » d'opencode. */
export type ToolState =
  | { status: "pending" }
  | { status: "running"; input: unknown; title?: string; time: { start: number } }
  | {
      status: "completed";
      input: unknown;
      output: string;
      title?: string;
      metadata?: Record<string, unknown>;
      time: { start: number; end: number };
    }
  | { status: "error"; input: unknown; error: string; time: { start: number; end: number } };

type PartBase = { id: string; sessionID: string; messageID: string };

export type TextPart = PartBase & { type: "text"; text: string };
export type ReasoningPart = PartBase & { type: "reasoning"; text: string };
export type ToolPart = PartBase & { type: "tool"; callID: string; tool: string; state: ToolState };
export type StepStartPart = PartBase & { type: "step-start" };
export type StepFinishPart = PartBase & { type: "step-finish"; tokens: TokenUsage; cost: number };

export type Part = TextPart | ReasoningPart | ToolPart | StepStartPart | StepFinishPart;

/** Omit qui se distribue sur chaque membre d'une union (le `Omit` natif collapse une union sur ses seules clés communes). */
export type DistributiveOmit<T, K extends keyof T> = T extends unknown ? Omit<T, K> : never;

/** Corps d'une part sans les champs d'identité — ce que fournit l'appelant, l'id/session/message étant remplis à l'insertion. */
export type PartInput = DistributiveOmit<Part, "id" | "sessionID" | "messageID">;

export type UserMessage = {
  id: string;
  sessionID: string;
  role: "user";
  time: { created: number };
};

export type AssistantMessage = {
  id: string;
  sessionID: string;
  role: "assistant";
  modelID: string;
  agent: string;
  time: { created: number; completed?: number };
  /** Coût amont cumulé en USD (usage.cost renvoyé par TokRouter/OpenRouter). */
  cost: number;
  tokens: TokenUsage;
  /** Renseigné si le tour s'est terminé en erreur (API, abort, garde-fou). */
  error?: string;
};

export type MessageInfo = UserMessage | AssistantMessage;

/** Un message et ses parts, tels que stockés et exposés par l'API. */
export type MessageWithParts = { info: MessageInfo; parts: Part[] };

export type SessionInfo = {
  id: string;
  title: string;
  /** Répertoire de travail rattaché à la session — détermine où elle est persistée et exécutée. */
  directory: string;
  created: number;
  updated: number;
};

// --- Permissions ----------------------------------------------------------

export type PermissionResponse = "once" | "always" | "reject";

export type PermissionInfo = {
  id: string;
  sessionID: string;
  messageID: string;
  toolName: string;
  /** Détail lisible affiché à l'utilisateur (diff pour Edit, commande pour Bash, …). */
  title: string;
  metadata?: Record<string, unknown>;
  time: { created: number };
};

// --- Événements du bus ----------------------------------------------------

export type BusEvent =
  | { type: "session.updated"; properties: { info: SessionInfo } }
  | { type: "session.deleted"; properties: { sessionID: string } }
  | { type: "session.idle"; properties: { sessionID: string } }
  | { type: "session.error"; properties: { sessionID?: string; error: string } }
  | { type: "message.updated"; properties: { info: MessageInfo } }
  | { type: "message.part.updated"; properties: { part: Part } }
  | { type: "permission.updated"; properties: { permission: PermissionInfo } }
  | { type: "permission.replied"; properties: { sessionID: string; permissionID: string; response: PermissionResponse } };

export type BusEventType = BusEvent["type"];
