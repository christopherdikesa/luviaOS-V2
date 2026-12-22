import { prisma } from "@/lib/prisma";
import { addCustomer } from "@/lib/actions";
export const dynamic = "force-dynamic";
export default async function Page({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  const { q = "" } = await searchParams;
  const rows = await prisma.customer.findMany({
    where: q ? { OR: [{ fullName: { contains: q } }, { phone: { contains: q } }, { email: { contains: q } }] } : {},
    orderBy: { updatedAt: "desc" }, take: 100,
  });
  return <main className="page">
    <header><h1>Clients</h1><form><input name="q" defaultValue={q} placeholder="Nom, téléphone, e-mail" aria-label="Rechercher"/></form></header>
    <form action={addCustomer} className="add">
      <input name="fullName" placeholder="Nom complet" required minLength={2}/><input name="phone" placeholder="Téléphone"/>
      <input name="email" type="email" placeholder="E-mail"/><input name="notes" placeholder="Note"/><button className="btn">Ajouter le client</button>
    </form>
    <ul className="list">{rows.map(c => <li key={c.id}><div><b>{c.fullName}</b><span>{c.phone}</span><span>{c.email}</span><span>{c.notes}</span></div></li>)}
      {!rows.length && <li className="empty">{q ? "Aucun client trouvé." : "Ajoutez votre premier client ci-dessus."}</li>}</ul>
  </main>;
}
