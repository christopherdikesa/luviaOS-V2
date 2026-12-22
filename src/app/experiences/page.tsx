import { requireUser } from "@/lib/supabase";
import { Results, type Result } from "@/components/Results";
import { nuiteeRequest } from "@/lib/nuitee";
export const dynamic = "force-dynamic";
type Q = Record<string, string | undefined>;
type Tours = { data?: { tours?: { id: string | number; title: string; overallRating?: number; price?: { amount: number; currency: string } }[] } };
async function search(q: Q): Promise<Result[]> {
  const params = new URLSearchParams({ language: "fr", currency: q.currency ?? "USD", textSearch: q.text ?? "", "pagination[limit]": "30" });
  const json = await nuiteeRequest<Tours>(`/experiences/tours?${params}`);
  return (json.data?.tours ?? []).flatMap(t => t.price ? [{
    id: String(t.id), title: t.title, detail: t.overallRating ? `Note ${t.overallRating.toFixed(1)}` : "Activité",
    price: t.price.amount, currency: t.price.currency,
  }] : []);
}
export default async function Page({ searchParams }: { searchParams: Promise<Q> }) {
  await requireUser();
  const q = await searchParams;
  return <main className="page"><header><h1>Expériences</h1></header>
    <form className="add">
      <label>Ville ou activité<input name="text" required defaultValue={q.text} placeholder="Dubaï"/></label>
      <label>Devise<select name="currency" defaultValue={q.currency ?? "USD"}><option>USD</option><option>EUR</option></select></label>
      <button className="btn">Chercher</button>
    </form>
    {q.text && <Results load={() => search(q)}/>}
  </main>;
}
