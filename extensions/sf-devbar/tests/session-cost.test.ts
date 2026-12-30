/* SPDX-License-Identifier: Apache-2.0 */
import { describe, expect, it } from "vitest";
import { SessionManager } from "@earendil-works/pi-coding-agent";
import { formatSessionCost, getSessionCost } from "../lib/session-cost.ts";

function usage(total: number) {
  return {
    input: 100,
    output: 50,
    cacheRead: 0,
    cacheWrite: 0,
    totalTokens: 150,
    cost: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0, total },
  };
}

function assistant(total: number) {
  return {
    role: "assistant",
    content: [{ type: "text", text: "ok" }],
    api: "openai-completions",
    provider: "example",
    model: "example-model",
    usage: usage(total),
    stopReason: "stop",
    timestamp: Date.now(),
  } as unknown as Parameters<SessionManager["appendMessage"]>[0];
}

describe("getSessionCost", () => {
  it("sums assistant and usage-entry cost and ignores user messages", () => {
    const session = SessionManager.inMemory("/workspace/sf-devbar-cost");
    session.appendMessage({ role: "user", content: "hi", timestamp: Date.now() });
    session.appendMessage(assistant(0.25));
    session.appendUsage("classify", "example", "example-model", usage(0.05) as never);
    session.appendMessage(assistant(0.1));

    expect(getSessionCost(session)).toBeCloseTo(0.4, 10);
  });

  it("picks up new entries through Pi's read-only session API", () => {
    const session = SessionManager.inMemory("/workspace/sf-devbar-cost-growth");
    const source = {
      getSessionId: () => session.getSessionId(),
      getLeafId: () => session.getLeafId(),
      getEntries: () => session.getEntries(),
    };
    session.appendMessage(assistant(0.5));
    expect(getSessionCost(source)).toBeCloseTo(0.5, 10);

    session.appendMessage(assistant(0.25));
    expect(getSessionCost(source)).toBeCloseTo(0.75, 10);
  });

  it("reports zero for a session without priced usage", () => {
    const session = SessionManager.inMemory("/workspace/sf-devbar-cost-empty");
    session.appendMessage(assistant(0));
    expect(getSessionCost(session)).toBe(0);
  });
});

describe("formatSessionCost", () => {
  it("hides absent or zero cost", () => {
    expect(formatSessionCost(undefined)).toBeNull();
    expect(formatSessionCost(0)).toBeNull();
  });

  it("formats sub-cent and dollar amounts", () => {
    expect(formatSessionCost(0.004)).toBe("<$0.01");
    expect(formatSessionCost(0.01)).toBe("$0.01");
    expect(formatSessionCost(12.345)).toBe("$12.35");
  });
});
