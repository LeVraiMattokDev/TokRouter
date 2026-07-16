import { describe, expect, it } from "vitest";
import { Bus } from "./bus.js";
import type { BusEvent } from "../session/types.js";

const event: BusEvent = { type: "session.idle", properties: { sessionID: "ses_x" } };

describe("Bus", () => {
  it("diffuse à tous les abonnés", () => {
    const bus = new Bus();
    const seen: BusEvent[] = [];
    bus.subscribe((e) => seen.push(e));
    bus.subscribe((e) => seen.push(e));
    bus.publish(event);
    expect(seen).toHaveLength(2);
  });

  it("désabonne proprement", () => {
    const bus = new Bus();
    const seen: BusEvent[] = [];
    const off = bus.subscribe((e) => seen.push(e));
    off();
    bus.publish(event);
    expect(seen).toHaveLength(0);
  });

  it("filtre par type avec on()", () => {
    const bus = new Bus();
    const idle: string[] = [];
    bus.on("session.idle", (e) => idle.push(e.properties.sessionID));
    bus.publish({ type: "session.error", properties: { error: "x" } });
    bus.publish(event);
    expect(idle).toEqual(["ses_x"]);
  });

  it("un listener qui jette n'interrompt pas la diffusion", () => {
    const bus = new Bus();
    const seen: string[] = [];
    bus.subscribe(() => {
      throw new Error("boom");
    });
    bus.subscribe(() => seen.push("ok"));
    expect(() => bus.publish(event)).not.toThrow();
    expect(seen).toEqual(["ok"]);
  });
});
