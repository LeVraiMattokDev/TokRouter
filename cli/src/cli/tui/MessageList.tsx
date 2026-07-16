import React from "react";
import { Box, Text } from "ink";
import type { MessageWithParts, Part } from "../../session/types.js";

const TOOL_ICON = { pending: "○", running: "⚙", completed: "✔", error: "✗" } as const;

function truncate(text: string, max = 500): string {
  return text.length > max ? `${text.slice(0, max)}…` : text;
}

function ToolPartView({ part }: { part: Extract<Part, { type: "tool" }> }) {
  const { state } = part;
  const color = state.status === "error" ? "red" : state.status === "completed" ? "green" : "magenta";
  const title = "title" in state && state.title ? ` — ${state.title}` : "";
  return (
    <Box flexDirection="column">
      <Text color={color}>
        {TOOL_ICON[state.status]} {part.tool}
        {title}
      </Text>
      {state.status === "completed" && state.output.trim() && (
        <Text dimColor>{truncate(state.output.trim(), 400)}</Text>
      )}
      {state.status === "error" && <Text color="red">{truncate(state.error, 400)}</Text>}
    </Box>
  );
}

function PartView({ part }: { part: Part }) {
  switch (part.type) {
    case "text":
      return part.text ? <Text>{part.text}</Text> : null;
    case "reasoning":
      return part.text ? <Text dimColor italic>{truncate(part.text, 300)}</Text> : null;
    case "tool":
      return <ToolPartView part={part} />;
    default:
      return null;
  }
}

function MessageView({ message }: { message: MessageWithParts }) {
  if (message.info.role === "user") {
    const text = message.parts.filter((p) => p.type === "text").map((p) => (p as Extract<Part, { type: "text" }>).text).join("");
    return (
      <Box marginTop={1}>
        <Text color="cyan">› {text}</Text>
      </Box>
    );
  }
  return (
    <Box flexDirection="column" marginTop={1}>
      {message.parts.map((part) => (
        <PartView key={part.id} part={part} />
      ))}
      {message.info.role === "assistant" && message.info.error && (
        <Text color="red">⚠ {message.info.error}</Text>
      )}
    </Box>
  );
}

export function MessageList({ messages }: { messages: MessageWithParts[] }) {
  return (
    <Box flexDirection="column">
      {messages.map((message) => (
        <MessageView key={message.info.id} message={message} />
      ))}
    </Box>
  );
}
