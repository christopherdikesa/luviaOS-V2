import { NextResponse } from "next/server";
import { nuiteeRequest } from "@/lib/nuitee";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

type CityInput = { city: string; countryCode: string };
type MatrixCell = {
  price?: number;
  currency?: string;
  outboundDate?: string;
  departureDate?: string;
  date?: string;
  returnDate?: string;
  outboundOffset?: number;
  returnOffset?: number;
  success?: boolean;
  status?: string;
};
type MatrixResponse = {
  cells?: MatrixCell[];
  cheapest?: { price?: number; currency?: string; outboundDate?: string; returnDate?: string } | null;
  currency?: string;
};
type FlightResponse = {
  data?: { journeys?: {
    cheapestOffer?: { pricing?: { display?: { total?: number; currency?: string } } };
    offers?: { pricing?: { display?: { total?: number; currency?: string } } }[];
  }[] }[];
};
type PriceCell = { date: string; returnDate?: string; price: number; currency: string; status?: string };
type DestinationResult = {
  label: string;
  code?: string;
  cells: PriceCell[];
  source: "matrix" | "live-search" | "city-index";
  error?: string;
};

const isDate = (value: unknown): value is string =>
  typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value) &&
  !Number.isNaN(Date.parse(value + "T00:00:00Z")) &&
  new Date(value + "T00:00:00Z").toISOString().slice(0, 10) === value;

const shiftDate = (date: string, offset: number) => {
  const value = new Date(date + "T12:00:00Z");
  value.setUTCDate(value.getUTCDate() + offset);
  return value.toISOString().slice(0, 10);
};

const minimum = (values: number[]) => values.length ? Math.min(...values) : null;

async function mapLimit<T, R>(items: T[], limit: number, work: (item: T) => Promise<R>): Promise<R[]> {
  const results = new Array<R>(items.length);
  let cursor = 0;
  const workers = Array.from({ length: Math.min(limit, items.length) }, async () => {
    while (true) {
      const index = cursor++;
      if (index >= items.length) return;
      results[index] = await work(items[index]);
    }
  });
  await Promise.all(workers);
  return results;
}

async function flightForDate(
  origin: string,
  destination: string,
  date: string,
  returnDate: string | undefined,
  adults: number,
  currency: string,
  country: string,
): Promise<PriceCell | null> {
  const legs = [{ origin, destination, date, direction: "OUTBOUND" as const }];
  if (returnDate) legs.push({ origin: destination, destination: origin, date: returnDate, direction: "INBOUND" as const });
  const response = await nuiteeRequest<FlightResponse>("/flights/rates", {
    legs, adults, currency, country, sort: { sortBy: "price", sortOrder: "asc" },
  });
  const prices = (response.data ?? []).flatMap(group => group.journeys ?? []).flatMap(journey => {
    const offers = [journey.cheapestOffer, ...(journey.offers ?? [])].filter(Boolean);
    return offers.map(offer => ({
      price: offer?.pricing?.display?.total,
      currency: offer?.pricing?.display?.currency,
    })).filter(item => typeof item.price === "number") as { price: number; currency?: string }[];
  });
  if (!prices.length) return null;
  prices.sort((a, b) => a.price - b.price);
  return { date, ...(returnDate ? { returnDate } : {}), price: prices[0].price, currency: prices[0].currency ?? currency, status: "live" };
}

async function flightDestination(input: {
  origin: string; destination: string; departureDate: string; returnDate?: string;
  adults: number; currency: string; country: string; flexDays: number;
}): Promise<DestinationResult> {
  const { origin, destination, departureDate, returnDate, adults, currency, country, flexDays } = input;
  const legs = [{ origin, destination, date: departureDate, direction: "OUTBOUND" as const }];
  if (returnDate) legs.push({ origin: destination, destination: origin, date: returnDate, direction: "INBOUND" as const });
  try {
    const matrix = await nuiteeRequest<MatrixResponse>("/flights/rates/matrix", {
      legs, adults, currency, country, flexDays,
    });
    const cells = (matrix.cells ?? []).flatMap((cell, index) => {
      if (typeof cell.price !== "number" || !Number.isFinite(cell.price)) return [];
      const outbound = cell.outboundDate ?? cell.departureDate ?? cell.date ??
        (typeof cell.outboundOffset === "number" ? shiftDate(departureDate, cell.outboundOffset) : "");
      const inbound = cell.returnDate ??
        (typeof cell.returnOffset === "number" && returnDate ? shiftDate(returnDate, cell.returnOffset) : undefined);
      if (!isDate(outbound)) return [];
      return [{
        date: outbound,
        ...(inbound && isDate(inbound) ? { returnDate: inbound } : {}),
        price: cell.price,
        currency: cell.currency ?? matrix.currency ?? currency,
        status: cell.status ?? (cell.success === false ? "unavailable" : "priced"),
      }];
    });
    if (cells.length) return { label: destination, code: destination, cells, source: "matrix" };
    return { label: destination, code: destination, cells: [], source: "matrix", error: "La matrice n’a retourné aucun tarif pour cette période." };
  } catch (matrixError) {
    const message = matrixError instanceof Error ? matrixError.message : "Erreur de matrice";
    if (/401/.test(message)) return { label: destination, code: destination, cells: [], source: "matrix", error: message };
    const dates = Array.from({ length: flexDays * 2 + 1 }, (_, index) => index - flexDays);
    try {
      const cells = await mapLimit(dates, 4, async offset => {
        const outbound = shiftDate(departureDate, offset);
        const inbound = returnDate ? shiftDate(returnDate, offset) : undefined;
        if (outbound < new Date().toISOString().slice(0, 10)) return null;
        return flightForDate(origin, destination, outbound, inbound, adults, currency, country);
      });
      const available = cells.filter((cell): cell is PriceCell => Boolean(cell));
      return {
        label: destination, code: destination, cells: available, source: "live-search",
        ...(available.length ? {} : { error: "La matrice est inaccessible et aucune offre n’a été trouvée avec les recherches standards. " + message }),
      };
    } catch (fallbackError) {
      return {
        label: destination, code: destination, cells: [], source: "live-search",
        error: fallbackError instanceof Error ? fallbackError.message : message,
      };
    }
  }
}

