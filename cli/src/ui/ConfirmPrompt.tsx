import React from "react";
import { Box, Text, useInput } from "ink";

export function ConfirmPrompt({ message, onChoice }: { message: string; onChoice: (confirmed: boolean) => void }) {
  useInput((input) => {
    if (input === "y") onChoice(true);
    else if (input === "n") onChoice(false);
  });

  return (
    <Box flexDirection="column" borderStyle="round" borderColor="yellow" paddingX={1}>
      <Text color="yellow">{message}</Text>
      <Text dimColor>[y] Oui [n] Non</Text>
    </Box>
  );
}
