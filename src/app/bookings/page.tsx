import { prisma } from "@/lib/prisma";
import { setBookingStatus } from "@/lib/actions";
import { labels, money } from "@/lib/format";
export const dynamic = "force-dynamic";
export default async function Page() {
  const rows = await prisma.booking.findMany({ include: { customer: true }, orderBy: { createdAt: "desc" }, take: 100 });
  return <main className="page">
    <header><h1>Réservations</h1></header>
    <ul className="list">{rows.map(b => <li key={b.id}><div>
      <b>{b.customer?.fullName}</b><span>{b.reference}</span><em>{money(b.totalCents, b.currency)}</em><mark data-s={b.status}>{labels[b.status]}</mark>
      <form action={setBookingStatus}><input type="hidden" name="id" value={b.id}/>
        <select key={b.status} name="status" defaultValue={b.status} aria-label="Statut">{["CONFIRMED", "PAID", "CANCELLED"].map(s => <option key={s} value={s}>{labels[s]}</option>)}</select><button>Enregistrer</button></form>
    </div></li>)}{!rows.length && <li className="empty">Acceptez un devis pour créer une réservation.</li>}</ul>
  </main>;
}
