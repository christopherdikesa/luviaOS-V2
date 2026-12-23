import { HotelSearchForm, type HotelSearchInitial } from "@/components/HotelSearchForm";
import { HotelResults, type HotelResult } from "@/components/HotelResults";
import { nuiteeRequest } from "@/lib/nuitee";

export const dynamic = "force-dynamic";

type Q = Record<string, string | string[] | undefined>;
type Room = { adults: number; children: number[] };
type Rate = {
  offerId: string;
  offerRetailRate?: { amount: number; currency: string };
  rates?: {
    name?: string;
    boardName?: string;
    cancellationPolicies?: { refundableTag?: string };
  }[];
};
type HotelData = {
  hotelId: string;
  roomTypes?: Rate[];
};
type HotelInfo = {
  id: string;
  name: string;
  main_photo?: string;
  address?: string;
  rating?: number;
  starRating?: number;
  stars?: number;
  city?: string;
  latitude?: number;
  longitude?: number;
  location?: { latitude?: number; longitude?: number };
};
type RatesResponse = { data?: HotelData[]; hotels?: HotelInfo[] };
type Loaded = { rows: HotelResult[]; hasMore: boolean; nextHref: string };

const one = (value: string | string[] | undefined) => Array.isArray(value) ? value[0] ?? "" : value ?? "";
const many = (value: string | string[] | undefined) => Array.isArray(value) ? value : value !== undefined ? [value] : [];
const dateOk = (value: string) => /^\d{4}-\d{2}-\d{2}$/.test(value) && !Number.isNaN(Date.parse(value + "T00:00:00Z")) && new Date(value + "T00:00:00Z").toISOString().slice(0, 10) === value;
const shiftDate = (value: string, offset: number) => {
  const date = new Date(value + "T12:00:00Z");
  date.setUTCDate(date.getUTCDate() + offset);
  return date.toISOString().slice(0, 10);
};
const nightsBetween = (start: string, end: string) => Math.round((Date.parse(end + "T00:00:00Z") - Date.parse(start + "T00:00:00Z")) / 86400000);
const distanceKm = (lat1: number, lon1: number, lat2: number, lon2: number) => {
  const radians = (degrees: number) => degrees * Math.PI / 180;
  const dLat = radians(lat2 - lat1), dLon = radians(lon2 - lon1);
  const a = Math.sin(dLat / 2) ** 2 + Math.cos(radians(lat1)) * Math.cos(radians(lat2)) * Math.sin(dLon / 2) ** 2;
  return 6371 * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
};

function parseOccupancies(q: Q): Room[] {
  const count = Math.max(1, Math.min(8, Number(one(q.roomCount) || 1)));
  const rooms = Array.from({ length: count }, (_, index) => {
    const adultsValue = one(q["room" + index + "Adults"]) || (index === 0 ? one(q.adults) : "2");
    const adults = Number(adultsValue || 2);
    const children = many(q["room" + index + "ChildAge"]).map(value => value.trim() === "" ? Number.NaN : Number(value));
    if (!Number.isInteger(adults) || adults < 1 || adults > 8) throw new Error("Chaque chambre doit contenir entre 1 et 8 adultes.");
    if (children.some(age => !Number.isInteger(age) || age < 0 || age > 17)) throw new Error("L'âge de chaque enfant doit être compris entre 0 et 17 ans.");
    return { adults, children };
  });
  return rooms;
}

function detailsUrl(q: Q, checkin: string, checkout: string, sessionId?: string) {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(q)) {
    if (Array.isArray(value)) value.forEach(item => params.append(key, item));
    else if (value !== undefined) params.set(key, value);
  }
  params.set("checkin", checkin);
  params.set("checkout", checkout);
  params.set("flexDays", "0");
  if (sessionId) params.set("sessionId", sessionId);
  return params;
}

