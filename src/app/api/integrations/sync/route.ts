import { NextResponse } from "next/server";
import { hasIntegrationSession } from "@/lib/integrations-auth";
import { syncConnectedAccounts } from "@/lib/integration-sync";

export const dynamic = "force-dynamic";
export const maxDuration = 300;

async function run() {
  try {
    const result = await syncConnectedAccounts();
    return NextResponse.json({ success: true, ...result });
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "La synchronisation a échoué." }, { status: 502 });
  }
}

export async function POST() {
  if (!(await hasIntegrationSession())) return NextResponse.json({ error: "Accès au workspace requis." }, { status: 401 });
  return run();
}

export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret || request.headers.get("authorization") !== "Bearer " + secret) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }
  return run();
}
