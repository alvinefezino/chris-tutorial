import { describe, expect, it } from "vitest";
import { getSafeMeetingUrl } from "@/lib/meeting-url";

describe("getSafeMeetingUrl", () => {
  it("accepts HTTPS meeting links and normalizes them", () => {
    expect(getSafeMeetingUrl(" https://meet.example/session "))
      .toBe("https://meet.example/session");
  });

  it("rejects non-HTTPS URLs and credential-bearing links", () => {
    expect(getSafeMeetingUrl("javascript:alert(1)")).toBeNull();
    expect(getSafeMeetingUrl("data:text/html,hello")).toBeNull();
    expect(getSafeMeetingUrl("http://meet.example/session")).toBeNull();
    expect(getSafeMeetingUrl("https://user:pass@meet.example/session")).toBeNull();
    expect(getSafeMeetingUrl("//meet.example/session")).toBeNull();
  });

  it("rejects empty or malformed values", () => {
    expect(getSafeMeetingUrl("")).toBeNull();
    expect(getSafeMeetingUrl("https://")).toBeNull();
    expect(getSafeMeetingUrl(null)).toBeNull();
  });
});