async function search(q: Q): Promise<Loaded> {
  const placeId = one(q.place);
  const placeLabel = one(q.placeLabel);
  const placeKind = one(q.placeKind);
  const latitude = Number(one(q.placeLat));
  const longitude = Number(one(q.placeLng));
  const hasCoordinates = Number.isFinite(latitude) && Number.isFinite(longitude) && one(q.placeLat) !== "" && one(q.placeLng) !== "";
  const aiSearch = one(q.aiSearch).trim();
  const businessTrip = one(q.businessTrip) === "1";
  const semanticSearch = [aiSearch, businessTrip ? "business-friendly hotel with reliable Wi-Fi, early breakfast and business services" : ""].filter(Boolean).join(", ");
  if (!placeId && !hasCoordinates) throw new Error("Choisissez une destination ou utilisez « Autour de moi ».");

  const checkin = one(q.checkin);
  const checkout = one(q.checkout);
  if (!dateOk(checkin) || !dateOk(checkout) || checkout <= checkin) throw new Error("Choisissez une date d'arrivée et une date de départ valides.");
  const nights = nightsBetween(checkin, checkout);
  if (nights < 1 || nights > 90) throw new Error("La durée du séjour doit être comprise entre 1 et 90 nuits.");

  const occupancies = parseOccupancies(q);
  const currency = one(q.currency).toUpperCase() || "USD";
  const guestNationality = one(q.nat).toUpperCase() || "CD";
  if (!/^[A-Z]{3}$/.test(currency) || !/^[A-Z]{2}$/.test(guestNationality)) throw new Error("Vérifiez la devise et la nationalité du voyageur.");

  const stars = many(q.starRating).map(Number).filter(value => [1, 2, 3, 4, 5].includes(value));
  const facilityIds = many(q.facility).map(Number).filter(value => Number.isInteger(value) && value > 0);
  const minRating = Number(one(q.minRating));
  const minReviewsCount = Number(one(q.minReviewsCount));
  const maxPrice = Number(one(q.maxPrice));
  const sortBy = ["top_picks", "price", "revenue"].includes(one(q.sortBy)) ? one(q.sortBy) : "top_picks";
  const page = Math.max(0, Math.min(100, Number(one(q.page) || 0)));
  const limit = 30;
  const flexDays = [0, 1, 3].includes(Number(one(q.flexDays))) ? Number(one(q.flexDays)) : 0;

  let searchLatitude = hasCoordinates ? latitude : NaN;
  let searchLongitude = hasCoordinates ? longitude : NaN;
  let searchCity = one(q.placeCity);
  let searchCountry = one(q.placeCountry).toUpperCase();
  if (!hasCoordinates && placeId) {
    const placeDetails = await nuiteeRequest<{ data?: { cityName?: string; city?: string; countryCode?: string; country?: { code?: string }; latitude?: number; longitude?: number; location?: { lat?: number; lng?: number; latitude?: number; longitude?: number }; geometry?: { location?: { lat?: number; lng?: number; latitude?: number; longitude?: number } } } }>("/data/places/" + encodeURIComponent(placeId) + "?language=fr").catch(() => null);
    const detail = placeDetails?.data;
    const location = detail?.location ?? detail?.geometry?.location ?? {};
    searchLatitude = Number(location.lat ?? location.latitude ?? detail?.latitude);
    searchLongitude = Number(location.lng ?? location.longitude ?? detail?.longitude);
    searchCity = searchCity || detail?.cityName || detail?.city || "";
    searchCountry = searchCountry || detail?.countryCode || detail?.country?.code || "";
  }

  const dateOffsets = [0];
  for (let step = 1; step <= flexDays; step++) dateOffsets.push(-step, step);
  const today = new Date().toISOString().slice(0, 10);
  const datePairs = dateOffsets
    .map(offset => ({ checkin: shiftDate(checkin, offset), checkout: shiftDate(checkout, offset) }))
    .filter(pair => pair.checkin >= today);

  const requests = datePairs.map(async pair => {
    const baseSessionId = one(q.sessionId).trim();
    const requestSessionId = baseSessionId ? baseSessionId.slice(0, 25) + "-" + pair.checkin.replace(/-/g, "") + "-" + pair.checkout.replace(/-/g, "") : "";
    const body: Record<string, unknown> = {
      checkin: pair.checkin,
      checkout: pair.checkout,
      occupancies: occupancies.map(room => ({ adults: room.adults, ...(room.children.length ? { children: room.children } : {}) })),
      guestNationality,
      currency,
      limit,
      offset: page * limit,
      timeout: 12,
      maxRatesPerHotel: 1,
      includeHotelData: true,
      sort: [{ field: sortBy, direction: sortBy === "price" ? "ascending" : "descending" }],
      ...(requestSessionId ? { sessionId: requestSessionId } : {}),
    };

    if (!semanticSearch && (placeKind === "hotel" || placeKind === "lodging")) body.hotelName = placeLabel;
    if (one(q.refundableRatesOnly) === "1" || one(q.refundableRatesOnly) === "true") body.refundableRatesOnly = true;
    if (one(q.boardType)) body.boardType = one(q.boardType);
    if (stars.length) body.starRating = stars;
    if (Number.isFinite(minRating) && minRating > 0) body.minRating = minRating;
    if (Number.isInteger(minReviewsCount) && minReviewsCount > 0) body.minReviewsCount = minReviewsCount;
    if (facilityIds.length) body.facilities = facilityIds;
    if (one(q.advancedAccessibilityOnly) === "1") body.advancedAccessibilityOnly = true;
    const loyaltyProgram = one(q.loyaltyProgram).trim();
    const loyaltyMembershipId = one(q.loyaltyMembershipId).trim();
    if (loyaltyProgram) body.loyaltyProgram = loyaltyProgram;
    if (loyaltyProgram && loyaltyMembershipId) body.loyaltyProgramDetails = [{ programId: loyaltyProgram, membershipId: loyaltyMembershipId }];

    if (semanticSearch) {
      body.aiSearch = semanticSearch + (placeLabel && placeKind !== "coordinates" ? " in " + placeLabel : "");
      if (Number.isFinite(searchLatitude) && Number.isFinite(searchLongitude)) {
        body.latitude = searchLatitude;
        body.longitude = searchLongitude;
        body.radius = Number(one(q.radius)) || 15000;
      } else if (searchCity && searchCountry) {
        body.cityName = searchCity;
        body.countryCode = searchCountry;
      }
    } else if (hasCoordinates) {
      body.latitude = latitude;
      body.longitude = longitude;
      body.radius = Number(one(q.radius)) || 15000;
    } else {
      body.placeId = placeId;
    }

    return { pair, response: await nuiteeRequest<RatesResponse>("/hotels/rates", body) };
  });

  const settled = await Promise.allSettled(requests);
  const fulfilled = settled.filter((item): item is PromiseFulfilledResult<{ pair: { checkin: string; checkout: string }; response: RatesResponse }> => item.status === "fulfilled");
  if (!fulfilled.length) {
    const firstError = settled.find(item => item.status === "rejected");
    throw firstError && firstError.status === "rejected" && firstError.reason instanceof Error
      ? firstError.reason
      : new Error("Nuitée n'a retourné aucun tarif.");
  }

  const bestByHotel = new Map<string, HotelResult>();
  let hasMore = false;
  for (const item of fulfilled) {
    const { pair, response } = item.value;
    const hotels = new Map((response.hotels ?? []).map(hotel => [hotel.id, hotel]));
    const data = response.data ?? [];
    if (data.length >= limit) hasMore = true;
    for (const hotelRates of data) {
      const hotel = hotels.get(hotelRates.hotelId);
      const offer = (hotelRates.roomTypes ?? [])
        .filter(room => typeof room.offerRetailRate?.amount === "number")
        .sort((a, b) => a.offerRetailRate!.amount - b.offerRetailRate!.amount)[0];
      const price = offer?.offerRetailRate?.amount;
      const rate = offer?.rates?.[0];
      if (!offer || typeof price !== "number") continue;
      if (Number.isFinite(maxPrice) && maxPrice > 0 && price > maxPrice) continue;

      const baseSessionId = one(q.sessionId).trim();
      const resultSessionId = baseSessionId ? baseSessionId.slice(0, 25) + "-" + pair.checkin.replace(/-/g, "") + "-" + pair.checkout.replace(/-/g, "") : "";
      const params = detailsUrl(q, pair.checkin, pair.checkout, resultSessionId);
      const href = "/hotels/" + encodeURIComponent(hotelRates.hotelId) + "?" + params.toString();
      const hotelLatitude = Number(hotel?.latitude ?? hotel?.location?.latitude);
      const hotelLongitude = Number(hotel?.longitude ?? hotel?.location?.longitude);
      const centerDistance = Number.isFinite(searchLatitude) && Number.isFinite(searchLongitude) &&
        Number.isFinite(hotelLatitude) && Number.isFinite(hotelLongitude)
        ? distanceKm(searchLatitude, searchLongitude, hotelLatitude, hotelLongitude)
        : undefined;
      const hotelResult: HotelResult = {
        hotelId: hotelRates.hotelId,
        title: hotel?.name ?? hotelRates.hotelId,
        address: [hotel?.address, hotel?.city].filter(Boolean).join(", "),
        image: hotel?.main_photo,
        rating: typeof hotel?.rating === "number" ? hotel.rating : undefined,
        stars: typeof (hotel?.starRating ?? hotel?.stars) === "number" ? (hotel?.starRating ?? hotel?.stars) : undefined,
        distanceKm: centerDistance,
        roomName: rate?.name ?? "Chambre disponible",
        board: rate?.boardName ?? "",
        refundable: rate?.cancellationPolicies?.refundableTag === "RFN",
        price,
        currency: offer.offerRetailRate!.currency || currency,
        pricePerNight: price / nights,
        nights,
        href,
        detail: (rate?.name ?? "Chambre") + " · " + (rate?.boardName ?? "Repas selon tarif") + " · " + pair.checkin + " au " + pair.checkout + " · " + nights + (nights > 1 ? " nuits" : " nuit"),
      };
      const existing = bestByHotel.get(hotelRates.hotelId);
      if (!existing || hotelResult.price < existing.price) bestByHotel.set(hotelRates.hotelId, hotelResult);
    }
  }

  const rows = [...bestByHotel.values()];
  if (sortBy === "price") rows.sort((a, b) => a.price - b.price);
  else rows.sort((a, b) => (b.rating ?? 0) - (a.rating ?? 0) || a.price - b.price);
  const nextParams = new URLSearchParams();
  for (const [key, value] of Object.entries(q)) {
    if (Array.isArray(value)) value.forEach(item => nextParams.append(key, item));
    else if (value !== undefined) nextParams.set(key, value);
  }
  nextParams.set("page", String(page + 1));
  return { rows: rows.slice(0, 60), hasMore, nextHref: "/hotels?" + nextParams.toString() };
}

