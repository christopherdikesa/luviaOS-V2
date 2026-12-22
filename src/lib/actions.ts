"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { prisma } from "./prisma";

const text = z.string().trim();
const cents = text.transform(v => Math.round(Number(v.replace(/\s/g, "").replace(",", ".") || 0) * 100))
  .pipe(z.number().int().min(0).max(2_000_000_000));
const ref = (p: string) => `${p}-${Date.now().toString(36).toUpperCase()}`;
const read = (f: FormData) => Object.fromEntries(f);
const done = () => revalidatePath("/", "layout");

export async function addCustomer(f: FormData) {
  const d = z.object({ fullName: text.min(2), phone: text, email: text, notes: text }).parse(read(f));
  await prisma.customer.create({ data: d });
  done();
}
export async function addQuote(f: FormData) {
  const d = z.object({ customerId: text.min(1), title: text.min(2), currency: z.enum(["USD", "EUR", "CDF"]), total: cents, cost: cents }).parse(read(f));
  await prisma.quote.create({ data: { reference: ref("D"), customerId: d.customerId, title: d.title, currency: d.currency, totalCents: d.total, costCents: d.cost } });
  done();
}
export async function setQuoteStatus(f: FormData) {
  const d = z.object({ id: text, status: z.enum(["DRAFT", "SENT", "LOST"]) }).parse(read(f));
  await prisma.quote.updateMany({ where: { id: d.id, status: { not: "ACCEPTED" } }, data: { status: d.status } });
  done();
}
export async function acceptQuote(f: FormData) {
  const id = text.parse(f.get("id"));
  await prisma.$transaction(async tx => {
    const { count } = await tx.quote.updateMany({ where: { id, status: { not: "ACCEPTED" } }, data: { status: "ACCEPTED" } });
    if (!count) return;
    const q = await tx.quote.findUniqueOrThrow({ where: { id } });
    await tx.booking.create({ data: { reference: ref("R"), customerId: q.customerId, type: "OTHER", provider: "MANUAL", status: "CONFIRMED", currency: q.currency, totalCents: q.totalCents, costCents: q.costCents, detailsJson: JSON.stringify({ title: q.title, quote: q.reference }) } });
  });
  done();
}
export async function setBookingStatus(f: FormData) {
  const d = z.object({ id: text, status: z.enum(["CONFIRMED", "PAID", "CANCELLED"]) }).parse(read(f));
  await prisma.booking.update({ where: { id: d.id }, data: { status: d.status } });
  done();
}

export async function quoteFromSearch(f: FormData) {
  await addQuote(f);
  redirect("/quotes");
}
