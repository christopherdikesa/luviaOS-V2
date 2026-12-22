import { requireUser } from "@/lib/supabase";
import { Place } from "@/components/Place";
import { Dates } from "@/components/Dates";
import { Results, type Result } from "@/components/Results";
import { nuiteeRequest } from "@/lib/nuitee";
export const dynamic = "force-dynamic";
type Q = Record<string, string | undefined>;
type Rates = {
  data?: { hotelId: string; roomTypes?: { offerId: string; offerRetailRate?: { amount: number; currency: string }; rates?: { name?: string; boardName?: string }[] }[] }[];
  hotels?: { id: string; name: string; main_photo?: string; address?: string; rating?: number }[];
};
async function search(q: Q): Promise<Result[]> {
  const json = await nuiteeRequest<Rates>("/hotels/rates", {
    placeId: q.place, checkin: q.checkin, checkout: q.checkout,
    occupancies: [{ adults: Number(q.adults) }], guestNationality: q.nat?.toUpperCase(), currency: q.currency,
    limit: 30, timeout: 10, maxRatesPerHotel: 1, includeHotelData: true,
  });
  const names = new Map(json.hotels?.map(h => [h.id, h]));
  return (json.data ?? []).flatMap(h => {
    const offers = (h.roomTypes ?? []).filter(r => r.offerRetailRate).sort((a, b) => a.offerRetailRate!.amount - b.offerRetailRate!.amount);
    const o = offers[0];
    return o ? [{ id: o.offerId, title: names.get(h.hotelId)?.name ?? h.hotelId, image: names.get(h.hotelId)?.main_photo, href: `/hotels/${h.hotelId}?${new URLSearchParams(q as Record<string, string>)}`, detail: `${o.rates?.[0]?.name ?? "Chambre"}, ${o.rates?.[0]?.boardName ?? ""}, ${q.checkin} au ${q.checkout}`, price: o.offerRetailRate!.amount, currency: o.offerRetailRate!.currency }] : [];
  }).sort((a, b) => a.price - b.price);
}
export default async function Page({ searchParams }: { searchParams: Promise<Q> }) {
  await requireUser();
  const q = await searchParams;
  return <main className="page"><header><h1>Hôtels</h1></header>
    <form className="add search">
      <Place key={q.place} kind="hotel" name="place" label="Destination" id={q.place} text={q.placeLabel}/>
      <Dates names={["checkin", "checkout"]} start={q.checkin} end={q.checkout}/>
      <label>Adultes<input type="number" name="adults" min={1} max={8} defaultValue={q.adults ?? 2}/></label>
      <label>Nationalité (code)<input name="nat" maxLength={2} defaultValue={q.nat ?? "CD"}/></label>
      <label>Devise<select name="currency" defaultValue={q.currency ?? "USD"}><option>USD</option><option>EUR</option></select></label>
      <button className="btn">Chercher des hôtels</button>
    </form>
    {q.place && q.checkin && q.checkout ? <Results load={() => search(q)}/> : <p className="empty">Choisissez une destination et deux dates.</p>}
  </main>;
}
