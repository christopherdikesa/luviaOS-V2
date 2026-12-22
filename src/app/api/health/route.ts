import { NextResponse } from "next/server";
import { nuiteeConfigured } from "@/lib/nuitee";

export async function GET() {
  return NextResponse.json({
    status: "ok",
    app: "Luvia Travel OS",
    integrations: { nuiteeConfigured: nuiteeConfigured() },
  });
}
