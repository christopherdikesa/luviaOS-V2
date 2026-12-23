import { NextResponse } from "next/server";
import { randomUUID } from "node:crypto";
import { hasIntegrationSession } from "@/lib/integrations-auth";
import { nuiteeRequest } from "@/lib/nuitee";
import { getPosSecureRecord, savePosSecureRecord, updatePosSecureStatus } from "@/lib/pos-secure-store";

export const dynamic = "force-dynamic";
type Passenger = { firstName:string; lastName:string; dateOfBirth:string; gender:string; nationality:string; documentType:"passport"; documentNumber:string; documentExpiry:string; documentIssueCountry:string; passengerType:number };
type Checkout = { offerId:string; prebookId?:string; transactionId?:string; secretKey?:string; passengers:Passenger[]; contact:{name:string;email:string;phoneCountryCode:string;phoneNumber:string}; verifiedOffer?:unknown; bookingId?:string };
const jsonError = (message:string,status=400) => NextResponse.json({error:message},{status});
export async function POST(request:Request) {
  if (!(await hasIntegrationSession())) return jsonError("Authentification POS requise.",401);
  if (!process.env.NUITEE_API_KEY && !process.env.LITEAPI_KEY) return jsonError("NUITEE_API_KEY n’est pas configurée.",503);
  try {
    const body = await request.json() as Record<string,unknown>;
    const action = String(body.action ?? "");
    if (action === "verify") {
      const offerId = String(body.offerId ?? "");
      if (!offerId) return jsonError("offerId manquant.");
      const verifiedOffer = await nuiteeRequest<unknown>("/flights/verify",{offerId});
      const sessionId = randomUUID();
      await savePosSecureRecord(sessionId,"FLIGHT_CHECKOUT",{offerId,verifiedOffer},"VERIFIED");
      return NextResponse.json({sessionId,verifiedOffer});
    }
    const sessionId = String(body.sessionId ?? "");
    if (!sessionId) return jsonError("Session de réservation manquante.");
    const record = await getPosSecureRecord<Checkout>(sessionId);
    if (!record || record.record_type !== "FLIGHT_CHECKOUT") return jsonError("Session de réservation introuvable.",404);
    if (action === "prebook") {
      if (record.status !== "VERIFIED") return jsonError("Le tarif doit être vérifié avant la pré-réservation.",409);
      const passengers = Array.isArray(body.passengers) ? body.passengers as Passenger[] : [];
      const contact = body.contact as Checkout["contact"] | undefined;
      if (!passengers.length || !contact?.email || !contact.phoneCountryCode || !contact.phoneNumber) return jsonError("Passagers et coordonnées complètes requis.");
      const prebook = await nuiteeRequest<Record<string,unknown>>("/flights/prebooks",{
        offerId: record.payload.offerId, passengers, contact, usePaymentSdk:true,
      });
      const prebookId = String(prebook.prebookId ?? "");
      const transactionId = String(prebook.transactionId ?? "");
      const secretKey = String(prebook.secretKey ?? "");
      if (!prebookId || !transactionId || !secretKey) return jsonError("Nuitee n’a pas retourné les informations de paiement Stripe attendues.",502);
      const payload:Checkout = {...record.payload,prebookId,transactionId,secretKey,passengers,contact};
      await savePosSecureRecord(sessionId,"FLIGHT_CHECKOUT",payload,"PREBOOKED");
      return NextResponse.json({prebookId,transactionId,clientSecret:secretKey,servicesAttachable:prebook.servicesAttachable ?? []});
    }
    if (action === "status") {
      if (!record.booking_id) return jsonError("Aucune réservation Nuitee liée à cette session.",409);
      const booking = await nuiteeRequest<Record<string,unknown>>("/flights/bookings/" + encodeURIComponent(record.booking_id));
      const status = String(booking.status ?? record.status);
      await updatePosSecureStatus(sessionId,status,String(record.booking_id));
      return NextResponse.json({bookingId:record.booking_id,status,booking});
    }
    if (action === "book") {
      const payload = record.payload;
      if (record.status !== "PREBOOKED" || !payload.prebookId || !payload.transactionId) return jsonError("Aucune pré-réservation valide pour cette session.",409);
      if (String(body.transactionId ?? "") !== payload.transactionId || body.paymentConfirmed !== true) return jsonError("Confirmation Stripe invalide ou associée à une autre session.",402);
      const booking = await nuiteeRequest<Record<string,unknown>>("/flights/bookings",{
        prebookId:payload.prebookId,
        payment:{method:"TRANSACTION_ID",transactionId:payload.transactionId},
      });
      const bookingId = String(booking.bookingId ?? "");
      if (!bookingId) return jsonError("Nuitee n’a pas retourné de bookingId.",502);
      await updatePosSecureStatus(sessionId,String(booking.status ?? "BOOKING"),bookingId);
      return NextResponse.json({bookingId,status:booking.status ?? "PENDING_CONFIRMATION",booking});
    }
    return jsonError("Action checkout inconnue.");
  } catch(error) {
    return jsonError(error instanceof Error ? error.message : "Erreur checkout Nuitee.",502);
  }
}
