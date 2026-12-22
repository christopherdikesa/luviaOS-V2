import { requireUser, selectRows } from "@/lib/supabase";
import { money, totals } from "@/lib/format";
export const dynamic = "force-dynamic";
type Booking = { currency: string; total_cents: number; cost_cents: number; status: string };
export default async function Page() {
  const user = await requireUser();
  const bookings = await selectRows<Booking>("luviaos_bookings", { user_id: `eq.${user.id}`, status: "neq.CANCELLED", select: "currency,total_cents,cost_cents" });
  const rows = totals(bookings.map(b => ({ currency: b.currency, totalCents: b.total_cents, costCents: b.cost_cents })));
  return <main className="page">
    <header><h1>Finances</h1></header>
    {rows.map(([c, t]) => <section className="board" key={c}>
      <div><b>{money(t.sales, c)}</b>ventes en {c}</div><div><b>{money(t.cost, c)}</b>coûts d’achat</div><div><b>{money(t.sales - t.cost, c)}</b>marge brute</div>
    </section>)}
    {!rows.length && <p className="empty">Aucune réservation à comptabiliser.</p>}
  </main>;
}
