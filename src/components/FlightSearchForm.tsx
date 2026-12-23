"use client";

import { useState } from "react";
import { Plane, Plus, Trash2 } from "lucide-react";
import { Place } from "@/components/Place";

export type FlightLegInput = {
  from: string;
  to: string;
  date: string;
  fromLabel?: string;
  toLabel?: string;
};

export type FlightSearchInitial = {
  tripType: "one-way" | "round-trip" | "multi-city";
  from: string;
  to: string;
  fromLabel: string;
  toLabel: string;
  date: string;
  returnDate: string;
  adults: number;
  children: number;
  infants: number;
  childAges: number[];
  infantAges: number[];
  cabinClass: string;
  currency: string;
  country: string;
  legs: FlightLegInput[];
};

const today = () => {
  const d = new Date();
  return [d.getFullYear(), String(d.getMonth() + 1).padStart(2, "0"), String(d.getDate()).padStart(2, "0")].join("-");
};

export function FlightSearchForm({ initial }: { initial: FlightSearchInitial }) {
  const [tripType, setTripType] = useState(initial.tripType);
  const [departureDate, setDepartureDate] = useState(initial.date);
  const [legCount, setLegCount] = useState(Math.max(2, Math.min(6, initial.legs.length || 2)));
  const [adults, setAdults] = useState(initial.adults);
  const [children, setChildren] = useState(initial.children);
  const [infants, setInfants] = useState(initial.infants);
  const [cabinClass, setCabinClass] = useState(initial.cabinClass || "ECONOMY");
  const [currency, setCurrency] = useState(initial.currency || "USD");
  const [country, setCountry] = useState(initial.country || "CD");
  const childAges = initial.childAges;
  const infantAges = initial.infantAges;
  const minDate = today();

  return (
    <form method="get" className="add search flight-search">
      <div className="flight-search-top">
        <label>Type de voyage
          <select name="tripType" value={tripType} onChange={e => setTripType(e.target.value as typeof tripType)}>
            <option value="one-way">Aller simple</option>
            <option value="round-trip">Aller-retour</option>
            <option value="multi-city">Multi-city</option>
          </select>
        </label>
        {tripType !== "multi-city" ? (
          <>
            <Place key="flight-from" kind="air" name="from" label="Départ" id={initial.from || "FIH"} text={initial.fromLabel}/>
            <Place key="flight-to" kind="air" name="to" label="Destination" id={initial.to} text={initial.toLabel}/>
            <label>Date de départ
              <input type="date" name="date" required min={minDate} value={departureDate} onChange={e => setDepartureDate(e.target.value)}/>
            </label>
            {tripType === "round-trip" && <label>Date de retour
              <input type="date" name="returnDate" required min={departureDate || minDate} defaultValue={initial.returnDate}/>
            </label>}
          </>
        ) : (
          <div className="flight-multicity">
            <input type="hidden" name="legCount" value={legCount}/>
            {Array.from({ length: legCount }, (_, index) => {
              const leg = initial.legs[index];
              return <section className="flight-segment" key={index}>
                <div className="flight-segment-heading"><b>Trajet {index + 1}</b>
                  {legCount > 2 && index === legCount - 1 && <button type="button" className="flight-icon-button" aria-label="Retirer le dernier trajet" onClick={() => setLegCount(Math.max(2, legCount - 1))}><Trash2 size={15}/></button>}
                </div>
                <Place kind="air" name={"leg" + index + "From"} label="Départ" id={leg?.from ?? (index === 0 ? "FIH" : "")} text={leg?.fromLabel ?? ""}/>
                <Place kind="air" name={"leg" + index + "To"} label="Destination" id={leg?.to ?? ""} text={leg?.toLabel ?? ""}/>
                <label>Date
                  <input type="date" name={"leg" + index + "Date"} required min={minDate} defaultValue={leg?.date ?? ""}/>
                </label>
              </section>;
            })}
            {legCount < 6 && <button type="button" className="flight-add-leg" onClick={() => setLegCount(legCount + 1)}><Plus size={15}/> Ajouter un trajet</button>}
          </div>
        )}
      </div>

      <div className="flight-search-bottom">
        <div className="flight-passengers">
          <label>Adultes (12 ans et +)
            <input type="number" name="adults" min={1} max={9} required value={adults} onChange={e => setAdults(Math.max(1, Math.min(9, Number(e.target.value) || 1)))}/>
          </label>
          <label>Enfants (2–11 ans)
            <input type="number" name="children" min={0} max={9} value={children} onChange={e => setChildren(Math.max(0, Math.min(9, Number(e.target.value) || 0)))}/>
          </label>
          <label>Bébés (moins de 2 ans)
            <input type="number" name="infants" min={0} max={9} value={infants} onChange={e => setInfants(Math.max(0, Math.min(9, Number(e.target.value) || 0)))}/>
          </label>
        </div>

        {children > 0 && <fieldset className="flight-ages">
          <legend>Âge de chaque enfant</legend>
          {Array.from({ length: children }, (_, index) => <label key={index}>Enfant {index + 1}
            <input type="number" name="childAge" min={2} max={11} step={1} required defaultValue={childAges[index] ?? ""}/>
          </label>)}
        </fieldset>}
        {infants > 0 && <fieldset className="flight-ages">
          <legend>Âge de chaque bébé (en années)</legend>
          {Array.from({ length: infants }, (_, index) => <label key={index}>Bébé {index + 1}
            <input type="number" name="infantAge" min={0} max={1} step={1} required defaultValue={infantAges[index] ?? ""}/>
          </label>)}
        </fieldset>}

        <div className="flight-preferences">
          <label>Cabine
            <select name="cabinClass" value={cabinClass} onChange={e => setCabinClass(e.target.value)}>
              <option value="ECONOMY">Économique</option>
              <option value="PREMIUM_ECONOMY">Économique premium</option>
              <option value="BUSINESS">Affaires</option>
              <option value="FIRST">Première</option>
            </select>
          </label>
          <label>Devise
            <select name="currency" value={currency} onChange={e => setCurrency(e.target.value)}>
              <option value="USD">USD</option>
              <option value="EUR">EUR</option>
            </select>
          </label>
          <label>Pays de vente (ISO)
            <input name="country" value={country} maxLength={2} minLength={2} pattern="[A-Za-z]{2}" required onChange={e => setCountry(e.target.value.toUpperCase())}/>
          </label>
        </div>
        <button className="btn flight-submit"><Plane size={16}/> Rechercher les vols</button>
      </div>
    </form>
  );
}