export async function POST(request: Request) {
  try {
    const body = await request.json() as Record<string, unknown>;
    if (body.type === "hotels") {
      const cities = Array.isArray(body.cities) ? body.cities as CityInput[] : [];
      const fromDate = body.fromDate;
      const toDate = body.toDate;
      if (!cities.length || cities.length > 5) return NextResponse.json({ error: "Ajoutez entre 1 et 5 destinations." }, { status: 400 });
      if (!isDate(fromDate) || !isDate(toDate) || toDate <= fromDate) return NextResponse.json({ error: "La période choisie est invalide." }, { status: 400 });
      const today = new Date().toISOString().slice(0, 10);
      const maxDate = shiftDate(today, 365);
      if (fromDate < today || toDate > maxDate) return NextResponse.json({ error: "Choisissez une période comprise entre aujourd’hui et les 12 prochains mois." }, { status: 400 });
      const destinations = await Promise.all(cities.map(async city => {
        const name = String(city.city ?? "").trim();
        const countryCode = String(city.countryCode ?? "").trim().toUpperCase();
        if (name.length < 2 || name.length > 80 || !/^[A-Z]{2}$/.test(countryCode)) {
          return { label: name || "Destination", cells: [], source: "city-index" as const, error: "Ville ou code pays invalide." };
        }
        try {
          const params = new URLSearchParams({ countryCode, cityName: name, fromDate, toDate });
          const response = await nuiteeRequest<{ cityName?: string; countryCode?: string; prices?: { day: string; avgPriceUsd: number }[] }>("/prices/city?" + params.toString());
          const cells = (response.prices ?? []).filter(item => isDate(item.day) && typeof item.avgPriceUsd === "number")
            .map(item => ({ date: item.day, price: item.avgPriceUsd, currency: "USD", status: "average" }));
          return { label: response.cityName ?? name, code: countryCode, cells, source: "city-index" as const,
            ...(cells.length ? {} : { error: "Aucun indice de prix disponible pour cette ville et cette période." }) };
        } catch (error) {
          return { label: name, code: countryCode, cells: [], source: "city-index" as const,
            error: error instanceof Error ? error.message : "Erreur Nuitee." };
        }
      }));
      return NextResponse.json({
        type: "hotels", destinations,
        note: "Indice moyen par nuit en USD, agrégé à l’échelle de la ville. Ce n’est pas une offre réservable : confirmez toujours le tarif et la disponibilité dans la recherche hôtels.",
      });
    }

    if (body.type === "flights") {
      const origin = String(body.origin ?? "").trim().toUpperCase();
      const destinations = Array.isArray(body.destinations) ? body.destinations.map(value => String(value).trim().toUpperCase()) : [];
      const departureDate = body.departureDate;
      const returnDate = body.returnDate ? String(body.returnDate) : undefined;
      const adults = Number(body.adults ?? 1);
      const currency = String(body.currency ?? "USD").toUpperCase();
      const country = String(body.country ?? "CD").toUpperCase();
      const flexDays = Number(body.flexDays ?? 3);
      if (!/^[A-Z]{3}$/.test(origin) || !destinations.length || destinations.length > 3 ||
          destinations.some(code => !/^[A-Z]{3}$/.test(code) || code === origin)) {
        return NextResponse.json({ error: "Saisissez un aéroport de départ et 1 à 3 destinations au format IATA (3 lettres)." }, { status: 400 });
      }
      if (!isDate(departureDate) || (returnDate && (!isDate(returnDate) || returnDate <= departureDate))) {
        return NextResponse.json({ error: "Vérifiez les dates de départ et de retour." }, { status: 400 });
      }
      if (!Number.isInteger(adults) || adults < 1 || adults > 9 || !/^[A-Z]{3}$/.test(currency) ||
          !/^[A-Z]{2}$/.test(country) || !Number.isInteger(flexDays) || flexDays < 1 || flexDays > 3) {
        return NextResponse.json({ error: "Vérifiez les voyageurs, la devise et la flexibilité des dates." }, { status: 400 });
      }
      const today = new Date().toISOString().slice(0, 10);
      const maxDate = shiftDate(today, 330);
      if (departureDate < today || departureDate > maxDate || (returnDate && returnDate > maxDate)) {
        return NextResponse.json({ error: "Les dates de vol doivent être comprises entre aujourd’hui et les 11 prochains mois." }, { status: 400 });
      }
      const results = await Promise.all(destinations.map(destination => flightDestination({
        origin, destination, departureDate, returnDate, adults, currency, country, flexDays,
      })));
      return NextResponse.json({
        type: "flights", destinations: results,
        note: "Tarifs de recherche de vols. Les prix et sièges peuvent évoluer ; relancez la recherche complète avant toute proposition ou réservation.",
      });
    }

    return NextResponse.json({ error: "Type de calendrier inconnu." }, { status: 400 });
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "Erreur inattendue." }, { status: 502 });
  }
}
