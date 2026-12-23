import { NextResponse } from "next/server";
import { clearIntegrationSession, createIntegrationSession, hasIntegrationSession, isValidIntegrationAccessToken } from "@/lib/integrations-auth";

export const dynamic = "force-dynamic";

export async function GET() {
  return NextResponse.json({ configured: Boolean(process.env.LUVIAOS_INTEGRATIONS_ACCESS_TOKEN), authorized: await hasIntegrationSession() });
}

export async function POST(request: Request) {
  try {
    const body = await request.json() as { accessToken?: string };
    if (!process.env.LUVIAOS_INTEGRATIONS_ACCESS_TOKEN) {
      return NextResponse.json({ error: "Le code d’accès du workspace n’est pas configuré." }, { status: 503 });
    }
    if (!isValidIntegrationAccessToken(String(body.accessToken ?? ""))) {
      return NextResponse.json({ error: "Code d’accès invalide." }, { status: 401 });
    }
    await createIntegrationSession();
    return NextResponse.json({ authorized: true });
  } catch {
    return NextResponse.json({ error: "Impossible d’ouvrir la session Intégrations." }, { status: 400 });
  }
}

export async function DELETE() {
  await clearIntegrationSession();
  return NextResponse.json({ authorized: false });
}
