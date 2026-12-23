"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { randomUUID } from "node:crypto";
import { insertRow, updateRows, rpc } from "./supabase";

const text = z.string().trim();
const cents = text.transform(v => Math.round(Number(v.replace(/\s/g, "").replace(",", ".") || 0) * 100))
  .pipe(z.number().int().min(0).max(2_000_000_000));
const ref = (p: string) => p + "-" + randomUUID().slice(0, 8).toUpperCase();
const read = (f: FormData) => Object.fromEntries(f);
const done = () => revalidatePath("/", "layout");

export async function addCustomer(f: FormData) {
  const d = z.object({ fullName: text.min(2), phone: text, email: text, notes: text }).parse(read(f));
  await insertRow("luviaos_customers", {
    full_name: d.fullName, phone: d.phone || null, email: d.email || null, notes: d.notes || null,
  });
  done();
}
export async function addQuote(f: FormData) {
  const d = z.object({ customerId: text.min(1), title: text.min(2), currency: z.enum(["USD", "EUR", "CDF"]), total: cents, cost: cents }).parse(read(f));
  await insertRow("luviaos_quotes", {
    reference: ref("D"), customer_id: d.customerId, title: d.title,
    currency: d.currency, total_cents: d.total, cost_cents: d.cost,
  });
  done();
}
export async function setQuoteStatus(f: FormData) {
  const d = z.object({ id: text.uuid(), status: z.enum(["DRAFT", "SENT", "LOST"]) }).parse(read(f));
  await updateRows("luviaos_quotes", { id: "eq." + d.id, status: "neq.ACCEPTED" }, { status: d.status, updated_at: new Date().toISOString() });
  done();
}
export async function acceptQuote(f: FormData) {
  const id = z.string().uuid().parse(f.get("id"));
  await rpc("luviaos_accept_quote", { p_quote_id: id });
  done();
}
export async function setBookingStatus(f: FormData) {
  const d = z.object({ id: text.uuid(), status: z.enum(["CONFIRMED", "PAID", "CANCELLED"]) }).parse(read(f));
  await updateRows("luviaos_bookings", { id: "eq." + d.id }, { status: d.status, updated_at: new Date().toISOString() });
  done();
}


export async function createPosBooking(f: FormData) {
  const d = z.object({
    customerId: text.min(1),
    title: text.min(2).max(240),
    type: z.enum(["FLIGHT", "HOTEL"]),
    currency: z.enum(["USD", "EUR", "CDF"]),
    total: cents,
    cost: cents,
    returnDate: text,
    departureDate: text,
    origin: text.max(80),
    destination: text.max(80),
    passengerCount: z.coerce.number().int().min(1).max(9),
  }).parse(read(f));
  if (d.cost > d.total) throw new Error("Le coût fournisseur ne peut pas dépasser le prix de vente.");
  if (!/^\d{4}-\d{2}-\d{2}$/.test(d.departureDate) || (d.returnDate && (!/^\d{4}-\d{2}-\d{2}$/.test(d.returnDate) || d.returnDate < d.departureDate))) {
    throw new Error("Dates de voyage invalides.");
  }
  await rpc("luviaos_create_pos_booking", {
    p_customer_id: d.customerId,
    p_reference: ref("R"),
    p_title: d.title,
    p_type: d.type,
    p_currency: d.currency,
    p_total_cents: d.total,
    p_cost_cents: d.cost,
    p_details: { departureDate: d.departureDate, returnDate: d.returnDate || null, origin: d.origin, destination: d.destination, passengerCount: d.passengerCount },
  });
  done();
  redirect("/bookings");
}

export async function quoteFromSearch(f: FormData) {
  await addQuote(f);
  redirect("/quotes");
}
