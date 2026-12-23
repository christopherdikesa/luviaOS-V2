"use client";

import { useMemo, useState } from "react";
import { ArrowRight, CalendarDays, Check, ChevronDown, Clock3, Hotel, Plane, Plus, Search, Sparkles, X } from "lucide-react";

type PriceCell = { date: string; returnDate?: string; price: number; currency: string; status?: string };
type Destination = {
  label: string;
  code?: string;
  cells: PriceCell[];
  source: "matrix" | "live-search" | "city-index";
  error?: string;
};
type CalendarData = { type: "hotels" | "flights"; destinations: Destination[]; note?: string };
type CityRow = { id: number; city: string; countryCode: string };
const today = () => new Date().toISOString().slice(0, 10);
const plusDays = (value: string, days: number) => {
  const date = new Date(value + "T12:00:00Z");
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
};
const plusMonths = (value: string, months: number) => {
  const date = new Date(value + "T12:00:00Z");
  date.setUTCMonth(date.getUTCMonth() + months);
  return date.toISOString().slice(0, 10);
};
const dateLabel = (value: string) => new Date(value + "T00:00:00Z").toLocaleDateString("fr-FR", {
  weekday: "short", day: "2-digit", month: "short", timeZone: "UTC",
});
const amount = (value: number, currency: string) => new Intl.NumberFormat("fr-FR", {
  style: "currency", currency, maximumFractionDigits: 0,
}).format(value);

