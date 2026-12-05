import { describe, expect, it } from "vitest";
import { getWhatsAppGroupUrl } from "@/lib/whatsapp";

describe("getWhatsAppGroupUrl", () => {
  it("accepts HTTPS WhatsApp invite links", () => {
    expect(getWhatsAppGroupUrl("https://chat.whatsapp.com/Abc_123-X"))
      .toBe("https://chat.whatsapp.com/Abc_123-X");
  });

  it("rejects links outside the WhatsApp group domain", () => {
    expect(getWhatsAppGroupUrl("https://chat.whatsapp.com.evil.example/invite")).toBeNull();
    expect(getWhatsAppGroupUrl("http://chat.whatsapp.com/invite")).toBeNull();
    expect(getWhatsAppGroupUrl("https://wa.me/123456")).toBeNull();
  });

  it("rejects empty or malformed values", () => {
    expect(getWhatsAppGroupUrl("")).toBeNull();
    expect(getWhatsAppGroupUrl("not a url")).toBeNull();
    expect(getWhatsAppGroupUrl(null)).toBeNull();
  });
});
