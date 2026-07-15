import React from "react";
import { Box, Text, useInput } from "ink";
import type { PermissionChoice } from "../core/tool-runner.js";

export function PermissionPrompt({
  toolName,
  detail,
  onChoice,
}: {
  toolName: string;
  detail: string;
  onChoice: (choice: PermissionChoice) => void;
}) {
  useInput((input) => {
    if (input === "y" || input === "1") onChoice("once");
    else if (input === "a" || input === "2") onChoice("session");
    else if (input === "n" || input === "3") onChoice("deny");
  });

  return (
    <Box flexDirection="column" borderStyle="round" borderColor="yellow" paddingX={1}>
      <Text bold color="yellow">
        Autorisation requise — {toolName}
      </Text>
      <Text>{detail}</Text>
      <Text dimColor>[y] Autoriser une fois [a] Autoriser pour la session [n] Refuser</Text>
    </Box>
  );
}
