"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { CreditCard, FileDown, Mail, MessageCircle } from "lucide-react";
import { PassportPhotoOCR } from "@/components/PassportPhotoOCR";

declare global {
  interface Window { Stripe?: (key: string) => StripeInstance }
}
type StripeInstance = {
  elements: () => { create: (type: "card") => StripeCard };
  confirmCardPayment: (secret: string, data: { payment_method: { card: StripeCard } }) => Promise<{ paymentIntent?: { status: string }; error?: { message?: string } }>;
};
type StripeCard = { mount: (selector: string) => void; destroy: () => void };
type Product = "FLIGHT" | "HOTEL";
type ExtraPassenger = { firstName:string; lastName:string; dob:string; gender:string; nationality:string; passport:string; expiry:string; issueCountry:string };
type HotelGuest = { firstName:string; lastName:string };
type Props = { product: Product; offerId: string; title: string; detail: string; price: string; currency: string; passengerCount:number; passengerTypes:number[]; roomOccupancies:number[] };

const clean = (value: string) => value.normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-zA-Z '-]/g, "").trim().toUpperCase();

function mrzCheck(value: string, check: string) {
  const weights = [7, 3, 1];
  const total = [...value].reduce((sum, char, index) => {
    const code = char === "<" ? 0 : /[0-9]/.test(char) ? Number(char) : char.charCodeAt(0) - 55;
    return sum + code * weights[index % 3];
  }, 0);
  return check === String(total % 10);
}

function parseMrz(text: string) {
  const normalized = text.toUpperCase().replace(/[«‹]/g, "<");
  const lines = normalized.split(/\r?\n/).map(line => line.replace(/[^A-Z0-9<]/g, "")).filter(line => line.length >= 40);
  const first = lines.find(line => line.startsWith("P<"));
  const second = lines.find(line => line !== first && line.length >= 42 && /^[A-Z0-9<]+$/.test(line));
  if (!first || !second) return null;

  const line1 = first.padEnd(44, "<").slice(0, 44);
  let line2 = second.padEnd(44, "<").slice(0, 44);
  const numericPositions = [0,1,2,3,4,5,6,7,8,9,13,14,15,16,17,18,19,21,22,23,24,25,26,27,28,29,30,31,32,33,34,35,36,37,38,39,40,41,42,43];
  const replacements: Record<string, string> = { O:"0", Q:"0", D:"0", I:"1", L:"1", S:"5", B:"8", Z:"2" };
  const chars = line2.split("");
  for (const index of numericPositions) chars[index] = replacements[chars[index]] ?? chars[index];
  line2 = chars.join("");

  const documentNumber = line2.slice(0, 9);
  const birth = line2.slice(13, 19);
  const expiry = line2.slice(21, 27);
  const personal = line2.slice(28, 42);
  const checksValid =
    mrzCheck(documentNumber, line2[9]) &&
    mrzCheck(birth, line2[19]) &&
    mrzCheck(expiry, line2[27]) &&
    (line2[42] === "<" || mrzCheck(personal, line2[42])) &&
    mrzCheck(line2.slice(0, 10) + line2.slice(13, 20) + line2.slice(21, 43), line2[43]);
  if (!checksValid) return null;

  const names = line1.slice(5).split("<<");
  const toDate = (raw: string, pivot: number) => {
    if (!/^\d{6}$/.test(raw)) return "";
    const yy = Number(raw.slice(0, 2));
    return (yy > pivot ? 1900 + yy : 2000 + yy) + "-" + raw.slice(2, 4) + "-" + raw.slice(4, 6);
  };
  return {
    lastName: clean((names[0] ?? "").replace(/</g, " ")),
    firstName: clean((names[1] ?? "").replace(/</g, " ")),
    passportNumber: documentNumber.replace(/</g, ""),
    dateOfBirth: toDate(birth, 30),
    passportExpiry: toDate(expiry, 50),
    sex: line2[20] === "M" || line2[20] === "F" ? line2[20] : "",
  };
}

