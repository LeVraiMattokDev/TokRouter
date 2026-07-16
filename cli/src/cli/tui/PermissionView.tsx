import React from "react";
import { Box, Text, useInput } from "ink";
import type { PermissionInfo, PermissionResponse } from "../../session/types.js";

/** Invite de permission : choix once (o) / always (t) / reject (n). Le détail (diff, commande) vient du titre calculé côté cœur. */
export function PermissionView({
  permission,
  onChoice,
}: {
  permission: PermissionInfo;
  onChoice: (response: PermissionResponse) => void;
}) {
  useInput((input) => {
    const key = input.toLowerCase();
    if (key === "o" || key === "y") onChoice("once");
    else if (key === "t" || key === "a") onChoice("always");
    else if (key === "n" || key === "d") onChoice("reject");
  });

  return (
    <Box flexDirection="column" borderStyle="round" borderColor="yellow" paddingX={1}>
      <Text color="yellow">{`Autoriser l'outil ${permission.toolName} ?`}</Text>
      {permission.title && <Text dimColor>{permission.title.slice(0, 800)}</Text>}
      <Text>
        <Text color="green">[o]</Text> une fois · <Text color="cyan">[t]</Text> toute la session · <Text color="red">[n]</Text> refuser
      </Text>
    </Box>
  );
}
