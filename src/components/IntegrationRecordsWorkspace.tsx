"use client";

import { FormEvent, useEffect, useState } from "react";
import Link from "next/link";
import { CalendarDays, Contact, Inbox, LoaderCircle, Mail, RefreshCw, Send, ShieldCheck } from "lucide-react";

type RecordType = "email" | "contact" | "event";
type RecordRow = { id:number; toolkit:string; title:string|null; summary:string|null; occurred_at:string|null; payload:Record<string,unknown> };

export function IntegrationRecordsWorkspace({type}:{type:RecordType}) {
  const [records,setRecords]=useState<RecordRow[]>([]);
  const [authorized,setAuthorized]=useState<boolean|null>(null);
  const [loading,setLoading]=useState(true);
  const [sending,setSending]=useState(false);
  const [message,setMessage]=useState("");
  const [recipient,setRecipient]=useState("");
  const [subject,setSubject]=useState("");
  const [notice,setNotice]=useState("");
  const icon=type==="email"?<Inbox size={18}/>:type==="contact"?<Contact size={18}/>:<CalendarDays size={18}/>;
  const title=type==="email"?"Inbox":type==="contact"?"Contacts":"Agenda";

  async function load() {
    setLoading(true);
    try {
      const session=await fetch("/api/integrations/session",{cache:"no-store"}).then(r=>r.json());
      setAuthorized(Boolean(session.authorized));
      if (!session.authorized) return;
      const response=await fetch("/api/integrations/records?type="+type,{cache:"no-store"});
      const data=await response.json();
      if (!response.ok) throw new Error(data.error??"Lecture impossible.");
      setRecords(data.records??[]);
    } catch(error) {
      setNotice(error instanceof Error?error.message:"Lecture impossible.");
    } finally { setLoading(false); }
  }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(()=>{void load();},[type]);
  useEffect(()=>{
    if (type !== "email") return;
    const params = new URLSearchParams(window.location.search);
    const to = params.get("to");
    const draftSubject = params.get("subject");
    if (to) setRecipient(to);
    if (draftSubject) setSubject(draftSubject);
  },[type]);

  async function send(event:FormEvent) {
    event.preventDefault();
    setSending(true);setNotice("");
    try {
      const session=await fetch("/api/integrations",{cache:"no-store"});
      const data=await session.json();
      if (!session.ok) throw new Error(data.error??"Session expirée.");
      const account=(data.integrations??[]).flatMap((i:{toolkit:string;accounts:Array<{id:string;status:string}>})=>
        ["gmail","outlook","microsoft_365"].includes(i.toolkit)?i.accounts.filter(a=>a.status==="ACTIVE"):[])[0];
      if(!account) throw new Error("Aucun compte Gmail ou Outlook actif.");
      const response=await fetch("/api/integrations/action",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({action:"send_email",connectedAccountId:account.id,recipient,subject,message})});
      const result=await response.json();
      if(!response.ok) throw new Error(result.error??"Envoi impossible.");
      setNotice("E-mail envoyé.");setRecipient("");setSubject("");setMessage("");
    }catch(error){setNotice(error instanceof Error?error.message:"Envoi impossible.");}
    finally{setSending(false);}
  }

  if(loading) return <div className="int-loading"><LoaderCircle size={18}/> Chargement de {title.toLowerCase()}…</div>;
  if(!authorized) return <section className="int-gate int-module-gate"><div className="int-gate-icon"><ShieldCheck size={22}/></div><h2>Accès protégé</h2><p>Déverrouille le workspace sur la page Intégrations pour consulter les données synchronisées.</p><Link href="/integrations" className="btn">Ouvrir les intégrations</Link></section>;

  return <section className="int-module-workspace">
    <header className="int-records-head"><div><h2>{icon}{title}</h2><p>{records.length} élément(s) synchronisé(s)</p></div><button type="button" className="int-refresh" onClick={()=>void load()}><RefreshCw size={14}/> Actualiser</button></header>
    {notice&&<div className="int-notice info">{notice}</div>}
    {type==="email"&&<form className="int-composer" onSubmit={send}>
      <div className="int-composer-heading"><Mail size={16}/><strong>Envoyer un e-mail</strong></div>
      <input type="email" placeholder="Destinataire" value={recipient} onChange={e=>setRecipient(e.target.value)} required/>
      <input placeholder="Objet" value={subject} onChange={e=>setSubject(e.target.value)} required/>
      <textarea rows={4} placeholder="Message" value={message} onChange={e=>setMessage(e.target.value)} required/>
      <button className="btn" disabled={sending}>{sending?<LoaderCircle size={15} className="int-spin"/>:<Send size={15}/>} Envoyer</button>
    </form>}
    {records.length===0?<div className="int-empty">Pas encore de données. Ouvre Intégrations, connecte le service souhaité et lance la synchronisation.</div>:<div className="int-record-list">
      {records.map(row=><article className="int-record" key={row.id}>
        <div className="int-record-icon">{icon}</div><div className="int-record-copy"><strong>{row.title||"Sans titre"}</strong><p>{row.summary||"Aucun aperçu."}</p><small>{row.toolkit} · {row.occurred_at?new Date(row.occurred_at).toLocaleString("fr-FR"):"Date indisponible"}</small></div>
      </article>)}
    </div>}
  </section>;
}
