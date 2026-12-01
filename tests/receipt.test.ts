import { describe, expect, it } from "vitest";
import { renderReceipt } from "@/lib/receipt-pdf";

describe("renderReceipt", () => {
  const base = {
    receiptNo: "RCP-2026-000001", issuedAt: "2026-11-01T10:00:00Z", paidAt: "2026-11-01T09:59:00Z", reference: "FPT-abc",
    studentName: "Ada Obi", matricNo: "FUT/001", packageName: "Maths monthly", subjects: ["Mathematics"], durationDays: 30,
    baseKobo: 500000, discountKobo: 0, amountKobo: 500000,
  };
  it("produces a PDF", async () => {
    const bytes = await renderReceipt(base);
    expect(Buffer.from(bytes.slice(0, 5)).toString()).toBe("%PDF-");
    expect(bytes.length).toBeGreaterThan(1000);
  });
  it("survives characters the PDF font cannot encode", async () => {
    const bytes = await renderReceipt({ ...base, studentName: "Ọlá Adéwálé 王", discountKobo: 50000, amountKobo: 450000 });
    expect(bytes.length).toBeGreaterThan(1000);
  });
});
