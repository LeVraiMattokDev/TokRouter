import { ApiClient, TokRouterApiError } from "../api/client.js";
import { DEFAULT_BASE_URL } from "../config/schema.js";
import { GLOBAL_CONFIG_PATH, readGlobalConfig, writeGlobalConfig } from "../config/load.js";
import { promptMasked } from "./prompt.js";

export async function runAuth(opts: { key?: string; baseUrl?: string } = {}): Promise<void> {
  const existing = await readGlobalConfig();
  const baseUrl = opts.baseUrl?.trim() || existing?.baseUrl || DEFAULT_BASE_URL;

  const apiKey = opts.key?.trim() || (await promptMasked("Clé API TokRouter (Paramètres → Clés API sur le site) : "));
  if (!apiKey) {
    console.error("Aucune clé fournie — abandon.");
    process.exitCode = 1;
    return;
  }

  process.stdout.write("Vérification de la clé... ");
  const client = new ApiClient({ apiKey, baseUrl });
  try {
    await client.getCatalog();
  } catch (err) {
    console.log("échec.");
    if (err instanceof TokRouterApiError) {
      if (err.status === 401) {
        console.error("Clé API invalide ou révoquée.");
      } else {
        console.error(`Le serveur a répondu ${err.status}. Vérifie l'URL (${baseUrl}) et réessaie.`);
      }
    } else {
      console.error(`Impossible de contacter ${baseUrl} : ${err instanceof Error ? err.message : String(err)}`);
    }
    process.exitCode = 1;
    return;
  }

  console.log("OK.");
  await writeGlobalConfig({
    apiKey,
    baseUrl: baseUrl === DEFAULT_BASE_URL ? undefined : baseUrl,
    defaultModel: existing?.defaultModel,
  });
  console.log(`Configuration enregistrée dans ${GLOBAL_CONFIG_PATH}`);
}
