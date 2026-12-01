import { describe, expect, it } from "vitest";
import { safeNext } from "@/lib/utils";

describe("safeNext", () => {
  it("allows local paths", () => {
    expect(safeNext("/dashboard/verification")).toBe("/dashboard/verification");
  });
  it("falls back when empty", () => {
    expect(safeNext(null)).toBe("/dashboard");
  });
  it("blocks absolute and protocol-relative URLs", () => {
    expect(safeNext("https://evil.example")).toBe("/dashboard");
    expect(safeNext("//evil.example")).toBe("/dashboard");
    expect(safeNext("/\\evil.example")).toBe("/dashboard");
  });
});
