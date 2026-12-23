"use client";

import { FormEvent, useEffect, useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import {
  Activity, AlertCircle, CalendarDays, CheckCircle2, Cloud, Contact, Inbox,
  LoaderCircle, LockKeyhole, Mail, Plus, RefreshCw, Send, ShieldCheck, Unplug, X
} from "lucide-react";

type Account = { id: string; alias: string; status: string; createdAt?: string };
type Integration = {
  id: string; name: string; toolkit: string; icon: string; logo: string;
  categories: string[]; description: string; available: boolean; connected: boolean;
  accounts: Account[]; lastSyncedAt?: string | null; syncError?: string | null;
};
type Snapshot = { configured: boolean; integrations: Integration[]; error?: string };
type RecordType = "email" | "contact" | "event";
type SyncedRecord = {
  id: number; connected_account_id: string; toolkit: string; record_type: RecordType;
  remote_id: string; title: string | null; summary: string | null; occurred_at: string | null;
  payload: Record<string, unknown>;
};
type Tab = "connectors" | RecordType;

const tabs: Array<{ id: Tab; label: string; icon: typeof Cloud }> = [
  { id: "connectors", label: "Connecteurs", icon: Cloud },
  { id: "email", label: "Inbox", icon: Inbox },
  { id: "contact", label: "Contacts", icon: Contact },
  { id: "event", label: "Agenda", icon: CalendarDays },
];
const categoryLabels: Record<string,string> = {
  inbox: "Inbox", contacts: "Contacts", finance: "Finance", calendar: "Calendar",
  management: "Gestion", communication: "Communication", crm: "CRM",
};
const dateLabel = (value?: string | null) => value ? new Date(value).toLocaleString("fr-FR", { dateStyle: "medium", timeStyle: "short" }) : "Date indisponible";

export function IntegrationsWorkspace() {
  const searchParams = useSearchParams();
  const [authorized,setAuthorized] = useState(false);
  const [checkingSession,setCheckingSession] = useState(true);
  const [accessCode,setAccessCode] = useState("");
  const [unlocking,setUnlocking] = useState(false);
  const [snapshot,setSnapshot] = useState<Snapshot | null>(null);
  const [tab,setTab] = useState<Tab>("connectors");
  const [category,setCategory] = useState("all");
  const [query,setQuery] = useState("");
  const [loading,setLoading] = useState(true);
  const [syncing,setSyncing] = useState(false);
  const [working,setWorking] = useState("");
  const [notice,setNotice] = useState<{kind:"success"|"error"|"info";text:string}|null>(null);
  const [records,setRecords] = useState<SyncedRecord[]>([]);
  const [syncStates,setSyncStates] = useState<Array<Record<string,unknown>>>([]);
  const [recipient,setRecipient] = useState("");
  const [subject,setSubject] = useState("");
  const [message,setMessage] = useState("");
  const [sending,setSending] = useState(false);

  async function loadSnapshot(showLoader = true) {
    if (showLoader) setLoading(true);
    try {
      const response = await fetch("/api/integrations",{cache:"no-store"});
      const data = await response.json();
      if (response.status === 401) { setAuthorized(false); return; }
      if (!response.ok) throw new Error(data.error ?? "Impossible de charger les intégrations.");
      setSnapshot(data as Snapshot);
      setSyncStates((data.syncStates ?? []) as Array<Record<string,unknown>>);
    } catch (error) {
      setNotice({kind:"error",text:error instanceof Error ? error.message : "Erreur de chargement."});
    } finally {
      setLoading(false);
    }
  }

  async function loadRecords(type: RecordType) {
    try {
      const response = await fetch("/api/integrations/records?type="+type,{cache:"no-store"});
      const data = await response.json();
      if (!response.ok) throw new Error(data.error ?? "Impossible de charger les données.");
      setRecords((data.records ?? []) as SyncedRecord[]);
      setSyncStates((data.states ?? []) as Array<Record<string,unknown>>);
    } catch (error) {
      setNotice({kind:"error",text:error instanceof Error ? error.message : "Lecture des données impossible."});
    }
  }

  async function bootstrap() {
    try {
      const response = await fetch("/api/integrations/session",{cache:"no-store"});
      const session = await response.json();
      if (!session.authorized) { setAuthorized(false); setLoading(false); return; }
      setAuthorized(true);
      await loadSnapshot();
      if (searchParams.get("connected") === "1") {
        const toolkit = searchParams.get("toolkit") ?? "";
        setNotice({kind:"info",text:"Autorisation reçue. Vérification du compte et première synchronisation…"});
        let active = false;
        for (let attempt=0; attempt<6; attempt++) {
          await new Promise(resolve => setTimeout(resolve,1200));
          const check = await fetch("/api/integrations",{cache:"no-store"});
          const data = await check.json();
          if (check.ok) {
            setSnapshot(data as Snapshot);
            const found = (data.integrations ?? []).find((item:Integration)=>item.toolkit===toolkit);
            if (found?.connected) { active=true; break; }
          }
        }
        if (active) {
          const syncResponse = await fetch("/api/integrations/sync",{method:"POST"});
          const syncData = await syncResponse.json();
          await loadSnapshot(false);
          if (syncResponse.ok) {
            const total = (syncData.results ?? []).filter((row:{status:string})=>row.status==="ok").reduce((sum:number,row:{records?:number})=>sum+Number(row.records??0),0);
            setNotice({kind:"success",text:"Connexion confirmée. Première synchronisation lancée : "+total+" élément(s) importé(s)."});
          } else {
            setNotice({kind:"success",text:"Compte connecté. La première synchronisation pourra être relancée depuis le bouton Synchroniser."});
          }
        } else {
          setNotice({kind:"info",text:"Le fournisseur a terminé l’autorisation. Le compte est encore en cours d’activation : actualise la page dans quelques instants."});
        }
        window.history.replaceState({}, "", "/integrations");
      }
    } catch {
      setNotice({kind:"error",text:"Impossible de vérifier la session Intégrations."});
    } finally {
      setCheckingSession(false);
    }
  }

  useEffect(()=>{ void bootstrap(); },[]);

  useEffect(()=>{
    if (authorized && (tab==="email" || tab==="contact" || tab==="event")) void loadRecords(tab);
  },[authorized,tab]);

  const filtered = useMemo(()=> (snapshot?.integrations ?? []).filter(item=>{
    const matchesCategory = category==="all" || item.categories.includes(category);
    const term = query.trim().toLowerCase();
    const matchesQuery = !term || [item.name,item.description,item.toolkit].join(" ").toLowerCase().includes(term);
    return matchesCategory && matchesQuery;
  }),[snapshot,category,query]);

  const connectedCount = (snapshot?.integrations ?? []).reduce((sum,item)=>sum+item.accounts.filter(a=>a.status==="ACTIVE").length,0);
  const activeMailAccounts = (snapshot?.integrations ?? []).flatMap(item=>item.accounts.filter(a=>a.status==="ACTIVE" && ["gmail","outlook","microsoft_365"].includes(item.toolkit)).map(account=>({ ...account, provider:item.name, toolkit:item.toolkit })));

  async function unlock(event:FormEvent) {
    event.preventDefault(); setUnlocking(true); setNotice(null);
    try {
      const response = await fetch("/api/integrations/session",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({accessToken:accessCode})});
      const data = await response.json();
      if (!response.ok) throw new Error(data.error ?? "Code d’accès refusé.");
      setAccessCode(""); setAuthorized(true); await loadSnapshot();
    } catch(error) {
      setNotice({kind:"error",text:error instanceof Error ? error.message : "Déverrouillage impossible."});
    } finally { setUnlocking(false); setCheckingSession(false); }
  }

  async function connect(item:Integration) {
    setWorking(item.toolkit); setNotice(null);
    try {
      const response=await fetch("/api/integrations",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({toolkit:item.toolkit})});
      const data=await response.json();
      if (!response.ok) throw new Error(data.error ?? "La connexion n’a pas pu démarrer.");
      window.location.assign(data.redirectUrl);
    } catch(error) {
      setNotice({kind:"error",text:error instanceof Error ? error.message : "Erreur de connexion."});
      setWorking("");
    }
  }

  async function disconnect(account:Account,item:Integration) {
    if (!window.confirm("Déconnecter "+account.alias+" ? Les données synchronisées de ce compte seront aussi supprimées du workspace.")) return;
    setWorking(account.id); setNotice(null);
    try {
      const response=await fetch("/api/integrations",{method:"DELETE",headers:{"Content-Type":"application/json"},body:JSON.stringify({connectedAccountId:account.id})});
      const data=await response.json();
      if (!response.ok) throw new Error(data.error ?? "La déconnexion a échoué.");
      setNotice({kind:"success",text:item.name+" a été déconnecté et ses données locales supprimées."});
      await loadSnapshot(false);
    } catch(error) {
      setNotice({kind:"error",text:error instanceof Error ? error.message : "Déconnexion impossible."});
    } finally { setWorking(""); }
  }

  async function runSync() {
    setSyncing(true); setNotice({kind:"info",text:"Synchronisation en cours…"});
    try {
      const response=await fetch("/api/integrations/sync",{method:"POST"});
      const data=await response.json();
      if (!response.ok) throw new Error(data.error ?? "La synchronisation a échoué.");
      const ok=(data.results ?? []).filter((r:{status:string})=>r.status==="ok");
      const errors=(data.results ?? []).filter((r:{status:string})=>r.status==="error");
      const total=ok.reduce((sum:number,r:{records?:number})=>sum+Number(r.records??0),0);
      setNotice({kind:errors.length?"info":"success",text:"Synchronisation terminée : "+total+" élément(s) enregistrés"+(errors.length?" · "+errors.length+" source(s) à vérifier.":"." )});
      await loadSnapshot(false);
      if (tab!=="connectors") await loadRecords(tab);
    } catch(error) {
      setNotice({kind:"error",text:error instanceof Error ? error.message : "Synchronisation impossible."});
    } finally { setSyncing(false); }
  }

  async function sendEmail(event:FormEvent) {
    event.preventDefault();
    const account=activeMailAccounts[0];
    if (!account) { setNotice({kind:"error",text:"Connecte d’abord un compte Gmail ou Outlook."}); return; }
    setSending(true); setNotice(null);
    try {
      const response=await fetch("/api/integrations/action",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({
        action:"send_email",connectedAccountId:account.id,recipient,subject,message
      })});
      const data=await response.json();
      if (!response.ok) throw new Error(data.error ?? "L’e-mail n’a pas été envoyé.");
      setNotice({kind:"success",text:"E-mail envoyé via "+account.provider+"."});
      setRecipient(""); setSubject(""); setMessage("");
    } catch(error) {
      setNotice({kind:"error",text:error instanceof Error ? error.message : "Envoi impossible."});
    } finally { setSending(false); }
  }

  async function logout() {
    await fetch("/api/integrations/session",{method:"DELETE"});
    setAuthorized(false); setSnapshot(null); setRecords([]);
  }

  if (checkingSession) return <div className="int-loading"><LoaderCircle size={20}/> Vérification de l’accès…</div>;
  if (!authorized) return (
    <section className="int-gate">
      <div className="int-gate-icon"><LockKeyhole size={24}/></div>
      <h2>Workspace protégé</h2>
      <p>Les connexions exposent les e-mails, contacts et calendriers de l’agence. Saisis le code d’accès du workspace pour gérer ces données.</p>
      <form onSubmit={unlock}>
        <label htmlFor="int-access-code">Code d’accès</label>
        <input id="int-access-code" type="password" autoComplete="current-password" value={accessCode} onChange={e=>setAccessCode(e.target.value)} required/>
        <button className="btn" disabled={unlocking}>{unlocking?<LoaderCircle size={16} className="int-spin"/>:"Déverrouiller"}</button>
      </form>
      {notice && <div className="int-error"><AlertCircle size={16}/>{notice.text}</div>}
      <small><ShieldCheck size={13}/> Session privée, cookie HttpOnly, aucune donnée OAuth stockée dans le navigateur.</small>
    </section>
  );

  return (
    <div className="int-workspace">
      <section className="int-overview">
        <div className="int-overview-icon"><Cloud size={21}/></div>
        <div className="int-overview-copy">
          <strong>{connectedCount} compte(s) actif(s)</strong>
          <span>Composio gère l’autorisation. Les données synchronisées sont conservées dans un schéma Supabase privé.</span>
        </div>
        <button type="button" className="int-refresh" onClick={()=>void runSync()} disabled={syncing || loading}>
          {syncing?<LoaderCircle size={15} className="int-spin"/>:<RefreshCw size={15}/>} Synchroniser
        </button>
        <button type="button" className="int-lock" onClick={logout} title="Verrouiller le workspace"><LockKeyhole size={15}/></button>
      </section>

      {notice && <div className={"int-notice "+notice.kind}>
        {notice.kind==="success"?<CheckCircle2 size={16}/>:notice.kind==="error"?<AlertCircle size={16}/>:<Activity size={16}/>}
        <span>{notice.text}</span><button type="button" onClick={()=>setNotice(null)} aria-label="Fermer"><X size={14}/></button>
      </div>}
      {snapshot?.error && <div className="int-error"><AlertCircle size={16}/>{snapshot.error}</div>}
      {snapshot && !snapshot.configured && <div className="int-error"><AlertCircle size={16}/>COMPOSIO_API_KEY n’est pas disponible sur cet environnement.</div>}

      <nav className="int-tabs" aria-label="Espaces intégrations">
        {tabs.map(item=>{const Icon=item.icon;return <button type="button" key={item.id} className={tab===item.id?"active":""} onClick={()=>setTab(item.id)}><Icon size={15}/>{item.label}</button>;})}
      </nav>

      {tab==="connectors" ? <>
        <div className="int-toolbar">
          <div className="int-search"><span>⌕</span><input value={query} onChange={e=>setQuery(e.target.value)} placeholder="Rechercher une intégration…"/></div>
          <span className="int-provider-count">{filtered.length} connecteurs</span>
        </div>
        <nav className="int-categories" aria-label="Catégories">
          {[{id:"all",label:"Toutes"},...Object.entries(categoryLabels).map(([id,label])=>({id,label}))].map(item=>
            <button type="button" key={item.id} className={category===item.id?"active":""} onClick={()=>setCategory(item.id)}>{item.label}</button>
          )}
        </nav>
        {loading ? <div className="int-loading"><LoaderCircle size={20}/> Chargement…</div> : (
          <div className="int-grid">
            {filtered.map(item=><article className="int-card" key={item.id}>
              <div className="int-card-top">
                <div className="int-brand-mark"><img src={item.logo} alt={item.name} loading="lazy" onError={event=>{event.currentTarget.style.visibility="hidden";}}/></div>
                <div className={"int-status "+(item.connected?"connected":"")}><i/>{item.connected?"Connecté":item.available?"Disponible":"Configuration requise"}</div>
              </div>
              <h3>{item.name}</h3><p>{item.description}</p>
              <div className="int-account-list">
                {item.accounts.map(account=><div className="int-account" key={account.id}>
                  <span className={account.status==="ACTIVE"?"active":account.status==="INITIALIZING"?"pending":"inactive"}><i/>{account.alias} · {account.status}</span>
                  {account.status==="ACTIVE"?<button type="button" onClick={()=>void disconnect(account,item)} disabled={working===account.id} aria-label={"Déconnecter "+account.alias}><Unplug size={13}/></button>:<button type="button" onClick={()=>void connect(item)} disabled={working!==""}>Réautoriser</button>}
                </div>)}
              </div>
              <div className="int-card-footer">
                <span>{item.categories.slice(0,2).map(c=>categoryLabels[c]??c).join(" · ")}</span>
                <button type="button" className="int-connect" disabled={!snapshot?.configured || !item.available || working!==""} onClick={()=>void connect(item)}>
                  {working===item.toolkit?<LoaderCircle size={14} className="int-spin"/>:<Plus size={14}/>}
                  {item.accounts.length?"Ajouter un compte":"Connecter"}
                </button>
              </div>
              {item.lastSyncedAt&&<small className="int-sync-meta">Dernière sync : {dateLabel(item.lastSyncedAt)}</small>}
              {item.syncError&&<small className="int-sync-warning">{String(item.syncError)}</small>}
            </article>)}
          </div>
        )}
      </> : <>
        <section className="int-records-head">
          <div><h2>{tab==="email"?"Inbox":tab==="contact"?"Contacts synchronisés":"Agenda synchronisé"}</h2><p>{records.length} élément(s) enregistrés dans le workspace.</p></div>
          <button type="button" className="int-refresh" onClick={()=>void loadRecords(tab)}><RefreshCw size={14}/> Actualiser</button>
        </section>
        {tab==="email" && <form className="int-composer" onSubmit={sendEmail}>
          <div className="int-composer-heading"><Mail size={17}/><strong>Nouvel e-mail</strong><span>{activeMailAccounts[0]?.provider??"Aucun compte e-mail actif"}</span></div>
          <input type="email" placeholder="Destinataire" value={recipient} onChange={e=>setRecipient(e.target.value)} required/>
          <input placeholder="Objet" value={subject} onChange={e=>setSubject(e.target.value)} required/>
          <textarea placeholder="Votre message…" rows={4} value={message} onChange={e=>setMessage(e.target.value)} required/>
          <button className="btn" disabled={sending||!activeMailAccounts.length}>{sending?<LoaderCircle size={15} className="int-spin"/>:<Send size={15}/>} Envoyer</button>
        </form>}
        {records.length===0?<div className="int-empty">Aucune donnée synchronisée pour le moment. Connecte le service correspondant puis lance une synchronisation.</div>:<div className="int-record-list">
          {records.map(record=><article className="int-record" key={record.id}>
            <div className="int-record-icon">{tab==="email"?<Mail size={17}/>:tab==="contact"?<Contact size={17}/>:<CalendarDays size={17}/>}</div>
            <div className="int-record-copy">
              <strong>{record.title||"Sans titre"}</strong>
              <p>{record.summary||"Aucun aperçu disponible."}</p>
              <small>{record.toolkit} · {dateLabel(record.occurred_at)}</small>
            </div>
          </article>)}
        </div>}
      </>}
      <p className="int-footnote"><ShieldCheck size={14}/> Les données personnelles synchronisées sont stockées dans le schéma privé LuviaOS et supprimées avec le compte déconnecté.</p>
    </div>
  );
}
