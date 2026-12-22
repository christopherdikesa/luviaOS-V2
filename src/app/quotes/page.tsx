import { prisma } from "@/lib/prisma";
import { acceptQuote, addQuote, setQuoteStatus } from "@/lib/actions";
import { labels, money } from "@/lib/format";
export const dynamic = "force-dynamic";
export default async function Page() {
  const [rows, customers] = await Promise.all([
    prisma.quote.findMany({ include: { customer: true }, orderBy: { createdAt: "desc" }, take: 100 }),
    prisma.customer.findMany({ orderBy: { fullName: "asc" } }),
  ]);
  return <main className="page">
    <header><h1>Devis</h1></header>
    <form action={addQuote} className="add">
      <select name="customerId" required aria-label="Client"><option value="">Client…</option>{customers.map(c => <option key={c.id} value={c.id}>{c.fullName}</option>)}</select>
      <input name="title" placeholder="Kinshasa–Paris, 5 nuits" required minLength={2}/>
      <select name="currency" aria-label="Devise"><option>USD</option><option>EUR</option><option>CDF</option></select>
      <input name="total" inputMode="decimal" placeholder="Prix de vente" required/><input name="cost" inputMode="decimal" placeholder="Coût d’achat"/>
      <button className="btn">Créer le devis</button>
    </form>
    <ul className="list">{rows.map(q => <li key={q.id}><div>
      <b>{q.customer?.fullName}</b><span>{q.title}</span><em>{money(q.totalCents, q.currency)}</em>
      {q.status === "ACCEPTED" ? <mark data-s={q.status}>{labels[q.status]}</mark> : <>
        <form action={setQuoteStatus}><input type="hidden" name="id" value={q.id}/>
          <select key={q.status} name="status" defaultValue={q.status} aria-label="Statut">{["DRAFT", "SENT", "LOST"].map(s => <option key={s} value={s}>{labels[s]}</option>)}</select><button>Enregistrer</button></form>
        <form action={acceptQuote}><input type="hidden" name="id" value={q.id}/><button className="btn">Accepter et réserver</button></form></>}
    </div></li>)}{!rows.length && <li className="empty">Aucun devis. Créez d’abord un client, puis son devis.</li>}</ul>
  </main>;
}
