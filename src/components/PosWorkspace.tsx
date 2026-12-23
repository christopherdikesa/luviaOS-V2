"use client";

import { useMemo, useState } from "react";
import { createPosBooking } from "@/lib/actions";
import { PassportPhotoOCR } from "@/components/PassportPhotoOCR";
import { NuiteeFlightCheckout } from "@/components/NuiteeFlightCheckout";
import { ArrowLeft, ArrowRight, Check, Clock3, FileText, Plane, Hotel, ScanText, ShieldAlert, ShoppingBag, Trash2, UserRound } from "lucide-react";

type Customer = { id: string; full_name: string; phone: string | null; email: string | null };
type Passenger = { firstName: string; lastName: string; dateOfBirth: string; passportNumber: string; passportExpiry: string };
const emptyPassenger = (): Passenger => ({ firstName: "", lastName: "", dateOfBirth: "", passportNumber: "", passportExpiry: "" });
const cleanName = (value: string) => value.normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-zA-Z '-]/g, "").toUpperCase();
const dateValue = (value: string) => value ? new Date(value + "T00:00:00").getTime() : NaN;
const monthsBetween = (start: string, end: string) => {
  const a = new Date(start + "T00:00:00"), b = new Date(end + "T00:00:00");
  return (b.getFullYear() - a.getFullYear()) * 12 + b.getMonth() - a.getMonth() - (b.getDate() < a.getDate() ? 1 : 0);
};
function parseMrz(value: string): Partial<Passenger> | null {
  const lines = value.toUpperCase().split(/\r?\n/).map(line => line.replace(/\s/g, "")).filter(line => line.length >= 30);
  const first = lines.find(line => line.startsWith("P<") || line.startsWith("I<") || line.startsWith("A<"));
  const second = lines.find(line => /^[A-Z0-9<]{28,}$/.test(line) && line !== first);
  if (!first || !second || second.length < 27) return null;
  const names = first.slice(5).split("<<");
  const surname = (names[0] ?? "").replace(/</g, " ").trim();
  const given = (names[1] ?? "").replace(/</g, " ").trim();
  const dobRaw = second.slice(13, 19), expiryRaw = second.slice(21, 27);
  const toDate = (raw: string, pivot: number) => {
    if (!/^\d{6}$/.test(raw)) return "";
    const yy = Number(raw.slice(0, 2)), year = yy > pivot ? 1900 + yy : 2000 + yy;
    return year + "-" + raw.slice(2, 4) + "-" + raw.slice(4, 6);
  };
  return {
    lastName: cleanName(surname), firstName: cleanName(given),
    passportNumber: second.slice(0, 9).replace(/</g, "").trim(),
    dateOfBirth: toDate(dobRaw, 30), passportExpiry: toDate(expiryRaw, 50),
  };
}

