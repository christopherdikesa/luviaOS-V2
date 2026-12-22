import Link from "next/link";
import { requireUser, selectRows } from "@/lib/supabase";
export const dynamic = "force-dynamic";
type Customer = { id: string; full_name: string };
type Quote = { id: string; reference: string; title: string };
type Booking = { id: string; reference: string };
export default async function Page({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  const user = await requireUser();
  const q = (await searchParams).q?.trim() ?? "";
  const safeQ = q.replace(/[(),.*]/g, " ").replace(/\s+/g, " ").trim();
  const [c, d, r] = safeQ ? await Promise.all([
    selectRows<Customer>("luviaos_customers", { user_id: `eq.${user.id}`, full_name: `ilike.*${safeQ}*`, select: "id,full_name", limit: "10" }),
    selectRows<Quote>("luviaos_quotes", { user_id: `eq.${user.id}`, or: `(title.ilike.*${safeQ}*,reference.ilike.*${safeQ}*)`, select: "id,reference,title", limit: "10" }),
    selectRows<Booking>("luviaos_bookings", { user_id: `eq.${user.id}`, reference: `ilike.*${safeQ}*`, select: "id,reference", limit: "10" }),
  ]) : [[], [], []];
  const rows = [...c.map(x => [x.id, "/customers", x.full_name]), ...d.map(x => [x.id, "/quotes", `${x.reference}, ${x.title}`]), ...r.map(x => [x.id, "/bookings", x.reference])];
  return <main className="page"><header><h1>Recherche : {q}</h1></header>
    <ul className="list">{rows.map(([id, href, label]) => <li key={id}><Link href={href}>{label}</Link></li>)}{!rows.length && <li className="empty">Aucun résultat.</li>}</ul></main>;
}
