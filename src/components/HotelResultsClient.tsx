"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { SlidersHorizontal, X, RotateCcw } from "lucide-react";
import { money } from "@/lib/format";
import { QuoteFromSearchForm } from "@/components/QuoteFromSearchForm";
import type { HotelResult } from "@/components/HotelResults";

type Customer = { id: string; full_name: string };
type SortMode = "price-asc" | "price-desc" | "stars-desc" | "center-asc";

const distanceLabel = (value: number) => value < 1 ? Math.round(value * 1000) + " m du centre" : value.toFixed(1).replace(".", ",") + " km du centre";

export function HotelResultsClient({ rows, customers, hasMore, nextHref }: { rows: HotelResult[]; customers: Customer[]; hasMore: boolean; nextHref: string }) {
  const [sort, setSort] = useState<SortMode>("price-asc");
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [maxPrice, setMaxPrice] = useState("");
  const [minStars, setMinStars] = useState("0");
  const [minRating, setMinRating] = useState("0");
  const [refundableOnly, setRefundableOnly] = useState(false);
  const [breakfastOnly, setBreakfastOnly] = useState(false);

  const filtered = useMemo(() => {
    const ceiling = maxPrice.trim() ? Number(maxPrice) : Infinity;
    return rows.filter(hotel => {
      if (Number.isFinite(ceiling) && hotel.price > ceiling) return false;
      if (Number(minStars) > 0 && (hotel.stars ?? 0) < Number(minStars)) return false;
      if (Number(minRating) > 0 && (hotel.rating ?? 0) < Number(minRating)) return false;
      if (refundableOnly && !hotel.refundable) return false;
      if (breakfastOnly && !/breakfast|petit.?d[ée]jeuner|\bbi\b/i.test(hotel.board)) return false;
      return true;
    });
  }, [rows, maxPrice, minStars, minRating, refundableOnly, breakfastOnly]);

  const sorted = useMemo(() => [...filtered].sort((a, b) => {
    if (sort === "price-desc") return b.price - a.price;
    if (sort === "stars-desc") return (b.stars ?? 0) - (a.stars ?? 0) || a.price - b.price;
    if (sort === "center-asc") return (a.distanceKm ?? Infinity) - (b.distanceKm ?? Infinity) || a.price - b.price;
    return a.price - b.price;
  }), [filtered, sort]);

  const hasDistance = rows.some(row => row.distanceKm !== undefined);
  const clearFilters = () => {
    setMaxPrice(""); setMinStars("0"); setMinRating("0");
    setRefundableOnly(false); setBreakfastOnly(false);
  };

  return <section className="interactive-results">
    <div className="results-toolbar">
      <div className="results-count"><strong>{sorted.length} / {rows.length}</strong><span>hôtels disponibles</span></div>
      <label className="results-sort">Trier par
        <select value={sort} onChange={event => setSort(event.target.value as SortMode)}>
          <option value="price-asc">Moins cher → plus cher</option>
          <option value="price-desc">Plus cher → moins cher</option>
          <option value="stars-desc">Les plus étoilés</option>
          <option value="center-asc" disabled={!hasDistance}>Proche du centre</option>
        </select>
      </label>
      <button type="button" className="results-filter-button" onClick={() => setFiltersOpen(true)} aria-expanded={filtersOpen}>
        <SlidersHorizontal size={16}/> Filtres
      </button>
    </div>
    <button type="button" className="results-drawer-backdrop" hidden={!filtersOpen} onClick={() => setFiltersOpen(false)} aria-label="Fermer les filtres"/>
    <aside className="results-drawer" data-open={filtersOpen || undefined} aria-label="Filtres des hôtels" aria-hidden={!filtersOpen}>
      <header className="results-drawer-header"><div><h2>Filtres hôtels</h2><p>Affinez les hébergements affichés.</p></div><button type="button" onClick={() => setFiltersOpen(false)} aria-label="Fermer"><X size={19}/></button></header>
      <div className="results-drawer-content">
        <label>Budget maximum du séjour
          <input type="number" min="0" step="1" inputMode="decimal" placeholder="Sans limite" value={maxPrice} onChange={event => setMaxPrice(event.target.value)}/>
        </label>
        <label>Catégorie minimale
          <select value={minStars} onChange={event => setMinStars(event.target.value)}>
            <option value="0">Toutes les catégories</option><option value="3">3 étoiles et plus</option><option value="4">4 étoiles et plus</option><option value="5">5 étoiles</option>
          </select>
        </label>
        <label>Note minimale
          <select value={minRating} onChange={event => setMinRating(event.target.value)}>
            <option value="0">Toutes les notes</option><option value="3">3 / 5 et plus</option><option value="4">4 / 5 et plus</option><option value="4.5">4,5 / 5 et plus</option>
          </select>
        </label>
        <label className="results-check"><input type="checkbox" checked={refundableOnly} onChange={event => setRefundableOnly(event.target.checked)}/> Annulation gratuite</label>
        <label className="results-check"><input type="checkbox" checked={breakfastOnly} onChange={event => setBreakfastOnly(event.target.checked)}/> Petit-déjeuner inclus</label>
        {!hasDistance && <p className="results-filter-note">Distance au centre indisponible pour cette recherche. Le tri géographique sera activé lorsque les coordonnées sont fournies par la destination et les hôtels.</p>}
      </div>
      <footer className="results-drawer-footer"><button type="button" className="results-reset" onClick={clearFilters}><RotateCcw size={14}/> Réinitialiser</button><button type="button" className="btn" onClick={() => setFiltersOpen(false)}>Afficher {sorted.length} hôtels</button></footer>
    </aside>
    <div className="hotel-results-grid">
      {sorted.map(hotel => {
        const quote = { id: hotel.hotelId, title: hotel.title, detail: hotel.detail, price: hotel.price, currency: hotel.currency };
        return <article className="hotel-result-card" key={hotel.hotelId + hotel.href}>
          <Link className="hotel-result-main" href={hotel.href}>
            {hotel.image ? <img className="hotel-result-image" src={hotel.image} alt={hotel.title} loading="lazy"/> : <div className="hotel-result-placeholder">Hôtel</div>}
            <div className="hotel-result-copy">
              <div className="hotel-result-title"><h2>{hotel.title}</h2>{hotel.stars ? <span>{hotel.stars} ★</span> : null}</div>
              {hotel.address && <p className="hotel-result-address">{hotel.address}</p>}
              <div className="hotel-result-badges">
                {hotel.distanceKm !== undefined && <mark>{distanceLabel(hotel.distanceKm)}</mark>}
                {hotel.rating !== undefined && <mark>Note {hotel.rating.toFixed(1)}</mark>}
                {hotel.board && <mark>{hotel.board}</mark>}
                {hotel.refundable && <mark>Annulation gratuite</mark>}
              </div>
              <p className="hotel-result-room">{hotel.roomName || "Chambre selon disponibilité"}</p>
            </div>
          </Link>
          <div className="hotel-result-footer">
            <div><strong>{money(Math.round(hotel.price * 100), hotel.currency)}</strong><small>{money(Math.round(hotel.pricePerNight * 100), hotel.currency)} / nuit · {hotel.nights} nuits</small></div>
            <Link className="btn" href={hotel.href}>Voir les chambres</Link>
          </div>
          <div className="hotel-result-quote"><QuoteFromSearchForm r={quote} customers={customers}/></div>
        </article>;
      })}
    </div>
    {!sorted.length && <p className="empty">Aucun hôtel ne correspond à ces filtres. Élargissez votre budget ou réinitialisez les critères.</p>}
    {hasMore && <div className="hotel-load-more"><Link className="btn" href={nextHref}>Charger plus d&apos;hôtels</Link></div>}
  </section>;
}
