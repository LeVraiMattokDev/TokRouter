import type { ApiClient } from "./client.js";

export type CatalogEntry = {
  id: string;
  display_name: string;
  category: string | null;
  context_length: number | null;
  prompt_credit_price_per_million: number | null;
  completion_credit_price_per_million: number | null;
  supports_images: boolean;
  supports_tools: boolean;
  free_tier_access: boolean;
};

export async function fetchCatalog(client: ApiClient): Promise<CatalogEntry[]> {
  const res = await client.getCatalog();
  const json = (await res.json()) as { data: CatalogEntry[] };
  return json.data;
}
