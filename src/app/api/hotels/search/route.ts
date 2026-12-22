import { NextResponse } from "next/server";
import { z } from "zod";

const schema = z.object({
  destination: z.string().trim().min(2),
  checkIn: z.string().date(),
  checkOut: z.string().date(),
  adults: z.coerce.number().int().min(1).max(12).default(2),
});

export async function POST(request: Request) {
  try {
    const input = schema.parse(await request.json());
    return NextResponse.json({
      error: "Nuitée hotel-search adapter is not mapped yet.",
      received: input,
      nextStep: "Confirm the hotel search endpoint and required payload from your Nuitée API documentation.",
    }, { status: 501 });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Invalid request";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