export default async function Page({ searchParams }: { searchParams: Promise<Q> }) {
  const q = await searchParams;
  const occupancies = (() => {
    try { return parseOccupancies(q); }
    catch { return [{ adults: 2, children: [] }]; }
  })();
  const initial: HotelSearchInitial = {
    place: one(q.place),
    placeLabel: one(q.placeLabel),
    placeKind: one(q.placeKind),
    placeLat: one(q.placeLat),
    placeLng: one(q.placeLng),
    placeCity: one(q.placeCity),
    placeCountry: one(q.placeCountry),
    radius: one(q.radius) || "15000",
    checkin: one(q.checkin),
    checkout: one(q.checkout),
    occupancies,
    nat: one(q.nat) || "CD",
    currency: one(q.currency) || "USD",
    refundableRatesOnly: ["1", "true"].includes(one(q.refundableRatesOnly)),
    boardType: one(q.boardType),
    starRating: many(q.starRating).map(Number).filter(value => Number.isFinite(value)),
    minRating: one(q.minRating),
    minReviewsCount: one(q.minReviewsCount),
    maxPrice: one(q.maxPrice),
    sortBy: one(q.sortBy) || "top_picks",
    flexDays: one(q.flexDays) || "0",
    sessionId: one(q.sessionId),
    businessTrip: one(q.businessTrip) === "1",
    aiSearch: one(q.aiSearch),
    loyaltyProgram: one(q.loyaltyProgram),
    loyaltyMembershipId: one(q.loyaltyMembershipId),
    facilityIds: many(q.facility).map(Number).filter(value => Number.isInteger(value)),
    advancedAccessibilityOnly: one(q.advancedAccessibilityOnly) === "1",
  };

  const hasDestination = Boolean(initial.place || (initial.placeLat && initial.placeLng));
  const shouldSearch = hasDestination && dateOk(initial.checkin) && dateOk(initial.checkout) && initial.checkout > initial.checkin;
  const hasAnyQuery = Object.keys(q).length > 0;
  return <main className="page">
    <header><div><h1>Hôtels</h1><p>Comparez les disponibilités et tarifs en temps réel.</p></div></header>
    <HotelSearchForm initial={initial}/>
    {shouldSearch ? <HotelResults load={() => search(q)}/> : <p className="empty">{hasAnyQuery ? "Complétez la destination et les dates pour afficher les tarifs." : "Choisissez une destination, vos dates et la composition de chaque chambre."}</p>}
  </main>;
}
