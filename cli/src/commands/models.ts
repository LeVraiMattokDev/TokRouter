import { ApiClient, TokRouterApiError } from "../api/client.js";
import { fetchCatalog } from "../api/catalog.js";

function perMillion(rate: number | null): string {
  return rate === null ? "—" : `${rate.toFixed(4)} cr/M`;
}

export async function runModels(opts: { apiKey: string; baseUrl: string }): Promise<void> {
  const client = new ApiClient({ apiKey: opts.apiKey, baseUrl: opts.baseUrl });

  let catalog;
  try {
    catalog = await fetchCatalog(client);
  } catch (err) {
    if (err instanceof TokRouterApiError) {
      console.error(`Erreur TokRouter (${err.status} ${err.code}) : ${err.message}`);
    } else {
      console.error(`Erreur : ${err instanceof Error ? err.message : String(err)}`);
    }
    process.exitCode = 1;
    return;
  }

  if (catalog.length === 0) {
    console.log("Aucun modèle activé sur ce TokRouter.");
    return;
  }

  console.table(
    catalog.map((m) => ({
      id: m.id,
      catégorie: m.category ?? "—",
      contexte: m.context_length ? m.context_length.toLocaleString("fr-FR") : "—",
      "in (cr/M)": perMillion(m.prompt_credit_price_per_million),
      "out (cr/M)": perMillion(m.completion_credit_price_per_million),
      images: m.supports_images ? "oui" : "—",
      outils: m.supports_tools ? "oui" : "—",
      gratuit: m.free_tier_access ? "oui" : "—",
    })),
  );
}
