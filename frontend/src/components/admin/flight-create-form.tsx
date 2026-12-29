"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { LoaderCircle, Plane } from "lucide-react";
import { useRef, useState, type FormEvent, type ReactNode } from "react";
import type { AdminAircraft, AdminAirline, AdminAirport } from "@/lib/admin-contract";
import { Button } from "@/components/ui/button";
import { fieldClass, localTimeOptions, priceMinor, submitFlightAction } from "./flight-fields";

const fareCurrency = "TRY";

function Field({ label, id, children, hint }: { label: string; id: string; children: ReactNode; hint?: string }) {
  return (
    <div className="min-w-0 space-y-1.5">
      <label htmlFor={id} className="block text-sm font-bold">{label}</label>
      {children}
      {hint && <p className="text-xs leading-5 text-muted-foreground">{hint}</p>}
    </div>
  );
}

function ScheduleField({ id, label, airport, localTime, setLocalTime, choice, setChoice }: {
  id: string;
  label: string;
  airport?: AdminAirport;
  localTime: string;
  setLocalTime: (value: string) => void;
  choice: string;
  setChoice: (value: string) => void;
}) {
  const matches = airport && localTime ? localTimeOptions(localTime, airport.timezone) : [];
  return (
    <Field id={id} label={label} hint={airport ? `Local airport time · ${airport.timezone}` : "Select an airport to set its local time."}>
      <input id={id} name={id} type="datetime-local" className={fieldClass} value={localTime} required
        disabled={!airport} onChange={(event) => { setLocalTime(event.target.value); setChoice(""); }} />
      {matches.length > 1 && (
        <div className="space-y-1.5 pt-2">
          <label htmlFor={`${id}-offset`} className="block text-sm font-semibold">Choose the UTC offset for this time</label>
          <select id={`${id}-offset`} className={fieldClass} value={choice} required onChange={(event) => setChoice(event.target.value)}>
            <option value="">Select offset</option>
            {matches.map(({ iso, offset }) => <option key={iso} value={iso}>{offset}</option>)}
          </select>
        </div>
      )}
      {airport && localTime && !matches.length && <p role="status" className="text-sm font-semibold text-red-800">This local time does not occur. Choose another time.</p>}
    </Field>
  );
}

