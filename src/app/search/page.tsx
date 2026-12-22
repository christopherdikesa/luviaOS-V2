import Link from "next/link";
import { prisma } from "@/lib/prisma";
export default async function Page({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  const q = (await searchParams).q?.trim() ?? "";
  const [c, d, r] = q ? await Promise.all([
    prisma.customer.findMany({ where: { fullName: { contains: q } }, take: 10 }),
    prisma.quote.findMany({ where: { OR: [{ title: { contains: q } }, { reference: { contains: q } }] }, take: 10 }),
    prisma.booking.findMany({ where: { reference: { contains: q } }, take: 10 }),
  ]) : [[], [], []];
  const rows = [...c.map(x => [x.id, "/customers", x.fullName]), ...d.map(x => [x.id, "/quotes", `${x.reference}, ${x.title}`]), ...r.map(x => [x.id, "/bookings", x.reference])];
  return <main className="page"><header><h1>Recherche : {q}</h1></header>
    <ul className="list">{rows.map(([id, href, label]) => <li key={id}><Link href={href}>{label}</Link></li>)}{!rows.length && <li className="empty">Aucun résultat.</li>}</ul></main>;
}
