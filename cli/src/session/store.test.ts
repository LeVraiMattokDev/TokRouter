import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { listSessions, readSession, removeSession, writeSession, type SessionData } from "./store.js";

let home: string;
const originalHome = process.env.HOME;

beforeAll(async () => {
  home = await mkdtemp(join(tmpdir(), "tokcode-store-"));
  process.env.HOME = home;
});
afterAll(async () => {
  process.env.HOME = originalHome;
  await rm(home, { recursive: true, force: true });
});

function data(id: string, dir: string, updated: number): SessionData {
  return {
    info: { id, title: id, directory: dir, created: 0, updated },
    messages: [{ info: { id: "m", sessionID: id, role: "user", time: { created: 0 } }, parts: [] }],
  };
}

describe("store de session", () => {
  it("écrit puis relit une session à l'identique", async () => {
    const dir = "/some/project";
    const d = data("ses_1", dir, 10);
    await writeSession(d);
    expect(await readSession(dir, "ses_1")).toEqual(d);
  });

  it("liste les sessions du projet, les plus récentes d'abord, et isole par répertoire", async () => {
    await writeSession(data("ses_a", "/proj-x", 1));
    await writeSession(data("ses_b", "/proj-x", 5));
    await writeSession(data("ses_c", "/proj-y", 9));
    const list = await listSessions("/proj-x");
    expect(list.map((s) => s.id)).toEqual(["ses_b", "ses_a"]);
  });

  it("supprime une session", async () => {
    await writeSession(data("ses_del", "/proj-del", 1));
    await removeSession("/proj-del", "ses_del");
    expect(await readSession("/proj-del", "ses_del")).toBeNull();
  });
});
