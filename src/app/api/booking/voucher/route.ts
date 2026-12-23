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
  const body=await request.json() as {product?:"FLIGHT"|"HOTEL";bookingId?:string;firstName?:string;lastName?:string;title?:string;detail?:string;price?:string;currency?:string};
  const id=String(body.bookingId??"").trim(),product=body.product;
  if(!id||!["FLIGHT","HOTEL"].includes(String(product)))return NextResponse.json({error:"Référence ou type de réservation manquant."},{status:400});
  const booking=product==="FLIGHT"?await nuiteeRequest<Record<string,unknown>>("/flights/bookings/"+encodeURIComponent(id)):await hotelBooking(id);
  const envelope=booking.data;
  const data=(Array.isArray(envelope)?envelope[0]:envelope&&typeof envelope==="object"?envelope:booking) as Record<string,unknown>;
  if(String(data.status??booking.status??"").toUpperCase()!=="CONFIRMED")return NextResponse.json({error:"Le fournisseur n'a pas encore confirmé la réservation."},{status:409});
  const pdf=buildVoucherPdf(["LUVIAOS — VOUCHER DE RESERVATION","Reference fournisseur : "+id,"Voyageur : "+String(body.firstName??"")+" "+String(body.lastName??""),"Prestation : "+String(body.title??""),"Details : "+String(body.detail??""),"Montant confirme : "+String(body.currency??"")+" "+String(body.price??""),"Statut : CONFIRME"]);
  return new Response(new Uint8Array(pdf),{headers:{"Content-Type":"application/pdf","Content-Disposition":'attachment; filename="voucher-'+id+'.pdf"',"Cache-Control":"no-store"}});
 }catch(error){return NextResponse.json({error:error instanceof Error?error.message:"Impossible de générer le voucher."},{status:502});}
}
