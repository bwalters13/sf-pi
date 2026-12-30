/* SPDX-License-Identifier: Apache-2.0 */
/**
 * Full-session LLM cost for the DevBar footer.
 *
 * DevBar replaces Pi's built-in footer, which hides Pi's own session cost.
 * This sums the same usage sources Pi's footer and `/session` count, across
 * every session entry (all branches), so the numbers agree.
 */
import type { SessionEntry } from "@earendil-works/pi-coding-agent";

export interface SessionCostSource {
  getSessionId(): string;
  getLeafId(): string | null;
  getEntries(): SessionEntry[];
  // Pi's read-only extension API does not guarantee this fast path.
  getEntryCount?(): number;
}

type UsageLike = { cost?: { total?: unknown } } | undefined;

/** Sum `usage.cost.total` across assistant, tool, usage, and summary entries. */
export function computeSessionCost(entries: readonly SessionEntry[]): number {
  let total = 0;
  for (const entry of entries) {
    total += costOf(usageOf(entry));
  }
  return total;
}

function usageOf(entry: SessionEntry): UsageLike {
  switch (entry.type) {
    case "usage":
    case "compaction":
    case "branch_summary":
      return (entry as { usage?: UsageLike }).usage;
    case "message": {
      const message = entry.message as { role?: string; usage?: UsageLike };
      return message.role === "assistant" || message.role === "toolResult"
        ? message.usage
        : undefined;
    }
    default:
      return undefined;
  }
}

function costOf(usage: UsageLike): number {
  const total = usage?.cost?.total;
  return typeof total === "number" && Number.isFinite(total) ? total : 0;
}

let memo: { sessionId: string; leafId: string | null; entryCount: number; cost: number } | null =
  null;

/**
 * Memoized session cost. The footer renders every frame; entries are
 * append-only and every append moves the leaf, so the total only changes when
 * the session, leaf, or entry count changes (same cache key as Pi's footer).
 */
export function getSessionCost(source: SessionCostSource): number {
  const sessionId = source.getSessionId();
  const leafId = source.getLeafId();
  let entries: SessionEntry[] | undefined;
  const entryCount = source.getEntryCount?.() ?? (entries = source.getEntries()).length;
  if (
    memo &&
    memo.sessionId === sessionId &&
    memo.leafId === leafId &&
    memo.entryCount === entryCount
  ) {
    return memo.cost;
  }
  const cost = computeSessionCost(entries ?? source.getEntries());
  memo = { sessionId, leafId, entryCount, cost };
  return cost;
}

/** Format a positive USD amount; returns null when there is nothing to show. */
export function formatSessionCost(cost: number | undefined): string | null {
  if (cost === undefined || !Number.isFinite(cost) || cost <= 0) return null;
  return cost < 0.01 ? "<$0.01" : `$${cost.toFixed(2)}`;
}