export function FlightCreateForm({ airports, airlines, aircraft }: {
  airports: AdminAirport[];
  airlines: AdminAirline[];
  aircraft: AdminAircraft[];
}) {
  const router = useRouter();
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [aircraftCode, setAircraftCode] = useState("");
  const [departure, setDeparture] = useState("");
  const [arrival, setArrival] = useState("");
  const [departureChoice, setDepartureChoice] = useState("");
  const [arrivalChoice, setArrivalChoice] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const operation = useRef(false);

  const origin = airports.find(airport => airport.iataCode === from);
  const destination = airports.find(airport => airport.iataCode === to);
  const equipment = aircraft.find(item => item.code === aircraftCode);

  function resolveTime(value: string, airport: AdminAirport, choice: string) {
    const matches = localTimeOptions(value, airport.timezone);
    return matches.length === 1 ? matches[0].iso : matches.find(option => option.iso === choice)?.iso;
  }

  async function create(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (operation.current) return;
    setError("");
    const form = new FormData(event.currentTarget);
    const flightNumber = String(form.get("flightNumber") ?? "").trim().toUpperCase();
    const airlineCode = String(form.get("airlineCode") ?? "");
    const economyPriceMinor = priceMinor(String(form.get("economy") ?? ""), fareCurrency);
    const businessPriceMinor = priceMinor(String(form.get("business") ?? ""), fareCurrency);

    if (!origin || !destination || from === to || !equipment || !airlines.some(airline => airline.iataCode === airlineCode)) {
      setError("Choose an airline, aircraft and two different airports.");
      return;
    }
    if (!/^[A-Z0-9]{2}[0-9]{1,4}$/.test(flightNumber) || !flightNumber.startsWith(airlineCode)) {
      setError("Use the selected airline’s two-character code followed by one to four digits.");
      return;
    }
    if (economyPriceMinor === null || businessPriceMinor === null) {
      setError("Enter an Economy and Business price from 0.01 to 1,000,000.00 TRY, with up to two decimal places.");
      return;
    }
    const departureAt = resolveTime(departure, origin, departureChoice);
    const arrivalAt = resolveTime(arrival, destination, arrivalChoice);
    if (!departureAt || !arrivalAt) {
      setError("Choose valid local times and select an offset if a time occurs twice.");
      return;
    }
    if (Date.parse(departureAt) <= Date.now() || Date.parse(arrivalAt) <= Date.parse(departureAt)) {
      setError("Departure must be in the future and arrival must be after departure, based on each airport’s local time.");
      return;
    }

    operation.current = true;
    setBusy(true);
    const result = await submitFlightAction("/api/admin/flights", "POST", {
      flightNumber, airlineCode, aircraftCode, from, to, departureAt, arrivalAt, economyPriceMinor, businessPriceMinor,
    });
    if (result.ok) {
      router.push(`/admin/flights?${new URLSearchParams({ created: flightNumber })}`);
      router.refresh();
      return;
    }
    setBusy(false);
    operation.current = false;
    setError(result.message);
  }

  return (
    <form onSubmit={create} aria-busy={busy} className="max-w-4xl space-y-5">
      <fieldset disabled={busy} className="min-w-0 rounded-2xl border border-border bg-white p-4 sm:p-6">
        <legend className="sr-only">Flight identity and route</legend>
        <h2 className="mb-4 text-lg font-extrabold">Flight identity and route</h2>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Flight number" id="flightNumber">
            <input id="flightNumber" name="flightNumber" type="text" maxLength={6} autoCapitalize="characters" autoComplete="off" required className={fieldClass} placeholder="e.g. TK1020" />
          </Field>
          <Field label="Airline" id="airlineCode">
            <select id="airlineCode" name="airlineCode" className={fieldClass} required defaultValue="">
              <option value="">Select airline</option>
              {airlines.map(airline => <option key={airline.iataCode} value={airline.iataCode}>{airline.name} ({airline.iataCode})</option>)}
            </select>
          </Field>
          <Field label="Aircraft" id="aircraftCode" hint={equipment ? `${equipment.economySeats} Economy seats · ${equipment.businessSeats} Business seats` : "Cabin capacity is set by the selected aircraft."}>
            <select id="aircraftCode" name="aircraftCode" className={fieldClass} required value={aircraftCode} onChange={(event) => setAircraftCode(event.target.value)}>
              <option value="">Select aircraft</option>
              {aircraft.map(item => <option key={item.code} value={item.code}>{item.manufacturer} {item.model} ({item.code})</option>)}
            </select>
          </Field>
          <div className="hidden sm:block" />
          {[{ id: "from", label: "Departure airport", value: from, other: to, set: setFrom, reset: setDepartureChoice },
            { id: "to", label: "Arrival airport", value: to, other: from, set: setTo, reset: setArrivalChoice }].map(({ id, label, value, other, set, reset }) => (
            <Field key={id} label={label} id={id}>
              <select id={id} name={id} className={fieldClass} required value={value} onChange={(event) => { set(event.target.value); reset(""); }}>
                <option value="">Select airport</option>
                {airports.map(airport => <option key={airport.iataCode} value={airport.iataCode} disabled={airport.iataCode === other}>{airport.city}, {airport.name} ({airport.iataCode})</option>)}
              </select>
            </Field>
          ))}
        </div>
      </fieldset>
      <fieldset disabled={busy} className="min-w-0 rounded-2xl border border-border bg-white p-4 sm:p-6">
        <legend className="sr-only">Flight schedule</legend>
        <h2 className="mb-4 text-lg font-extrabold">Flight schedule</h2>
        <div className="grid gap-4 sm:grid-cols-2">
          <ScheduleField id="departureAt" label="Departure date and time" airport={origin} localTime={departure} setLocalTime={setDeparture} choice={departureChoice} setChoice={setDepartureChoice} />
          <ScheduleField id="arrivalAt" label="Arrival date and time" airport={destination} localTime={arrival} setLocalTime={setArrival} choice={arrivalChoice} setChoice={setArrivalChoice} />
        </div>
      </fieldset>
      <fieldset disabled={busy} className="min-w-0 rounded-2xl border border-border bg-white p-4 sm:p-6">
        <legend className="sr-only">Cabin prices</legend>
        <h2 className="mb-1 text-lg font-extrabold">Cabin prices</h2>
        <p className="mb-4 text-sm text-muted-foreground">Demo fare per passenger.</p>
        <div className="grid gap-4 sm:grid-cols-2">
          {[{ id: "economy", label: "Economy price (TRY)" }, { id: "business", label: "Business price (TRY)" }].map(({ id, label }) => (
            <Field key={id} id={id} label={label}>
              <input id={id} name={id} inputMode="decimal" className={fieldClass} maxLength={15} required placeholder="0.00" />
            </Field>
          ))}
        </div>
      </fieldset>
      {error && <p role="alert" className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm font-semibold text-red-800">{error}</p>}
      <div className="flex flex-wrap gap-3">
        <Button type="submit" disabled={busy}>{busy ? <LoaderCircle aria-hidden="true" className="motion-safe:animate-spin" /> : <Plane aria-hidden="true" />}{busy ? "Creating flight…" : "Create flight"}</Button>
        <Button asChild variant="outline"><Link href="/admin/flights" prefetch={false}>Back to flights</Link></Button>
      </div>
    </form>
  );
}
