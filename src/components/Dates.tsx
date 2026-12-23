"use client";
import { useState } from "react";
const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
const fr = (s: string) => s ? new Date(s + "T12:00").toLocaleDateString("fr-FR", { day: "numeric", month: "short", year: "numeric" }) : "…";
export function Dates({ names, start = "", end = "", optional = false, showNights = false }: { names: [string, string]; start?: string; end?: string; optional?: boolean; showNights?: boolean }) {
  const [a, setA] = useState(start), [b, setB] = useState(end), [open, setOpen] = useState(false), [off, setOff] = useState(0);
  const now = new Date(), today = iso(now);
  const nights = a && b ? Math.max(0, Math.round((new Date(b + "T12:00:00").getTime() - new Date(a + "T12:00:00").getTime()) / 86400000)) : 0;
  const pick = (d: string) => { if (!a || b || d <= a) { setA(d); setB(""); } else { setB(d); setOpen(false); } };
  return <div className="dates">Dates
    <button type="button" aria-expanded={open} onClick={() => setOpen(!open)}>{a ? `${fr(a)}  au  ${b ? fr(b) : optional ? "aller simple" : "…"}${showNights && b ? " · " + nights + (nights > 1 ? " nuits" : " nuit") : ""}` : "Choisir les dates"}</button>
    <input type="hidden" name={names[0]} value={a}/><input type="hidden" name={names[1]} value={b}/>
    {open && <div className="cal">
      <nav><button type="button" disabled={!off} onClick={() => setOff(off - 1)}>Précédent</button><button type="button" onClick={() => setOpen(false)}>Fermer</button><button type="button" onClick={() => setOff(off + 1)}>Suivant</button></nav>
      {[0, 1].map(i => { const m = new Date(now.getFullYear(), now.getMonth() + off + i, 1); return <section key={i}>
        <b>{m.toLocaleDateString("fr-FR", { month: "long", year: "numeric" })}</b>
        <div>{["lu", "ma", "me", "je", "ve", "sa", "di"].map(d => <small key={d}>{d}</small>)}
          {Array.from({ length: (m.getDay() + 6) % 7 }, (_, k) => <i key={"v" + k}/>)}
          {Array.from({ length: new Date(m.getFullYear(), m.getMonth() + 1, 0).getDate() }, (_, k) => { const d = iso(new Date(m.getFullYear(), m.getMonth(), k + 1));
            return <button type="button" key={d} disabled={d < today} aria-pressed={d === a || d === b} data-in={b && d > a && d < b ? true : undefined} onClick={() => pick(d)}>{k + 1}</button>; })}
        </div></section>; })}
    </div>}
  </div>;
}
