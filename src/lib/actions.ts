"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { randomUUID } from "node:crypto";
import { insertRow, updateRows, rpc, requireUser } from "./supabase";

const text = z.string().trim();
const cents = text.transform(v => Math.round(Number(v.replace(/\s/g, "").replace(",", ".") || 0) * 100))
  .pipe(z.number().int().min(0).max(2_000_000_000));
const ref = (p: string) => `${p}-${randomUUID().slice(0, 8).toUpperCase()}`;
const read = (f: FormData) => Object.fromEntries(f);
const done = () => revalidatePath("/", "layout");

export async function addCustomer(f: FormData) {
  const user = await requireUser();
  const d = z.object({ fullName: text.min(2), phone: text, email: text, notes: text }).parse(read(f));
  await insertRow("luviaos_customers", {
    user_id: user.id, full_name: d.fullName, phone: d.phone || null, email: d.email || null, notes: d.notes || null,
  });
  done();
}
export async function addQuote(f: FormData) {
  const user = await requireUser();
  const d = z.object({ customerId: text.min(1), title: text.min(2), currency: z.enum(["USD", "EUR", "CDF"]), total: cents, cost: cents }).parse(read(f));
  await insertRow("luviaos_quotes", {
    user_id: user.id, reference: ref("D"), customer_id: d.customerId, title: d.title,
    currency: d.currency, total_cents: d.total, cost_cents: d.cost,
  });
  done();
}
export async function setQuoteStatus(f: FormData) {
  await requireUser();
  const d = z.object({ id: text.uuid(), status: z.enum(["DRAFT", "SENT", "LOST"]) }).parse(read(f));
  await updateRows("luviaos_quotes", { id: `eq.${d.id}`, status: "neq.ACCEPTED" }, { status: d.status, updated_at: new Date().toISOString() });
  done();
}
export async function acceptQuote(f: FormData) {
  await requireUser();
  const id = z.string().uuid().parse(f.get("id"));
  await rpc("luviaos_accept_quote", { p_quote_id: id });
  done();
}
export async function setBookingStatus(f: FormData) {
  await requireUser();
  const d = z.object({ id: text.uuid(), status: z.enum(["CONFIRMED", "PAID", "CANCELLED"]) }).parse(read(f));
  await updateRows("luviaos_bookings", { id: `eq.${d.id}` }, { status: d.status, updated_at: new Date().toISOString() });
  done();
}

export async function quoteFromSearch(f: FormData) {
  await addQuote(f);
  redirect("/quotes");
}
