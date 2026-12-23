import { NextResponse } from "next/server";
import { hasIntegrationSession } from "@/lib/integrations-auth";
export const dynamic = "force-dynamic";
export async function POST(request:Request) {
  if (!(await hasIntegrationSession())) return NextResponse.json({error:"Authentification POS requise."},{status:401});
  try {
    const body = await request.json() as {channel?:"email"|"whatsapp";to?:string;subject?:string;message?:string};
    const channel = body.channel, to = String(body.to ?? "").trim(), message = String(body.message ?? "").trim();
    if(!to || !message || message.length>4000) return NextResponse.json({error:"Destinataire et message (4 000 caractères max.) requis."},{status:400});
    if(channel==="email") {
      const key=process.env.RESEND_API_KEY, from=process.env.LUVIAOS_EMAIL_FROM;
      if(!key || !from) return NextResponse.json({error:"RESEND_API_KEY et LUVIAOS_EMAIL_FROM doivent être configurés."},{status:503});
      const response=await fetch("https://api.resend.com/emails",{method:"POST",headers:{Authorization:"Bearer "+key,"Content-Type":"application/json"},body:JSON.stringify({from,to:[to],subject:String(body.subject ?? "Confirmation de réservation LuviaOS"),text:message}),cache:"no-store"});
      const data=await response.json() as {id?:string;message?:string};
      if(!response.ok) return NextResponse.json({error:data.message ?? "Échec de l’envoi email."},{status:502});
      return NextResponse.json({success:true,provider:"resend",messageId:data.id});
    }
    if(channel==="whatsapp") {
      const token=process.env.WHATSAPP_CLOUD_API_TOKEN, phoneId=process.env.WHATSAPP_PHONE_NUMBER_ID;
      if(!token || !phoneId) return NextResponse.json({error:"WHATSAPP_CLOUD_API_TOKEN et WHATSAPP_PHONE_NUMBER_ID doivent être configurés."},{status:503});
      const graphVersion=process.env.WHATSAPP_GRAPH_API_VERSION || "v27.0";
      const response=await fetch("https://graph.facebook.com/"+graphVersion+"/"+encodeURIComponent(phoneId)+"/messages",{method:"POST",headers:{Authorization:"Bearer "+token,"Content-Type":"application/json"},body:JSON.stringify({messaging_product:"whatsapp",recipient_type:"individual",to,type:"text",text:{preview_url:false,body:message}}),cache:"no-store"});
      const data=await response.json() as {messages?:Array<{id?:string}>;error?:{message?:string}};
      if(!response.ok) return NextResponse.json({error:data.error?.message ?? "Échec de l’envoi WhatsApp."},{status:502});
      return NextResponse.json({success:true,provider:"whatsapp-cloud",messageId:data.messages?.[0]?.id});
    }
    return NextResponse.json({error:"Canal de notification non pris en charge."},{status:400});
  } catch(error) {
    return NextResponse.json({error:error instanceof Error?error.message:"Erreur de notification."},{status:502});
  }
}
