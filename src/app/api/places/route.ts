import { nuiteeRequest } from "@/lib/nuitee";
import { getCurrentUser } from "@/lib/supabase";

export async function GET(req: Request) {
  if (!await getCurrentUser()) return Response.json({ error: "Unauthorized" }, { status: 401 });
  const q = new URL(req.url).searchParams.get("q")?.trim() ?? "";
  if (q.length < 2) return Response.json([]);
  try {
    const j = await nuiteeRequest<{ data?: { placeId: string; displayName: string; formattedAddress?: string }[] }>(`/data/places?textQuery=${encodeURIComponent(q)}&language=fr`);
    return Response.json((j.data ?? []).map(p => ({ id: p.placeId, label: p.displayName, sub: p.formattedAddress ?? "" })));
  } catch { return Response.json({ error: true }, { status: 502 }); }
}
