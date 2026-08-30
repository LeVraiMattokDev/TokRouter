import { randomUUID } from "node:crypto";
import { createReadStream } from "node:fs";
import { mkdir, stat, unlink, writeFile } from "node:fs/promises";
import path from "node:path";

/**
 * Distribution des builds PinLLM (auto-update). Un seul couple
 * target/arch est servi pour l'instant : Windows x86_64 (NSIS).
 * Ajouter une plateforme = ajouter une entrée ici, rien d'autre à changer
 * dans le contrat — voir docs/pinllm-updates.md.
 */
export const PINLLM_RELEASE_PLATFORMS = ["windows-x86_64"] as const;
export type PinllmReleasePlatform = (typeof PINLLM_RELEASE_PLATFORMS)[number];

export function isPinllmReleasePlatform(value: string): value is PinllmReleasePlatform {
  return (PINLLM_RELEASE_PLATFORMS as readonly string[]).includes(value);
}

/** `target`/`arch` tels qu'envoyés par tauri-plugin-updater vers notre platform interne. */
export function releasePlatformFromTauri(target: string, arch: string): string {
  return `${target}-${arch}`;
}

const VERSION_PATTERN = /^\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?$/;

export function isValidReleaseVersion(version: string): boolean {
  return VERSION_PATTERN.test(version);
}

/** Comparaison simple major.minor.patch — suffisant pour nos numéros de version internes. */
export function compareReleaseVersions(a: string, b: string): number {
  const parse = (v: string) => v.split("-")[0].split(".").map((n) => Number(n));
  const [aMajor, aMinor, aPatch] = parse(a);
  const [bMajor, bMinor, bPatch] = parse(b);
  if (aMajor !== bMajor) return aMajor - bMajor;
  if (aMinor !== bMinor) return aMinor - bMinor;
  return aPatch - bPatch;
}

export const MAX_RELEASE_FILE_BYTES = 300 * 1024 * 1024;

function releasesRootDir(): string {
  // L'appel dynamique à process.cwd() force sinon Next.js à tracer tout le
  // projet comme dépendance de fichier au build — ce dossier est un chemin
  // d'exécution, pas une entrée de build.
  return (
    process.env.PINLLM_RELEASES_DIR ??
    path.join(/* turbopackIgnore: true */ process.cwd(), ".data", "pinllm-releases")
  );
}

/** Nom de fichier d'affichage uniquement — jamais utilisé pour construire un chemin disque. */
function safeDisplayFileName(fileName: string): string {
  const base = path.basename(fileName).trim();
  return base.length > 0 && base.length <= 200 ? base : "PinLLM-setup.exe";
}

/**
 * Écrit le binaire uploadé sous un nom généré (jamais le nom fourni par
 * l'admin) pour ne pas transformer un nom de fichier en primitive de
 * traversée de chemin. Retourne la clé relative stockée en base.
 */
export async function storeReleaseFile(
  platform: string,
  originalFileName: string,
  data: Buffer,
): Promise<{ storageKey: string; fileName: string; fileSize: number }> {
  const dir = path.join(releasesRootDir(), platform);
  await mkdir(dir, { recursive: true });
  const fileName = safeDisplayFileName(originalFileName);
  const ext = path.extname(fileName) || ".exe";
  const storageKey = path.posix.join(platform, `${randomUUID()}${ext}`);
  await writeFile(path.join(releasesRootDir(), storageKey), data);
  return { storageKey, fileName, fileSize: data.byteLength };
}

function resolveStoragePath(storageKey: string): string {
  const root = releasesRootDir();
  const resolved = path.resolve(root, storageKey);
  if (resolved !== root && !resolved.startsWith(root + path.sep)) {
    throw new Error("Invalid release storage key");
  }
  return resolved;
}

/** Flux de lecture — évite de charger un installeur de plusieurs centaines de Mo en mémoire par requête. */
export function releaseFileStream(storageKey: string) {
  return createReadStream(resolveStoragePath(storageKey));
}

export async function releaseFileExists(storageKey: string): Promise<boolean> {
  try {
    await stat(resolveStoragePath(storageKey));
    return true;
  } catch {
    return false;
  }
}

export async function deleteReleaseFile(storageKey: string): Promise<void> {
  await unlink(resolveStoragePath(storageKey)).catch(() => {});
}
