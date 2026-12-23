"use client";

import { useEffect, useMemo, useState } from "react";
import { ArrowUpRight, Check, CircleAlert, Cloud, ExternalLink, Filter, Link2, LoaderCircle, Plug, RefreshCw, Search, Settings2, ShieldCheck, X } from "lucide-react";

type Account = { id: string; alias: string; status: string };
type Integration = {
  id: string;
  name: string;
  toolkit: string;
  categories: string[];
  description: string;
  available: boolean;
  connected: boolean;
  accounts: Account[];
};
type Snapshot = { configured: boolean; integrations: Integration[]; error?: string };
const categories = [
  { id: "all", label: "Toutes" },
  { id: "inbox", label: "Inbox" },
  { id: "contacts", label: "Contacts" },
  { id: "finance", label: "Finance" },
  { id: "calendar", label: "Calendar" },
  { id: "management", label: "Gestion" },
  { id: "communication", label: "Communication" },
  { id: "crm", label: "CRM" },
];
const initials = (name: string) => name.split(/\s+/).filter(Boolean).slice(0, 2).map(part => part[0]).join("").toUpperCase();

export function IntegrationsWorkspace() {
  const [snapshot, setSnapshot] = useState<Snapshot | null>(null);
  const [category, setCategory] = useState("all");
  const [query, setQuery] = useState("");
  const [loading, setLoading] = useState(true);
  const [connecting, setConnecting] = useState("");
  const [notice, setNotice] = useState("");

  async function refresh() {
    setLoading(true);
    try {
      const response = await fetch("/api/integrations", { cache: "no-store" });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error ?? "Erreur de chargement.");
      setSnapshot(data as Snapshot);
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "Impossible de charger les intégrations.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => { void refresh(); }, []);

  const filtered = useMemo(() => (snapshot?.integrations ?? []).filter(item => {
    const matchesCategory = category === "all" || item.categories.includes(category);
    const term = query.trim().toLowerCase();
    const matchesSearch = !term || [item.name, item.description, item.toolkit].join(" ").toLowerCase().includes(term);
    return matchesCategory && matchesSearch;
  }), [snapshot, category, query]);

  const connectedCount = (snapshot?.integrations ?? []).filter(item => item.connected).length;

  async function connect(item: Integration) {
    setNotice("");
    setConnecting(item.toolkit);
    try {
      const response = await fetch("/api/integrations", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ toolkit: item.toolkit }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error ?? "La connexion n’a pas pu démarrer.");
      window.location.assign(result.redirectUrl);
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "Erreur de connexion.");
      setConnecting("");
    }
  }

  return (
    <div className="int-workspace">
      <section className="int-overview">
        <div className="int-overview-icon"><Cloud size={21}/></div>
        <div className="int-overview-copy"><strong>{connectedCount} intégration(s) connectée(s)</strong><span>Les connexions sont gérées par Composio. Les identifiants OAuth ne transitent pas par LuviaOS.</span></div>
        <button type="button" className="int-refresh" onClick={refresh} disabled={loading}><RefreshCw size={15}/> Actualiser</button>
      </section>

      {snapshot && !snapshot.configured && (
        <div className="int-config-notice">
          <CircleAlert size={18}/>
          <div><strong>Composio n’est pas encore configuré.</strong><p>Ajoutez <code>COMPOSIO_API_KEY</code> dans les variables d’environnement du projet. Les connexions OAuth apparaîtront ensuite ici.</p>
          <a href="https://app.composio.dev/" target="_blank" rel="noreferrer">Ouvrir Composio <ExternalLink size={13}/></a></div>
        </div>
      )}
      {notice && <div className="int-error"><CircleAlert size={16}/>{notice}<button type="button" aria-label="Fermer" onClick={() => setNotice("")}><X size={14}/></button></div>}
      {snapshot?.configured && snapshot.error && <div className="int-error"><CircleAlert size={16}/>{snapshot.error}</div>}

      <div className="int-toolbar">
        <div className="int-search"><Search size={16}/><input value={query} onChange={event => setQuery(event.target.value)} placeholder="Rechercher une intégration…"/></div>
        <span className="int-provider-count">{filtered.length} connecteurs</span>
      </div>
      <nav className="int-categories" aria-label="Catégories d’intégrations">
        {categories.map(item => <button key={item.id} type="button" className={category === item.id ? "active" : ""} onClick={() => setCategory(item.id)}><Filter size={13}/>{item.label}</button>)}
      </nav>

      {loading ? (
        <div className="int-loading"><LoaderCircle size={20}/> Chargement des connexions…</div>
      ) : filtered.length === 0 ? (
        <div className="int-empty">Aucun connecteur ne correspond à cette recherche.</div>
      ) : (
        <div className="int-grid">
          {filtered.map(item => {
            const pending = item.accounts.some(account => account.status === "INITIALIZING" || account.status === "PENDING");
            const status = item.connected ? "Connecté" : pending ? "En attente" : item.available ? "Disponible" : "Configuration requise";
            return (
              <article className="int-card" key={item.id}>
                <div className="int-card-top">
                  <div className="int-brand-mark">{initials(item.name)}</div>
                  <div className={"int-status " + (item.connected ? "connected" : pending ? "pending" : "")}><i/>{status}</div>
                </div>
                <h3>{item.name}</h3>
                <p>{item.description}</p>
                {item.accounts.length > 0 && <div className="int-account-list">{item.accounts.map(account => <span key={account.id}><Check size={12}/>{account.alias}</span>)}</div>}
                <div className="int-card-footer">
                  <span>{item.categories.slice(0, 2).join(" · ")}</span>
                  <button type="button" className={item.connected ? "int-manage" : "int-connect"} disabled={!snapshot?.configured || !item.available || connecting !== ""} onClick={() => connect(item)}>
                    {connecting === item.toolkit ? <LoaderCircle size={14} className="int-spin"/> : item.connected ? <><Settings2 size={14}/> Connecter un compte</> : <><Link2 size={14}/> Connecter</>}
                  </button>
                </div>
                {!item.available && snapshot?.configured && <small className="int-missing-config">Configuration d’authentification absente dans Composio.</small>}
              </article>
            );
          })}
        </div>
      )}
      <p className="int-footnote"><ShieldCheck size={14}/> LuviaOS ne stocke pas les jetons OAuth. Composio héberge l’autorisation et gère le cycle de vie des connexions.</p>
    </div>
  );
}
