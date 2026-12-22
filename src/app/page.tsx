import Link from "next/link";
import { BarChart3, CalendarDays, Plane, BedDouble, PartyPopper, PieChart, Bell, Building2 } from "lucide-react";
import { requireUser, selectRows } from "@/lib/supabase";
import { day, labels, money, totals } from "@/lib/format";
export const dynamic = "force-dynamic";
type Quote = { id: string; status: string; created_at: string };
type Booking = { id: string; reference: string; status: string; type: string; currency: string; total_cents: number; cost_cents: number; created_at: string; customer: { full_name: string } | null };
export default async function Home() {
  const user = await requireUser();
  const [quotes, bookings] = await Promise.all([
    selectRows<Quote>("luviaos_quotes", { user_id: `eq.${user.id}`, select: "id,status,created_at", order: "created_at.desc", limit: "500" }),
    selectRows<Booking>("luviaos_bookings", { user_id: `eq.${user.id}`, select: "*,customer:luviaos_customers(full_name)", order: "created_at.desc", limit: "500" }),
  ]);
  const active = bookings.filter(b => b.status !== "CANCELLED");
  const sales = totals(active.map(b => ({ currency: b.currency, totalCents: b.total_cents, costCents: b.cost_cents })));
  const cur = sales[0]?.[0] ?? "USD";
  const year = new Date().getFullYear();
  const series = [0, 1].map(k => Array.from({ length: 12 }, (_, m) => active.filter(b => b.currency === cur && new Date(b.created_at).getFullYear() === year && new Date(b.created_at).getMonth() === m).reduce((s, b) => s + b.total_cents - (k ? b.cost_cents : 0), 0)));
  const max = Math.max(1, ...series[0]);
  const line = (v: number[]) => v.map((n, i) => `${70 + i * 56},${190 - Math.max(0, n) / max * 170}`).join(" ");
  const type = (t: string) => active.filter(b => b.type === t).length;
  const kpis = [
    [BarChart3, "Chiffre d’affaires", sales.map(([c, t]) => money(t.sales, c)).join(" · ") || money(0, cur)],
    [CalendarDays, "Réservations actives", active.length], [Plane, "Vols réservés", type("FLIGHT")], [BedDouble, "Hébergements", type("HOTEL")],
    [PartyPopper, "Expériences & Activités", type("EXPERIENCE")],
    [PieChart, "Taux de conversion CRM", quotes.length ? `${(quotes.filter(q => q.status === "ACCEPTED").length / quotes.length * 100).toFixed(1)} %` : "0 %"],
  ] as const;
  return <main className="page">
    <header><h1>Dashboard</h1><div className="chips"><Link href="/inbox"><Bell size={15}/>Notifications</Link><span><CalendarDays size={15}/>{new Date().toLocaleDateString("fr-FR", { dateStyle: "long" })}</span><Link href="/settings"><Building2 size={15}/>Agence workspace</Link></div></header>
    <section className="tiles">{kpis.map(([Icon, l, v]) => <div key={l}><Icon size={26}/><span>{l}</span><b>{v}</b></div>)}</section>
    <div className="grid">
      <section className="panel wide"><h2>Suivi des ventes & Performance<small>Ventes (orange) et marge (violet), {year}, en {cur}</small></h2>
        <svg viewBox="0 0 700 215" role="img" aria-label="Ventes et marge par mois">
          {[0, .25, .5, .75, 1].map(f => <g key={f}><line x1="70" x2="686" y1={190 - f * 170} y2={190 - f * 170}/><text x="62" y={194 - f * 170} textAnchor="end">{Math.round(max * f / 100).toLocaleString("fr-FR")}</text></g>)}
          {series.map((v, k) => <g key={k} className={k ? "s2" : "s1"}><polygon points={`70,190 ${line(v)} 686,190`}/><polyline points={line(v)}/></g>)}
          {["Jan", "Fév", "Mar", "Avr", "Mai", "Juin", "Juil", "Août", "Sep", "Oct", "Nov", "Déc"].map((m, i) => <text key={m} x={70 + i * 56} y="210" textAnchor="middle">{m}</text>)}
        </svg></section>
      <section className="panel"><h2>Réservations en direct<small>Dernières réservations</small></h2>
        {bookings.slice(0, 4).map(b => <Link className="row" href="/bookings" key={b.id}><span>{b.customer?.full_name ?? b.reference}<small>{b.reference}, {day(new Date(b.created_at))}</small></span><mark data-s={b.status}>{labels[b.status]}</mark></Link>)}
        {!bookings.length && <p className="empty">Aucune réservation.</p>}</section>
      <section className="panel"><h2>CRM Leads & Pipeline<small>Devis par étape</small></h2>
        <div className="pipe">{["DRAFT", "SENT", "ACCEPTED", "LOST"].map(s => <Link href="/quotes" key={s}><b>{quotes.filter(q => q.status === s).length}</b>{labels[s]}</Link>)}</div></section>
      <section className="panel"><h2>Inbox / Derniers messages<small><Link href="/inbox">Tout voir</Link></small></h2><p className="empty">Aucune messagerie connectée.</p></section>
      <section className="panel"><h2>Destinations tendance<small>D’après les réservations</small></h2><p className="empty">Les destinations ne sont pas encore enregistrées dans les réservations.</p></section>
    </div>
  </main>;
}
