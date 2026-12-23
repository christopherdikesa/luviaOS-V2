import Link from "next/link";
import { selectRows } from "@/lib/supabase";
import { money } from "@/lib/format";
import { QuoteForm, type Result } from "@/components/Results";

export type HotelResult = {
  hotelId: string;
  title: string;
  address: string;
  image?: string;
  rating?: number;
  stars?: number;
  roomName: string;
  board: string;
  refundable: boolean;
  price: number;
  currency: string;
  pricePerNight: number;
  nights: number;
  href: string;
  detail: string;
};

type Customer = { id: string; full_name: string };
type Loaded = { rows: HotelResult[]; hasMore: boolean; nextHref: string };

export async function HotelResults({ load }: { load: () => Promise<Loaded> }) {
  let result: Loaded;
  try { result = await load(); }
  catch (error) {
    return <p className="notice" role="alert">{error instanceof Error ? error.message : "Recherche d'hôtels impossible."}</p>;
  }
  if (!result.rows.length) return <p className="empty">Aucun hôtel avec des tarifs disponibles pour ces critères. Essayez d&apos;élargir les dates ou de retirer quelques filtres.</p>;
  const customers = await selectRows<Customer>("luviaos_customers", { select: "id,full_name", order: "full_name.asc" });
  return <section className="hotel-results">
    <div className="hotel-results-heading"><b>{result.rows.length} hébergements avec tarifs</b><span>Prix du séjour pour la configuration demandée.</span></div>
    <div className="hotel-results-grid">
      {result.rows.map(hotel => {
        const quote: Result = {
          id: hotel.hotelId,
          title: hotel.title,
          detail: hotel.detail,
          price: hotel.price,
          currency: hotel.currency,
        };
        return <article className="hotel-result-card" key={hotel.hotelId + hotel.href}>
          <Link className="hotel-result-main" href={hotel.href}>
            {hotel.image ? <img className="hotel-result-image" src={hotel.image} alt={hotel.title} loading="lazy"/> : <div className="hotel-result-placeholder">Hôtel</div>}
            <div className="hotel-result-copy">
              <div className="hotel-result-title"><h2>{hotel.title}</h2>{hotel.stars ? <span>{hotel.stars} ★</span> : null}</div>
              {hotel.address && <p className="hotel-result-address">{hotel.address}</p>}
              <div className="hotel-result-badges">
                {hotel.rating !== undefined && <mark>Note {hotel.rating.toFixed(1)}/5</mark>}
                {hotel.board && <mark>{hotel.board}</mark>}
                {hotel.refundable && <mark>Annulation gratuite</mark>}
              </div>
              <p className="hotel-result-room">{hotel.roomName || "Chambre selon disponibilité"}</p>
            </div>
          </Link>
          <div className="hotel-result-footer">
            <div><strong>{money(Math.round(hotel.price * 100), hotel.currency)}</strong><small>{money(Math.round(hotel.pricePerNight * 100), hotel.currency)} / nuit · {hotel.nights} nuits</small></div>
            <Link className="btn" href={hotel.href}>Voir les chambres</Link>
          </div>
          <div className="hotel-result-quote"><QuoteForm customers={customers} r={quote}/></div>
        </article>;
      })}
    </div>
    {result.hasMore && <div className="hotel-load-more"><Link className="btn" href={result.nextHref}>Charger plus d&apos;hôtels</Link></div>}
  </section>;
}
