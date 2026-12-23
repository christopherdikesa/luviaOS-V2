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

export async function GET(req: Request) {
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
    const facilities = (raw as RawFacility[]).map(item => ({
      id: Number(item.facilityId ?? item.facility_id ?? item.id),
      name: item.translations?.fr ?? item.names?.fr ??
        (typeof item.name === "string" ? item.name : item.name?.fr ?? item.name?.en) ??
        item.facilityName ?? item.description ?? "",
    })).filter(item => Number.isInteger(item.id) && item.id > 0 && item.name);

    if (new URL(req.url).searchParams.get("debug") === "1") {
      const summarize = (value: unknown): unknown => {
        if (Array.isArray(value)) return { type: "array", length: value.length, sample: value.slice(0, 3).map(summarize) };
        if (value && typeof value === "object") {
          const obj = value as Record<string, unknown>;
          return Object.fromEntries(Object.entries(obj).slice(0, 20).map(([key, child]) => [key,
            child && typeof child === "object" ? summarize(child) : typeof child === "string" ? child.slice(0, 100) : child
          ]));
        }
        return value;
      };
      return Response.json({ rootKeys: Object.keys(root), dataType: Array.isArray(data) ? "array" : typeof data, data: summarize(data), rootSample: summarize(root.facilities ?? root.items), parsedCount: facilities.length });
    }

    return Response.json(facilities, { headers: { "Cache-Control": "public, s-maxage=86400, stale-while-revalidate=604800" } });
  } catch (error) {
    return Response.json({ error: error instanceof Error ? error.message : "Catalogue indisponible." }, { status: 502 });
  }
}
