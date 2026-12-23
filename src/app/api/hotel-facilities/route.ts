import { nuiteeRequest } from "@/lib/nuitee";

type RawFacility = {
  id?: number | string;
  facilityId?: number | string;
  facility_id?: number | string;
  name?: string;
  facilityName?: string;
  description?: string;
  translations?: Record<string, string>;
  names?: Record<string, string>;
};

export const revalidate = 86400;

export async function GET() {
  try {
    const response = await nuiteeRequest<{ data?: RawFacility[]; facilities?: RawFacility[] }>("/data/facilities?language=fr");
    const rows = response.data ?? response.facilities ?? [];
    const facilities = rows.map(item => ({
      id: Number(item.facilityId ?? item.facility_id ?? item.id),
      name: item.translations?.fr ?? item.names?.fr ?? item.name ?? item.facilityName ?? item.description ?? "",
    })).filter(item => Number.isInteger(item.id) && item.id > 0 && item.name);
    return Response.json(facilities, { headers: { "Cache-Control": "public, s-maxage=86400, stale-while-revalidate=604800" } });
  } catch (error) {
    return Response.json({ error: error instanceof Error ? error.message : "Catalogue indisponible." }, { status: 502 });
  }
}
