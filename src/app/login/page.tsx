import { signIn, signUp } from "@/lib/auth-actions";
import { getCurrentUser } from "@/lib/supabase";
import { redirect } from "next/navigation";

export const dynamic = "force-dynamic";
type Q = { mode?: string; error?: string; registered?: string; next?: string };
export default async function LoginPage({ searchParams }: { searchParams: Promise<Q> }) {
  if (await getCurrentUser()) redirect("/");
  const q = await searchParams;
  const signup = q.mode === "signup";
  return <main className="page" style={{ maxWidth: 440, margin: "8vh auto" }}>
    <section className="panel">
      <h1>{signup ? "Créer votre compte LuviaOS" : "Connexion à LuviaOS"}</h1>
      <p className="muted">Espace de travail sécurisé pour votre agence.</p>
      {q.registered && <p className="notice">Compte créé. Vérifiez votre e-mail pour confirmer l’adresse, puis connectez-vous.</p>}
      {q.error && <p className="notice" role="alert">{q.error === "session" ? "Session expirée. Reconnectez-vous." : "Impossible de valider ces informations. Vérifiez votre e-mail et votre mot de passe."}</p>}
      <form action={signup ? signUp : signIn} className="add" style={{ display: "grid" }}>
        <input type="hidden" name="next" value={q.next ?? "/"} />
        <label>E-mail<input name="email" type="email" autoComplete="email" required /></label>
        <label>Mot de passe<input name="password" type="password" minLength={signup ? 10 : 8} autoComplete={signup ? "new-password" : "current-password"} required /></label>
        <button className="btn">{signup ? "Créer le compte" : "Se connecter"}</button>
      </form>
      <p>{signup ? "Vous avez déjà un compte ?" : "Première utilisation ?"} <a href={signup ? "/login" : "/login?mode=signup"}>{signup ? "Se connecter" : "Créer un compte"}</a></p>
    </section>
  </main>;
}
