import { NextResponse } from "next/server";
import { hasIntegrationSession } from "@/lib/integrations-auth";
import { nuiteeRequest } from "@/lib/nuitee";
import { buildVoucherPdf } from "@/lib/voucher-pdf";
export const dynamic="force-dynamic";
async function hotelBooking(id:string){
 const key=process.env.NUITEE_API_KEY||process.env.LITEAPI_KEY;
 if(!key)throw new Error("NUITEE_API_KEY non configurée.");
 const response=await fetch("https://book.liteapi.travel/v3.0/bookings/"+encodeURIComponent(id),{headers:{accept:"application/json","X-API-Key":key},cache:"no-store",signal:AbortSignal.timeout(30000)});
 if(!response.ok)throw new Error("Impossible de vérifier le statut hôtel auprès de Nuitee.");
 return response.json() as Promise<Record<string,unknown>>;
}
export async function POST(request:Request){
 if(!(await hasIntegrationSession()))return NextResponse.json({error:"Session workspace requise."},{status:401});
 try{
  const body=await request.json() as {to?:string;product?:"FLIGHT"|"HOTEL";bookingId?:string;firstName?:string;lastName?:string;title?:string;detail?:string;price?:string;currency?:string};
  const to=String(body.to??"").trim(),bookingId=String(body.bookingId??"").trim(),product=body.product;
  if(!to||!/^\S+@\S+\.\S+$/.test(to)||!bookingId||!["FLIGHT","HOTEL"].includes(String(product)))return NextResponse.json({error:"Adresse email, type de prestation ou référence manquante."},{status:400});
  const booking=product==="FLIGHT"?await nuiteeRequest<Record<string,unknown>>("/flights/bookings/"+encodeURIComponent(bookingId)):await hotelBooking(bookingId);
  const envelope=booking.data;
  const data=(Array.isArray(envelope)?envelope[0]:envelope&&typeof envelope==="object"?envelope:booking) as Record<string,unknown>;
  const status=String(data.status??booking.status??"").toUpperCase();
  if(status!=="CONFIRMED")return NextResponse.json({error:"Le fournisseur ne confirme pas encore cette réservation. Aucun voucher ne sera envoyé."},{status:409});
  const lines=[
   "LUVIAOS — VOUCHER DE RESERVATION",
   "Reference fournisseur : "+bookingId,
   "Voyageur : "+String(body.firstName??"")+" "+String(body.lastName??""),
   "Prestation : "+String(body.title??""),
   "Details : "+String(body.detail??""),
   "Montant : "+String(body.currency??"")+" "+String(body.price??""),
   "Statut : CONFIRME",
   "Ce voucher resume une reservation confirmee par le fournisseur.",
  ];
  const pdf=buildVoucherPdf(lines);
  const key=process.env.RESEND_API_KEY,from=process.env.LUVIAOS_EMAIL_FROM;
  if(!key||!from)return NextResponse.json({error:"RESEND_API_KEY et LUVIAOS_EMAIL_FROM doivent être configurés."},{status:503});
  const response=await fetch("https://api.resend.com/emails",{method:"POST",headers:{Authorization:"Bearer "+key,"Content-Type":"application/json"},body:JSON.stringify({from,to:[to],subject:"Votre voucher LuviaOS "+bookingId,text:"Bonjour,\n\nVeuillez trouver votre voucher de réservation confirmé en pièce jointe.\nRéférence : "+bookingId+"\n\nL'équipe LuviaOS",attachments:[{filename:"voucher-"+bookingId+".pdf",content:pdf.toString("base64")}] }),cache:"no-store"});
  const result=await response.json() as {id?:string;message?:string};
  if(!response.ok)return NextResponse.json({error:result.message??"Envoi email impossible."},{status:502});
  return NextResponse.json({success:true,messageId:result.id});
 }catch(error){return NextResponse.json({error:error instanceof Error?error.message:"Erreur email."},{status:502});}
}
