import { FlightSearchForm, type FlightSearchInitial, type FlightLegInput } from "@/components/FlightSearchForm";
import { Results, type Result } from "@/components/Results";
import { nuiteeRequest } from "@/lib/nuitee";

export const dynamic = "force-dynamic";

type Q = Record<string, string | string[] | undefined>;
type SearchLeg = { origin: string; destination: string; date: string; direction?: "OUTBOUND" | "INBOUND" };
type Offer = { offerId: string; pricing?: { display?: { total?: number; currency?: string } } };
type Carrier = { marketingCode?: string; marketingName?: string; marketingLogo?: string };
type Segment = {
  originCode: string;
  destinationCode: string;
  originName?: string;
  destinationName?: string;
  departureTime: string;
  arrivalTime?: string;
  carrier?: Carrier;
  flight?: { marketingNumber?: string };
  stopCount?: number;
  stops?: { airportCode?: string; airportName?: string }[];
};
type Journey = { cheapestOffer?: Offer; offers?: Offer[]; segments?: Segment[] };
type RatesResponse = { data?: { journeys?: Journey[] }[] };

const one = (value: string | string[] | undefined) => Array.isArray(value) ? value[0] ?? "" : value ?? "";
const many = (value: string | string[] | undefined) => Array.isArray(value) ? value : value ? [value] : [];
const validDate = (value: string) => /^\d{4}-\d{2}-\d{2}$/.test(value) && !Number.isNaN(Date.parse(value + "T00:00:00Z")) && new Date(value + "T00:00:00Z").toISOString().slice(0, 10) === value;
const time = (value?: string) => value && value.length >= 16 ? value.slice(11, 16) : "—";
const dateTime = (value?: string) => value ? value.slice(0, 16).replace("T", " ") : "heure non communiquée";
const logoUrl = (value?: string) => {
  if (!value) return undefined;
  if (/^https?:\/\//i.test(value)) return value;
  return "https://production.nuitee.flights" + (value.startsWith("/") ? value : "/" + value);
};

function requestLegs(q: Q, tripType: string): SearchLeg[] {
  if (tripType === "multi-city") {
    const count = Number(one(q.legCount));
    if (!Number.isInteger(count) || count < 2 || count > 6) throw new Error("Un trajet multi-city doit contenir entre 2 et 6 segments.");
    const legs: SearchLeg[] = [];
    for (let index = 0; index < count; index++) {
      const origin = one(q["leg" + index + "From"]).trim().toUpperCase();
      const destination = one(q["leg" + index + "To"]).trim().toUpperCase();
      const date = one(q["leg" + index + "Date"]);
      if (!/^[A-Z]{3}$/.test(origin) || !/^[A-Z]{3}$/.test(destination) || origin === destination || !validDate(date)) {
        throw new Error("Complétez les aéroports et la date de chaque segment multi-city.");
      }
      if (index && date < legs[index - 1].date) throw new Error("Les dates du multi-city doivent suivre l’ordre du voyage.");
      legs.push({ origin, destination, date });
    }
    return legs;
  }

  const origin = one(q.from).trim().toUpperCase();
  const destination = one(q.to).trim().toUpperCase();
  const date = one(q.date);
  if (!/^[A-Z]{3}$/.test(origin) || !/^[A-Z]{3}$/.test(destination) || origin === destination || !validDate(date)) {
    throw new Error("Choisissez deux aéroports différents et une date de départ valide.");
  }
  if (tripType === "round-trip") {
    const returnDate = one(q.returnDate) || one(q.back);
    if (!validDate(returnDate) || returnDate <= date) throw new Error("La date de retour doit être postérieure à la date de départ.");
    return [
      { origin, destination, date, direction: "OUTBOUND" },
      { origin: destination, destination: origin, date: returnDate, direction: "INBOUND" },
    ];
  }
  return [{ origin, destination, date }];
}

async function search(q: Q): Promise<Result[]> {
  const tripType = one(q.tripType) || (one(q.back) || one(q.returnDate) ? "round-trip" : "one-way");
  const legs = requestLegs(q, tripType);
  const adults = Number(one(q.adults) || 1);
  const children = Number(one(q.children) || 0);
  const infants = Number(one(q.infants) || 0);
  if (!Number.isInteger(adults) || adults < 1 || adults > 9 || !Number.isInteger(children) || children < 0 || !Number.isInteger(infants) || infants < 0) {
    throw new Error("Vérifiez le nombre de voyageurs.");
  }

  const childAges = many(q.childAge).map(Number);
  const infantAges = many(q.infantAge).map(Number);
  if (children > 0 && childAges.length !== children) throw new Error("Indiquez l’âge de chaque enfant (2 à 11 ans).");
  if (childAges.some(age => !Number.isInteger(age) || age < 2 || age > 11)) throw new Error("L’âge des enfants doit être compris entre 2 et 11 ans.");
  if (infants > 0 && infantAges.length !== infants) throw new Error("Indiquez l’âge de chaque bébé (0 ou 1 an).");
  if (infantAges.some(age => !Number.isInteger(age) || age < 0 || age > 1)) throw new Error("L’âge des bébés doit être de 0 ou 1 an.");

  const currency = one(q.currency).toUpperCase() || "USD";
  const country = one(q.country).toUpperCase() || "CD";
  const cabinClass = one(q.cabinClass).toUpperCase() || "ECONOMY";
  const allowedCabins = ["ECONOMY", "PREMIUM_ECONOMY", "BUSINESS", "FIRST"];
  if (!/^[A-Z]{3}$/.test(currency) || !/^[A-Z]{2}$/.test(country) || !allowedCabins.includes(cabinClass)) {
    throw new Error("La devise, le pays de vente ou la classe de cabine est invalide.");
  }

  const body = {
    legs,
    adults,
    children,
    infants,
    ...(children ? { childrenAges: childAges } : {}),
    ...(infants ? { infantAges } : {}),
    cabinClass,
    currency,
    country,
    sort: { sortBy: "price", sortOrder: "asc" },
  };
  const json = await nuiteeRequest<RatesResponse>("/flights/rates", body);
  const journeys = json.data?.[0]?.journeys ?? [];

  return journeys.flatMap(journey => {
    const segments = journey.segments ?? [];
    const cheapest = journey.cheapestOffer ?? [...(journey.offers ?? [])].sort((a, b) => (a.pricing?.display?.total ?? Infinity) - (b.pricing?.display?.total ?? Infinity))[0];
    const price = cheapest?.pricing?.display?.total;
    const resultCurrency = cheapest?.pricing?.display?.currency ?? currency;
    if (!cheapest?.offerId || typeof price !== "number" || !segments.length) return [];

    const carrierMap = new Map<string, { code: string; name: string; logo?: string }>();
    for (const segment of segments) {
      const code = segment.carrier?.marketingCode ?? "";
      const name = segment.carrier?.marketingName ?? (code ? code : "Compagnie à confirmer");
      const key = code || name;
      if (!carrierMap.has(key)) carrierMap.set(key, { code, name, logo: logoUrl(segment.carrier?.marketingLogo) });
    }
    const airlines = [...carrierMap.values()];
    const first = segments[0];
    const last = segments[segments.length - 1];
    const technicalStops = segments.reduce((total, segment) => total + (segment.stopCount ?? 0), 0);
    const stops = Math.max(0, segments.length - legs.length) + technicalStops;
    const route = legs.map(leg => leg.origin + " – " + leg.destination).join(" · ");
    const passengerSummary = [
      adults + (adults > 1 ? " adultes" : " adulte"),
      ...(children ? [children + (children > 1 ? " enfants" : " enfant")] : []),
      ...(infants ? [infants + (infants > 1 ? " bébés" : " bébé")] : []),
    ].join(" · ");
    const dates = legs.map(leg => leg.date).join(" → ");
    const more = segments.map(segment => {
      const airline = segment.carrier?.marketingName ?? segment.carrier?.marketingCode ?? "Compagnie non communiquée";
      const flightNo = segment.flight?.marketingNumber ? " " + segment.flight.marketingNumber : "";
      const routeName = (segment.originName ?? segment.originCode) + " → " + (segment.destinationName ?? segment.destinationCode);
      const stopNames = (segment.stops ?? []).map(stop => stop.airportName ?? stop.airportCode).filter(Boolean);
      return airline + flightNo + " · " + routeName + " · départ " + dateTime(segment.departureTime) + " · arrivée " + dateTime(segment.arrivalTime) + (stopNames.length ? " · escale technique " + stopNames.join(", ") : "");
    });

    const durationMinutes = segments.reduce((total, segment) => {
      const start = Date.parse(segment.departureTime);
      const end = Date.parse(segment.arrivalTime ?? "");
      return Number.isFinite(start) && Number.isFinite(end) && end >= start
        ? total + Math.round((end - start) / 60000)
        : total;
    }, 0);
    const departureTimestamp = Date.parse(first.departureTime);
    return [{
      id: cheapest.offerId,
      title: route + " · " + (airlines.map(airline => airline.name).join(" / ") || "Vol disponible"),
      detail: (tripType === "round-trip" ? "Aller-retour" : tripType === "multi-city" ? "Multi-city" : "Aller simple") + " · " + dates + " · " + passengerSummary,
      leg: {
        airline: airlines.map(airline => airline.name).join(" / ") || "Compagnie à confirmer",
        dep: time(first.departureTime),
        from: first.originCode,
        arr: time(last.arrivalTime),
        to: last.destinationCode,
        stops: stops === 0 ? "Direct" : stops + (stops > 1 ? " escales" : " escale"),
      },
      airlines,
      airlineCodes: airlines.map(airline => airline.code).filter(Boolean),
      stopsCount: stops,
      durationMinutes: durationMinutes > 0 ? durationMinutes : undefined,
      departureTimestamp: Number.isFinite(departureTimestamp) ? departureTimestamp : undefined,
      more,
      price,
      currency: resultCurrency,
    }];
  }).sort((a, b) => a.price - b.price);
}

export default async function Page({ searchParams }: { searchParams: Promise<Q> }) {
  const q = await searchParams;
  const tripTypeValue = one(q.tripType);
  const tripType: FlightSearchInitial["tripType"] =
    tripTypeValue === "multi-city" ? "multi-city" :
    tripTypeValue === "round-trip" || one(q.back) || one(q.returnDate) ? "round-trip" : "one-way";
  const count = Math.max(2, Math.min(6, Number(one(q.legCount) || 2)));
  const legs: FlightLegInput[] = Array.from({ length: count }, (_, index) => ({
    from: one(q["leg" + index + "From"]),
    to: one(q["leg" + index + "To"]),
    date: one(q["leg" + index + "Date"]),
    fromLabel: one(q["leg" + index + "FromLabel"]),
    toLabel: one(q["leg" + index + "ToLabel"]),
  }));
  const initial: FlightSearchInitial = {
    tripType,
    from: one(q.from),
    to: one(q.to),
    fromLabel: one(q.fromLabel),
    toLabel: one(q.toLabel),
    date: one(q.date),
    returnDate: one(q.returnDate) || one(q.back),
    adults: Math.max(1, Number(one(q.adults) || 1)),
    children: Math.max(0, Number(one(q.children) || 0)),
    infants: Math.max(0, Number(one(q.infants) || 0)),
    childAges: many(q.childAge).map(Number),
    infantAges: many(q.infantAge).map(Number),
    cabinClass: one(q.cabinClass) || "ECONOMY",
    currency: one(q.currency) || "USD",
    country: one(q.country) || "CD",
    legs,
  };

  let shouldSearch = false;
  if (tripType === "multi-city") {
    shouldSearch = legs.length >= 2 && legs.every(leg => leg.from && leg.to && validDate(leg.date));
  } else {
    shouldSearch = Boolean(initial.from && initial.to && validDate(initial.date)) &&
      (tripType !== "round-trip" || validDate(initial.returnDate));
  }

  return <main className="page">
    <header><h1>Recherche de vols</h1></header>
    <FlightSearchForm initial={initial}/>
    {shouldSearch ? <Results load={() => search(q)} passengerCount={initial.adults + initial.children + initial.infants} passengerTypes={[...Array(initial.adults).fill(0), ...Array(initial.children).fill(1), ...Array(initial.infants).fill(2)]}/> : <p className="empty">Choisissez le type de voyage, les aéroports, les dates et les voyageurs pour rechercher les tarifs en direct de Nuitée.</p>}
  </main>;
}
