"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import { Home, Plane, BedDouble, Star, Bus, Users, UserPlus, Contact, Mail, History, BarChart3, Settings, Search, Plus, Bell, CircleHelp, CalendarRange, Plug, Menu, X, PanelLeft, ChevronDown, SlidersHorizontal, Briefcase, Wrench } from "lucide-react";
const groups = [
  ["", Home, [["/", "Tableau de bord", Home]]],
  ["Réservations", Briefcase, [["/pos", "Point de vente", Briefcase], ["/flights", "Vols", Plane], ["/hotels", "Hébergement", BedDouble], ["/experiences", "Expériences", Star], ["/transports", "Transports", Bus]]],
  ["Outils", Wrench, [["/price-calendar", "Calendrier des prix", CalendarRange], ["/integrations", "Intégrations", Plug]]],
  ["Clients et agence", Users, [["/customers", "Clients", Users], ["/leads", "Prospects", UserPlus], ["/contacts", "Contacts", Contact], ["/inbox", "Messages", Mail], ["/calendar", "Agenda", CalendarRange], ["/history", "Historique", History], ["/finance", "Finances", BarChart3], ["/settings", "Réglages", Settings]]],
] as const;
const agency = process.env.NEXT_PUBLIC_AGENCY_NAME || "Votre agence";
const modes = [["expand", "Menu ouvert"], ["collapse", "Menu réduit"], ["hover", "Ouvrir au survol"]] as const;
export function Shell({ children }: { children: React.ReactNode }) {
  const path = usePathname();
  const active = (href: string) => href === "/" ? path === "/" : path.startsWith(href);
  const [mode, setMode] = useState("expand");
  const [drawer, setDrawer] = useState(false);
  const [filters, setFilters] = useState(false);
  const [open, setOpen] = useState<string>(() => groups.find(g => g[0] && g[2].some(i => path.startsWith(i[0])))?.[0] ?? "Réservations");
  useEffect(() => { try { setMode(localStorage.getItem("nav-mode") ?? (innerWidth < 1100 ? "collapse" : "expand")); } catch {} }, []);
  useEffect(() => { setDrawer(false); setFilters(false); }, [path]);
  useEffect(() => {
    const esc = (e: KeyboardEvent) => { if (e.key === "Escape") { setDrawer(false); setFilters(false); } };
    addEventListener("keydown", esc); return () => removeEventListener("keydown", esc);
  }, []);
  const choose = (m: string) => { setMode(m); try { localStorage.setItem("nav-mode", m); } catch {} };
  return <div className="shell" data-nav={mode} data-drawer={drawer || undefined}>
    <nav className="lv-nav" aria-label="Principal"><div className="lv-panel">
      <div className="lv-head"><Link href="/" className="lv-brand"><img src="/logo.png" alt="" width={30} height={30}/><span>luviaOS</span></Link>
        <button type="button" className="lv-icon lv-mobile" onClick={() => setDrawer(false)} aria-label="Fermer le menu"><X size={20}/></button></div>
      <div className="lv-scroll">{groups.map(([title, GroupIcon, items]) => {
        const links = items.map(([href, label, Icon]) => <Link key={href} href={href} className="lv-link" title={label} aria-current={active(href) ? "page" : undefined}><Icon size={18} strokeWidth={1.75}/><span>{label}</span></Link>);
        if (!title) return <div key="home">{links}</div>;
        const isOpen = open === title;
        return <div key={title} className="lv-group" data-open={isOpen || undefined}>
          <button type="button" className="lv-link" title={title} aria-expanded={isOpen} onClick={() => setOpen(isOpen ? "" : title)}><GroupIcon size={18} strokeWidth={1.75}/><span>{title}</span><ChevronDown size={15} className="lv-chevron"/></button>
          <div className="lv-sub"><div>{links}</div></div>
        </div>;
      })}</div>
      <label className="lv-mode" title="Affichage du menu"><PanelLeft size={18}/>
        <select value={mode} onChange={e => choose(e.target.value)} aria-label="Affichage du menu">{modes.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></label>
    </div></nav>
    <button type="button" className="lv-scrim" hidden={!drawer && !filters} onClick={() => { setDrawer(false); setFilters(false); }} aria-label="Fermer"/>
    <div className="content">
      <div className="top lv-top">
        <button type="button" className="lv-icon lv-mobile" onClick={() => setDrawer(true)} aria-label="Ouvrir le menu"><Menu size={20}/></button>
        <form action="/search"><Search size={16}/><input name="q" placeholder="Rechercher un client, un devis…" aria-label="Rechercher"/></form>
        <button type="button" className="lv-adv" onClick={() => setFilters(true)} aria-label="Recherche avancée"><SlidersHorizontal size={17}/><span>Recherche avancée</span></button>
        <Link className="btn lv-new" href="/quotes" aria-label="Nouveau voyage"><Plus size={16}/><span>Nouveau voyage</span></Link>
      </div>
      {children}
    </div>
    <aside className="lv-filters" data-open={filters || undefined} inert={!filters} aria-label="Filtres de recherche">
      <div className="lv-head"><b>Recherche avancée</b><button type="button" className="lv-icon" onClick={() => setFilters(false)} aria-label="Fermer les filtres"><X size={20}/></button></div>
      <form action="/search" onSubmit={() => setFilters(false)}>
        <label>Nom ou référence<input name="q" required/></label>
        <label>Chercher dans<select name="type" defaultValue=""><option value="">Tout</option><option value="customers">Clients</option><option value="quotes">Devis</option><option value="bookings">Réservations</option></select></label>
        <label>Ordre<select name="sort" defaultValue="asc"><option value="asc">A → Z</option><option value="desc">Z → A</option></select></label>
        <button className="btn">Rechercher</button>
      </form>
    </aside>
  </div>;
}
