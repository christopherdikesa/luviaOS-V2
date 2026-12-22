export const money = (cents: number, cur: string) =>
  new Intl.NumberFormat("fr-FR", { style: "currency", currency: cur }).format(cents / 100);
export const day = (d: Date) => d.toLocaleDateString("fr-FR", { day: "numeric", month: "short" });
export const labels: Record<string, string> = {
  DRAFT: "Brouillon", SENT: "Envoyé", ACCEPTED: "Accepté", LOST: "Perdu",
  CONFIRMED: "Confirmée", PAID: "Payée", CANCELLED: "Annulée",
};
export function totals(rows: { currency: string; totalCents: number; costCents: number }[]) {
  const t: Record<string, { sales: number; cost: number }> = {};
  for (const r of rows) {
    const c = (t[r.currency] ??= { sales: 0, cost: 0 });
    c.sales += r.totalCents; c.cost += r.costCents;
  }
  return Object.entries(t);
}