export function BookingCheckout({ product, offerId, title, detail, price, currency, passengerCount, passengerTypes, roomOccupancies }: Props) {
  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [email, setEmail] = useState("");
  const [phoneCode, setPhoneCode] = useState("+243");
  const [phone, setPhone] = useState("");
  const [extraPassengers, setExtraPassengers] = useState<ExtraPassenger[]>(() => Array.from({length: product === "FLIGHT" ? Math.max(0, passengerCount - 1) : 0}, () => ({firstName:"",lastName:"",dob:"",gender:"",nationality:"CD",passport:"",expiry:"",issueCountry:"CD"})));
  const [extraHotelGuests, setExtraHotelGuests] = useState<HotelGuest[]>(() => Array.from({length: product === "HOTEL" ? Math.max(0, roomOccupancies.reduce((sum,value)=>sum+value,0)-1) : 0}, () => ({firstName:"",lastName:""})));
  const [dob, setDob] = useState("");
  const [gender, setGender] = useState("");
  const [nationality, setNationality] = useState("CD");
  const [passport, setPassport] = useState("");
  const [expiry, setExpiry] = useState("");
  const [issueCountry, setIssueCountry] = useState("CD");
  const [sessionId, setSessionId] = useState("");
  const [transactionId, setTransactionId] = useState("");
  const [clientSecret, setClientSecret] = useState("");
  const [stripeKey, setStripeKey] = useState(process.env.NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY ?? "");
  const [bookingId, setBookingId] = useState("");
  const [finalPrice, setFinalPrice] = useState<number | null>(null);
  const [finalCurrency, setFinalCurrency] = useState(currency);
  const [bookingStatus, setBookingStatus] = useState("");
  const [busy, setBusy] = useState(false);
  const [stripeReady, setStripeReady] = useState(false);
  const [message, setMessage] = useState("");
  const [emailTo, setEmailTo] = useState("");
  const stripeRef = useRef<StripeInstance | null>(null);
  const cardRef = useRef<StripeCard | null>(null);

  useEffect(() => {
    if (!stripeKey || !sessionId || !clientSecret) return;
    const mount = () => {
      if (!window.Stripe || stripeRef.current) return;
      stripeRef.current = window.Stripe(stripeKey);
      cardRef.current = stripeRef.current.elements().create("card");
      cardRef.current.mount("#booking-stripe-card");
      setStripeReady(true);
    };
    if (window.Stripe) {
      mount();
    } else {
      const script = document.createElement("script");
      script.src = "https://js.stripe.com/v3/";
      script.async = true;
      script.onload = mount;
      document.head.appendChild(script);
    }
    return () => {
      cardRef.current?.destroy();
      cardRef.current = null;
      stripeRef.current = null;
      setStripeReady(false);
    };
  }, [stripeKey, sessionId, clientSecret]);

  const updateExtraPassenger = (index:number,key:keyof ExtraPassenger,value:string) => setExtraPassengers(current=>current.map((passenger,i)=>i===index?{...passenger,[key]:value}:passenger));

  const onPassportText = (text: string) => {
    const parsed = parseMrz(text);
    if (!parsed) {
      setMessage("MRZ non reconnue ou contrôle de cohérence invalide. Saisissez les champs manuellement et vérifiez le passeport.");
      return;
    }
    setFirstName(parsed.firstName);
    setLastName(parsed.lastName);
    setPassport(parsed.passportNumber);
    setDob(parsed.dateOfBirth);
    setExpiry(parsed.passportExpiry);
    if (parsed.sex) setGender(parsed.sex);\n    setMessage("MRZ lue et chiffres de contrôle vérifiés. Vérifiez chaque donnée sur le passeport original.");
  };

  async function post(action: string, extra: Record<string, unknown> = {}) {
    const response = await fetch("/api/booking/checkout", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action, sessionId, ...extra }),
    });
    const data = await response.json() as Record<string, unknown>;
    if (!response.ok) throw new Error(String(data.error ?? "La réservation a échoué."));
    return data;
  }

  async function prebook() {
    setBusy(true);
    setMessage("Vérification de l&apos;offre et pré-réservation…");
    try {
      const guest = {
        firstName: clean(firstName),
        lastName: clean(lastName),
        birthday: dob,
        gender,
        nationality: nationality.toUpperCase(),
        documentType: "passport" as const,
        documentNumber: passport,
        documentExpiry: expiry,
        documentIssueCountry: issueCountry.toUpperCase(),
        passengerType: passengerTypes[0] ?? 0,
      };
      const passengers = [guest, ...extraPassengers.map((passenger,index)=>({
        firstName:clean(passenger.firstName),
        lastName:clean(passenger.lastName),
        birthday:passenger.dob,
        gender:passenger.gender,
        nationality:passenger.nationality.toUpperCase(),
        documentType:"passport" as const,
        documentNumber:passenger.passport,
        documentExpiry:passenger.expiry,
        documentIssueCountry:passenger.issueCountry.toUpperCase(),
        passengerType:passengerTypes[index+1] ?? 0,
      }))];
      const result = await post("prebook", {
        product,
        offerId,
        title,
        detail,
        guest,
        passengers: product === "FLIGHT" ? passengers : undefined,
        hotelGuests: product === "HOTEL" ? [ {firstName:clean(firstName),lastName:clean(lastName),occupancyNumber:1}, ...extraHotelGuests.map((passenger,index)=>({firstName:clean(passenger.firstName),lastName:clean(passenger.lastName),occupancyNumber:roomOccupancies.flatMap((count,roomIndex)=>Array.from({length:count},()=>roomIndex+1))[index+1]??1})) ] : undefined,
        contact: { email, phoneCountryCode: phoneCode, phoneNumber: phone },
        price,
        currency,
      });
      setSessionId(String(result.sessionId));
      setTransactionId(String(result.transactionId));
      setClientSecret(String(result.clientSecret));
      setStripeKey(String(result.publishableKey ?? process.env.NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY ?? ""));
      setFinalPrice(typeof result.finalPrice === "number" ? result.finalPrice : null);
      setFinalCurrency(String(result.finalCurrency ?? currency));
      setMessage("Offre confirmée temporairement. Le paiement doit être effectué avant expiration de la pré-réservation.");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Pré-réservation impossible.");
    } finally {
      setBusy(false);
    }
  }

  async function payAndBook() {
    if (!stripeRef.current || !cardRef.current || !clientSecret) {
      setMessage("Le paiement sécurisé n'est pas prêt. Vérifiez la configuration Stripe retournée par Nuitee.");
      return;
    }
    setBusy(true);
    setMessage("Confirmation du paiement…");
    try {
      const payment = await stripeRef.current.confirmCardPayment(clientSecret, { payment_method: { card: cardRef.current } });
      if (payment.error || payment.paymentIntent?.status !== "succeeded") {
        throw new Error(payment.error?.message ?? "Le paiement n'a pas été confirmé.");
      }
      setMessage("Paiement confirmé. Finalisation de la réservation auprès du fournisseur…");
      const result = await post("book", { transactionId, paymentConfirmed: true });
      setBookingId(String(result.bookingId ?? ""));
      setBookingStatus(String(result.status ?? "PENDING_CONFIRMATION"));
      const providerMessage=String(result.status ?? "PENDING_CONFIRMATION") === "CONFIRMED"
        ? "Réservation confirmée. Votre voucher est prêt."
        : "Paiement confirmé. Le fournisseur traite encore la réservation; le voucher sera disponible après confirmation.";
      setMessage(result.internalBookingSaved===false ? providerMessage+" Attention : la réservation fournisseur existe, mais son enregistrement dans la liste interne a échoué." : providerMessage);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Paiement ou réservation impossible.");
    } finally {
      setBusy(false);
    }
  }

  async function refresh() {
    if (!sessionId) return;
    setBusy(true);
    try {
      const result = await post("status");
      setBookingStatus(String(result.status ?? ""));
      setMessage("Statut fournisseur : " + String(result.status ?? "inconnu"));
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Actualisation impossible.");
    } finally {
      setBusy(false);
    }
  }

  async function shareVoucher() {
    if (!bookingId) return;
    const fallback = window.open("about:blank", "_blank");
    setBusy(true);
    try {
      const response = await fetch("/api/booking/voucher", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ product, bookingId, firstName, lastName, title, detail, price: String(finalPrice ?? price), currency: finalCurrency }),
      });
      if (!response.ok) {
        const result = await response.json() as { error?: string };
        throw new Error(result.error ?? "Voucher indisponible.");
      }
      const blob = await response.blob();
      const file = new File([blob], "voucher-" + bookingId + ".pdf", { type: "application/pdf" });
      if (navigator.share && navigator.canShare?.({ files: [file] })) {
        fallback?.close();
        await navigator.share({ files: [file], title: "Voucher LuviaOS " + bookingId, text: "Réservation confirmée — " + title });
        setMessage("Voucher partagé.");
      } else {
        const url = URL.createObjectURL(blob);
        const anchor = document.createElement("a");
        anchor.href = url;
        anchor.download = file.name;
        anchor.click();
        URL.revokeObjectURL(url);
        const wa = "https://wa.me/?text=" + shareText;
        if (fallback) fallback.location.href = wa;
        else window.location.href = wa;
        setMessage("PDF téléchargé. WhatsApp est ouvert pour choisir le destinataire.");
      }
    } catch (error) {
      fallback?.close();
      setMessage(error instanceof Error ? error.message : "Partage impossible.");
    } finally {
      setBusy(false);
    }
  }

  async function sendEmail() {
    if (!emailTo.trim() || !bookingId) return;
    setBusy(true);
    try {
      const response = await fetch("/api/booking/notifications", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          to: emailTo,
          product,
          bookingId,
          firstName,
          lastName,
          title,
          detail,
          price: String(finalPrice ?? price),
          currency: finalCurrency,
        }),
      });
      const result = await response.json() as { error?: string };
      if (!response.ok) throw new Error(result.error ?? "Envoi impossible.");
      setMessage("Confirmation envoyée par email.");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Envoi impossible.");
    } finally {
      setBusy(false);
    }
  }

  const shareText = encodeURIComponent("Réservation LuviaOS " + bookingId + " — " + title + " — " + detail);
  const flightIdentityValid = product !== "FLIGHT" || (Boolean(dob && gender && nationality && passport && expiry && issueCountry) && extraPassengers.every(passenger=>Boolean(passenger.firstName&&passenger.lastName&&passenger.dob&&passenger.gender&&passenger.nationality&&passenger.passport&&passenger.expiry&&passenger.issueCountry)));
  const hotelIdentityValid = product !== "HOTEL" || extraHotelGuests.every(guest=>Boolean(guest.firstName&&guest.lastName));

  return (
    <main className="page booking-checkout">
      <nav className="booking-crumb"><Link href={product === "HOTEL" ? "/hotels" : "/flights"}>Retour aux résultats</Link><span> / Réservation</span></nav>
      <header>
        <span className="eyebrow">RÉSERVATION · {product === "HOTEL" ? "HÉBERGEMENT" : "VOL"}</span>
        <h1>Finaliser votre réservation</h1>
        <p>Votre sélection provient directement des résultats live. Le fournisseur revérifie le tarif avant le paiement.</p>
      </header>
      <div className="booking-layout">
        <section className="booking-form panel">
          <h2>1. Identité du voyageur</h2>
          <PassportPhotoOCR onText={onPassportText} />
          <div className="booking-fields">
            <label>Prénom<input value={firstName} onChange={event => setFirstName(clean(event.target.value))} autoComplete="given-name" required /></label>
            <label>Nom<input value={lastName} onChange={event => setLastName(clean(event.target.value))} autoComplete="family-name" required /></label>
            <label>Email<input type="email" value={email} onChange={event => { setEmail(event.target.value); setEmailTo(event.target.value); }} autoComplete="email" required /></label>
            <label>Indicatif<input value={phoneCode} onChange={event => setPhoneCode(event.target.value)} placeholder="+243" /></label>
            <label>Téléphone<input value={phone} onChange={event => setPhone(event.target.value)} autoComplete="tel" required /></label>
            {product === "HOTEL" && extraHotelGuests.map((guest,index)=><fieldset className="booking-passenger-extra" key={index}>
              <legend>Voyageur {index+2} · Chambre {roomOccupancies.flatMap((count,roomIndex)=>Array.from({length:count},()=>roomIndex+1))[index+1]??1}</legend>
              <label>Prénom<input value={guest.firstName} onChange={event=>setExtraHotelGuests(current=>current.map((item,i)=>i===index?{...item,firstName:clean(event.target.value)}:item))} required/></label>
              <label>Nom<input value={guest.lastName} onChange={event=>setExtraHotelGuests(current=>current.map((item,i)=>i===index?{...item,lastName:clean(event.target.value)}:item))} required/></label>
            </fieldset>)}
            {product === "FLIGHT" && <>
              <label>Date de naissance<input type="date" value={dob} onChange={event => setDob(event.target.value)} required /></label>
              <label>Nationalité (ISO 2)<input value={nationality} onChange={event => setNationality(event.target.value.toUpperCase().slice(0, 2))} required /></label>
              <label>Sexe<select value={gender} onChange={event => setGender(event.target.value)} required><option value="">Sélectionner</option><option value="M">Masculin</option><option value="F">Féminin</option></select></label>
              <label>Numéro du passeport<input value={passport} onChange={event => setPassport(event.target.value.toUpperCase())} required /></label>
              <label>Expiration du passeport<input type="date" value={expiry} onChange={event => setExpiry(event.target.value)} required /></label>
              <label>Pays d&apos;émission (ISO 2)<input value={issueCountry} onChange={event => setIssueCountry(event.target.value.toUpperCase().slice(0, 2))} required /></label>
              {extraPassengers.map((passenger,index)=><fieldset className="booking-passenger-extra" key={index}>
                <legend>{passengerTypes[index+1]===1?"Enfant":passengerTypes[index+1]===2?"Bébé":"Voyageur"} {index+2}</legend>
                <label>Prénom<input value={passenger.firstName} onChange={event=>updateExtraPassenger(index,"firstName",clean(event.target.value))} required/></label>
                <label>Nom<input value={passenger.lastName} onChange={event=>updateExtraPassenger(index,"lastName",clean(event.target.value))} required/></label>
                <label>Date de naissance<input type="date" value={passenger.dob} onChange={event=>updateExtraPassenger(index,"dob",event.target.value)} required/></label>
                <label>Sexe<select value={passenger.gender} onChange={event=>updateExtraPassenger(index,"gender",event.target.value)} required><option value="">Sélectionner</option><option value="M">Masculin</option><option value="F">Féminin</option></select></label>
                <label>Nationalité ISO 2<input value={passenger.nationality} onChange={event=>updateExtraPassenger(index,"nationality",event.target.value.toUpperCase().slice(0,2))} required/></label>
                <label>Numéro du passeport<input value={passenger.passport} onChange={event=>updateExtraPassenger(index,"passport",event.target.value.toUpperCase())} required/></label>
                <label>Expiration du passeport<input type="date" value={passenger.expiry} onChange={event=>updateExtraPassenger(index,"expiry",event.target.value)} required/></label>
                <label>Pays d&apos;émission ISO 2<input value={passenger.issueCountry} onChange={event=>updateExtraPassenger(index,"issueCountry",event.target.value.toUpperCase().slice(0,2))} required/></label>
              </fieldset>)}
            </>}
          </div>
          {message && <p className="notice" role="status">{message}</p>}
          {!sessionId && <button className="btn" type="button" disabled={busy || !offerId || !firstName || !lastName || !email || !phone || !flightIdentityValid || !hotelIdentityValid} onClick={() => void prebook()}>Vérifier et pré-réserver</button>}
          {sessionId && !bookingId && <section className="booking-payment">
            <h2>2. Paiement sécurisé</h2>
            <p>Le fournisseur a confirmé temporairement l&apos;offre. Payez le montant verrouillé par cette pré-réservation.</p>
            <div id="booking-stripe-card" className="booking-card-element" />
            <button className="btn" type="button" disabled={busy || !clientSecret || !stripeReady} onClick={() => void payAndBook()}><CreditCard size={16} /> Payer et confirmer la réservation</button>
          </section>}
          {bookingId && <section className="booking-confirmation">
            <h2>3. Réservation fournisseur</h2>
            <p>Référence : <b>{bookingId}</b></p>
            <p>Statut : <b>{bookingStatus}</b></p>
            {bookingStatus.toUpperCase() !== "CONFIRMED" && <button type="button" className="btn" disabled={busy} onClick={() => void refresh()}>Actualiser le statut</button>}
          </section>}
        </section>
        <aside className="booking-summary panel">
          <h2>Votre sélection</h2>
          <b>{title}</b>
          <p>{detail}</p>
          <div className="booking-total"><span>{finalPrice !== null ? "Prix final confirmé par Nuitee" : "Prix de l’offre sélectionnée"}</span><strong>{finalCurrency} {finalPrice !== null ? finalPrice.toFixed(2) : price}</strong></div>
          <small>{finalPrice !== null ? "Ce montant provient de la pré-réservation fournisseur." : "Le montant définitif sera affiché après vérification de l’offre."}</small>
          {bookingId && bookingStatus.toUpperCase() === "CONFIRMED" && <div className="booking-voucher-actions">
            <button className="btn" type="button" onClick={() => window.print()}><FileDown size={16} /> Imprimer / PDF</button>
            <label>Envoyer la confirmation par email<input type="email" value={emailTo} onChange={event => setEmailTo(event.target.value)} placeholder="client@email.com" /></label>
            <button type="button" className="btn" disabled={busy || !emailTo} onClick={() => void sendEmail()}><Mail size={16} /> Envoyer par email</button>
            <button type="button" className="btn" disabled={busy} onClick={() => void shareVoucher()}><MessageCircle size={16} /> Partager le voucher PDF sur WhatsApp</button>
          </div>}
        </aside>
      </div>
      {bookingId && bookingStatus.toUpperCase() === "CONFIRMED" && <section className="booking-print-voucher panel">
        <div className="eyebrow">LUVIAOS · VOUCHER</div>
        <h2>Confirmation de réservation</h2>
        <p>Référence fournisseur : <b>{bookingId}</b></p>
        <p>Voyageur : {firstName} {lastName}</p>
        <p>Contact : {email} · {phoneCode} {phone}</p>
        <p>Prestation : {title}</p>
        <p>Détails : {detail}</p>
        <p>Montant confirmé : {finalCurrency} {finalPrice !== null ? finalPrice.toFixed(2) : price}</p>
        <p>Statut : CONFIRMÉ</p>
        <small>Présentez cette confirmation au fournisseur. Les conditions applicables sont celles du tarif sélectionné.</small>
      </section>}
      <style jsx>{`
        .booking-crumb{margin-bottom:20px;color:#64748b}
        .booking-layout{display:grid;grid-template-columns:minmax(0,1.5fr) minmax(280px,.8fr);gap:20px;align-items:start}
        .booking-form,.booking-summary{padding:22px;border:1px solid var(--border,#e5e7eb);border-radius:14px;background:var(--panel,#fff)}
        .booking-fields{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px;margin:18px 0}
        .booking-fields label,.booking-voucher-actions label,.booking-passenger-extra label{display:grid;gap:6px;font-size:13px}.booking-passenger-extra{grid-column:1/-1;display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px;border:1px solid #d7dce3;border-radius:10px;padding:14px}.booking-passenger-extra legend{font-weight:600;padding:0 6px}
        .booking-fields input,.booking-fields select,.booking-voucher-actions input,.booking-passenger-extra input,.booking-passenger-extra select{min-width:0;padding:10px;border:1px solid #d7dce3;border-radius:8px;background:transparent;color:inherit}
        .booking-card-element{padding:14px;border:1px solid #d7dce3;border-radius:8px;margin:14px 0;min-height:42px}
        .booking-payment,.booking-confirmation{margin-top:24px;padding-top:20px;border-top:1px solid #e5e7eb}
        .booking-total{display:flex;justify-content:space-between;gap:12px;margin:20px 0;padding-top:14px;border-top:1px solid #e5e7eb}
        .booking-voucher-actions{display:grid;gap:10px;margin-top:18px}
        .booking-voucher-actions .btn{display:inline-flex;align-items:center;justify-content:center;gap:8px}
        .booking-print-voucher{display:none;margin-top:20px;padding:24px}
        @media(max-width:760px){.booking-layout{grid-template-columns:1fr}.booking-fields,.booking-passenger-extra{grid-template-columns:1fr}}
        @media print{body *{visibility:hidden!important}.booking-print-voucher,.booking-print-voucher *{visibility:visible!important}.booking-print-voucher{display:block!important;position:absolute;inset:0;width:100%;border:0!important;box-shadow:none!important}.booking-print-voucher p{margin:10px 0}}
      `}</style>
    </main>
  );
}
