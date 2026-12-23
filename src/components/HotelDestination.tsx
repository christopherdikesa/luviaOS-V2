"use client";

import { useEffect, useRef, useState } from "react";
import { Crosshair, MapPin, Search } from "lucide-react";

export type HotelDestinationValue = {
  place: string;
  placeLabel: string;
  placeKind: string;
  placeLat: string;
  placeLng: string;
  placeCity: string;
  placeCountry: string;
  radius: string;
};

type Option = {
  id: string;
  label: string;
  sub: string;
  kind?: string;
  lat?: number;
  lng?: number;
  cityName?: string;
  countryCode?: string;
};

export function HotelDestination({ initial }: { initial: HotelDestinationValue }) {
  const [value, setValue] = useState(initial.placeLabel || "");
  const [selected, setSelected] = useState(Boolean(initial.place || initial.placeLat));
  const [placeId, setPlaceId] = useState(initial.place || "");
  const [placeKind, setPlaceKind] = useState(initial.placeKind || "");
  const [lat, setLat] = useState(initial.placeLat || "");
  const [lng, setLng] = useState(initial.placeLng || "");
  const [city, setCity] = useState(initial.placeCity || "");
  const [country, setCountry] = useState(initial.placeCountry || "");
  const [radius, setRadius] = useState(initial.radius || "15000");
  const [open, setOpen] = useState(false);
  const [options, setOptions] = useState<Option[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!open || value.trim().length < 2 || selected) {
      setOptions([]);
      return;
    }
    const controller = new AbortController();
    const timer = setTimeout(() => {
      setLoading(true);
      setError("");
      fetch("/api/places?q=" + encodeURIComponent(value), { signal: controller.signal })
        .then(async response => {
          if (!response.ok) throw new Error("Recherche de destination indisponible.");
          return response.json();
        })
        .then((data: Option[] | { error?: string }) => {
          if (!Array.isArray(data)) throw new Error(data.error || "Réponse de destination invalide.");
          setOptions(data);
        })
        .catch(err => {
          if (!controller.signal.aborted) setError(err instanceof Error ? err.message : "Recherche impossible.");
        })
        .finally(() => {
          if (!controller.signal.aborted) setLoading(false);
        });
    }, 280);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [value, open, selected]);

  const choose = (option: Option) => {
    setValue(option.label);
    setPlaceId(option.id);
    setPlaceKind(option.kind || "");
    setLat(option.lat ? String(option.lat) : "");
    setLng(option.lng ? String(option.lng) : "");
    setCity(option.cityName || "");
    setCountry(option.countryCode || "");
    setSelected(true);
    setOpen(false);
    inputRef.current?.setCustomValidity("");
  };

  const aroundMe = () => {
    if (!navigator.geolocation) {
      setError("La géolocalisation n'est pas disponible sur cet appareil.");
      return;
    }
    setLoading(true);
    setError("");
    navigator.geolocation.getCurrentPosition(
      position => {
        setValue("Autour de moi");
        setPlaceId("");
        setPlaceKind("coordinates");
        setLat(String(position.coords.latitude));
        setLng(String(position.coords.longitude));
        setCity("");
        setCountry("");
        setRadius("15000");
        setSelected(true);
        setOpen(false);
        inputRef.current?.setCustomValidity("");
        setLoading(false);
      },
      () => {
        setError("Autorisez la géolocalisation ou choisissez une destination.");
        setLoading(false);
      },
      { enableHighAccuracy: false, timeout: 10000, maximumAge: 300000 }
    );
  };

  return <label className="hotel-destination">
    <span className="hotel-field-label"><MapPin size={15}/> Destination</span>
    <div className="hotel-destination-input">
      <input
        ref={inputRef}
        value={value}
        required
        autoComplete="off"
        placeholder="Ville, quartier, aéroport ou hôtel"
        onFocus={() => { setOpen(true); if (selected && placeKind !== "coordinates") inputRef.current?.select(); }}
        onBlur={() => setTimeout(() => setOpen(false), 120)}
        onChange={event => {
          setValue(event.target.value);
          setSelected(false);
          setPlaceId("");
          setPlaceKind("");
          setLat("");
          setLng("");
          setCity("");
          setCountry("");
          setError("");
          event.currentTarget.setCustomValidity("Choisissez une destination dans les suggestions.");
          setOpen(true);
        }}
        onKeyDown={event => {
          if (event.key === "Enter" && open && options[0]) {
            event.preventDefault();
            choose(options[0]);
          }
          if (event.key === "Escape") setOpen(false);
        }}
        aria-label="Destination"
      />
      <button type="button" className="hotel-around" onMouseDown={event => event.preventDefault()} onClick={aroundMe} title="Rechercher autour de ma position">
        <Crosshair size={15}/> <span>Autour de moi</span>
      </button>
      {open && !selected && (options.length > 0 || loading || error) && <div className="hotel-place-dropdown">
        {loading && <p>Recherche des destinations…</p>}
        {error && <p className="hotel-error">{error}</p>}
        {options.map(option => <button key={option.id} type="button" onMouseDown={event => event.preventDefault()} onClick={() => choose(option)}>
          <b>{option.label}</b><small>{option.sub}{option.kind ? " · " + option.kind : ""}</small>
        </button>)}
      </div>}
    </div>
    <input type="hidden" name="place" value={placeId}/>
    <input type="hidden" name="placeLabel" value={value}/>
    <input type="hidden" name="placeKind" value={placeKind}/>
    <input type="hidden" name="placeLat" value={lat}/>
    <input type="hidden" name="placeLng" value={lng}/>
    <input type="hidden" name="placeCity" value={city}/>
    <input type="hidden" name="placeCountry" value={country}/>
    <input type="hidden" name="radius" value={radius}/>
    {!selected && value && <small className="hotel-help">Sélectionnez une destination proposée pour lancer la recherche.</small>}
  </label>;
}
