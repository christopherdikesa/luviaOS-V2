import { nuiteeRequest } from "@/lib/nuitee";

type FacilityTranslation = { lang?: string; facility?: string; name?: string };
type RawFacility = {
  id?: number | string;
  facilityId?: number | string;
  facility_id?: number | string;
  facilityName?: string;
  facility?: string;
  name?: string | { en?: string; fr?: string };
  description?: string;
  translations?: Record<string, string>;
  names?: Record<string, string>;
  translation?: FacilityTranslation[];
};

export const revalidate = 86400;

export async function GET() {
  try {
    const response = await nuiteeRequest<unknown>("/data/facilities");
    const root = response && typeof response === "object" ? response as Record<string, unknown> : {};
    const data = root.data;
    const dataObject = data && typeof data === "object" && !Array.isArray(data) ? data as Record<string, unknown> : {};
    const raw = Array.isArray(response) ? response
      : Array.isArray(data) ? data
      : Array.isArray(root.facilities) ? root.facilities
      : Array.isArray(dataObject.facilities) ? dataObject.facilities
      : Array.isArray(root.items) ? root.items
      : [];
    const facilities = (raw as RawFacility[]).map(item => {
      const french = item.translation?.find(entry => entry.lang?.toLowerCase() === "fr");
      const name = french?.facility ?? french?.name ??
        item.translations?.fr ?? item.names?.fr ??
        (typeof item.name === "string" ? item.name : item.name?.fr ?? item.name?.en) ??
        item.facility ?? item.facilityName ?? item.description ?? "";
      return { id: Number(item.facility_id ?? item.facilityId ?? item.id), name };
    }).filter(item => Number.isInteger(item.id) && item.id > 0 && item.name);

    return Response.json(facilities, {
      headers: { "Cache-Control": "public, s-maxage=86400, stale-while-revalidate=604800" },
    });
  } catch (error) {
    return Response.json({ error: error instanceof Error ? error.message : "Catalogue indisponible." }, { status: 502 });
  }
}
