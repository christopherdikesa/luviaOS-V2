import { nuiteeRequest } from "@/lib/nuitee";

type RawFacility = {
  id?: number | string;
  facilityId?: number | string;
  facility_id?: number | string;
  facilityName?: string;
  name?: string | { en?: string; fr?: string };
  description?: string;
  translations?: Record<string, string>;
  names?: Record<string, string>;
};

export const revalidate = 86400;

export async function GET() {
  try {
    const response = await nuiteeRequest<unknown>("/data/facilities");
    const root = response && typeof response === "object" ? response as Record<string, unknown> : {};
    const raw = Array.isArray(response) ? response : Array.isArray(root.data) ? root.data : Array.isArray(root.facilities) ? root.facilities : [];
    const facilities = (raw as RawFacility[]).map(item => ({
      id: Number(item.facilityId ?? item.facility_id ?? item.id),
      name: item.translations?.fr ?? item.names?.fr ??
        (typeof item.name === "string" ? item.name : item.name?.fr ?? item.name?.en) ??
        item.facilityName ?? item.description ?? "",
    })).filter(item => Number.isInteger(item.id) && item.id > 0 && item.name);
    return Response.json(facilities, { headers: { "Cache-Control": "public, s-maxage=86400, stale-while-revalidate=604800" } });
  } catch (error) {
    return Response.json({ error: error instanceof Error ? error.message : "Catalogue indisponible." }, { status: 502 });
  }
}
