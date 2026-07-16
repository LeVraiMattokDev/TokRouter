import React, { useState } from "react";
import { Box, Text, useInput } from "ink";
import type { CatalogEntry } from "../../api/catalog.js";

/** Sélecteur de modèle : parcourt le catalogue TokRouter (prix, contexte, capacités) et renvoie l'id choisi. */
export function ModelPicker({
  catalog,
  current,
  onSelect,
  onCancel,
}: {
  catalog: CatalogEntry[];
  current: string;
  onSelect: (id: string) => void;
  onCancel: () => void;
}) {
  const [index, setIndex] = useState(() => Math.max(0, catalog.findIndex((m) => m.id === current)));
  const pageSize = 10;

  useInput((input, key) => {
    if (key.escape) return onCancel();
    if (key.return) return onSelect(catalog[index]?.id ?? current);
    if (key.upArrow || input === "k") setIndex((i) => (i - 1 + catalog.length) % catalog.length);
    if (key.downArrow || input === "j") setIndex((i) => (i + 1) % catalog.length);
  });

  if (catalog.length === 0) {
    return (
      <Box borderStyle="round" borderColor="cyan" paddingX={1}>
        <Text>Catalogue indisponible. Échap pour fermer.</Text>
      </Box>
    );
  }

  const start = Math.min(Math.max(0, index - Math.floor(pageSize / 2)), Math.max(0, catalog.length - pageSize));
  const visible = catalog.slice(start, start + pageSize);

  return (
    <Box flexDirection="column" borderStyle="round" borderColor="cyan" paddingX={1}>
      <Text color="cyan">Choisir un modèle (↑/↓, Entrée, Échap) :</Text>
      {visible.map((m) => {
        const selected = catalog[index]?.id === m.id;
        const price = m.completion_credit_price_per_million;
        const caps = [m.supports_tools ? "outils" : null, m.supports_images ? "images" : null].filter(Boolean).join(",");
        return (
          <Text key={m.id} color={selected ? "green" : undefined} inverse={selected}>
            {selected ? "▶ " : "  "}
            {m.id}
            {price !== null ? ` · ${price.toFixed(2)} cr/M` : ""}
            {caps ? ` · ${caps}` : ""}
          </Text>
        );
      })}
    </Box>
  );
}
