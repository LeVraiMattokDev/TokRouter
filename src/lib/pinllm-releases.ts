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

/**
 * Comparaison major.minor.patch, puis pré-version.
 *
 * `VERSION_PATTERN` accepte un suffixe (`0.2.0-beta.1`) : en ne comparant que
 * les trois nombres, `0.2.0` et `0.2.0-beta.1` sortaient égaux, donc la version
 * stable n'était jamais proposée à qui tournait déjà sur la bêta — un testeur
 * restait bloqué sur sa pré-version indéfiniment. Règle semver : à nombres
 * égaux, l'absence de suffixe l'emporte. Deux pré-versions différentes sont
 * départagées par ordre alphabétique, ce qui suffit à nos suffixes.
 */
export function compareReleaseVersions(a: string, b: string): number {
  const parse = (v: string) => {
    const separator = v.indexOf("-");
    const core = separator === -1 ? v : v.slice(0, separator);
    const prerelease = separator === -1 ? "" : v.slice(separator + 1);
    const [major, minor, patch] = core.split(".").map((n) => Number(n));
    return { major, minor, patch, prerelease };
  };
  const left = parse(a);
  const right = parse(b);
  if (left.major !== right.major) return left.major - right.major;
  if (left.minor !== right.minor) return left.minor - right.minor;
  if (left.patch !== right.patch) return left.patch - right.patch;
  if (left.prerelease === right.prerelease) return 0;
  // Une version finale (sans suffixe) est postérieure à toutes ses pré-versions.
  if (!left.prerelease) return 1;
  if (!right.prerelease) return -1;
  return left.prerelease < right.prerelease ? -1 : 1;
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
