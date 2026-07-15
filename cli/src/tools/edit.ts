import { readFile, writeFile } from "node:fs/promises";
import { resolve as resolvePath } from "node:path";
import { createTwoFilesPatch } from "diff";
import { z } from "zod";
import type { ToolDefinition } from "./types.js";

const inputSchema = z.object({
  file_path: z.string().min(1),
  old_string: z.string(),
  new_string: z.string(),
});

export type EditApplication = { result: string } | { error: string };

/**
 * Pure : applique un remplacement exact old_string -> new_string. Un
 * remplacement diff/patch serait plus difficile à produire de façon fiable
 * pour des modèles moins puissants que ceux d'Anthropic (accessibles via
 * OpenRouter) — le remplacement exact d'une occurrence unique est le contrat
 * le plus robuste ici.
 */
export function applyEdit(content: string, oldString: string, newString: string): EditApplication {
  if (oldString === newString) {
    return { error: "old_string et new_string sont identiques — rien à changer." };
  }
  const occurrences = oldString === "" ? 0 : content.split(oldString).length - 1;
  if (occurrences === 0) {
    return { error: "old_string introuvable dans le fichier." };
  }
  if (occurrences > 1) {
    return {
      error: `old_string trouvé ${occurrences} fois — ambigu. Fournis plus de contexte autour du texte à cibler pour une occurrence unique.`,
    };
  }
  return { result: content.replace(oldString, newString) };
}

/** Aperçu diff unifié pour le prompt de permission — lit le fichier mais n'écrit rien. */
export async function previewEditDiff(filePath: string, oldString: string, newString: string, cwd: string): Promise<string> {
  const path = resolvePath(cwd, filePath);
  let content: string;
  try {
    content = await readFile(path, "utf8");
  } catch {
    return `(fichier introuvable ou illisible : ${filePath})`;
  }
  const applied = applyEdit(content, oldString, newString);
  if ("error" in applied) return applied.error;
  return createTwoFilesPatch(filePath, filePath, content, applied.result, "", "", { context: 2 });
}

export const editTool: ToolDefinition = {
  name: "Edit",
  description: "Remplace une occurrence unique et exacte de old_string par new_string dans un fichier existant.",
  inputSchema: {
    type: "object",
    properties: {
      file_path: { type: "string", description: "Chemin absolu ou relatif au fichier." },
      old_string: { type: "string", description: "Texte exact à remplacer (doit apparaître une seule fois)." },
      new_string: { type: "string", description: "Texte de remplacement." },
    },
    required: ["file_path", "old_string", "new_string"],
    additionalProperties: false,
  },
  mutatesFilesystem: true,
  mutatesSystem: false,
  async execute(rawInput, ctx) {
    const input = inputSchema.parse(rawInput);
    const path = resolvePath(ctx.cwd, input.file_path);

    let content: string;
    try {
      content = await readFile(path, "utf8");
    } catch (err) {
      return {
        output: `Impossible de lire ${input.file_path} : ${err instanceof Error ? err.message : String(err)}`,
        isError: true,
      };
    }

    const applied = applyEdit(content, input.old_string, input.new_string);
    if ("error" in applied) return { output: applied.error, isError: true };

    await writeFile(path, applied.result, "utf8");
    return { output: `Modifié : ${input.file_path}` };
  },
};
