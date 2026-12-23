"use client";
import { useState } from "react";
import { Mail, MessageCircle } from "lucide-react";
export function PosNotifications({email,phone,bookingReference,message}:{email:string|null|undefined;phone:string|null|undefined;bookingReference:string;message:string}) {
 const [notice,setNotice]=useState(""),[busy,setBusy]=useState(false);
 async function send(channel:"email"|"whatsapp",to:string) {
  if(!to){setNotice("Coordonnée du client manquante.");return;}
  setBusy(true);setNotice("Envoi en cours…");
  try{const recipient=channel==="whatsapp"?to.replace(/\\D/g,""):to;const response=await fetch("/api/pos/notifications",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({channel,to:recipient,subject:"Votre réservation LuviaOS "+bookingReference,message})});const data=await response.json() as {error?:string;success?:boolean};if(!response.ok)throw new Error(data.error??"Échec d’envoi.");setNotice(channel==="email"?"Email envoyé.":"Message WhatsApp envoyé.");}
  catch(e){setNotice(e instanceof Error?e.message:"Erreur d’envoi.");}finally{setBusy(false);}
 }
 return <div className="pos-mrz" style={{marginTop:16}}>
  <b>Notifications client</b><p>À utiliser après confirmation réelle de la réservation. WhatsApp nécessite une fenêtre de service client ouverte ou un modèle approuvé par Meta.</p>
  <div style={{display:"flex",gap:8,flexWrap:"wrap"}}>
   <button type="button" className="pos-add-passenger" disabled={busy||!email} onClick={()=>void send("email",email??"")}><Mail size={15}/> Envoyer par email</button>
   <button type="button" className="pos-add-passenger" disabled={busy||!phone} onClick={()=>void send("whatsapp",phone??"")}><MessageCircle size={15}/> Envoyer WhatsApp</button>
  </div>{notice&&<small>{notice}</small>}
 </div>;
}
