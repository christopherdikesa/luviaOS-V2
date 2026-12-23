import Link from "next/link";
import { setBookingStatus } from "@/lib/actions";
import { selectRows } from "@/lib/supabase";
import { labels, money } from "@/lib/format";
export const dynamic = "force-dynamic";
type Booking = { id: string; reference: string; provider_ref?: string | null; status: string; total_cents: number; cost_cents: number; currency: string; created_at: string; customer: { full_name: string; email: string | null } | null };
export default async function Page() {
  const rows = await selectRows<Booking>("luviaos_bookings", {
    select: "*,customer:luviaos_customers(full_name,email)", order: "created_at.desc", limit: "100",
  });
  return <main className="page">
    <header><h1>Réservations</h1></header>
    <ul className="list">{rows.map(b => <li key={b.id}><div>
      <b>{b.customer?.full_name ?? "Client non renseigné"}</b><span>{b.reference}{b.provider_ref ? " · Fournisseur : "+b.provider_ref : ""}</span>{b.customer?.email && <Link className="int-module-action" href={"/inbox?to="+encodeURIComponent(b.customer.email)+"&subject="+encodeURIComponent("Concernant votre réservation "+b.reference)}>Écrire au client</Link>}<em>{money(b.total_cents, b.currency)}</em><mark data-s={b.status}>{labels[b.status] ?? b.status}</mark>
      <form action={setBookingStatus}><input type="hidden" name="id" value={b.id}/>
        <select key={b.status} name="status" defaultValue={b.status} aria-label="Statut">{["CONFIRMED", "PAID", "CANCELLED"].map(s => <option key={s} value={s}>{labels[s]}</option>)}</select><button>Enregistrer</button></form>
    </div></li>)}{!rows.length && <li className="empty">Sélectionnez une offre live et finalisez son checkout pour créer une réservation.</li>}</ul>
  </main>;
}
