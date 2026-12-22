import { prisma } from "@/lib/prisma";
import { money, totals } from "@/lib/format";
export const dynamic = "force-dynamic";
export default async function Page() {
  const rows = totals(await prisma.booking.findMany({ where: { status: { not: "CANCELLED" } } }));
  return <main className="page">
    <header><h1>Finances</h1></header>
    {rows.map(([c, t]) => <section className="board" key={c}>
      <div><b>{money(t.sales, c)}</b>ventes en {c}</div><div><b>{money(t.cost, c)}</b>coûts d’achat</div><div><b>{money(t.sales - t.cost, c)}</b>marge brute</div>
    </section>)}
    {!rows.length && <p className="empty">Aucune réservation à comptabiliser.</p>}
  </main>;
}
