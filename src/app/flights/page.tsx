import { requireUser } from "@/lib/supabase";
import { Place } from "@/components/Place";
import { Dates } from "@/components/Dates";
import { Results, type Result } from "@/components/Results";
import { nuiteeRequest } from "@/lib/nuitee";
export const dynamic = "force-dynamic";
type Q = Record<string, string | undefined>;
type Offer = { offerId: string; pricing: { display: { total: number; currency: string } } };
type Journey = { cheapestOffer?: Offer; segments?: { originCode: string; destinationCode: string; departureTime: string; arrivalTime?: string; carrier?: { marketingName?: string }; flight?: { marketingNumber?: string } }[] };
async function search(q: Q): Promise<Result[]> {
  const from = q.from?.toUpperCase(), to = q.to?.toUpperCase();
  const legs = [{ origin: from, destination: to, date: q.date, direction: "OUTBOUND" }];
  if (q.back) legs.push({ origin: to, destination: from, date: q.back, direction: "INBOUND" });
  const json = await nuiteeRequest<{ data?: { journeys?: Journey[] }[] }>("/flights/rates", { legs, adults: Number(q.adults), currency: q.currency });
  return (json.data?.[0]?.journeys ?? []).flatMap(j => {
    const o = j.cheapestOffer, s = j.segments ?? [];
    if (!o || !s.length) return [];
    return [{
      id: o.offerId,
      title: `${from} – ${to}${q.back ? " aller-retour" : ""}, ${[...new Set(s.map(x => x.carrier?.marketingName))].join(" / ")}`,
      detail: `${q.date}${q.back ? " au " + q.back : ""}, ${s.length} segment(s)`,
      leg: (() => { const out = q.back ? s.slice(0, s.findIndex(x => x.destinationCode === to) + 1 || s.length) : s, last = out[out.length - 1]; return { airline: [...new Set(out.map(x => x.carrier?.marketingName))].join(" / "), dep: out[0].departureTime.slice(11, 16), from: out[0].originCode, arr: last.arrivalTime?.slice(11, 16) ?? "—", to: last.destinationCode, stops: out.length === 1 ? "Direct" : `${out.length - 1} escale(s)` }; })(),
      more: s.map(x => `${x.carrier?.marketingName ?? ""} ${x.flight?.marketingNumber ?? ""} : départ ${x.originCode} ${x.departureTime.slice(0, 16).replace("T", " ")}, arrivée ${x.destinationCode} ${x.arrivalTime?.slice(0, 16).replace("T", " ") ?? "non communiquée"}`),
      price: o.pricing.display.total, currency: o.pricing.display.currency,
    }];
  }).sort((a, b) => a.price - b.price).slice(0, 30);
}
export default async function Page({ searchParams }: { searchParams: Promise<Q> }) {
  await requireUser();
  const q = await searchParams;
  return <main className="page"><header><h1>Vols</h1></header>
    <form className="add search">
      <Place key={"f" + q.from} kind="air" name="from" label="Départ de" id={q.from ?? "FIH"}/>
      <Place key={"t" + q.to} kind="air" name="to" label="Destination" id={q.to}/>
      <Dates names={["date", "back"]} start={q.date} end={q.back} optional/>
      <label>Adultes<input type="number" name="adults" min={1} max={9} defaultValue={q.adults ?? 1}/></label>
      <label>Devise<select name="currency" defaultValue={q.currency ?? "USD"}><option>USD</option><option>EUR</option></select></label>
      <button className="btn">Chercher des vols</button>
    </form>
    {q.to && q.date ? <Results load={() => search(q)}/> : <p className="empty">Choisissez un trajet et une date de départ.</p>}
  </main>;
}
