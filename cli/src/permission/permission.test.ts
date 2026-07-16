import { describe, expect, it } from "vitest";
import { permission } from "./permission.js";
import { bus } from "../bus/bus.js";
import type { PermissionInfo } from "../session/types.js";

const base = (sessionID: string, toolName = "Bash") => ({
  sessionID,
  messageID: "m",
  toolName,
  title: "rm -rf /",
});

describe("PermissionManager", () => {
  it("allow → once immédiat, sans événement", async () => {
    let emitted = false;
    const off = bus.on("permission.updated", () => (emitted = true));
    const res = await permission.ask({ ...base("s1"), decision: "allow" });
    off();
    expect(res).toBe("once");
    expect(emitted).toBe(false);
  });

  it("deny → reject immédiat", async () => {
    expect(await permission.ask({ ...base("s2"), decision: "deny" })).toBe("reject");
  });

  it("ask → publie un événement puis se résout via respond()", async () => {
    let info: PermissionInfo | null = null;
    const off = bus.on("permission.updated", (e) => (info = e.properties.permission));
    const pending = permission.ask({ ...base("s3"), decision: "ask" });
    // l'événement est publié de façon synchrone
    expect(info).not.toBeNull();
    permission.respond((info as unknown as PermissionInfo).id, "once");
    expect(await pending).toBe("once");
    off();
  });

  it("mémorise « always » pour la session (plus de demande ensuite)", async () => {
    let info: PermissionInfo | null = null;
    const off = bus.on("permission.updated", (e) => (info = e.properties.permission));
    const first = permission.ask({ ...base("s4"), decision: "ask" });
    permission.respond((info as unknown as PermissionInfo).id, "always");
    expect(await first).toBe("always");

    // Deuxième demande pour le même outil/session : résolue sans nouvel événement.
    let secondEmitted = false;
    const off2 = bus.on("permission.updated", () => (secondEmitted = true));
    const second = await permission.ask({ ...base("s4"), decision: "ask" });
    expect(second).toBe("always");
    expect(secondEmitted).toBe(false);
    off();
    off2();
  });
});
