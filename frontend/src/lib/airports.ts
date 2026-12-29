export interface Airport {
  iataCode: string;
  name: string;
  city: string;
  country: string;
  timezone: string;
}

export function readAirport(value: unknown): Airport {
  if (!value || typeof value !== "object") {
    throw new Error("Invalid airport data");
  }

  const airport = value as Record<string, unknown>;
  const { iataCode, name, city, country, timezone } = airport;

  if (
    typeof iataCode !== "string" ||
    !/^[A-Z]{3}$/.test(iataCode) ||
    typeof name !== "string" ||
    typeof city !== "string" ||
    typeof country !== "string" ||
    typeof timezone !== "string"
  ) {
    throw new Error("Invalid airport data");
  }

  return { iataCode, name, city, country, timezone };
}
