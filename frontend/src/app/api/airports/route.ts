import { NextResponse } from "next/server";
import { readAirport } from "@/lib/airports";
import { getBackendData } from "@/lib/backend";

export async function GET() {
  try {
    const airports = (await getBackendData("/api/airports")).map(readAirport);

    return NextResponse.json(
      { success: true, count: airports.length, data: airports },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch {
    return NextResponse.json(
      { success: false, message: "Airports are temporarily unavailable." },
      { status: 502 },
    );
  }
}
