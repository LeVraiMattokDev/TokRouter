import React from "react";
import { Box, Text } from "ink";
import type { MessageWithParts } from "../../session/types.js";

/** Barre de statut : agent/modèle courant + suivi coût/crédits cumulé de la session. */
export function StatusBar({
  agent,
  model,
  messages,
  busy,
}: {
  agent: string;
  model: string;
  messages: MessageWithParts[];
  busy: boolean;
}) {
  let cost = 0;
  let input = 0;
  let output = 0;
  for (const m of messages) {
    if (m.info.role === "assistant") {
      cost += m.info.cost;
      input += m.info.tokens.input;
      output += m.info.tokens.output;
    }
  }

  return (
    <Box justifyContent="space-between">
      <Text dimColor>
        {busy ? "● " : "○ "}
        <Text color={agent === "plan" ? "yellow" : "green"}>{agent}</Text> — {model}
      </Text>
      <Text dimColor>
        {cost > 0 ? `$${cost.toFixed(4)} · ${input}→${output} tok` : "—"}
      </Text>
    </Box>
  );
}
