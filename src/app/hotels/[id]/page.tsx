import Link from "next/link";
import { nuiteeRequest } from "@/lib/nuitee";
import { requireUser, selectRows } from "@/lib/supabase";
import { QuoteForm } from "@/components/Results";
import { money } from "@/lib/format";
export const dynamic = "force-dynamic";
type H = { name: string; address?: string; city?: string; starRating?: number; hotelDescription?: string; hotelImages?: { url: string }[]; hotelFacilities?: string[]; checkinCheckoutTimes?: { checkin?: string; checkout?: string } };
type R = { data?: { roomTypes?: { offerId: string; offerRetailRate?: { amount: number; currency: string }; rates?: { name?: string; boardName?: string; cancellationPolicies?: { refundableTag?: string } }[] }[] }[] };
type Customer = { id: string; full_name: string };
export default async function Page({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<Record<string, string>> }) {
  const { id } = await params, q = await searchParams, user = await requireUser();
  const [info, rates, customers] = await Promise.all([
    nuiteeRequest<{ data: H }>(`/data/hotel?hotelId=${encodeURIComponent(id)}`).catch(() => null),
    nuiteeRequest<R>("/hotels/rates", { hotelIds: [id], checkin: q.checkin, checkout: q.checkout, occupancies: [{ adults: Number(q.adults) }], guestNationality: q.nat?.toUpperCase(), currency: q.currency, timeout: 10 }).catch(() => null),
    selectRows<Customer>("luviaos_customers", { user_id: `eq.${user.id}`, select: "id,full_name", order: "full_name.asc" }),
  ]);
  const h = info?.data;
  const back = <Link href={`/hotels?${new URLSearchParams(q)}`}>Retour aux résultats</Link>;
  if (!h) return <main className="page">{back}<p className="notice">Fiche hôtel indisponible. Réessayez dans un instant.</p></main>;
  return <main className="page">{back}
    <header><div><h1>{h.name}</h1><p>{[h.address, h.city].filter(Boolean).join(", ")}{h.starRating ? `, ${h.starRating} étoiles` : ""}</p></div></header>
    <div className="gallery">{h.hotelImages?.slice(0, 9).map(i => <a key={i.url} href={i.url} target="_blank"><img src={i.url} alt={h.name} loading="lazy"/></a>)}</div>
    <h2>Chambres et tarifs</h2>
    {rates ? <ul className="list">{(rates.data?.[0]?.roomTypes ?? []).map(r => { const p = r.offerRetailRate, d = r.rates?.[0]; if (!p) return null;
      const refund = d?.cancellationPolicies?.refundableTag === "RFN" ? "Remboursable sous conditions" : "Non remboursable ou à vérifier";
      return <li key={r.offerId}><div><b>{d?.name}</b><span>{d?.boardName}, {refund}</span><em>{money(Math.round(p.amount * 100), p.currency)}</em>
        <QuoteForm customers={customers} r={{ id: r.offerId, title: h.name, detail: `${d?.name}, ${q.checkin} au ${q.checkout}`, price: p.amount, currency: p.currency }}/></div></li>; })}
      {!rates.data?.length && <li className="empty">Aucune chambre pour ces dates.</li>}</ul> : <p className="notice">Tarifs indisponibles. Vérifiez les dates.</p>}
    <h2>L’établissement</h2>
    <p>Arrivée : {h.checkinCheckoutTimes?.checkin ?? "non précisée"}. Départ : {h.checkinCheckoutTimes?.checkout ?? "non précisé"}.</p>
    <p className="prose">{h.hotelDescription?.replace(/<[^>]*>/g, " ")}</p>
    <p>{h.hotelFacilities?.map(f => <mark key={f}>{f}</mark>)}</p>
  </main>;
}
