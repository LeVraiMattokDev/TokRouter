import React, { useState } from "react";
import { Box, Text } from "ink";
import TextInput from "ink-text-input";

export function InputBox({
  onSubmit,
  disabled,
}: {
  onSubmit: (value: string) => void;
  disabled: boolean;
}) {
  const [value, setValue] = useState("");

  return (
    <Box borderStyle="round" borderColor={disabled ? "gray" : "cyan"} paddingX={1}>
      <Text color="cyan">{"> "}</Text>
      <TextInput
        value={value}
        onChange={setValue}
        onSubmit={(submitted) => {
          const trimmed = submitted.trim();
          if (!trimmed || disabled) return;
          setValue("");
          onSubmit(trimmed);
        }}
      />
    </Box>
  );
}
