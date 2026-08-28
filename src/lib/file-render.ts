import {
  GENERATED_FILE_FORMATS,
  type GeneratedFileBlock,
} from "./generated-files";
import { renderMarkdownToPdf } from "./pdf";

/**
 * Transforme un bloc de fichier produit par un modèle en octets
 * téléchargeables. Séparé de `generated-files.ts`, qui reste isomorphe : ce
 * module dépend de Node (Buffer, générateur PDF) et n'est appelé que côté
 * serveur, depuis /api/files/render.
 */
export function renderGeneratedFile(block: GeneratedFileBlock): {
  bytes: Uint8Array;
  mimeType: string;
} {
  const format = GENERATED_FILE_FORMATS[block.extension];
  if (!format) throw new Error("UNSUPPORTED_FORMAT");
  if (format.rendered) {
    return {
      bytes: renderMarkdownToPdf(block.content, {
        title: block.filename.replace(/\.[^.]+$/, ""),
      }),
      mimeType: format.mimeType,
    };
  }
  return {
    bytes: new Uint8Array(Buffer.from(block.content, "utf8")),
    mimeType: format.mimeType,
  };
}
