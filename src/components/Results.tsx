import { selectRows } from "@/lib/supabase";
import { quoteFromSearch } from "@/lib/actions";
import { FlightResultsClient } from "@/components/FlightResultsClient";
import { ExperienceResultsClient } from "@/components/ExperienceResultsClient";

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
  airlineCodes?: string[];
  stopsCount?: number;
  durationMinutes?: number;
  departureTimestamp?: number;
};
type Customer = { id: string; full_name: string };

export async function Results({ load, passengerCount = 1, passengerTypes, variant = "flights" }: { load: () => Promise<Result[]>; passengerCount?: number; passengerTypes?: number[]; variant?: "flights" | "experiences" }) {
  let rows: Result[];
  try { rows = await load(); }
  catch (e) { return <p className="notice" role="alert">{e instanceof Error ? e.message : "Recherche impossible."}</p>; }
  if (!rows.length) return <p className="empty">Aucune offre disponible pour cette recherche. Essayez d’autres dates ou vérifiez les paramètres du trajet.</p>;
  if (variant === "experiences") return <ExperienceResultsClient rows={rows}/>;
  const customers = await selectRows<Customer>("luviaos_customers", { select: "id,full_name", order: "full_name.asc" });
  return <FlightResultsClient rows={rows} customers={customers} passengerCount={passengerCount} passengerTypes={passengerTypes}/>;
}

export function QuoteForm({ r, customers }: { r: Result; customers: Customer[] }) {
  return <form action={quoteFromSearch}>
      <input type="hidden" name="title" value={r.title + " · " + r.detail}/><input type="hidden" name="currency" value={r.currency}/><input type="hidden" name="cost" value={r.price.toFixed(2)}/>
      <select name="customerId" required aria-label="Client"><option value="">Client…</option>{customers.map(c => <option key={c.id} value={c.id}>{c.full_name}</option>)}</select>
      <input name="total" defaultValue={r.price.toFixed(2)} inputMode="decimal" aria-label="Prix de vente" size={9}/><button className="btn">Créer le devis</button>
  </form>;
}
