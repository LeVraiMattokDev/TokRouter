import { z } from "zod";
import type { ToolDefinition } from "./types.js";

const inputSchema = z.object({
  url: z.string().url(),
  format: z.enum(["text", "markdown"]).optional(),
});

const MAX_CHARS = 40_000;
const TIMEOUT_MS = 20_000;

/** Retire grossièrement le balisage HTML pour un rendu texte lisible — pas un parseur complet, juste de quoi lire une page. */
function stripHtml(html: string): string {
  return html
    .replace(/<script[\s\S]*?<\/script>/gi, "")
    .replace(/<style[\s\S]*?<\/style>/gi, "")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/[ \t]+/g, " ")
    .replace(/\n\s*\n\s*\n+/g, "\n\n")
    .trim();
}

export const webfetchTool: ToolDefinition = {
  name: "WebFetch",
  description: "Récupère le contenu d'une URL (HTTP GET) et retourne le texte de la page.",
  inputSchema: {
    type: "object",
    properties: {
      url: { type: "string", description: "URL à récupérer (http/https)." },
      format: { type: "string", description: "'text' (défaut, HTML nettoyé) ou 'markdown'/'raw'." },
    },
    required: ["url"],
    additionalProperties: false,
  },
  // Ne touche pas le système de fichiers, mais provoque une requête réseau
  // sortante — classé via son nom (catégorie webfetch) côté permission.
  mutatesFilesystem: false,
  mutatesSystem: false,
  async execute(rawInput, ctx) {
    const input = inputSchema.parse(rawInput);
    const signal = ctx.abort ?? AbortSignal.timeout(TIMEOUT_MS);
    let res: Response;
    try {
      res = await fetch(input.url, { signal, redirect: "follow", headers: { "User-Agent": "TokCode" } });
    } catch (err) {
      return { output: `Échec de la récupération de ${input.url} : ${err instanceof Error ? err.message : String(err)}`, isError: true };
    }
    if (!res.ok) {
      return { output: `${input.url} a répondu ${res.status} ${res.statusText}.`, isError: true };
    }
    const contentType = res.headers.get("content-type") ?? "";
    const raw = await res.text();
    const body = input.format === "text" || (!input.format && contentType.includes("text/html")) ? stripHtml(raw) : raw;
    const truncated = body.length > MAX_CHARS ? `${body.slice(0, MAX_CHARS)}\n… (tronqué, ${body.length - MAX_CHARS} caractères en plus)` : body;
    return { output: truncated || "(page vide)", title: input.url };
  },
};
