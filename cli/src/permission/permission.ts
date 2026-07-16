import { bus } from "../bus/bus.js";
import { createID } from "../session/id.js";
import type { PermissionInfo, PermissionResponse } from "../session/types.js";

/** Décision déjà résolue par la politique de l'agent, avant toute interaction. */
export type PermissionDecision = "allow" | "ask" | "deny";

type Pending = { info: PermissionInfo; resolve: (response: PermissionResponse) => void };

/**
 * Gestionnaire de permissions *event-driven* : quand la boucle d'agent doit
 * demander l'autorisation d'un outil, elle publie `permission.updated` sur le
 * bus et attend. N'IMPORTE quel client (TUI in-process, serveur relayant en
 * SSE, ou le mode `run` avec sa politique automatique) peut répondre via
 * `respond()`. Un seul chemin de code, quel que soit le transport — c'est ce
 * qui rend la même boucle utilisable en TUI, en serveur et en headless.
 */
class PermissionManager {
  private readonly pending = new Map<string, Pending>();
  /** Outils autorisés « pour toute la session » (choix « always »), par sessionID. */
  private readonly alwaysAllowed = new Map<string, Set<string>>();

  ask(req: {
    sessionID: string;
    messageID: string;
    toolName: string;
    title: string;
    metadata?: Record<string, unknown>;
    decision: PermissionDecision;
  }): Promise<PermissionResponse> {
    if (req.decision === "allow") return Promise.resolve("once");
    if (req.decision === "deny") return Promise.resolve("reject");
    if (this.alwaysAllowed.get(req.sessionID)?.has(req.toolName)) return Promise.resolve("always");

    const info: PermissionInfo = {
      id: createID("per"),
      sessionID: req.sessionID,
      messageID: req.messageID,
      toolName: req.toolName,
      title: req.title,
      metadata: req.metadata,
      time: { created: Date.now() },
    };

    return new Promise<PermissionResponse>((resolve) => {
      this.pending.set(info.id, { info, resolve });
      bus.publish({ type: "permission.updated", properties: { permission: info } });
    });
  }

  respond(id: string, response: PermissionResponse): void {
    const entry = this.pending.get(id);
    if (!entry) return;
    this.pending.delete(id);

    if (response === "always") {
      const set = this.alwaysAllowed.get(entry.info.sessionID) ?? new Set<string>();
      set.add(entry.info.toolName);
      this.alwaysAllowed.set(entry.info.sessionID, set);
    }

    bus.publish({
      type: "permission.replied",
      properties: { sessionID: entry.info.sessionID, permissionID: id, response },
    });
    entry.resolve(response);
  }

  /** Demandes en attente (utile à un client qui se connecte en cours de route). */
  pendingList(): PermissionInfo[] {
    return [...this.pending.values()].map((p) => p.info);
  }

  /** Rejette toutes les demandes en attente d'une session (ex: abort). */
  rejectSession(sessionID: string): void {
    for (const [id, entry] of [...this.pending.entries()]) {
      if (entry.info.sessionID === sessionID) this.respond(id, "reject");
    }
    this.alwaysAllowed.delete(sessionID);
  }
}

export const permission = new PermissionManager();