export function PosWorkspace({ customers, initialOfferId = "", initialPrice = "", initialCurrency = "USD", initialTitle = "", initialOrigin = "", initialDestination = "", initialDepartureDate = "" }: { customers: Customer[]; initialOfferId?: string; initialPrice?: string; initialCurrency?: string; initialTitle?: string; initialOrigin?: string; initialDestination?: string; initialDepartureDate?: string }) {
  const [step, setStep] = useState(0);
  const [service, setService] = useState<"FLIGHT" | "HOTEL">("FLIGHT");
  const [customerId, setCustomerId] = useState("");
  const [title, setTitle] = useState(initialTitle);
  const [origin, setOrigin] = useState(initialOrigin);
  const [destination, setDestination] = useState(initialDestination);
  const [departureDate, setDepartureDate] = useState(initialDepartureDate);
  const [returnDate, setReturnDate] = useState("");
  const [currency, setCurrency] = useState(initialCurrency);
  const [total, setTotal] = useState(initialPrice);
  const [cost, setCost] = useState(initialPrice);
  const [passengers, setPassengers] = useState<Passenger[]>([emptyPassenger()]);
  const [mrzText, setMrzText] = useState("");
  const [mrzMessage, setMrzMessage] = useState("");
  const [paymentMethod, setPaymentMethod] = useState("CASH");
  const [paid, setPaid] = useState("");
  const [paymentReference, setPaymentReference] = useState("");
  const [confirmed, setConfirmed] = useState(false);
  const [passportOverride, setPassportOverride] = useState(false);

  const selectedCustomer = customers.find(c => c.id === customerId);
  const amount = Number(total.replace(",", ".")) || 0;
  const costAmount = Number(cost.replace(",", ".")) || 0;
  const paidAmount = Number(paid.replace(",", ".")) || 0;
  const margin = amount - costAmount;
  const passportWarnings = useMemo(() => passengers.map(p => {
    if (!p.passportExpiry || !departureDate || !/^\d{4}-\d{2}-\d{2}$/.test(p.passportExpiry)) return false;
    const expiry = dateValue(p.passportExpiry), departure = dateValue(departureDate);
    return Number.isFinite(expiry) && Number.isFinite(departure) && monthsBetween(departureDate, p.passportExpiry) < 6;
  }), [passengers, departureDate]);
  const namesValid = passengers.every(p => p.firstName.trim() && p.lastName.trim());
  const passengerDatesValid = passengers.every(p => p.dateOfBirth && p.passportExpiry && p.passportNumber.trim());
  const bookingValid = Boolean(customerId && title.trim() && origin.trim() && destination.trim() && departureDate && amount > 0 && costAmount >= 0 && margin >= 0 && namesValid && passengerDatesValid && paidAmount >= 0 && paidAmount <= amount && (!passportWarnings.some(Boolean) || passportOverride));
  const canContinue = step === 0 ? Boolean(title.trim() && origin.trim() && destination.trim() && departureDate && amount > 0 && costAmount >= 0 && margin >= 0)
    : step === 1 ? Boolean(customerId && namesValid && passengerDatesValid && (!passportWarnings.some(Boolean) || passportOverride))
    : bookingValid && confirmed;

  const updatePassenger = (index: number, patch: Partial<Passenger>) => setPassengers(current => current.map((p, i) => i === index ? { ...p, ...patch } : p));
  const importMrz = () => {
    const parsed = parseMrz(mrzText);
    if (!parsed) { setMrzMessage("MRZ non reconnue. Collez les deux lignes de la zone lisible machine du passeport."); return; }
    updatePassenger(0, { ...emptyPassenger(), ...parsed });
    setMrzMessage("Champs importés. Vérifiez chaque caractère avec le document original.");
  };
  const addPassenger = () => { if (passengers.length < 9) setPassengers(current => [...current, emptyPassenger()]); };
  const removePassenger = (index: number) => setPassengers(current => current.filter((_, i) => i !== index));
  const formatPrice = (n: number) => new Intl.NumberFormat("fr-FR", { style: "currency", currency }).format(n);
  const fullName = (p: Passenger) => [p.firstName, p.lastName].filter(Boolean).join(" ");
  const setStepSafe = (next: number) => { setStep(next); setConfirmed(false); };

  return <div className="pos-shell">
    <div className="pos-main">
      <header className="pos-header">
        <div><span className="pos-eyebrow">POSTE DE VENTE</span><h1>Nouvelle réservation</h1><p>Un dossier, trois étapes, zéro surprise.</p></div>
        <div className="pos-progress">{["Recherche", "Passagers", "Paiement"].map((label, i) => <button type="button" key={label} onClick={() => i <= step && setStepSafe(i)} className={i === step ? "active" : i < step ? "done" : ""}><span>{i < step ? <Check size={13}/> : i + 1}</span>{label}</button>)}</div>
      </header>

      {step === 0 && <section className="pos-panel">
        <div className="pos-panel-title"><div><span className="pos-eyebrow">ÉTAPE 1 / 3</span><h2>Recherche & sélection</h2><p>Renseignez le service et le prix convenu avec le client.</p></div></div>
        <div className="pos-service-switch"><button type="button" className={service === "FLIGHT" ? "selected" : ""} onClick={() => { setService("FLIGHT"); setTitle(""); }}><Plane size={17}/> Vol</button><button type="button" className={service === "HOTEL" ? "selected" : ""} onClick={() => { setService("HOTEL"); setTitle(""); }}><Hotel size={17}/> Hôtel</button></div>
        <div className="pos-grid">
          <label>{service === "FLIGHT" ? "Départ (ville ou code IATA)" : "Ville de destination"}<input value={origin} onChange={e => setOrigin(e.target.value.toUpperCase())} placeholder={service === "FLIGHT" ? "FIH — Kinshasa" : "Paris"} required/></label>
          <label>{service === "FLIGHT" ? "Destination" : "Hôtel / établissement"}<input value={destination} onChange={e => setDestination(e.target.value)} placeholder={service === "FLIGHT" ? "CDG — Paris" : "Nom de l'hôtel"} required/></label>
          <label>Date de départ / arrivée<input type="date" value={departureDate} onChange={e => setDepartureDate(e.target.value)} required/></label>
          <label>{service === "FLIGHT" ? "Date de retour (facultative)" : "Date de départ"}<input type="date" value={returnDate} min={departureDate} onChange={e => setReturnDate(e.target.value)}/></label>
          <label className="pos-wide">Désignation du produit<input value={title} onChange={e => setTitle(e.target.value)} placeholder="Vol Kinshasa – Paris · Aller-retour" required/></label>
          <label>Devise<select value={currency} onChange={e => setCurrency(e.target.value)}><option>USD</option><option>EUR</option><option>CDF</option></select></label>
          <label>Prix de vente<input inputMode="decimal" value={total} onChange={e => setTotal(e.target.value)} placeholder="0.00" required/></label>
          <label>Coût fournisseur<input inputMode="decimal" value={cost} onChange={e => setCost(e.target.value)} placeholder="0.00" required/></label>
        </div>
        {margin < 0 && <p className="pos-alert"><ShieldAlert size={16}/> Le prix de vente est inférieur au coût fournisseur.</p>}
        <div className="pos-inline-note"><Clock3 size={15}/> La recherche tarifaire en direct reste accessible dans les modules Vols et Hébergement. Le tarif doit être confirmé avant encaissement.</div>
        <div className="pos-actions"><span>Les champs marqués sont requis.</span><button className="btn" type="button" disabled={!canContinue} onClick={() => setStepSafe(1)}>Continuer <ArrowRight size={16}/></button></div>
      </section>}

      {step === 1 && <section className="pos-panel">
        <div className="pos-panel-title"><div><span className="pos-eyebrow">ÉTAPE 2 / 3</span><h2>Passagers</h2><p>Les noms doivent correspondre exactement au document de voyage.</p></div><button type="button" className="pos-back" onClick={() => setStepSafe(0)}><ArrowLeft size={15}/> Retour</button></div>
        <label className="pos-customer">Client du dossier<select value={customerId} onChange={e => setCustomerId(e.target.value)} required><option value="">Sélectionner un client…</option>{customers.map(c => <option key={c.id} value={c.id}>{c.full_name}{c.phone ? " · " + c.phone : ""}</option>)}</select></label>
        <div className="pos-mrz"><div><ScanText size={18}/><div><b>Lecture MRZ</b><p>Collez les deux lignes de la zone lisible machine du passeport. Vérifiez toujours les données importées.</p></div></div><textarea value={mrzText} onChange={e => setMrzText(e.target.value)} placeholder={"P<UTOERIKSSON<<ANNA<MARIA...\nL898902C36UTO7408122F1204159..."} rows={2}/><button type="button" onClick={importMrz}>Importer les données MRZ</button>{mrzMessage && <small>{mrzMessage}</small>}</div>
        <PassportPhotoOCR onText={setMrzText}/>
        {passengers.map((p, i) => <article className="pos-passenger" key={i}><header><b><UserRound size={16}/> Passager {i + 1}</b>{passengers.length > 1 && <button type="button" onClick={() => removePassenger(i)} aria-label="Supprimer"><Trash2 size={15}/></button>}</header><div className="pos-grid">
          <label>Prénom(s)<input autoComplete="off" value={p.firstName} onChange={e => updatePassenger(i, { firstName: cleanName(e.target.value) })} placeholder="JEAN PAUL" required/></label>
          <label>Nom<input autoComplete="off" value={p.lastName} onChange={e => updatePassenger(i, { lastName: cleanName(e.target.value) })} placeholder="DUPONT" required/></label>
          <label>Date de naissance<input type="date" value={p.dateOfBirth} onChange={e => updatePassenger(i, { dateOfBirth: e.target.value })} required/></label>
          <label>Numéro de passeport<input autoComplete="off" value={p.passportNumber} onChange={e => updatePassenger(i, { passportNumber: e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, "") })} required/></label>
          <label className="pos-wide">Expiration du passeport<input type="date" value={p.passportExpiry} onChange={e => updatePassenger(i, { passportExpiry: e.target.value })} required/>{passportWarnings[i] && <small className="pos-warning">Passeport expirant à moins de 6 mois du départ. Vérification obligatoire auprès de la destination et du transporteur.</small>}</label>
        </div></article>)}
        <button type="button" className="pos-add-passenger" onClick={addPassenger} disabled={passengers.length >= 9}>+ Ajouter un passager</button>
        {passportWarnings.some(Boolean) && <label className="pos-confirm"><input type="checkbox" checked={passportOverride} onChange={e => setPassportOverride(e.target.checked)}/> J’ai vérifié les règles d’entrée et le transporteur accepte ce passeport malgré sa validité inférieure à six mois.</label>}
        <div className="pos-actions"><button className="pos-back" type="button" onClick={() => setStepSafe(0)}><ArrowLeft size={15}/> Retour</button><button className="btn" type="button" disabled={!canContinue} onClick={() => setStepSafe(2)}>Continuer <ArrowRight size={16}/></button></div>
      </section>}

      {step === 2 && <section className="pos-panel">
        <div className="pos-panel-title"><div><span className="pos-eyebrow">ÉTAPE 3 / 3</span><h2>Paiement & validation</h2><p>Faites confirmer les informations par le client avant toute émission.</p></div><button type="button" className="pos-back" onClick={() => setStepSafe(1)}><ArrowLeft size={15}/> Retour</button></div>
        <div className="pos-mirror"><span className="pos-eyebrow">RÉCAPITULATIF CLIENT — À PRÉSENTER</span><h2>{passengers.map(fullName).join(" · ")}</h2><div><b>{origin} → {destination}</b><span>{departureDate}{returnDate ? " → " + returnDate : ""}</span></div><p>{title}</p></div>
        <div className="pos-grid">
          <label>Mode de paiement<select value={paymentMethod} onChange={e => setPaymentMethod(e.target.value)}><option value="CASH">Espèces</option><option value="CARD" disabled>Carte (Stripe via Nuitee pour vols uniquement)</option><option value="MOBILE_MONEY" disabled>Mobile Money (à venir — non activé)</option><option value="BANK_TRANSFER">Virement bancaire</option></select></label>
          <label>Montant effectivement reçu<input inputMode="decimal" value={paid} onChange={e => setPaid(e.target.value)} placeholder="0.00"/></label>
          <label className="pos-wide">Référence de transaction / reçu<input value={paymentReference} onChange={e => setPaymentReference(e.target.value)} placeholder="Référence opérateur ou numéro du reçu"/></label>
        </div>
        <p className="pos-payment-note">Espèces/virement : déclaration manuelle uniquement. Le montant et la référence ne sont pas enregistrés comme transaction. Stripe est utilisé dans le checkout Nuitee des vols. Carte hors Nuitee et Mobile Money restent désactivés.</p>
        {service === "FLIGHT" && <NuiteeFlightCheckout passengers={passengers} customerEmail={selectedCustomer?.email ?? ""} customerPhone={selectedCustomer?.phone ?? ""} initialOfferId={initialOfferId}/>}
        <label className="pos-confirm"><input type="checkbox" checked={confirmed} onChange={e => setConfirmed(e.target.checked)}/> Le client a vérifié et confirmé l&apos;orthographe des noms, les dates et la destination. J&apos;ai vérifié le paiement reçu.</label>
        {paidAmount > amount && <p className="pos-alert">Le montant reçu dépasse le total du dossier.</p>}
        <form action={createPosBooking} className="pos-actions">
          <input type="hidden" name="customerId" value={customerId}/><input type="hidden" name="title" value={title}/><input type="hidden" name="currency" value={currency}/>
          <input type="hidden" name="total" value={total}/><input type="hidden" name="cost" value={cost}/>
          <input type="hidden" name="type" value={service}/><input type="hidden" name="passengerCount" value={passengers.length}/>
          <input type="hidden" name="departureDate" value={departureDate}/><input type="hidden" name="returnDate" value={returnDate}/>
          <input type="hidden" name="origin" value={origin}/><input type="hidden" name="destination" value={destination}/>
          <button className="pos-back" type="button" onClick={() => setStepSafe(1)}><ArrowLeft size={15}/> Retour</button>
          <button className="btn" type="submit" disabled={!canContinue}>Enregistrer le dossier <Check size={16}/></button>
        </form>
      </section>}
    </div>

    <aside className="pos-cart">
      <div className="pos-cart-head"><div><span className="pos-eyebrow">DOSSIER EN COURS</span><h2><ShoppingBag size={17}/> Résumé vivant</h2></div><span className="pos-cart-dot"/></div>
      <div className="pos-cart-section"><small>PRESTATION</small><b>{title || "Aucune prestation sélectionnée"}</b><span>{service === "FLIGHT" ? "Vol" : "Hébergement"} · {origin || "Départ"} → {destination || "Destination"}</span><span>{departureDate || "Date à définir"}{returnDate ? " → " + returnDate : ""}</span></div>
      <div className="pos-cart-section"><small>CLIENT</small><b>{selectedCustomer?.full_name || "Non sélectionné"}</b><span>{selectedCustomer?.phone || selectedCustomer?.email || "Coordonnées non renseignées"}</span></div>
      <div className="pos-cart-section"><small>PASSAGERS ({passengers.length})</small>{passengers.map((p, i) => <span key={i}>{fullName(p) || "Passager " + (i + 1)}</span>)}</div>
      <div className="pos-cart-totals"><div><span>Coût fournisseur</span><b>{formatPrice(costAmount)}</b></div><div><span>Marge brute</span><b>{formatPrice(margin)}</b></div><div className="pos-total"><span>Total client</span><strong>{formatPrice(amount)}</strong></div><div><span>Reçu</span><b>{formatPrice(paidAmount)}</b></div><div><span>Solde</span><b>{formatPrice(Math.max(0, amount - paidAmount))}</b></div></div>
      <div className="pos-cart-footer"><FileText size={15}/> Le dossier sera enregistré sans données de passeport ni détail de paiement.</div>
    </aside>
  </div>;
}
