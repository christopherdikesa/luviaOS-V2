import { NextResponse } from "next/server";
import { hasIntegrationSession } from "@/lib/integrations-auth";
import { integrationStore } from "@/lib/integration-storage";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  if (!(await hasIntegrationSession())) return NextResponse.json({ error: "Accès au workspace requis." }, { status: 401 });
  const url = new URL(request.url);
  const type = url.searchParams.get("type") ?? "";
  if (!["email", "contact", "event"].includes(type)) return NextResponse.json({ error: "Type de donnée invalide." }, { status: 400 });
  try {
    const [records, state] = await Promise.all([
      integrationStore("get_records", { record_type: type, limit: 100 }) as Promise<{ records?: unknown[] }>,
      integrationStore("list_sync_state", {}) as Promise<{ states?: unknown[] }>,
    ]);
    return NextResponse.json({ records: records.records ?? [], states: state.states ?? [] });
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "Impossible de lire les données synchronisées." }, { status: 502 });
  }
}
