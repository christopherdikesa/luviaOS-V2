"use client";
import { useEffect, useRef, useState } from "react";
import { AIRPORTS, norm } from "@/lib/airports";
type O = { id: string; label: string; sub: string };
export function Place({ label, name, kind, id = "", text = "" }: { label: string; name: string; kind: "air" | "hotel"; id?: string; text?: string }) {
  const [value, setValue] = useState(text || AIRPORTS.find(a => a.id === id)?.label || "");
  const [picked, setPicked] = useState(id);
  const [open, setOpen] = useState(false);
  const [list, setList] = useState<O[]>([]);
  const [error, setError] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (!open) return;
    if (kind === "air") { setList(AIRPORTS.filter(a => norm(a.label + a.sub).includes(norm(value))).slice(0, 7)); return; }
    const c = new AbortController();
    const t = setTimeout(() => fetch(`/api/places?q=${encodeURIComponent(value)}`, { signal: c.signal })
      .then(r => { if (!r.ok) throw 0; return r.json(); }).then(d => { setList(d); setError(false); })
      .catch(() => { if (!c.signal.aborted) setError(true); }), 300);
    return () => { clearTimeout(t); c.abort(); };
  }, [value, open, kind]);
  const pick = (o: O) => { setValue(o.label); setPicked(o.id); setOpen(false); inputRef.current?.setCustomValidity(""); };
  return <label className="place">{label}
    <input value={value} required autoComplete="off" placeholder="Ville ou destination" onFocus={e => e.target.select()} onBlur={() => setOpen(false)}
      ref={el => { inputRef.current = el; el?.setCustomValidity(picked ? "" : "Choisissez une proposition dans la liste"); }}
      onChange={e => { setValue(e.target.value); setPicked(""); e.currentTarget.setCustomValidity("Choisissez une proposition dans la liste"); setOpen(true); }}
      onKeyDown={e => { if (e.key === "Enter" && open && list[0]) { e.preventDefault(); pick(list[0]); } if (e.key === "Escape") setOpen(false); }}/>
    <input type="hidden" name={name} value={picked}/><input type="hidden" name={name + "Label"} value={value}/>
    {open && <span className="drop">{error ? <small>Recherche indisponible. Vérifiez la clé Nuitée.</small> : list.map(o => <button type="button" key={o.id} onMouseDown={e => { e.preventDefault(); pick(o); }}><b>{o.label}</b><small>{o.sub}</small></button>)}</span>}
  </label>;
}
