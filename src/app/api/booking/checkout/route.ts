import { NextResponse } from "next/server";
import { randomUUID } from "node:crypto";
import { hasIntegrationSession } from "@/lib/integrations-auth";
import { nuiteeRequest } from "@/lib/nuitee";
import { insertRow, selectRows, updateRows } from "@/lib/supabase";
import { getPosSecureRecord, savePosSecureRecord, updatePosSecureStatus } from "@/lib/pos-secure-store";

export const dynamic = "force-dynamic";
type Product = "FLIGHT" | "HOTEL";
type Guest = { firstName:string; lastName:string; birthday?:string; gender?:string; nationality?:string; documentType?:"passport"; documentNumber?:string; documentExpiry?:string; documentIssueCountry?:string; passengerType?:number; occupancyNumber?:number };
type Checkout = { product:Product; offerId:string; prebookId:string; transactionId:string; secretKey:string; guest:Guest; passengers:Guest[]; hotelGuests:Guest[]; contact:{email:string;phoneCountryCode:string;phoneNumber:string}; finalPrice?:number; currency?:string; title:string; detail:string; initialPrice:number; bookingId?:string };
const jsonError=(message:string,status=400)=>NextResponse.json({error:message},{status});
async function hotelBookRequest<T>(path:string,body?:unknown):Promise<T>{
 const key=process.env.NUITEE_API_KEY||process.env.LITEAPI_KEY;
 if(!key)throw new Error("NUITEE_API_KEY n’est pas configurée.");
 const response=await fetch("https://book.liteapi.travel/v3.0"+path,{
  method:body?"POST":"GET",
  headers:{accept:"application/json","content-type":"application/json","X-API-Key":key},
  body:body?JSON.stringify(body):undefined,cache:"no-store",signal:AbortSignal.timeout(120000),
 });
 if(!response.ok)throw new Error("Nuitee a répondu "+response.status+" sur "+path+" : "+(await response.text()).slice(0,300));
 return response.json() as Promise<T>;
}
export async function POST(request:Request){
 if(!(await hasIntegrationSession()))return jsonError("Ouvrez d’abord la session sécurisée du workspace.",401);
 if(!process.env.NUITEE_API_KEY&&!process.env.LITEAPI_KEY)return jsonError("NUITEE_API_KEY n’est pas configurée.",503);
 try{
  const body=await request.json() as Record<string,unknown>;
  const action=String(body.action??"");
  if(action==="prebook"){
   const product=String(body.product??"").toUpperCase() as Product;
   const offerId=String(body.offerId??"").trim();
   const guest=body.guest as Guest|undefined;
   const passengers=(Array.isArray(body.passengers)?body.passengers:[guest]).filter(Boolean) as Guest[];
   const hotelGuests=(Array.isArray(body.hotelGuests)?body.hotelGuests:[guest]).filter(Boolean) as Guest[];
   const contact=body.contact as Checkout["contact"]|undefined;
   if(!["FLIGHT","HOTEL"].includes(product)||!offerId)return jsonError("Offre invalide ou manquante.");
   if(!guest?.firstName||!guest.lastName||!contact?.email||!contact.phoneCountryCode||!contact.phoneNumber)return jsonError("Identité et coordonnées du client obligatoires.");
   if(product==="FLIGHT"&&(!passengers.length||passengers.some(p=>!p.firstName||!p.lastName||!p.birthday||!p.gender||!p.nationality||!p.documentNumber||!p.documentExpiry||!p.documentIssueCountry||![0,1,2].includes(Number(p.passengerType)))))return jsonError("Chaque passager aérien doit avoir son identité et son document de voyage complets.");
   if(product==="HOTEL"&&(!hotelGuests.length||hotelGuests.some(p=>!p.firstName||!p.lastName||!p.occupancyNumber)))return jsonError("Le nom de chaque voyageur et sa chambre sont obligatoires.");
   let prebook:Record<string,unknown>;
   if(product==="FLIGHT"){
    await nuiteeRequest("/flights/verify",{offerId});
    const flightPassengers=passengers.map(passenger=>({...passenger,documentType:"passport" as const}));
    prebook=await nuiteeRequest<Record<string,unknown>>("/flights/prebooks",{offerId,passengers:flightPassengers,contact:{firstName:guest.firstName,lastName:guest.lastName,name:guest.firstName+" "+guest.lastName,email:contact.email,phoneCountryCode:contact.phoneCountryCode,phoneNumber:contact.phoneNumber},usePaymentSdk:true});
   }else{
    prebook=await hotelBookRequest<Record<string,unknown>>("/rates/prebook",{offerId,usePaymentSdk:true});
   }
   const prebookEnvelope=prebook.data;
   const prebookData=(Array.isArray(prebookEnvelope)?prebookEnvelope[0]:prebookEnvelope&&typeof prebookEnvelope==="object"?prebookEnvelope:prebook) as Record<string,unknown>;
   const prebookId=String(prebookData.prebookId??"");
   const transactionId=String(prebookData.transactionId??"");
   const secretKey=String(prebookData.secretKey??"");
   if(!prebookId||!transactionId||!secretKey)return jsonError("Le fournisseur n’a pas retourné une session de paiement complète.",502);
   const sessionId=randomUUID();
   const pricing=prebookData.pricing&&typeof prebookData.pricing==="object"?prebookData.pricing as Record<string,unknown>:{};
   const display=pricing.display&&typeof pricing.display==="object"?pricing.display as Record<string,unknown>:{};
   const parsedPrice=Number(prebookData.price??prebookData.sellingPriceToUser??display.total);
   const finalPrice=Number.isFinite(parsedPrice)&&parsedPrice>0?parsedPrice:undefined;
   const finalCurrency=String(prebookData.currency??display.currency??body.currency??"").toUpperCase();
   const payload:Checkout={product,offerId,prebookId,transactionId,secretKey,guest,passengers,hotelGuests,contact,finalPrice,currency:finalCurrency,title:String(body.title??"").slice(0,240),detail:String(body.detail??"").slice(0,500),initialPrice:Number(body.price??0)};
   await savePosSecureRecord(sessionId,"BOOKING_CHECKOUT",payload,"PREBOOKED");
   return NextResponse.json({sessionId,prebookId,transactionId,clientSecret:secretKey,publishableKey:prebookData.publishableKey??null,expiresAt:prebookData.reservationExpiresAt??null,finalPrice,finalCurrency,prebook:prebookData});
  }
  const sessionId=String(body.sessionId??"");
  if(!sessionId)return jsonError("Session de réservation manquante.");
  const record=await getPosSecureRecord<Checkout>(sessionId);
  if(!record||record.record_type!=="BOOKING_CHECKOUT")return jsonError("Session de réservation introuvable.",404);
  if(action==="book"){
   const payload=record.payload;
   if(record.status!=="PREBOOKED"||!payload.prebookId||!payload.transactionId)return jsonError("La pré-réservation n’est plus valide.",409);
   if(String(body.transactionId??"")!==payload.transactionId||body.paymentConfirmed!==true)return jsonError("Le paiement n’a pas été confirmé pour cette pré-réservation.",402);
   const booking=payload.product==="FLIGHT"
    ? await nuiteeRequest<Record<string,unknown>>("/flights/bookings",{prebookId:payload.prebookId,clientReference:"LUVIAOS-"+sessionId,payment:{method:"TRANSACTION_ID",transactionId:payload.transactionId}})
    : await hotelBookRequest<Record<string,unknown>>("/rates/book",{prebookId:payload.prebookId,clientReference:"LUVIAOS-"+sessionId,holder:{firstName:payload.guest.firstName,lastName:payload.guest.lastName,email:payload.contact.email,phone:payload.contact.phoneCountryCode+payload.contact.phoneNumber},guests:payload.hotelGuests.map(person=>({occupancyNumber:person.occupancyNumber,firstName:person.firstName,lastName:person.lastName,email:payload.contact.email})),payment:{method:"TRANSACTION_ID",transactionId:payload.transactionId}});
   const bookingEnvelope=booking.data;
   const bookingData=(Array.isArray(bookingEnvelope)?bookingEnvelope[0]:bookingEnvelope&&typeof bookingEnvelope==="object"?bookingEnvelope:booking) as Record<string,unknown>;
   const bookingId=String(bookingData.bookingId??bookingData.id??booking.bookingId??"");
   if(!bookingId)return jsonError("Le fournisseur n’a pas retourné de référence de réservation.",502);
   const status=String(bookingData.status??booking.status??"PENDING_CONFIRMATION");
   await updatePosSecureStatus(sessionId,status,bookingId);
   let internalBookingSaved=false;
   try{
    const existing=await selectRows<{id:string}>("luviaos_bookings",{select:"id",provider_ref:"eq."+bookingId,limit:"1"});
    if(!existing.length){
     const matching=await selectRows<{id:string}>("luviaos_customers",{select:"id",email:"eq."+payload.contact.email,limit:"1"});
     const customer=matching[0]??(await insertRow<{id:string}>("luviaos_customers",{full_name:(payload.guest.firstName+" "+payload.guest.lastName).trim(),email:payload.contact.email,phone:payload.contact.phoneCountryCode+" "+payload.contact.phoneNumber,notes:null}))[0];
     const amount=payload.finalPrice??payload.initialPrice;
     const reference="R-"+randomUUID().slice(0,8).toUpperCase();
     const internalStatus=status==="CONFIRMED"?"CONFIRMED":status==="CANCELLED"?"CANCELLED":"DRAFT";
     await insertRow("luviaos_bookings",{reference,customer_id:customer?.id??null,type:payload.product,provider:"NUITEE",status:internalStatus,currency:payload.currency??"USD",total_cents:Math.round(amount*100),cost_cents:Math.round(amount*100),provider_ref:bookingId,details_json:{title:payload.title,detail:payload.detail,offerId:payload.offerId,prebookId:payload.prebookId,sessionId,providerStatus:status}});
    }
    internalBookingSaved=true;
   }catch{}
   return NextResponse.json({bookingId,status,booking:bookingData,internalBookingSaved});
  }
  if(action==="status"){
   if(!record.booking_id)return jsonError("Réservation fournisseur non encore créée.",409);
   const booking=record.payload.product==="FLIGHT"
    ? await nuiteeRequest<Record<string,unknown>>("/flights/bookings/"+encodeURIComponent(record.booking_id))
    : await hotelBookRequest<Record<string,unknown>>("/bookings/"+encodeURIComponent(record.booking_id));
   const bookingEnvelope=booking.data;
   const bookingData=(Array.isArray(bookingEnvelope)?bookingEnvelope[0]:bookingEnvelope&&typeof bookingEnvelope==="object"?bookingEnvelope:booking) as Record<string,unknown>;
   const status=String(bookingData.status??booking.status??record.status);
   await updatePosSecureStatus(sessionId,status,record.booking_id);
   const internalStatus=status==="CONFIRMED"?"CONFIRMED":status==="CANCELLED"?"CANCELLED":"DRAFT";
   await updateRows("luviaos_bookings",{provider_ref:"eq."+record.booking_id},{status:internalStatus,updated_at:new Date().toISOString()}).catch(()=>[]);
   return NextResponse.json({bookingId:record.booking_id,status,booking:bookingData});
  }
  return jsonError("Action inconnue.");
 }catch(error){return jsonError(error instanceof Error?error.message:"Échec de la réservation fournisseur.",502);}
}
