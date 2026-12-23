import Link from "next/link";
import { addCustomer } from "@/lib/actions";
import { selectRows } from "@/lib/supabase";
export const dynamic = "force-dynamic";
type Customer = { id: string; full_name: string; phone: string | null; email: string | null; notes: string | null; updated_at: string };
export default async function Page({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  const { q = "" } = await searchParams;
  const safeQ = q.replace(/[(),.*]/g, " ").replace(/\s+/g, " ").trim();
  const query: Record<string, string> = { order: "updated_at.desc", limit: "100" };
  if (safeQ) query.or = "(full_name.ilike.*" + safeQ + "*,phone.ilike.*" + safeQ + "*,email.ilike.*" + safeQ + "*)";
  const rows = await selectRows<Customer>("luviaos_customers", query);
  return <main className="page">
    <header><h1>Clients</h1><form><input name="q" defaultValue={q} placeholder="Nom, téléphone, e-mail" aria-label="Rechercher"/></form></header>
    <form action={addCustomer} className="add">
      <input name="fullName" placeholder="Nom complet" required minLength={2}/><input name="phone" placeholder="Téléphone"/>
      <input name="email" type="email" placeholder="E-mail"/><input name="notes" placeholder="Note"/><button className="btn">Ajouter le client</button>
    </form>
    <ul className="list">{rows.map(c => <li key={c.id}><div><b>{c.full_name}</b><span>{c.phone}</span><span>{c.email}</span><span>{c.notes}</span>{c.email && <Link className="int-module-action" href={"/inbox?to="+encodeURIComponent(c.email)}>Envoyer un e-mail</Link>}</div></li>)}
      {!rows.length && <li className="empty">{q ? "Aucun client trouvé." : "Ajoutez votre premier client ci-dessus."}</li>}</ul>
  </main>;
}
