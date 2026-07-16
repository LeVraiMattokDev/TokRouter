import { createHash } from "node:crypto";
import { homedir } from "node:os";
import { mkdir, readdir, readFile, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";
import type { MessageWithParts, SessionInfo } from "./types.js";

/** Une session persistée : ses métadonnées + tous ses messages (parts inline). */
export type SessionData = { info: SessionInfo; messages: MessageWithParts[] };

/**
 * Racine de stockage, scopée par répertoire de projet — deux projets
 * différents ne partagent jamais leurs sessions. Le hash du chemin absolu sert
 * de clé stable et sans caractère problématique dans un nom de dossier.
 */
function projectDir(directory: string): string {
  const hash = createHash("sha256").update(directory).digest("hex").slice(0, 16);
  return join(homedir(), ".tokcode", "project", hash, "session");
}

function sessionFile(directory: string, id: string): string {
  return join(projectDir(directory), `${id}.json`);
}

export async function writeSession(data: SessionData): Promise<void> {
  const dir = projectDir(data.info.directory);
  await mkdir(dir, { recursive: true });
  await writeFile(sessionFile(data.info.directory, data.info.id), `${JSON.stringify(data, null, 2)}\n`);
}

export async function readSession(directory: string, id: string): Promise<SessionData | null> {
  try {
    const raw = await readFile(sessionFile(directory, id), "utf8");
    return JSON.parse(raw) as SessionData;
  } catch {
    return null;
  }
}

export async function removeSession(directory: string, id: string): Promise<void> {
  await rm(sessionFile(directory, id), { force: true });
}

/** Liste les métadonnées de toutes les sessions du projet, les plus récentes d'abord. */
export async function listSessions(directory: string): Promise<SessionInfo[]> {
  const dir = projectDir(directory);
  let entries: string[];
  try {
    entries = await readdir(dir);
  } catch {
    return [];
  }
  const infos: SessionInfo[] = [];
  for (const entry of entries) {
    if (!entry.endsWith(".json")) continue;
    try {
      const raw = await readFile(join(dir, entry), "utf8");
      const data = JSON.parse(raw) as SessionData;
      if (data.info) infos.push(data.info);
    } catch {
      // Fichier de session corrompu — ignoré, jamais un crash de la liste entière.
    }
  }
  return infos.sort((a, b) => b.updated - a.updated);
}
