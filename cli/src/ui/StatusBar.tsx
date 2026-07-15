import React from "react";
import { Text } from "ink";
import type { RateLimitStatus } from "../api/client.js";

const WARNING_THRESHOLD = 5;

export function StatusBar({ status }: { status: RateLimitStatus | null }) {
  if (!status) return null;
  const low = status.remaining <= WARNING_THRESHOLD;
  return (
    <Text color={low ? "yellow" : undefined} dimColor={!low}>
      {status.remaining}/{status.limit} req/min{low ? " — proche de la limite" : ""}
    </Text>
  );
}