export function PriceCalendar() {
  const [mode, setMode] = useState<"hotels" | "flights">("hotels");
  const [cities, setCities] = useState<CityRow[]>([{ id: 1, city: "", countryCode: "FR" }]);
  const [origin, setOrigin] = useState("FIH");
  const [destinations, setDestinations] = useState<string[]>([""]);
  const [fromDate, setFromDate] = useState(today());
  const [months, setMonths] = useState("3");
  const [departureDate, setDepartureDate] = useState(plusDays(today(), 30));
  const [returnDate, setReturnDate] = useState(plusDays(today(), 37));
  const [tripType, setTripType] = useState<"one-way" | "round-trip">("round-trip");
  const [flexDays, setFlexDays] = useState("3");
  const [adults, setAdults] = useState("1");
  const [currency, setCurrency] = useState("USD");
  const [data, setData] = useState<CalendarData | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const sorted = useMemo(() => {
    if (!data) return [];
    return [...data.destinations].sort((a, b) => {
      const minA = a.cells.length ? Math.min(...a.cells.map(cell => cell.price)) : Infinity;
      const minB = b.cells.length ? Math.min(...b.cells.map(cell => cell.price)) : Infinity;
      return minA - minB;
    });
  }, [data]);

  const addCity = () => setCities(rows => rows.length < 5 ? [...rows, { id: Date.now(), city: "", countryCode: "FR" }] : rows);
  const addAirport = () => setDestinations(rows => rows.length < 3 ? [...rows, ""] : rows);

  async function runSearch() {
    setError("");
    setData(null);
    setLoading(true);
    try {
      const payload = mode === "hotels" ? {
        type: "hotels",
        cities: cities.filter(row => row.city.trim()).map(row => ({ city: row.city.trim(), countryCode: row.countryCode.trim().toUpperCase() })),
        fromDate,
        toDate: plusMonths(fromDate, Number(months)),
      } : {
        type: "flights",
        origin: origin.trim().toUpperCase(),
        destinations: destinations.filter(Boolean).map(code => code.trim().toUpperCase()),
        departureDate,
        returnDate: tripType === "round-trip" ? returnDate : undefined,
        flexDays: Number(flexDays),
        adults: Number(adults),
        currency,
        country: "CD",
      };
      const response = await fetch("/api/price-calendar", {
        method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(payload),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error ?? "La recherche a échoué.");
      setData(result as CalendarData);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Une erreur est survenue.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="pc-workspace">
      <section className="pc-search-panel">
        <div className="pc-tabs" role="tablist" aria-label="Type de prix">
          <button type="button" role="tab" aria-selected={mode === "hotels"} className={mode === "hotels" ? "active" : ""} onClick={() => { setMode("hotels"); setData(null); }}>
            <Hotel size={16}/> Hôtels
          </button>
          <button type="button" role="tab" aria-selected={mode === "flights"} className={mode === "flights" ? "active" : ""} onClick={() => { setMode("flights"); setData(null); }}>
            <Plane size={16}/> Vols
          </button>
        </div>

        {mode === "hotels" ? (
          <div className="pc-form">
            <div className="pc-form-heading">
              <div><h2>Comparer les prix hôteliers par destination</h2><p>Un seul calendrier pour voir les variations de prix dans plusieurs villes.</p></div>
              <span className="pc-count">{cities.length}/5 destinations</span>
            </div>
            <div className="pc-city-list">
              {cities.map((row, index) => (
                <div className="pc-city-row" key={row.id}>
                  <label><span>Ville {index + 1}</span><input value={row.city} placeholder="Ex. Paris, Dubai, Istanbul" onChange={event => setCities(rows => rows.map(item => item.id === row.id ? { ...item, city: event.target.value } : item))}/></label>
                  <label className="pc-country"><span>Pays (ISO)</span><input value={row.countryCode} maxLength={2} onChange={event => setCities(rows => rows.map(item => item.id === row.id ? { ...item, countryCode: event.target.value.toUpperCase() } : item))}/></label>
                  {cities.length > 1 && <button type="button" className="pc-remove" aria-label="Retirer cette destination" onClick={() => setCities(rows => rows.filter(item => item.id !== row.id))}><X size={16}/></button>}
                </div>
              ))}
            </div>
            <button type="button" className="pc-add" onClick={addCity} disabled={cities.length >= 5}><Plus size={15}/> Ajouter une destination</button>
            <div className="pc-fields-row">
              <label><span>À partir du</span><input type="date" min={today()} value={fromDate} onChange={event => setFromDate(event.target.value)}/></label>
              <label><span>Horizon de comparaison</span><select value={months} onChange={event => setMonths(event.target.value)}><option value="1">1 mois</option><option value="3">3 mois</option><option value="6">6 mois</option><option value="12">12 mois</option></select></label>
            </div>
            <p className="pc-hint"><Clock3 size={14}/> Les prix sont des moyennes par nuit, exprimées en USD, et non des disponibilités réservables.</p>
          </div>
        ) : (
          <div className="pc-form">
            <div className="pc-form-heading">
              <div><h2>Comparer les tarifs aériens</h2><p>Comparez les prix autour d’une date et classez les destinations par budget.</p></div>
              <span className="pc-count">{destinations.length}/3 destinations</span>
            </div>
            <div className="pc-fields-row pc-flight-route">
              <label><span>Aéroport de départ (IATA)</span><input value={origin} maxLength={3} placeholder="FIH" onChange={event => setOrigin(event.target.value.toUpperCase())}/></label>
              <div className="pc-airport-list">
                {destinations.map((code, index) => (
                  <label key={index}><span>Destination {index + 1} (IATA)</span><div className="pc-destination-input"><input value={code} maxLength={3} placeholder={index === 0 ? "DXB" : "CDG"} onChange={event => setDestinations(rows => rows.map((item, i) => i === index ? event.target.value.toUpperCase() : item))}/>{destinations.length > 1 && <button type="button" className="pc-remove" aria-label="Retirer la destination" onClick={() => setDestinations(rows => rows.filter((_, i) => i !== index))}><X size={15}/></button>}</div></label>
                ))}
                {destinations.length < 3 && <button type="button" className="pc-add" onClick={addAirport}><Plus size={14}/> Ajouter une destination</button>}
              </div>
            </div>
            <div className="pc-fields-row">
              <label><span>Départ</span><input type="date" min={today()} value={departureDate} onChange={event => { setDepartureDate(event.target.value); if (returnDate <= event.target.value) setReturnDate(plusDays(event.target.value, 7)); }}/></label>
              <label><span>Type de voyage</span><select value={tripType} onChange={event => setTripType(event.target.value as typeof tripType)}><option value="round-trip">Aller-retour</option><option value="one-way">Aller simple</option></select></label>
              {tripType === "round-trip" && <label><span>Retour</span><input type="date" min={plusDays(departureDate, 1)} value={returnDate} onChange={event => setReturnDate(event.target.value)}/></label>}
              <label><span>Souplesse des dates</span><select value={flexDays} onChange={event => setFlexDays(event.target.value)}><option value="1">± 1 jour</option><option value="2">± 2 jours</option><option value="3">± 3 jours</option></select></label>
              <label><span>Voyageurs adultes</span><select value={adults} onChange={event => setAdults(event.target.value)}>{[1,2,3,4,5,6,7,8,9].map(value => <option key={value} value={value}>{value}</option>)}</select></label>
              <label><span>Devise</span><select value={currency} onChange={event => setCurrency(event.target.value)}><option value="USD">USD</option><option value="EUR">EUR</option></select></label>
            </div>
            <p className="pc-hint"><Clock3 size={14}/> La matrice de prix est utilisée si elle est activée sur le compte Nuitee. Sinon, LuviaOS essaie les recherches de vols standard par date.</p>
          </div>
        )}

        <div className="pc-actions">
          <button type="button" className="btn pc-submit" onClick={runSearch} disabled={loading}>
            {loading ? <span className="pc-spinner"/> : <Search size={16}/>}
            {loading ? "Analyse des prix…" : "Comparer les prix"}
            {!loading && <ArrowRight size={16}/>}
          </button>
          <span>Comparaison multi-destinations</span>
        </div>
      </section>

      {error && <div className="pc-error" role="alert">{error}</div>}

      {data && (
        <section className="pc-results" aria-live="polite">
          <div className="pc-results-heading">
            <div><span className="pc-eyebrow"><Sparkles size={13}/> RÉSULTATS</span><h2>{data.type === "hotels" ? "Prix hôteliers par destination" : "Meilleurs tarifs par destination"}</h2></div>
            <span>{data.destinations.filter(destination => destination.cells.length).length} destination(s) avec prix</span>
          </div>
          {data.destinations.length === 0 && <p className="pc-empty">Aucune destination renseignée.</p>}
          {sorted.map(destination => {
            const cheapest = destination.cells.length ? Math.min(...destination.cells.map(cell => cell.price)) : Infinity;
            const orderedCells = [...destination.cells].sort((a, b) => a.date.localeCompare(b.date));
            const sourceLabel = destination.source === "city-index" ? "Indice ville · USD / nuit" : destination.source === "matrix" ? "Matrice Nuitee" : "Recherche live par date";
            return (
              <article className="pc-result-card" key={destination.label + destination.code}>
                <div className="pc-result-top">
                  <div><h3>{destination.label}{destination.code ? <small>{destination.code}</small> : null}</h3><span>{sourceLabel}</span></div>
                  {Number.isFinite(cheapest) && <div className="pc-best-price"><small>À partir de</small><strong>{amount(cheapest, orderedCells.find(cell => cell.price === cheapest)?.currency ?? "USD")}</strong></div>}
                </div>
                {destination.error && <p className="pc-destination-error">{destination.error}</p>}
                {orderedCells.length > 0 ? (
                  <div className="pc-calendar-grid">
                    {orderedCells.map((cell, index) => (
                      <div className="pc-calendar-cell" data-best={cell.price === cheapest ? "true" : "false"} key={cell.date + cell.returnDate + index}>
                        <span>{dateLabel(cell.date)}</span>
                        <strong>{amount(cell.price, cell.currency)}</strong>
                        {cell.returnDate && <small>Retour {dateLabel(cell.returnDate)}</small>}
                        {cell.price === cheapest && <i><Check size={12}/> Meilleur prix</i>}
                      </div>
                    ))}
                  </div>
                ) : !destination.error ? <p className="pc-empty">Aucun tarif retourné pour cette destination.</p> : null}
              </article>
            );
          })}
          {data.note && <p className="pc-disclaimer">{data.note}</p>}
        </section>
      )}
    </div>
  );
}
