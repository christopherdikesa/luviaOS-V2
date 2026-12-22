import { setBookingStatus } from "@/lib/actions";
import { requireUser, selectRows } from "@/lib/supabase";
import { labels, money } from "@/lib/format";
export const dynamic = "force-dynamic";
type Booking = { id: string; reference: string; status: string; total_cents: number; cost_cents: number; currency: string; created_at: string; customer: { full_name: string } | null };
export default async function Page() {
  const user = await requireUser();
  const rows = await selectRows<Booking>("luviaos_bookings", {
    user_id: `eq.${user.id}`, select: "*,customer:luviaos_customers(full_name)", order: "created_at.desc", limit: "100",
  });
  return <main className="page">
    <header><h1>Réservations</h1></header>
    <ul className="list">{rows.map(b => <li key={b.id}><div>
      <b>{b.customer?.full_name ?? "Client non renseigné"}</b><span>{b.reference}</span><em>{money(b.total_cents, b.currency)}</em><mark data-s={b.status}>{labels[b.status]}</mark>
      <form action={setBookingStatus}><input type="hidden" name="id" value={b.id}/>
        <select key={b.status} name="status" defaultValue={b.status} aria-label="Statut">{["CONFIRMED", "PAID", "CANCELLED"].map(s => <option key={s} value={s}>{labels[s]}</option>)}</select><button>Enregistrer</button></form>
    </div></li>)}{!rows.length && <li className="empty">Acceptez un devis pour créer une réservation.</li>}</ul>
  </main>;
}
