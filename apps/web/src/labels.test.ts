import { describe, expect, it } from "vitest";
import { LABELS } from "./labels";
import type { TrustState } from "./report";

const STATES: TrustState[] = ["verified-trusted", "verified-untrusted", "unsigned", "invalid", "tampered"];

describe("trust state labels", () => {
  it("covers every state with an icon, so colour is never the only signal", () => {
    for (const state of STATES) {
      expect(LABELS[state].title).not.toBe("");
      expect(LABELS[state].icon).not.toBe("");
    }
  });
  it("only the trusted state is called verified", () => {
    for (const state of STATES) {
      expect(LABELS[state].title.startsWith("Verified")).toBe(state === "verified-trusted");
    }
  });
  it("never calls unsigned content fake", () => {
    expect(LABELS.unsigned.summary.toLowerCase()).toContain("does not mean it is fake");
  });
});
