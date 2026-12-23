import { selectRows } from "@/lib/supabase";
import { quoteFromSearch } from "@/lib/actions";
import { money } from "@/lib/format";

export type AirlineResult = { code: string; name: string; logo?: string };
export type Result = {
  id: string;
  title: string;
  detail: string;
  price: number;
  currency: string;
  image?: string;
  href?: string;
  more?: string[];
  airlines?: AirlineResult[];
  leg?: { airline: string; dep: string; from: string; arr: string; to: string; stops: string };
};
type Customer = { id: string; full_name: string };

export async function Results({ load }: { load: () => Promise<Result[]> }) {
  let rows: Result[];
  try { rows = await load(); }
  catch (e) { return <p className="notice" role="alert">{e instanceof Error ? e.message : "Recherche impossible."}</p>; }
  if (!rows.length) return <p className="empty">Aucune offre disponible pour cette recherche. Essayez d’autres dates ou vérifiez les paramètres du trajet.</p>;
  const customers = await selectRows<Customer>("luviaos_customers", { select: "id,full_name", order: "full_name.asc" });
  return <ul className="list">{rows.map(r => <li key={r.id}><div>
    {r.leg ? <>
      <div className="flight-carriers">
        <div className="flight-logos">{r.airlines?.map(airline => airline.logo
          ? <img key={airline.code || airline.name} src={airline.logo} alt={airline.name} title={airline.name} loading="lazy"/>
          : <span key={airline.code || airline.name} className="flight-logo-fallback" title={airline.name}>{airline.code || airline.name.slice(0, 2).toUpperCase()}</span>)}</div>
        <span>{r.leg.airline}</span>
      </div>
      <div className="leg">
        <span><b>{r.leg.dep}</b><small>{r.leg.from}</small></span>
        <span><hr/><small>{r.leg.stops}</small></span>
        <span><b>{r.leg.arr}</b><small>{r.leg.to}</small></span>
      </div>
      <b className="flight-title">{r.title}</b><span className="flight-detail">{r.detail}</span>
    </> : <>{r.image && <img src={r.image} alt="" loading="lazy"/>}<b>{r.href ? <a href={r.href}>{r.title}</a> : r.title}</b><span>{r.detail}</span></>}
    <em>{money(Math.round(r.price * 100), r.currency)}</em>
    {r.more && <details><summary>Détail du trajet</summary><ol>{r.more.map(m => <li key={m}>{m}</li>)}</ol></details>}
    <QuoteForm r={r} customers={customers}/>
  </div></li>)}</ul>;
}

export function QuoteForm({ r, customers }: { r: Result; customers: Customer[] }) {
  return <form action={quoteFromSearch}>
      <input type="hidden" name="title" value={r.title + " · " + r.detail}/><input type="hidden" name="currency" value={r.currency}/><input type="hidden" name="cost" value={r.price.toFixed(2)}/>
      <select name="customerId" required aria-label="Client"><option value="">Client…</option>{customers.map(c => <option key={c.id} value={c.id}>{c.full_name}</option>)}</select>
      <input name="total" defaultValue={r.price.toFixed(2)} inputMode="decimal" aria-label="Prix de vente" size={9}/><button className="btn">Créer le devis</button>
  </form>;
}
