import { NextResponse, type NextRequest } from "next/server";
import { searchFlightOptions } from "@/lib/server/flight-search";

const headers = { "Cache-Control": "no-store" };

export async function GET(request: NextRequest) {
  const result = await searchFlightOptions(request.nextUrl.searchParams);
  if (!result.ok) {
    return NextResponse.json(
      { success: false, message: result.message },
      { status: result.status, headers },
    );
  }

  return NextResponse.json(
    { success: true, count: result.options.length, data: result.options },
    { headers },
  );
}
