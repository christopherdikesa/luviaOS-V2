import Link from "next/link";
import { selectRows } from "@/lib/supabase";
export const dynamic = "force-dynamic";
type Customer = { id: string; full_name: string };
type Quote = { id: string; reference: string; title: string };
type Booking = { id: string; reference: string };
export default async function Page({ searchParams }: { searchParams: Promise<{ q?: string; type?: string; sort?: string }> }) {
  const params = await searchParams;
  const q = params.q?.trim() ?? "";
  const safeQ = q.replace(/[(),.*]/g, " ").replace(/\s+/g, " ").trim();
  const [c, d, r] = safeQ ? await Promise.all([
    selectRows<Customer>("luviaos_customers", { full_name: "ilike.*" + safeQ + "*", select: "id,full_name", limit: "10" }),
    selectRows<Quote>("luviaos_quotes", { or: "(title.ilike.*" + safeQ + "*,reference.ilike.*" + safeQ + "*)", select: "id,reference,title", limit: "10" }),
    selectRows<Booking>("luviaos_bookings", { reference: "ilike.*" + safeQ + "*", select: "id,reference", limit: "10" }),
  ]) : [[], [], []];
  const rows = [...c.map(x => [x.id, "/customers", x.full_name]), ...d.map(x => [x.id, "/quotes", x.reference + ", " + x.title]), ...r.map(x => [x.id, "/bookings", x.reference])];
  const shown = rows.filter(row => !params.type || row[1] === "/" + params.type).sort((a, b) => a[2].localeCompare(b[2], "fr") * (params.sort === "desc" ? -1 : 1));
  return <main className="page"><header><h1>Recherche : {q}</h1></header>
    <ul className="list">{shown.map(([id, href, label]) => <li key={id}><Link href={href}>{label}</Link></li>)}{!shown.length && <li className="empty">Aucun résultat. Essayez un nom plus court ou cherchez dans « Tout ».</li>}</ul></main>;
}
