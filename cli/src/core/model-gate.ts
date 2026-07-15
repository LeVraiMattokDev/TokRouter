import type { CatalogEntry } from "../api/catalog.js";

export type ModelGateDecision =
  | { kind: "ok" }
  /** Modèle absent du catalogue (ex: catalogue non récupérable, ou modèle custom pas encore synchronisé) — on ne bloque jamais sur une donnée qu'on n'a pas. */
  | { kind: "unknown-model" }
  | { kind: "no-tool-support"; modelId: string };

/**
 * Pure : décide si un tour peut être envoyé avec des outils à ce modèle.
 * Jamais un 400 upstream opaque, jamais un `tools` omis en silence — voir
 * l'appelant pour le message clair + le choix explicite de continuer sans
 * outils.
 */
export function checkModelToolSupport(modelId: string, catalog: CatalogEntry[], hasTools: boolean): ModelGateDecision {
  if (!hasTools) return { kind: "ok" };
  const entry = catalog.find((m) => m.id === modelId);
  if (!entry) return { kind: "unknown-model" };
  if (!entry.supports_tools) return { kind: "no-tool-support", modelId };
  return { kind: "ok" };
}
