import { NextResponse } from "next/server";
import { hasIntegrationSession } from "@/lib/integrations-auth";
export const dynamic = "force-dynamic";
export async function POST(request:Request) {
  if (!(await hasIntegrationSession())) return NextResponse.json({error:"Authentification POS requise."},{status:401});
  const key = process.env.GOOGLE_VISION_API_KEY;
  if (!key) return NextResponse.json({error:"GOOGLE_VISION_API_KEY n’est pas configurée."},{status:503});
  try {
    const body = await request.json() as { imageBase64?:string };
    const imageBase64 = String(body.imageBase64 ?? "").replace(/^data:image\/[a-zA-Z0-9.+-]+;base64,/,"");
    if (!imageBase64 || imageBase64.length > 12_000_000) return NextResponse.json({error:"Image manquante ou trop volumineuse (max. 9 Mo encodés). "},{status:400});
    const response = await fetch("https://vision.googleapis.com/v1/images:annotate?key="+encodeURIComponent(key),{
      method:"POST",headers:{"Content-Type":"application/json"},
      body:JSON.stringify({requests:[{image:{content:imageBase64},features:[{type:"TEXT_DETECTION",maxResults:1}]}]}),
      cache:"no-store",signal:AbortSignal.timeout(30000),
    });
    const result = await response.json() as {responses?:Array<{fullTextAnnotation?:{text?:string};error?:{message?:string}}>};
    if(!response.ok) return NextResponse.json({error:result.responses?.[0]?.error?.message ?? "Le service OCR a échoué."},{status:502});
    return NextResponse.json({text:result.responses?.[0]?.fullTextAnnotation?.text ?? ""});
  } catch(error) {
    return NextResponse.json({error:error instanceof Error?error.message:"Erreur OCR."},{status:502});
  }
}
