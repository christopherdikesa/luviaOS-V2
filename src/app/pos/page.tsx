import "./pos.css";
import { PosWorkspace } from "@/components/PosWorkspace";
import { selectRows } from "@/lib/supabase";
export const dynamic = "force-dynamic";
type Customer = { id: string; full_name: string; phone: string | null; email: string | null };
type Q = Record<string, string | string[] | undefined>;
const one = (value: string | string[] | undefined) => Array.isArray(value) ? value[0] ?? "" : value ?? "";
export default async function Page({ searchParams }: { searchParams: Promise<Q> }) {
  const [customers, query] = await Promise.all([
    selectRows<Customer>("luviaos_customers", { select: "id,full_name,phone,email", order: "full_name.asc", limit: "500" }),
    searchParams,
  ]);
  const initialPrice = one(query.price);
  const initialDepartureDate = one(query.departureDate);
  return <main className="page pos-page"><PosWorkspace
    customers={customers}
    initialOfferId={one(query.offerId)}
    initialPrice={/^\\d+(?:\\.\\d+)?$/.test(initialPrice) ? initialPrice : ""}
    initialCurrency={["USD","EUR","CDF"].includes(one(query.currency)) ? one(query.currency) : "USD"}
    initialTitle={one(query.title).slice(0,240)}
    initialOrigin={one(query.origin).slice(0,80)}
    initialDestination={one(query.destination).slice(0,80)}
    initialDepartureDate={/^\\d{4}-\\d{2}-\\d{2}$/.test(initialDepartureDate) ? initialDepartureDate : ""}
  /></main>;
}
