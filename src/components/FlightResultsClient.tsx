"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { money } from "@/lib/format";
import { SlidersHorizontal, X, RotateCcw } from "lucide-react";
import { QuoteFromSearchForm } from "@/components/QuoteFromSearchForm";
import type { Result } from "@/components/Results";

type Customer = { id: string; full_name: string };
type SortMode = "price-asc" | "price-desc" | "stops-asc" | "duration-asc" | "departure-asc";
const airlineName = (row: Result, code: string) => row.airlines?.find(item => item.code === code)?.name ?? code;

export function FlightResultsClient({ rows, customers, passengerCount = 1, passengerTypes }: { rows: Result[]; customers: Customer[]; passengerCount?: number; passengerTypes?: number[] }) {
  const [sort, setSort] = useState<SortMode>("price-asc");
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [maxPrice, setMaxPrice] = useState("");
  const [maxStops, setMaxStops] = useState("any");
  const [departure, setDeparture] = useState("any");
  const [airlines, setAirlines] = useState<string[]>([]);

  const airlineOptions = useMemo(() => [...new Set(rows.flatMap(row => row.airlineCodes ?? []))].sort(), [rows]);
  const filtered = useMemo(() => {
    const ceiling = maxPrice.trim() ? Number(maxPrice) : Infinity;
    return rows.filter(row => {
      if (Number.isFinite(ceiling) && row.price > ceiling) return false;
      if (maxStops !== "any" && (row.stopsCount ?? 99) > Number(maxStops)) return false;
      if (airlines.length && !(row.airlineCodes ?? []).some(code => airlines.includes(code))) return false;
      if (departure !== "any") {
        if (row.departureTimestamp === undefined) return false;
        const hour = new Date(row.departureTimestamp).getHours();
        const matches = departure === "morning" ? hour >= 5 && hour < 12
          : departure === "afternoon" ? hour >= 12 && hour < 18
          : departure === "evening" ? hour >= 18 && hour < 24
          : hour >= 0 && hour < 5;
        if (!matches) return false;
      }
      return true;
    });
  }, [rows, maxPrice, maxStops, departure, airlines]);

  const sorted = useMemo(() => [...filtered].sort((a, b) => {
    if (sort === "price-desc") return b.price - a.price;
    if (sort === "stops-asc") return (a.stopsCount ?? 99) - (b.stopsCount ?? 99) || a.price - b.price;
    if (sort === "duration-asc") return (a.durationMinutes ?? Infinity) - (b.durationMinutes ?? Infinity) || a.price - b.price;
    if (sort === "departure-asc") return (a.departureTimestamp ?? Infinity) - (b.departureTimestamp ?? Infinity);
    return a.price - b.price;
  }), [filtered, sort]);

  const toggleAirline = (code: string) => setAirlines(current => current.includes(code) ? current.filter(item => item !== code) : [...current, code]);
  const clearFilters = () => { setMaxPrice(""); setMaxStops("any"); setDeparture("any"); setAirlines([]); };
  const bookingHref = (row: Result) => {
    const params = new URLSearchParams({ type: "FLIGHT", offerId: row.id, price: String(row.price), currency: row.currency, title: row.title, detail: row.detail, passengerCount: String(passengerCount), passengerTypes: (passengerTypes ?? Array.from({length:passengerCount},()=>0)).join(",") });
    return "/booking/checkout?" + params.toString();
  };
  return <section className="interactive-results">
    <div className="results-toolbar">
      <div className="results-count"><strong>{sorted.length} / {rows.length}</strong><span>vols disponibles</span></div>
      <label className="results-sort">Trier par
        <select value={sort} onChange={event => setSort(event.target.value as SortMode)}>
          <option value="price-asc">Moins cher → plus cher</option>
          <option value="price-desc">Plus cher → moins cher</option>
          <option value="stops-asc">Le moins d&apos;escales</option>
          <option value="duration-asc">Temps de vol cumulé le plus court</option>
          <option value="departure-asc">Départ le plus tôt</option>
        </select>
      </label>
      <button type="button" className="results-filter-button" onClick={() => setFiltersOpen(true)} aria-expanded={filtersOpen}><SlidersHorizontal size={16}/> Filtres</button>
    </div>
    <button type="button" className="results-drawer-backdrop" hidden={!filtersOpen} onClick={() => setFiltersOpen(false)} aria-label="Fermer les filtres"/>
    <aside className="results-drawer" data-open={filtersOpen || undefined} aria-label="Filtres des vols" aria-hidden={!filtersOpen}>
      <header className="results-drawer-header"><div><h2>Filtres vols</h2><p>Affinez les offres disponibles.</p></div><button type="button" onClick={() => setFiltersOpen(false)} aria-label="Fermer"><X size={19}/></button></header>
      <div className="results-drawer-content">
        <label>Budget maximum du trajet
          <input type="number" min="0" step="1" inputMode="decimal" placeholder="Sans limite" value={maxPrice} onChange={event => setMaxPrice(event.target.value)}/>
        </label>
        <label>Nombre maximal d&apos;escales
          <select value={maxStops} onChange={event => setMaxStops(event.target.value)}>
            <option value="any">Sans limite</option><option value="0">Vol direct uniquement</option><option value="1">1 escale maximum</option><option value="2">2 escales maximum</option>
          </select>
        </label>
        <label>Heure de départ
          <select value={departure} onChange={event => setDeparture(event.target.value)}>
            <option value="any">Toute heure</option><option value="morning">Matin (05 h–12 h)</option><option value="afternoon">Après-midi (12 h–18 h)</option><option value="evening">Soir (18 h–00 h)</option><option value="night">Nuit (00 h–05 h)</option>
          </select>
        </label>
        {airlineOptions.length > 0 && <fieldset className="results-airline-list"><legend>Compagnies aériennes</legend>
          {airlineOptions.map(code => <label key={code} className="results-check"><input type="checkbox" checked={airlines.includes(code)} onChange={() => toggleAirline(code)}/>{airlineName(rows.find(row => row.airlineCodes?.includes(code))!, code)}</label>)}
        </fieldset>}
      </div>
      <footer className="results-drawer-footer"><button type="button" className="results-reset" onClick={clearFilters}><RotateCcw size={14}/> Réinitialiser</button><button type="button" className="btn" onClick={() => setFiltersOpen(false)}>Afficher {sorted.length} vols</button></footer>
    </aside>
    <ul className="list flight-results-list">{sorted.map(row => <li key={row.id}><div>
      <div className="flight-carriers">
        <div className="flight-logos">{row.airlines?.map(airline => airline.logo
          ? <img key={airline.code || airline.name} src={airline.logo} alt={airline.name} title={airline.name} loading="lazy"/>
          : <span key={airline.code || airline.name} className="flight-logo-fallback" title={airline.name}>{airline.code || airline.name.slice(0, 2).toUpperCase()}</span>)}</div>
        <span>{row.leg?.airline ?? row.title}</span>
      </div>
      {row.leg && <div className="leg">
        <span><b>{row.leg.dep}</b><small>{row.leg.from}</small></span>
        <span><hr/><small>{row.leg.stops}</small></span>
        <span><b>{row.leg.arr}</b><small>{row.leg.to}</small></span>
      </div>}
      <b className="flight-title">{row.title}</b><span className="flight-detail">{row.detail}</span>
      <em>{money(Math.round(row.price * 100), row.currency)}</em>
      {row.more && <details><summary>Détail du trajet</summary><ol>{row.more.map(item => <li key={item}>{item}</li>)}</ol></details>}
      <div className="flight-result-actions"><QuoteFromSearchForm r={row} customers={customers}/><Link className="btn" href={bookingHref(row)}>Réserver</Link></div>
    </div></li>)}</ul>
    {!sorted.length && <p className="empty">Aucune offre ne correspond à ces filtres. Élargissez votre budget ou réinitialisez les critères.</p>}
  </section>;
}
