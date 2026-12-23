"use client";
import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { CreditCard, FileDown, Mail, MessageCircle, ShieldCheck } from "lucide-react";
import { PassportPhotoOCR } from "@/components/PassportPhotoOCR";
declare global { interface Window { Stripe?: (key:string)=>StripeInstance } }
type StripeInstance={elements:()=>{create:(type:"card")=>StripeCard};confirmCardPayment:(secret:string,data:{payment_method:{card:StripeCard}})=>Promise<{paymentIntent?:{status:string};error?:{message?:string}}>};
type StripeCard={mount:(selector:string)=>void;destroy:()=>void};
type Product="FLIGHT"|"HOTEL";
type Props={product:Product;offerId:string;title:string;detail:string;price:string;currency:string};
const clean=(s:string)=>s.normalize("NFD").replace(/[\u0300-\u036f]/g,"").replace(/[^a-zA-Z '-]/g,"").toUpperCase();
function parseMrz(text:string){
 const lines=text.toUpperCase().split(/\r?\n/).map(s=>s.replace(/\s/g,"")).filter(s=>s.length>=30);
 const first=lines.find(s=>s.startsWith("P<")),second=lines.find(s=>/^[A-Z0-9<]{28,}$/.test(s)&&s!==first);
 if(!first||!second||second.length<27)return null;
 const names=first.slice(5).split("<<");
 const date=(raw:string,pivot:number)=>{if(!/^\d{6}$/.test(raw))return "";const yy=Number(raw.slice(0,2));return (yy>pivot?1900+yy:2000+yy)+"-"+raw.slice(2,4)+"-"+raw.slice(4,6);};
 return {lastName:clean((names[0]??"").replace(/</g," ")),firstName:clean((names[1]??"").replace(/</g," ")),passportNumber:second.slice(0,9).replace(/</g,""),dateOfBirth:date(second.slice(13,19),30),passportExpiry:date(second.slice(21,27),50)};
}
export function BookingCheckout({product,offerId,title,detail,price,currency}:Props){
 const [firstName,setFirstName]=useState(""),[lastName,setLastName]=useState(""),[email,setEmail]=useState(""),[phoneCode,setPhoneCode]=useState("+243"),[phone,setPhone]=useState("");
 const [dob,setDob]=useState(""),[gender,setGender]=useState(""),[nationality,setNationality]=useState("CD"),[passport,setPassport]=useState(""),[expiry,setExpiry]=useState(""),[issueCountry,setIssueCountry]=useState("CD");
 const [sessionId,setSessionId]=useState(""),[transactionId,setTransactionId]=useState(""),[clientSecret,setClientSecret]=useState(""),[bookingId,setBookingId]=useState(""),[bookingStatus,setBookingStatus]=useState("");
 const [busy,setBusy]=useState(false),[message,setMessage]=useState(""),[voucher,setVoucher]=useState<Record<string,unknown>|null>(null),[emailTo,setEmailTo]=useState("");
 const stripeRef=useRef<StripeInstance|null>(null),cardRef=useRef<StripeCard|null>(null);
 useEffect(()=>{
  const mount=()=>{const key=process.env.NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY;if(!key||!window.Stripe||stripeRef.current)return;stripeRef.current=window.Stripe(key);cardRef.current=stripeRef.current.elements().create("card");cardRef.current.mount("#booking-stripe-card");};
  if(window.Stripe){mount();return;}
  const script=document.createElement("script");script.src="https://js.stripe.com/v3/";script.async=true;script.onload=mount;document.head.appendChild(script);
  return()=>{cardRef.current?.destroy();cardRef.current=null;};
 },[]);
 const onPassportText=(text:string)=>{const parsed=parseMrz(text);if(!parsed){setMessage("Texte OCR reçu, mais MRZ non reconnue. Saisissez les champs manuellement.");return;}setFirstName(parsed.firstName);setLastName(parsed.lastName);setPassport(parsed.passportNumber);setDob(parsed.dateOfBirth);setExpiry(parsed.passportExpiry);setMessage("Passeport lu. Vérifiez chaque donnée sur le document original.");};
 async function post(action:string,extra:Record<string,unknown>={}){const response=await fetch("/api/booking/checkout",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({action,sessionId,...extra})});const data=await response.json() as Record<string,unknown>;if(!response.ok)throw new Error(String(data.error??"La réservation a échoué."));return data;}
 async function prebook(){setBusy(true);setMessage("Vérification de l'offre et pré-réservation…");try{
  const guest={firstName:clean(firstName),lastName:clean(lastName),birthday:dob,gender,nationality:nationality.toUpperCase(),documentType:"passport" as const,documentNumber:passport,documentExpiry:expiry,documentIssueCountry:issueCountry.toUpperCase()};
  const d=await post("prebook",{product,offerId,guest,contact:{email,phoneCountryCode:phoneCode,phoneNumber:phone}});
  setSessionId(String(d.sessionId));setTransactionId(String(d.transactionId));setClientSecret(String(d.clientSecret));setMessage("Offre confirmée temporairement. Le tarif final est verrouillé par le fournisseur pour la durée indiquée.");
 }catch(e){setMessage(e instanceof Error?e.message:"Pré-réservation impossible.");}finally{setBusy(false);}}
 async function payAndBook(){if(!stripeRef.current||!cardRef.current||!clientSecret){setMessage("Le paiement sécurisé n'est pas prêt. Vérifiez la configuration Stripe de Nuitee.");return;}
 setBusy(true);setMessage("Confirmation du paiement…");try{
  const payment=await stripeRef.current.confirmCardPayment(clientSecret,{payment_method:{card:cardRef.current}});
  if(payment.error||payment.paymentIntent?.status!=="succeeded")throw new Error(payment.error?.message??"Le paiement n'a pas été confirmé.");
  setMessage("Paiement confirmé. Finalisation de la réservation auprès du fournisseur…");
  const result=await post("book",{transactionId,paymentConfirmed:true});
  setBookingId(String(result.bookingId??""));setBookingStatus(String(result.status??"PENDING_CONFIRMATION"));setVoucher(result.booking as Record<string,unknown>??null);
  setMessage(String(result.status??"PENDING_CONFIRMATION")==="CONFIRMED"?"Réservation confirmée. Votre voucher est prêt.":"Paiement confirmé. Le fournisseur traite encore la réservation; le voucher sera disponible après confirmation.");
 }catch(e){setMessage(e instanceof Error?e.message:"Paiement ou réservation impossible.");}finally{setBusy(false);}}
 async function refresh(){if(!sessionId)return;setBusy(true);try{const d=await post("status");setBookingStatus(String(d.status??""));setVoucher(d.booking as Record<string,unknown>??null);setMessage("Statut fournisseur : "+String(d.status??"inconnu"));}catch(e){setMessage(e instanceof Error?e.message:"Actualisation impossible.");}finally{setBusy(false);}}
 async function sendEmail(){if(!emailTo.trim()||!bookingId)return;setBusy(true);try{const response=await fetch("/api/booking/notifications",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({to:emailTo,subject:"Votre réservation "+bookingId,message:"Votre réservation LuviaOS est confirmée. Référence : "+bookingId+". Détails : "+title+" — "+detail})});const d=await response.json() as {error?:string};if(!response.ok)throw new Error(d.error??"Envoi impossible.");setMessage("Voucher envoyé par email.");}catch(e){setMessage(e instanceof Error?e.message:"Envoi impossible.");}finally{setBusy(false);}}
 const shareText=encodeURIComponent("Réservation LuviaOS "+bookingId+" — "+title+" — "+detail);
 return <main className="page booking-checkout">
  <nav className="booking-crumb"><Link href={product==="HOTEL"?"/hotels":"/flights"}>Retour aux résultats</Link><span> / Réservation</span></nav>
  <header><span className="eyebrow">RÉSERVATION · {product==="HOTEL"?"HÉBERGEMENT":"VOL"}</span><h1>Finaliser votre réservation</h1><p>Les offres sont reprises directement depuis les résultats live. Aucun prix n'est ressaisi manuellement.</p></header>
  <div className="booking-layout">
   <section className="booking-form panel">
    <h2>1. Identité du voyageur</h2>
    <PassportPhotoOCR onText={onPassportText}/>
    <div className="booking-fields">
     <label>Prénom<input value={firstName} onChange={e=>setFirstName(clean(e.target.value))} autoComplete="given-name" required/></label>
     <label>Nom<input value={lastName} onChange={e=>setLastName(clean(e.target.value))} autoComplete="family-name" required/></label>
     <label>Email<input type="email" value={email} onChange={e=>{setEmail(e.target.value);setEmailTo(e.target.value);}} autoComplete="email" required/></label>
     <label>Indicatif<input value={phoneCode} onChange={e=>setPhoneCode(e.target.value)} placeholder="+243"/></label>
     <label>Téléphone<input value={phone} onChange={e=>setPhone(e.target.value)} autoComplete="tel" required/></label>
     <label>Date de naissance<input type="date" value={dob} onChange={e=>setDob(e.target.value)} required/></label>
     <label>Nationalité (ISO 2)<input value={nationality} onChange={e=>setNationality(e.target.value.toUpperCase().slice(0,2))} required/></label>
     <label>Sexe<select value={gender} onChange={e=>setGender(e.target.value)} required><option value="">Sélectionner</option><option value="M">Masculin</option><option value="F">Féminin</option></select></label>
     <label>Numéro du passeport<input value={passport} onChange={e=>setPassport(e.target.value.toUpperCase())} required/></label>
     <label>Expiration du passeport<input type="date" value={expiry} onChange={e=>setExpiry(e.target.value)} required/></label>
     <label>Pays d'émission (ISO 2)<input value={issueCountry} onChange={e=>setIssueCountry(e.target.value.toUpperCase().slice(0,2))} required/></label>
    </div>
    {message&&<p className="notice" role="status">{message}</p>}
    {!sessionId&&<button className="btn" type="button" disabled={busy||!offerId||!firstName||!lastName||!email||!phone||!dob||!gender||!nationality||!passport||!expiry||!issueCountry} onClick={()=>void prebook()}>Vérifier et pré-réserver</button>}
    {sessionId&&!bookingId&&<section className="booking-payment"><h2>2. Paiement sécurisé</h2><p>Le fournisseur a confirmé temporairement l'offre. Payez uniquement le montant verrouillé par la pré-réservation.</p><div id="booking-stripe-card" className="booking-card-element"/><button className="btn" type="button" disabled={busy||!clientSecret} onClick={()=>void payAndBook()}><CreditCard size={16}/> Payer et confirmer la réservation</button></section>}
    {bookingId&&<section className="booking-confirmation"><h2>3. Réservation fournisseur</h2><p>Référence : <b>{bookingId}</b></p><p>Statut : <b>{bookingStatus}</b></p>{bookingStatus.toUpperCase()!=="CONFIRMED"&&<button type="button" className="btn" disabled={busy} onClick={()=>void refresh()}>Actualiser le statut</button>}</section>}
   </section>
   <aside className="booking-summary panel"><h2>Votre sélection</h2><b>{title}</b><p>{detail}</p><div className="booking-total"><span>Prix affiché à la sélection</span><strong>{currency} {price}</strong></div><small>Le montant définitif est celui retourné par Nuitee lors de la pré-réservation.</small>
    {bookingId&&bookingStatus.toUpperCase()==="CONFIRMED"&&<div className="booking-voucher-actions"><button className="btn" type="button" onClick={()=>window.print()}><FileDown size={16}/> Imprimer / PDF</button><label>Envoyer le voucher par email<input type="email" value={emailTo} onChange={e=>setEmailTo(e.target.value)} placeholder="client@email.com"/></label><button type="button" className="btn" disabled={busy||!emailTo} onClick={()=>void sendEmail()}><Mail size={16}/> Envoyer par email</button><a className="btn" href={"https://wa.me/?text="+shareText} target="_blank" rel="noreferrer"><MessageCircle size={16}/> Partager sur WhatsApp</a></div>}
   </aside>
  </div>
  {bookingId&&bookingStatus.toUpperCase()==="CONFIRMED"&&<section className="booking-print-voucher panel"><div className="eyebrow">LUVIAOS · VOUCHER</div><h2>Confirmation de réservation</h2><p>Référence fournisseur : <b>{bookingId}</b></p><p>Voyageur : {firstName} {lastName}</p><p>Contact : {email} · {phoneCode} {phone}</p><p>Prestation : {title}</p><p>Détails : {detail}</p><p>Montant : {currency} {price}</p><p>Statut : CONFIRMÉ</p><small>Présentez ce voucher au fournisseur. Les conditions applicables restent celles du tarif sélectionné.</small></section>}
  <style jsx>{`
   .booking-crumb{margin-bottom:20px;color:#64748b}.booking-layout{display:grid;grid-template-columns:minmax(0,1.5fr) minmax(280px,.8fr);gap:20px;align-items:start}.booking-form,.booking-summary{padding:22px;border:1px solid var(--border,#e5e7eb);border-radius:14px;background:var(--panel,#fff)}.booking-fields{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px;margin:18px 0}.booking-fields label,.booking-voucher-actions label{display:grid;gap:6px;font-size:13px}.booking-fields input,.booking-fields select,.booking-voucher-actions input{min-width:0;padding:10px;border:1px solid #d7dce3;border-radius:8px;background:transparent;color:inherit}.booking-card-element{padding:14px;border:1px solid #d7dce3;border-radius:8px;margin:14px 0;min-height:42px}.booking-payment,.booking-confirmation{margin-top:24px;padding-top:20px;border-top:1px solid #e5e7eb}.booking-total{display:flex;justify-content:space-between;gap:12px;margin:20px 0;padding-top:14px;border-top:1px solid #e5e7eb}.booking-voucher-actions{display:grid;gap:10px;margin-top:18px}.booking-voucher-actions .btn{display:inline-flex;align-items:center;justify-content:center;gap:8px}.booking-print-voucher{margin-top:20px;padding:24px}.booking-print-voucher{display:none}@media(max-width:760px){.booking-layout{grid-template-columns:1fr}.booking-fields{grid-template-columns:1fr}}@media print{body *{visibility:hidden!important}.booking-print-voucher,.booking-print-voucher *{visibility:visible!important}.booking-print-voucher{display:block!important;position:absolute;inset:0;width:100%;border:0!important;box-shadow:none!important}.booking-print-voucher p{margin:10px 0}}
  `}</style>
 </main>;
}
