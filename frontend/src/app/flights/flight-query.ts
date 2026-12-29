const searchKeys = [
  "trip", "from", "to", "departure", "return", "passengers", "cabin", "sort",
  "maxPriceMinor", "baseCabin", "priceMin", "priceMax", "filterCurrency", "airline", "departTime",
  "minSeats", "order",
] as const;

export type FlightPageSearchParams = Record<string, string | string[] | undefined>;

export function flightPageQuery(raw: FlightPageSearchParams) {
  const params = new URLSearchParams();
  for (const key of searchKeys) {
    const value = raw[key];
    if (typeof value === "string") params.set(key, value);
    else if (Array.isArray(value)) {
      for (const entry of value) params.append(key, entry);
    }
  }
  return params;
}
