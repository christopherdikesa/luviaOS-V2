import { getCurrentUser } from "@/lib/supabase";
import { NextResponse } from "next/server";
import { z } from "zod";

const schema = z.object({
  origin: z.string().trim().length(3).transform(v => v.toUpperCase()),
  destination: z.string().trim().length(3).transform(v => v.toUpperCase()),
  departureDate: z.string().date(),
  adults: z.coerce.number().int().min(1).max(9).default(1),
});

export async function POST(request: Request) {\n  if (!await getCurrentUser()) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  try {
    const input = schema.parse(await request.json());
    // TODO: map to the flight endpoint and payload enabled for this Nuitée account.
    return NextResponse.json({
      error: "Nuitée flight-search adapter is not mapped yet.",
      received: input,
      nextStep: "Confirm flight production access and the exact flight-search API contract.",
    }, { status: 501 });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Invalid request";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
