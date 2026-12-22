import { acceptQuote, addQuote, setQuoteStatus } from "@/lib/actions";
import { requireUser, selectRows } from "@/lib/supabase";
import { labels, money } from "@/lib/format";
export const dynamic = "force-dynamic";
type Customer = { id: string; full_name: string };
type Quote = { id: string; reference: string; title: string; status: string; currency: string; total_cents: number; cost_cents: number; customer: Customer | null };
export default async function Page() {
  const user = await requireUser();
  const [rows, customers] = await Promise.all([
    selectRows<Quote>("luviaos_quotes", { user_id: `eq.${user.id}`, select: "*,customer:luviaos_customers(id,full_name)", order: "created_at.desc", limit: "100" }),
    selectRows<Customer>("luviaos_customers", { user_id: `eq.${user.id}`, select: "id,full_name", order: "full_name.asc" }),
  ]);
  return <main className="page">
    <header><h1>Devis</h1></header>
    <form action={addQuote} className="add">
      <select name="customerId" required aria-label="Client"><option value="">Client…</option>{customers.map(c => <option key={c.id} value={c.id}>{c.full_name}</option>)}</select>
      <input name="title" placeholder="Kinshasa–Paris, 5 nuits" required minLength={2}/>
      <select name="currency" aria-label="Devise"><option>USD</option><option>EUR</option><option>CDF</option></select>
      <input name="total" inputMode="decimal" placeholder="Prix de vente" required/><input name="cost" inputMode="decimal" placeholder="Coût d’achat"/>
      <button className="btn">Créer le devis</button>
    </form>
    <ul className="list">{rows.map(q => <li key={q.id}><div>
      <b>{q.customer?.full_name ?? "Client non renseigné"}</b><span>{q.title}</span><em>{money(q.total_cents, q.currency)}</em>
      {q.status === "ACCEPTED" ? <mark data-s={q.status}>{labels[q.status]}</mark> : <>
        <form action={setQuoteStatus}><input type="hidden" name="id" value={q.id}/>
          <select key={q.status} name="status" defaultValue={q.status} aria-label="Statut">{["DRAFT", "SENT", "LOST"].map(s => <option key={s} value={s}>{labels[s]}</option>)}</select><button>Enregistrer</button></form>
        <form action={acceptQuote}><input type="hidden" name="id" value={q.id}/><button className="btn">Accepter et réserver</button></form></>}
    </div></li>)}{!rows.length && <li className="empty">Aucun devis. Créez d’abord un client, puis son devis.</li>}</ul>
  </main>;
}
