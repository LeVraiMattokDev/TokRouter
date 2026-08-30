import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { groupConversationsByDate } from "./dates";

const labels = { today: "Today", yesterday: "Yesterday", last7Days: "Last 7 days", older: "Older" };

function hoursAgo(h: number): Date {
  return new Date(Date.now() - h * 3600 * 1000);
}

describe("groupConversationsByDate", () => {
  beforeEach(() => {
    // Midi évite que `hoursAgo(1)` traverse minuit selon l'heure d'exécution
    // du test. Le comportement testé reste le découpage calendaire local.
    vi.setSystemTime(new Date(2026, 7, 30, 12, 0, 0));
  });

  afterEach(() => vi.useRealTimers());

  it("buckets items into today/yesterday/last7Days/older", () => {
    const items = [
      { id: "a", updatedAt: hoursAgo(1) }, // today
      { id: "b", updatedAt: hoursAgo(30) }, // yesterday
      { id: "c", updatedAt: hoursAgo(24 * 5) }, // last 7 days
      { id: "d", updatedAt: hoursAgo(24 * 30) }, // older
    ];
    const groups = groupConversationsByDate(items, labels);
    const byLabel = Object.fromEntries(groups.map((g) => [g.label, g.items.map((i) => i.id)]));
    expect(byLabel.Today).toEqual(["a"]);
    expect(byLabel.Yesterday).toEqual(["b"]);
    expect(byLabel["Last 7 days"]).toEqual(["c"]);
    expect(byLabel.Older).toEqual(["d"]);
  });

  it("omits empty groups instead of returning them blank", () => {
    const groups = groupConversationsByDate([{ id: "a", updatedAt: hoursAgo(1) }], labels);
    expect(groups).toEqual([{ label: "Today", items: [{ id: "a", updatedAt: expect.any(Date) }] }]);
  });

  it("returns no groups for an empty input", () => {
    expect(groupConversationsByDate([], labels)).toEqual([]);
  });
});
