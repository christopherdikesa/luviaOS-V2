"use client";
import { useEffect, useRef, useState } from "react";
import { CreditCard, Plane, ShieldCheck, RefreshCw } from "lucide-react";
import { PosNotifications } from "@/components/PosNotifications";
declare global { interface Window { Stripe?: (key:string)=>StripeInstance } }
type StripeInstance={elements:()=>{create:(type:"card")=>StripeCard};confirmCardPayment:(secret:string,data:{payment_method:{card:StripeCard}})=>Promise<{paymentIntent?:{status:string};error?:{message?:string}}>};
type StripeCard={mount:(selector:string)=>void;destroy:()=>void};
type Passenger={firstName:string;lastName:string;dateOfBirth:string;passportNumber:string;passportExpiry:string};
export function NuiteeFlightCheckout({passengers,customerEmail,customerPhone,initialOfferId = ""}:{passengers:Passenger[];customerEmail:string;customerPhone:string;initialOfferId?:string}) {
 const [offerId,setOfferId]=useState(initialOfferId),[email,setEmail]=useState(""),[phoneCode,setPhoneCode]=useState("+243"),[phone,setPhone]=useState("");
 const [nationality,setNationality]=useState(""),[gender,setGender]=useState(""),[issueCountry,setIssueCountry]=useState("");
 const [sessionId,setSessionId]=useState(""),[transactionId,setTransactionId]=useState(""),[clientSecret,setClientSecret]=useState("");
 const [status,setStatus]=useState(""),[verifiedPrice,setVerifiedPrice]=useState(""),[bookingStatus,setBookingStatus]=useState(""),[bookingId,setBookingId]=useState(""),[busy,setBusy]=useState(false);
 const stripeRef=useRef<StripeInstance|null>(null),cardRef=useRef<StripeCard|null>(null);
 useEffect(()=>{
  const key=process.env.NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY;
  if(!key)return;
  const mount=()=>{if(!window.Stripe||stripeRef.current)return;stripeRef.current=window.Stripe(key);cardRef.current=stripeRef.current.elements().create("card");cardRef.current.mount("#nuitee-stripe-card");};
  if(window.Stripe){mount();return;}
  const script=document.createElement("script");script.src="https://js.stripe.com/v3/";script.async=true;script.onload=mount;document.head.appendChild(script);
  return()=>{cardRef.current?.destroy();cardRef.current=null;};
 },[]);
 async function post(action:string,extra:Record<string,unknown>={}) {
  const response=await fetch("/api/pos/checkout",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({action,sessionId,...extra})});
  const data=await response.json() as Record<string,unknown>;
  if(!response.ok)throw new Error(String(data.error??"Échec du checkout."));
  return data;
 }
 async function verify(){setBusy(true);setStatus("Vérification du tarif…");try{const d=await post("verify",{offerId});setSessionId(String(d.sessionId));const offer=d.verifiedOffer as {pricing?:{display?:{total?:number;currency?:string}};total?:number;currency?:string;displayPrice?:number};const amount=offer?.pricing?.display?.total??offer?.total??offer?.displayPrice;const currency=offer?.pricing?.display?.currency??offer?.currency??"";setVerifiedPrice(typeof amount==="number"?(currency+" "+amount).trim():"Tarif confirmé par Nuitee; vérifier le détail dans le résultat.");setStatus("Tarif vérifié. La pré-réservation peut être lancée.");}catch(e){setStatus(e instanceof Error?e.message:"Erreur.");}finally{setBusy(false);}}
 async function prebook(){setBusy(true);setStatus("Pré-réservation auprès du fournisseur…");try{
  const rows=passengers.map(p=>({passengerType:0,firstName:p.firstName,lastName:p.lastName,birthday:p.dateOfBirth,gender,nationality,documentType:"passport",documentNumber:p.passportNumber,documentExpiry:p.passportExpiry,documentIssueCountry:issueCountry}));
  const d=await post("prebook",{passengers:rows,contact:{firstName:rows[0]?.firstName,lastName:rows[0]?.lastName,name:rows.map(p=>p.firstName+" "+p.lastName).join(" / "),email,phoneCountryCode:phoneCode,phoneNumber:phone}});
  setTransactionId(String(d.transactionId));setClientSecret(String(d.clientSecret));setStatus("Place réservée temporairement. Paiement Stripe prêt.");
 }catch(e){setStatus(e instanceof Error?e.message:"Erreur.");}finally{setBusy(false);}}
 async function payAndBook(){if(!stripeRef.current||!cardRef.current||!clientSecret){setStatus("Stripe n’est pas configuré ou le formulaire carte n’est pas prêt.");return;}
  setBusy(true);setStatus("Confirmation du paiement…");try{
   const result=await stripeRef.current.confirmCardPayment(clientSecret,{payment_method:{card:cardRef.current}});
   if(result.error||result.paymentIntent?.status!=="succeeded")throw new Error(result.error?.message??"Le paiement Stripe n’a pas été confirmé.");
   setStatus("Paiement confirmé. Demande d’émission envoyée à Nuitee…");
   const booked=await post("book",{transactionId,paymentConfirmed:true});
   setBookingId(String(booked.bookingId??""));setBookingStatus(String(booked.status??"PENDING_CONFIRMATION"));setStatus("Réservation envoyée. Statut fournisseur : "+String(booked.status??"PENDING_CONFIRMATION")+". Le billet n’est confirmé qu’après confirmation compagnie.");
  }catch(e){setStatus(e instanceof Error?e.message:"Erreur de paiement ou de réservation.");}finally{setBusy(false);}
 }
 async function refreshStatus(){if(!sessionId)return;setBusy(true);try{const d=await post("status");setBookingStatus(String(d.status??""));setStatus("Statut fournisseur actualisé : "+String(d.status??"inconnu"));}catch(e){setStatus(e instanceof Error?e.message:"Erreur.");}finally{setBusy(false);}}
 return <section className="pos-mrz" style={{marginTop:18}}>
  <div><Plane size={18}/><div><b>Vols Nuitee — réservation réelle</b><p>Ce parcours exige un offerId provenant d’une recherche live. Un tarif saisi manuellement ne peut pas être émis par Nuitee.</p></div></div>
  <div className="pos-grid" style={{marginTop:14}}>
   <label className="pos-wide">Offer ID Nuitee<input value={offerId} onChange={e=>setOfferId(e.target.value)} placeholder="Coller l’offerId du résultat sélectionné"/></label>
   <label>Email du contact<input type="email" value={email} onChange={e=>setEmail(e.target.value)} required/></label>
   <label>Téléphone (indicatif)<input value={phoneCode} onChange={e=>setPhoneCode(e.target.value)} placeholder="+243"/></label>
   <label>Téléphone<input value={phone} onChange={e=>setPhone(e.target.value)} required/></label>
   <label>Nationalité (ISO 2)<input value={nationality} onChange={e=>setNationality(e.target.value.toUpperCase().slice(0,2))}/></label>
   <label>Sexe<select value={gender} onChange={e=>setGender(e.target.value)}><option value="">Sélectionner…</option><option value="M">Masculin</option><option value="F">Féminin</option></select></label>
   <label>Pays d’émission passeport (ISO 2)<input value={issueCountry} onChange={e=>setIssueCountry(e.target.value.toUpperCase().slice(0,2))}/></label>
  </div>
  <div style={{display:"flex",gap:8,flexWrap:"wrap",marginTop:12}}>
   <button type="button" className="pos-add-passenger" disabled={busy||!offerId.trim()} onClick={()=>void verify()}>1. Vérifier le tarif</button>
   <button type="button" className="pos-add-passenger" disabled={busy||!sessionId||!email||!phone||!nationality||!gender||!issueCountry||passengers.some(p=>!p.firstName||!p.lastName||!p.dateOfBirth||!p.passportNumber||!p.passportExpiry)} onClick={()=>void prebook()}>2. Pré-réserver</button>
  </div>
  <div style={{marginTop:16,display:"block"}}>
   <div className="pos-eyebrow">PAIEMENT STRIPE</div><div id="nuitee-stripe-card" style={{padding:13,border:"1px solid #dfe4eb",borderRadius:8,marginTop:8}}/>
   {clientSecret&&<button type="button" className="pos-add-passenger" style={{marginTop:10}} disabled={busy} onClick={()=>void payAndBook()}><CreditCard size={15}/> 3. Payer et demander l’émission</button>}
  </div>
  {verifiedPrice&&<p className="pos-inline-note">Prix vérifié par Nuitee : <b>{verifiedPrice}</b></p>}
  {status&&<p className="pos-inline-note"><ShieldCheck size={15}/>{status}</p>}
  {bookingId&&<div style={{marginTop:12}}><button type="button" className="pos-add-passenger" disabled={busy} onClick={()=>void refreshStatus()}><RefreshCw size={15}/> Actualiser le statut du billet</button><small>Référence fournisseur : {bookingId} · Statut : {bookingStatus||"en attente"}</small></div>}
  {bookingId&&bookingStatus.toUpperCase()==="CONFIRMED"&&<PosNotifications email={customerEmail} phone={customerPhone} bookingReference={bookingId} message={"Votre réservation est confirmée. Référence : "+bookingId+". Merci d’avoir choisi votre agence."}/> }
  <small>Les champs nationalité et pays d’émission doivent correspondre au passeport. Ce formulaire Nuitee traite actuellement les adultes uniquement (passengerType 0). Le billet n’est jamais déclaré émis avant confirmation compagnie. Mobile Money n’est pas activé.</small>
 </section>;
}
