import { NextResponse } from "next/server";
import { hasIntegrationSession } from "@/lib/integrations-auth";
export const dynamic="force-dynamic";
export async function POST(request:Request){
 if(!(await hasIntegrationSession()))return NextResponse.json({error:"Session workspace requise."},{status:401});
 try{
  const body=await request.json() as {to?:string;subject?:string;message?:string};
  const to=String(body.to??"").trim(),subject=String(body.subject??"Votre réservation LuviaOS").trim(),message=String(body.message??"").trim();
  if(!to||!/^\S+@\S+\.\S+$/.test(to)||!message||message.length>4000)return NextResponse.json({error:"Adresse email ou message invalide."},{status:400});
  const key=process.env.RESEND_API_KEY,from=process.env.LUVIAOS_EMAIL_FROM;
  if(!key||!from)return NextResponse.json({error:"RESEND_API_KEY et LUVIAOS_EMAIL_FROM doivent être configurés."},{status:503});
  const response=await fetch("https://api.resend.com/emails",{method:"POST",headers:{Authorization:"Bearer "+key,"Content-Type":"application/json"},body:JSON.stringify({from,to:[to],subject,text:message}),cache:"no-store"});
  const data=await response.json() as {id?:string;message?:string};
  if(!response.ok)return NextResponse.json({error:data.message??"Envoi email impossible."},{status:502});
  return NextResponse.json({success:true,messageId:data.id});
 }catch(error){return NextResponse.json({error:error instanceof Error?error.message:"Erreur email."},{status:502});}
}
