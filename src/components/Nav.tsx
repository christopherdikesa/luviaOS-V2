"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { signOut } from "@/lib/auth-actions";
import { Home, Plane, BedDouble, Star, Bus, Users, UserPlus, Contact, Mail, History, BarChart3, Settings, Search, Plus, Bell, CircleHelp, LogOut } from "lucide-react";
const groups = [
  ["", [["/", "Dashboard", Home]]],
  ["Bookings", [["/flights", "Vol", Plane], ["/hotels", "Hébergement", BedDouble], ["/experiences", "Expériences", Star], ["/transports", "Transports", Bus]]],
  ["CRM", [["/customers", "Clients", Users], ["/leads", "Leads", UserPlus], ["/contacts", "Contacts", Contact], ["/inbox", "Inbox / Messages", Mail], ["/history", "History / Historique", History], ["/finance", "Finance & Analytics", BarChart3], ["/settings", "Settings / Workspace", Settings]]],
] as const;
const agency = process.env.NEXT_PUBLIC_AGENCY_NAME || "Votre agence";
export function Shell({ children }: { children: React.ReactNode }) {
  const path = usePathname();
  if (path === "/login") return <>{children}</>;
  const who = <Link href="/settings" className="who"><i>{agency[0]}</i><span>{agency}<small>luviaOS Partner</small></span></Link>;
  return <div className="shell">
    <nav className="side" aria-label="Principal">
      <strong><img src="/logo.png" alt="" width={32} height={32}/><span>luviaOS</span></strong>
      {groups.map(([title, items]) => <div key={title}>{title && <p>{title}</p>}{items.map(([href, label, Icon]) =>
        <Link key={href} href={href} aria-current={(href === "/" ? path === "/" : path.startsWith(href)) ? "page" : undefined}><Icon size={18} strokeWidth={1.75}/><span>{label}</span></Link>)}</div>)}
      <footer>{who}<form action={signOut}><button type="submit" className="nav-signout"><LogOut size={16}/>Déconnexion</button></form></footer>
    </nav>
    <div className="content">
      <div className="top">
        <form action="/search"><Search size={16}/><input name="q" placeholder="Rechercher un client, devis, dossier…" aria-label="Rechercher"/></form>
        <Link className="btn" href="/quotes"><Plus size={16}/>Nouveau Voyage / Booking</Link>
        <Link href="/inbox" aria-label="Notifications"><Bell size={18}/></Link><Link href="/settings" aria-label="Aide et réglages"><CircleHelp size={18}/></Link>{who}
      </div>
      {children}
    </div>
  </div>;
}
