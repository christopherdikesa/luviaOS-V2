import { nuiteeRequest } from "@/lib/nuitee";

type RawPlace = {
  placeId?: string;
  displayName?: string;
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
    const search = new URLSearchParams({
      textQuery: query,
      language: "fr",
      type: "locality,airport,hotel,lodging,establishment,point_of_interest",
    });
    const response = await nuiteeRequest<{ data?: RawPlace[] }>("/data/places?" + search.toString());
    const options = (response.data ?? []).map(place => {
      const location = place.location ?? place.geometry?.location ?? place.coordinates ?? {};
      const lat = Number(location.lat ?? location.latitude ?? place.latitude);
      const lng = Number(location.lng ?? location.longitude ?? place.longitude);
      const types = place.types ?? (place.type ? [place.type] : []);
      const kind = types.find(type => ["hotel", "lodging", "locality", "airport", "point_of_interest"].includes(type)) ?? types[0] ?? "place";
      return {
        id: place.placeId ?? "",
        label: place.displayName ?? place.name ?? "",
        sub: place.formattedAddress ?? "",
        kind,
        lat: Number.isFinite(lat) ? lat : undefined,
        lng: Number.isFinite(lng) ? lng : undefined,
        cityName: place.cityName ?? place.city,
        countryCode: place.countryCode ?? place.country?.code,
      };
    }).filter(place => place.id && place.label);
    return Response.json(options);
  } catch {
    return Response.json({ error: "Recherche de destination indisponible." }, { status: 502 });
  }
}
