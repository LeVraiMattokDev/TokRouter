import React from "react";
import { Box, Text } from "ink";
import type { ConversationMessage } from "../core/conversation.js";

const ROLE_COLOR: Record<string, string> = {
  user: "blue",
  assistant: "green",
  system: "gray",
  tool: "magenta",
};

const ROLE_LABEL: Record<string, string> = {
  user: "Vous",
  assistant: "TokCode",
  system: "Système",
};

function MessageBlock({ message }: { message: ConversationMessage }) {
  if (message.role === "tool") {
    const truncated = message.content.length > 500 ? `${message.content.slice(0, 500)}\n… (tronqué)` : message.content;
    return (
      <Box flexDirection="column">
        <Text dimColor color={ROLE_COLOR.tool}>
          ↳ résultat outil
        </Text>
        <Text dimColor>{truncated}</Text>
      </Box>
    );
  }

  if (message.role === "assistant" && message.toolCalls && message.toolCalls.length > 0) {
    return (
      <Box flexDirection="column">
        <Text bold color={ROLE_COLOR.assistant}>
          {ROLE_LABEL.assistant}
        </Text>
        {message.content && <Text>{message.content}</Text>}
        {message.toolCalls.map((call) => (
          <Text key={call.id} color="magenta">
            🔧 {call.function.name}({call.function.arguments})
          </Text>
        ))}
      </Box>
    );
  }

  return (
    <Box flexDirection="column">
      <Text bold color={ROLE_COLOR[message.role] ?? "white"}>
        {ROLE_LABEL[message.role] ?? message.role}
      </Text>
      <Text>{message.content ?? ""}</Text>
    </Box>
  );
}

export function MessageList({
  messages,
  streamingText,
}: {
  messages: ConversationMessage[];
  streamingText: string | null;
}) {
  return (
    <Box flexDirection="column" gap={1}>
      {messages
        .filter((m) => m.role !== "system")
        .map((m, i) => (
          <MessageBlock key={i} message={m} />
        ))}
      {streamingText !== null && (
        <Box flexDirection="column">
          <Text bold color={ROLE_COLOR.assistant}>
            {ROLE_LABEL.assistant}
          </Text>
          <Text>{streamingText || "…"}</Text>
        </Box>
      )}
    </Box>
  );
}
