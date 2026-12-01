import { PDFDocument, StandardFonts, rgb } from "pdf-lib";
import { formatNaira } from "@/lib/money";
import { formatLagos } from "@/lib/dates";

export type ReceiptData = {
  receiptNo: string;
  issuedAt: string;
  paidAt: string | null;
  reference: string;
  studentName: string;
  matricNo: string | null;
  packageName: string;
  subjects: string[];
  durationDays: number;
  baseKobo: number;
  discountKobo: number;
  amountKobo: number;
};

// Standard PDF fonts only cover Latin-1, so anything else becomes a question mark.
const safe = (s: string) => s.replace(/[^\x20-\x7E\u00A0-\u00FF]/g, "?");

export async function renderReceipt(d: ReceiptData): Promise<Uint8Array> {
  const pdf = await PDFDocument.create();
  const page = pdf.addPage([595, 842]);
  const font = await pdf.embedFont(StandardFonts.Helvetica);
  const bold = await pdf.embedFont(StandardFonts.HelveticaBold);
  const navy = rgb(0.043, 0.176, 0.376);
  let y = 780;

  const line = (text: string, o: { size?: number; bold?: boolean; color?: ReturnType<typeof rgb> } = {}) => {
    page.drawText(safe(text), { x: 56, y, size: o.size ?? 11, font: o.bold ? bold : font, color: o.color ?? rgb(0.1, 0.1, 0.1) });
    y -= (o.size ?? 11) + 9;
  };
  const row = (label: string, value: string, strong = false) => {
    const f = strong ? bold : font;
    page.drawText(safe(label), { x: 56, y, size: 11, font: f });
    page.drawText(safe(value), { x: 539 - f.widthOfTextAtSize(safe(value), 11), y, size: 11, font: f });
    y -= 20;
  };

  line("Chris Tutorial", { size: 18, bold: true, color: navy });
  line("Payment receipt", { size: 13 });
  y -= 14;
  line(`Receipt number: ${d.receiptNo}`, { bold: true });
  line(`Issued: ${formatLagos(d.issuedAt)}`);
  line(`Paid: ${formatLagos(d.paidAt)}`);
  line(`Payment reference: ${d.reference}`);
  y -= 10;
  line(`Student: ${d.studentName}`);
  if (d.matricNo) line(`Matriculation number: ${d.matricNo}`);
  y -= 10;
  line(`Package: ${d.packageName}`, { bold: true });
  line(`Subjects: ${d.subjects.join(", ")}`);
  line(`Duration: ${d.durationDays} days`);
  y -= 14;
  row("Package price", formatNaira(d.baseKobo));
  if (d.discountKobo > 0) row("Discount", `-${formatNaira(d.discountKobo)}`);
  row("Total paid", formatNaira(d.amountKobo), true);
  y -= 24;
  line("Recorded by Chris Tutorial. Keep this receipt for your records.", { size: 9, color: rgb(0.35, 0.35, 0.35) });

  return pdf.save();
}
