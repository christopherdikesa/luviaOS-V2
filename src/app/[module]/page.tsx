import { notFound } from "next/navigation";
const modules: Record<string, [string, string]> = {
  transports: ["Transports & Transferts", "Aucun fournisseur de transport n’est encore connecté."],
  leads: ["Leads & Pipeline CRM", "La gestion des leads n’est pas encore disponible. Suivez vos opportunités dans Devis."],
  contacts: ["Contacts", "Le carnet de contacts n’est pas encore disponible. Utilisez Clients."],
  inbox: ["Inbox & Messages", "Aucune messagerie (e-mail, WhatsApp) n’est encore connectée."],
  history: ["History / Historique", "Le journal d’activité n’est pas encore enregistré."],
};
export default async function Page({ params }: { params: Promise<{ module: string }> }) {
  const m = modules[(await params).module];
  if (!m) notFound();
  return <main className="page"><header><h1>{m[0]}</h1></header><section className="panel"><p className="empty">{m[1]}</p></section></main>;
}
