import { nuiteeRequest } from "@/lib/nuitee";

type RawPlace = {
  placeId?: string;
  displayName?: string | { text?: string };
  name?: string;
  formattedAddress?: string;
  types?: string[];
  type?: string;
  cityName?: string;
  city?: string;
  countryCode?: string;
  country?: { code?: string };
  latitude?: number;
  longitude?: number;
  location?: { lat?: number; lng?: number; latitude?: number; longitude?: number };
  geometry?: { location?: { lat?: number; lng?: number; latitude?: number; longitude?: number } };
  coordinates?: { lat?: number; lng?: number; latitude?: number; longitude?: number };
};

export async function GET(req: Request) {
  const params = new URL(req.url).searchParams;
  const query = params.get("q")?.trim() ?? "";
  if (query.length < 2) return Response.json([]);
  try {
    const search = new URLSearchParams({ textQuery: query, language: "fr" });
    const response = await nuiteeRequest<unknown>("/data/places?" + search.toString());
    const root = response && typeof response === "object" ? response as Record<string, unknown> : {};
    const raw = Array.isArray(response) ? response : Array.isArray(root.data) ? root.data : Array.isArray(root.places) ? root.places : [];
    const options = (raw as RawPlace[]).map(place => {
      const location = place.location ?? place.geometry?.location ?? place.coordinates ?? {};
      const lat = Number(location.lat ?? location.latitude ?? place.latitude);
      const lng = Number(location.lng ?? location.longitude ?? place.longitude);
      const types = place.types ?? (place.type ? [place.type] : []);
      const name = typeof place.displayName === "string" ? place.displayName : place.displayName?.text;
      const kind = types.find(type => ["hotel", "lodging", "locality", "airport", "point_of_interest"].includes(type)) ?? types[0] ?? "place";
      return {
        id: place.placeId ?? "",
        label: name ?? place.name ?? "",
        sub: place.formattedAddress ?? "",
        kind,
        lat: Number.isFinite(lat) ? lat : undefined,
        lng: Number.isFinite(lng) ? lng : undefined,
        cityName: place.cityName ?? place.city,
        countryCode: place.countryCode ?? place.country?.code,
      };
    }).filter(place => place.id && place.label);
    return Response.json(options);
  } catch (error) {
    return Response.json({ error: error instanceof Error ? error.message : "Recherche de destination indisponible." }, { status: 502 });
  }
}
