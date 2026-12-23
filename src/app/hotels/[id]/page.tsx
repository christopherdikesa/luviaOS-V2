import Link from "next/link";
import { nuiteeRequest } from "@/lib/nuitee";
import { selectRows } from "@/lib/supabase";
import { QuoteForm } from "@/components/Results";
import { money } from "@/lib/format";

export const dynamic = "force-dynamic";

type Q = Record<string, string | string[] | undefined>;
type H = {
  name: string;
  address?: string;
  city?: string;
  starRating?: number;
  hotelDescription?: string;
  hotelImages?: { url: string }[];
  hotelFacilities?: string[];
  rating?: number;
  checkinCheckoutTimes?: { checkin?: string; checkout?: string };
};
type Room = { adults: number; children: number[] };
type RoomRate = {
  offerId: string;
  offerRetailRate?: { amount: number; currency: string };
  rates?: { name?: string; boardName?: string; cancellationPolicies?: { refundableTag?: string } }[];
};
type RatesResponse = { data?: { roomTypes?: RoomRate[] }[] };
type Customer = { id: string; full_name: string };

const one = (value: string | string[] | undefined) => Array.isArray(value) ? value[0] ?? "" : value ?? "";
const many = (value: string | string[] | undefined) => Array.isArray(value) ? value : value !== undefined ? [value] : [];

function occupancies(q: Q): Room[] {
  const count = Math.max(1, Math.min(8, Number(one(q.roomCount) || 1)));
  return Array.from({ length: count }, (_, index) => ({
    adults: Math.max(1, Math.min(8, Number(one(q["room" + index + "Adults"]) || (index === 0 ? one(q.adults) : "2") || 2))),
    children: many(q["room" + index + "ChildAge"]).map(value => value.trim() === "" ? Number.NaN : Number(value)),
  }));
}

export default async function Page({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<Q> }) {
  const { id } = await params, q = await searchParams;
  const rooms = occupancies(q);
  const invalidChildren = rooms.some(room => room.children.some(age => !Number.isInteger(age) || age < 0 || age > 17));
  const checkin = one(q.checkin), checkout = one(q.checkout);
  const currency = one(q.currency) || "USD";
  const body: Record<string, unknown> = {
    hotelIds: [id],
    checkin,
    checkout,
    occupancies: rooms.map(room => ({ adults: room.adults, ...(room.children.length ? { children: room.children } : {}) })),
    guestNationality: (one(q.nat) || "CD").toUpperCase(),
    currency,
    timeout: 12,
    maxRatesPerHotel: 10,
    roomMapping: true,
    ...(one(q.sessionId) ? { sessionId: one(q.sessionId) } : {}),
  };
  if (one(q.refundableRatesOnly) === "1") body.refundableRatesOnly = true;
  if (one(q.boardType)) body.boardType = one(q.boardType);
  if (one(q.loyaltyProgram)) body.loyaltyProgram = one(q.loyaltyProgram);
  if (one(q.loyaltyProgram) && one(q.loyaltyMembershipId)) body.loyaltyProgramDetails = [{ programId: one(q.loyaltyProgram), membershipId: one(q.loyaltyMembershipId) }];

  const [info, rates, customers] = await Promise.all([
    nuiteeRequest<{ data: H }>("/data/hotel?hotelId=" + encodeURIComponent(id)).catch(() => null),
    invalidChildren ? Promise.resolve(null) : nuiteeRequest<RatesResponse>("/hotels/rates", body).catch(() => null),
    selectRows<Customer>("luviaos_customers", { select: "id,full_name", order: "full_name.asc" }),
  ]);
  const hotel = info?.data;
  const backParams = new URLSearchParams();
  for (const [key, value] of Object.entries(q)) {
    if (Array.isArray(value)) value.forEach(item => backParams.append(key, item));
    else if (value !== undefined) backParams.set(key, value);
  }
  const back = <Link href={"/hotels?" + backParams.toString()}>Retour aux résultats</Link>;
  const nights = Math.max(0, Math.round((Date.parse(checkout + "T00:00:00Z") - Date.parse(checkin + "T00:00:00Z")) / 86400000));
  const guestCount = rooms.reduce((total, room) => total + room.adults + room.children.length, 0);

  if (invalidChildren) return <main className="page">{back}<p className="notice">Indiquez un âge valide entre 0 et 17 ans pour chaque enfant.</p></main>;
  if (!hotel) return <main className="page">{back}<p className="notice">Fiche hôtel indisponible. Réessayez dans un instant.</p></main>;
  return <main className="page hotel-detail-page">
    {back}
    <header><div>
      <h1>{hotel.name}</h1>
      <p>{[hotel.address, hotel.city].filter(Boolean).join(", ")}{hotel.starRating ? " · " + hotel.starRating + " étoiles" : ""}{hotel.rating ? " · Note " + hotel.rating + "/5" : ""}</p>
    </div></header>
    <div className="hotel-stay-summary">
      <span>{checkin} → {checkout} · {nights} nuits</span>
      <span>{rooms.length} chambre(s) · {guestCount} voyageur(s)</span>
      <span>{rooms.map((room, index) => "Ch. " + (index + 1) + ": " + room.adults + " adulte(s)" + (room.children.length ? ", enfants " + room.children.join("/") : "")).join(" · ")}</span>
    </div>
    <div className="gallery room-gallery">{hotel.hotelImages?.slice(0, 5).map(image => <a key={image.url} href={image.url} target="_blank" rel="noreferrer"><img src={image.url} alt={hotel.name} loading="lazy"/></a>)}</div>
    <h2>Chambres et tarifs disponibles</h2>
    {rates ? <ul className="room-grid">{(rates.data?.[0]?.roomTypes ?? []).map(room => {
      const price = room.offerRetailRate;
      const rate = room.rates?.[0];
      if (!price) return null;
      const refundable = rate?.cancellationPolicies?.refundableTag === "RFN";
      const detail = [
        rate?.name ?? "Chambre",
        rate?.boardName ?? "Repas selon tarif",
        refundable ? "Annulation gratuite" : "Non remboursable ou à vérifier",
        checkin + " au " + checkout,
        rooms.length + " chambre(s)",
      ].join(" · ");
      return <li key={room.offerId}><div>
        <b>{rate?.name ?? "Chambre"}</b>
        <span>{rate?.boardName ?? "Repas selon tarif"} · {refundable ? "Annulation gratuite" : "Conditions d'annulation à vérifier"}</span>
        <em>{money(Math.round(price.amount * 100), price.currency)}</em>
        <QuoteForm customers={customers} r={{ id: room.offerId, title: hotel.name, detail, price: price.amount, currency: price.currency }}/>
      </div></li>;
    })}
    {!rates.data?.[0]?.roomTypes?.length && <li className="empty">Aucune chambre disponible pour cette composition de voyageurs et ces dates.</li>}</ul> : <p className="notice">Tarifs indisponibles. Vérifiez les dates et la composition des chambres.</p>}
    <details className="room-more"><summary>À propos de l’établissement</summary>
    <p>Arrivée : {hotel.checkinCheckoutTimes?.checkin ?? "non précisée"}. Départ : {hotel.checkinCheckoutTimes?.checkout ?? "non précisé"}.</p>
    <p className="prose">{hotel.hotelDescription?.replace(/<[^>]*>/g, " ")}</p>
    <p>{hotel.hotelFacilities?.map(facility => <mark key={facility}>{facility}</mark>)}</p>
    </details>
  </main>;
}
