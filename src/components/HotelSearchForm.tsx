"use client";

import { useEffect, useState, type FormEvent } from "react";
import { CalendarDays, ChevronDown, Clock3, Plus, Search, SlidersHorizontal, Trash2, Users } from "lucide-react";
import { Dates } from "@/components/Dates";
import { HotelDestination, type HotelDestinationValue } from "@/components/HotelDestination";

type Room = { adults: number; children: number[] };
type Facility = { id: number; name: string };

export type HotelSearchInitial = HotelDestinationValue & {
  checkin: string;
  checkout: string;
  occupancies: Room[];
  nat: string;
  currency: string;
  refundableRatesOnly: boolean;
  boardType: string;
  starRating: number[];
  minRating: string;
  minReviewsCount: string;
  maxPrice: string;
  sortBy: string;
  flexDays: string;
  sessionId: string;
  businessTrip: boolean;
  aiSearch: string;
  loyaltyProgram: string;
  loyaltyMembershipId: string;
  facilityIds: number[];
  advancedAccessibilityOnly: boolean;
};

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, Number.isFinite(value) ? value : min));

export function HotelSearchForm({ initial }: { initial: HotelSearchInitial }) {
  const [rooms, setRooms] = useState<Room[]>(initial.occupancies.length ? initial.occupancies : [{ adults: 2, children: [] }]);
  const [advancedOpen, setAdvancedOpen] = useState(false);
  const [sessionId, setSessionId] = useState(initial.sessionId || "");
  const [facilities, setFacilities] = useState<Facility[]>([]);
  const [facilitiesLoading, setFacilitiesLoading] = useState(false);
  const [facilitiesLoaded, setFacilitiesLoaded] = useState(false);
  const [facilityQuery, setFacilityQuery] = useState("");
  const [recent, setRecent] = useState<{ label: string; href: string }[]>([]);
  const [recentOpen, setRecentOpen] = useState(false);

  useEffect(() => {
    if (!sessionId) {
      const generated = typeof crypto !== "undefined" && "randomUUID" in crypto ? crypto.randomUUID() : "hotel-" + Date.now() + "-" + Math.random().toString(36).slice(2);
      setSessionId(generated);
    }
  }, [sessionId]);

  useEffect(() => {
    try {
      const items = JSON.parse(localStorage.getItem("luviaos.hotel.recent.v1") || "[]");
      if (Array.isArray(items)) setRecent(items.slice(0, 5));
    } catch { setRecent([]); }
  }, []);

  useEffect(() => {
    if (!advancedOpen || facilitiesLoaded || facilitiesLoading) return;
    setFacilitiesLoading(true);
    fetch("/api/hotel-facilities")
      .then(async response => {
        if (!response.ok) throw new Error("Catalogue indisponible");
        return response.json();
      })
      .then((data: Facility[]) => setFacilities(Array.isArray(data) ? data : []))
      .catch(() => setFacilities([]))
      .finally(() => { setFacilitiesLoading(false); setFacilitiesLoaded(true); });
  }, [advancedOpen, facilitiesLoaded, facilitiesLoading]);

  const setAdults = (index: number, value: number) => setRooms(current => current.map((room, i) => i === index ? { ...room, adults: clamp(value, 1, 8) } : room));
  const setChildCount = (index: number, count: number) => setRooms(current => current.map((room, i) => {
    if (i !== index) return room;
    const children = room.children.slice(0, count);
    while (children.length < count) children.push(-1);
    return { ...room, children };
  }));
  const setChildAge = (roomIndex: number, childIndex: number, age: number) => setRooms(current => current.map((room, i) => i === roomIndex
    ? { ...room, children: room.children.map((currentAge, j) => j === childIndex ? age : currentAge) }
    : room));

  const saveRecent = (event: FormEvent<HTMLFormElement>) => {
    try {
      const data = new FormData(event.currentTarget);
      const params = new URLSearchParams();
      for (const [key, value] of data.entries()) {
        if (key === "loyaltyMembershipId" || key === "sessionId") continue;
        params.append(key, String(value));
      }
      const label = String(data.get("placeLabel") || "Autour de moi") + " · " + String(data.get("checkin") || "") + " → " + String(data.get("checkout") || "");
      const item = { label, href: "/hotels?" + params.toString() };
      const next = [item, ...recent.filter(entry => entry.href !== item.href)].slice(0, 5);
      setRecent(next);
      localStorage.setItem("luviaos.hotel.recent.v1", JSON.stringify(next));
    } catch { /* Private browsing can block local storage; search still proceeds. */ }
  };

  const guestSummary = rooms.reduce((summary, room) => ({
    adults: summary.adults + room.adults,
    children: summary.children + room.children.length,
  }), { adults: 0, children: 0 });
  const guestText = rooms.length + (rooms.length > 1 ? " chambres" : " chambre") + " · " + guestSummary.adults + (guestSummary.adults > 1 ? " adultes" : " adulte") + (guestSummary.children ? " · " + guestSummary.children + (guestSummary.children > 1 ? " enfants" : " enfant") : "");

  return <form method="get" className="hotel-search-form" onSubmit={saveRecent}>
    <div className="hotel-search-main">
      <HotelDestination initial={initial}/>
      <input type="hidden" name="sessionId" value={sessionId}/>
      <div className="hotel-date-field">
        <span className="hotel-field-label"><CalendarDays size={15}/> Dates du séjour</span>
        <Dates names={["checkin", "checkout"]} start={initial.checkin} end={initial.checkout} showNights/>
      </div>
      <div className="hotel-guests-field">
        <span className="hotel-field-label"><Users size={15}/> Chambres et voyageurs</span>
        <button type="button" className="hotel-guests-summary" onClick={() => document.getElementById("hotel-rooms-panel")?.scrollIntoView({ behavior: "smooth", block: "nearest" })}>{guestText}<ChevronDown size={15}/></button>
      </div>
      <button className="btn hotel-search-submit"><Search size={16}/> Rechercher</button>
    </div>

    <div id="hotel-rooms-panel" className="hotel-rooms-panel">
      <div className="hotel-panel-heading"><b>Répartition des voyageurs</b><span>Chaque chambre peut avoir sa propre composition.</span></div>
      <div className="hotel-room-grid">
        {rooms.map((room, index) => <section className="hotel-room-card" key={index}>
          <div className="hotel-room-title"><b>Chambre {index + 1}</b>
            {rooms.length > 1 && <button type="button" className="hotel-icon-button" aria-label={"Retirer la chambre " + (index + 1)} onClick={() => setRooms(current => current.filter((_, i) => i !== index))}><Trash2 size={14}/></button>}
          </div>
          <label>Adultes
            <input type="number" min={1} max={8} value={room.adults} onChange={event => setAdults(index, Number(event.target.value))}/>
          </label>
          <label>Enfants
            <input type="number" min={0} max={8} value={room.children.length} onChange={event => setChildCount(index, clamp(Number(event.target.value), 0, 8))}/>
          </label>
          {room.children.length > 0 && <div className="hotel-child-ages">
            {room.children.map((age, childIndex) => <label key={childIndex}>Âge de l&apos;enfant {childIndex + 1}
              <select required value={age < 0 ? "" : age} onChange={event => setChildAge(index, childIndex, Number(event.target.value))}>
                <option value="">Âge exact</option>
                {Array.from({ length: 18 }, (_, years) => <option key={years} value={years}>{years === 0 ? "Moins d'un an" : years + " ans"}</option>)}
              </select>
            </label>)}
          </div>}
          {room.children.map((age, childIndex) => <input key={"age-" + childIndex} type="hidden" name={"room" + index + "ChildAge"} value={age < 0 ? "" : age}/>)}
          <input type="hidden" name={"room" + index + "Adults"} value={room.adults}/>
        </section>)}
      </div>
      <input type="hidden" name="roomCount" value={rooms.length}/>
      <button type="button" className="hotel-add-room" disabled={rooms.length >= 8} onClick={() => setRooms(current => [...current, { adults: 2, children: [] }])}><Plus size={15}/> Ajouter une chambre</button>
    </div>

    <div className="hotel-search-secondary">
      <label>Nationalité du voyageur
        <input name="nat" maxLength={2} minLength={2} pattern="[A-Za-z]{2}" defaultValue={initial.nat || "CD"} aria-label="Nationalité"/>
      </label>
      <label>Devise
        <select name="currency" defaultValue={initial.currency || "USD"}><option value="USD">USD</option><option value="EUR">EUR</option><option value="GBP">GBP</option></select>
      </label>
      <label className="hotel-checkbox"><input type="checkbox" name="businessTrip" value="1" defaultChecked={initial.businessTrip}/> Je voyage pour le travail</label>
    </div>

    {recent.length > 0 && <div className="hotel-recent">
      <button type="button" className="hotel-recent-toggle" onClick={() => setRecentOpen(!recentOpen)}><Clock3 size={14}/> Recherches récentes <ChevronDown size={13}/></button>
      {recentOpen && <div className="hotel-recent-list">{recent.map((item, index) => <a key={index} href={item.href}>{item.label}</a>)}</div>}
    </div>}

    <div className="hotel-quick-filters">
      <span>Filtres rapides</span>
      <label className="hotel-checkbox"><input type="checkbox" name="refundableRatesOnly" value="1" defaultChecked={initial.refundableRatesOnly}/> Annulation gratuite</label>
      <label className="hotel-checkbox"><input type="checkbox" name="boardType" value="BI" defaultChecked={initial.boardType === "BI"}/> Petit-déjeuner inclus</label>
    </div>

    <details className="hotel-advanced" open={advancedOpen} onToggle={event => setAdvancedOpen(event.currentTarget.open)}>
      <summary><SlidersHorizontal size={15}/> Filtres avancés et préférences</summary>
      <div className="hotel-advanced-grid">
        <label>Recherche intelligente
          <input name="aiSearch" defaultValue={initial.aiSearch} placeholder="Ex. hôtel calme avec piscine et vue sur mer"/>
          <small>La recherche sémantique Nuitée interprète les critères décrits en langage naturel.</small>
        </label>
        <label>Dates flexibles
          <select name="flexDays" defaultValue={initial.flexDays || "0"}>
            <option value="0">Dates exactes</option><option value="1">± 1 jour</option><option value="3">± 3 jours</option>
          </select>
        </label>
        <label>Note minimale
          <select name="minRating" defaultValue={initial.minRating}>
            <option value="">Toutes les notes</option><option value="3">3/5 et plus</option><option value="3.5">3,5/5 et plus</option><option value="4">4/5 et plus</option><option value="4.5">4,5/5 et plus</option>
          </select>
        </label>
        <label>Nombre minimum d&apos;avis
          <select name="minReviewsCount" defaultValue={initial.minReviewsCount}>
            <option value="">Sans minimum</option><option value="10">10 avis</option><option value="50">50 avis</option><option value="100">100 avis</option><option value="500">500 avis</option>
          </select>
        </label>
        <label>Budget maximum par séjour
          <input name="maxPrice" type="number" min="1" step="1" placeholder="Ex. 500" defaultValue={initial.maxPrice}/>
          <small>Filtrage sur le prix total du séjour, dans la devise choisie.</small>
        </label>
        <label>Trier les résultats
          <select name="sortBy" defaultValue={initial.sortBy || "top_picks"}><option value="top_picks">Meilleurs choix</option><option value="price">Prix croissant</option><option value="revenue">Popularité commerciale</option></select>
        </label>
        <label>Programme de fidélité
          <input name="loyaltyProgram" defaultValue={initial.loyaltyProgram} placeholder="Code du programme (ex. HH)"/>
        </label>
        <label>Identifiant de membre
          <input name="loyaltyMembershipId" defaultValue={initial.loyaltyMembershipId} placeholder="Numéro de membre"/>
        </label>
        <label className="hotel-checkbox"><input type="checkbox" name="advancedAccessibilityOnly" value="1" defaultChecked={initial.advancedAccessibilityOnly}/> Établissements avec accessibilité avancée</label>
      </div>

      <div className="hotel-star-filters">
        <b>Catégorie de l&apos;établissement</b>
        {[3, 4, 5].map(star => <label key={star} className="hotel-checkbox"><input type="checkbox" name="starRating" value={star} defaultChecked={initial.starRating.includes(star)}/> {star} étoiles</label>)}
      </div>

      <div className="hotel-facilities-filter">
        <b>Équipements</b>
        {facilitiesLoading && <small>Chargement du catalogue Nuitée…</small>}
        {!facilitiesLoading && facilities.length === 0 && <small>Le catalogue d&apos;équipements n&apos;est pas disponible pour le moment.</small>}
        {facilities.length > 0 && <><input className="hotel-facility-search" value={facilityQuery} onChange={event => setFacilityQuery(event.target.value)} placeholder="Rechercher : Wi-Fi, piscine, parking…" aria-label="Rechercher un équipement"/><div className="hotel-facility-list">{facilities.filter(facility => facility.name.toLocaleLowerCase("fr").includes(facilityQuery.trim().toLocaleLowerCase("fr"))).map(facility => <label key={facility.id} className="hotel-checkbox"><input type="checkbox" name="facility" value={facility.id} defaultChecked={initial.facilityIds.includes(facility.id)}/> {facility.name}</label>)}</div></>}
      </div>
    </details>

  </form>;
}
