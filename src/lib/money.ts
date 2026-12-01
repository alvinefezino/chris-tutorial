export function formatNaira(kobo: number) {
  return new Intl.NumberFormat("en-NG", { style: "currency", currency: "NGN" }).format(kobo / 100);
}

/** Mirrors initialize_checkout in the database so the checkout page shows the same numbers. */
export function priceBreakdown(opts: { priceKobo: number; perSubject: boolean; count: number; discountPercent: number }) {
  const base = opts.perSubject ? opts.priceKobo * opts.count : opts.priceKobo;
  const discount = Math.floor((base * opts.discountPercent) / 100);
  return { base, discount, total: base - discount };
}
