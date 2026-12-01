import { describe, expect, it } from "vitest";
import { lagosInputToIso } from "@/lib/dates";

describe("lagosInputToIso", () => {
  it("converts WAT to UTC", () => {
    expect(lagosInputToIso("2026-11-01T09:00")).toBe("2026-11-01T08:00:00.000Z");
  });
  it("rejects bad input", () => {
    expect(lagosInputToIso("tomorrow")).toBeNull();
    expect(lagosInputToIso("")).toBeNull();
  });
});
