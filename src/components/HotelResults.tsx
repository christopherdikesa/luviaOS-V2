import Link from "next/link";
import { selectRows } from "@/lib/supabase";
import { money } from "@/lib/format";
import { HotelResultsClient } from "@/components/HotelResultsClient";

export type HotelResult = {
  hotelId: string;
  title: string;
  address: string;
  image?: string;
  rating?: number;
  stars?: number;
  distanceKm?: number;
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
  return <HotelResultsClient rows={result.rows} customers={customers}/>;
}
