"use client";

import { useRouter } from "next/navigation";
import { Ban, CheckCircle2, LoaderCircle, PencilLine, Plane, Search } from "lucide-react";
import { useRef, useState, useTransition, type FormEvent } from "react";
import { formatBookingDateTime } from "@/components/bookings/booking-time";
import { Button } from "@/components/ui/button";
import type { AdminFlight } from "@/lib/admin-contract";
import { formatFlightPrice } from "@/lib/flights";
import { fieldClass, priceInput, priceMinor, submitFlightAction } from "./flight-fields";

const statuses = {
  SCHEDULED: { label: "Scheduled", classes: "bg-blue-50 text-blue-900" },
  CANCELLED: { label: "Cancelled", classes: "bg-red-50 text-red-800" },
  DEPARTED: { label: "Departed", classes: "bg-amber-50 text-amber-900" },
  ARRIVED: { label: "Arrived", classes: "bg-emerald-50 text-emerald-900" },
};

type Editing = { type: "prices" | "cancel"; flight: AdminFlight };
type Notice = { success: boolean; text: string };

export function FlightManagement({ flights, observedAt, created }: { flights: AdminFlight[]; observedAt: number; created?: string }) {
  const router = useRouter();
  const [query, setQuery] = useState(created ?? "");
  const [status, setStatus] = useState("");
  const [airline, setAirline] = useState("");
  const [editing, setEditing] = useState<Editing>();
  const [feedback, setFeedback] = useState<Notice>(() => ({ success: true, text: created ? `Flight ${created} created.` : "" }));
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [refreshing, startRefresh] = useTransition();
  const dialog = useRef<HTMLDialogElement>(null);
  const operation = useRef(false);

  const airlines = [...new Map(flights.map(flight => [flight.airline.iataCode, flight.airline.name])).entries()]
    .sort(([, a], [, b]) => a.localeCompare(b));
  const term = query.trim().toLowerCase();
  const filtered = flights.filter(flight =>
    (!status || status === flight.status) &&
    (!airline || airline === flight.airline.iataCode) &&
    [flight.flightNumber, flight.airline.name, flight.departureAirport.iataCode, flight.departureAirport.city,
      flight.arrivalAirport.iataCode, flight.arrivalAirport.city, flight.aircraft.model].some(value => value.toLowerCase().includes(term))
  );

  function open(type: Editing["type"], flight: AdminFlight) {
    setError("");
    setFeedback({ success: true, text: "" });
    setEditing({ type, flight });
    dialog.current?.showModal();
  }

  async function apply(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!editing || operation.current) return;
    const { type, flight } = editing;
    let body: { flightId: string; economyPriceMinor?: number; businessPriceMinor?: number } = { flightId: flight.id };
    if (type === "prices") {
      const data = new FormData(event.currentTarget);
      const economy = String(data.get("economy") ?? "").trim();
      const business = String(data.get("business") ?? "").trim();
      const economyMinor = economy ? priceMinor(economy, flight.currency) : undefined;
      const businessMinor = business ? priceMinor(business, flight.currency) : undefined;
      if (economyMinor === null || businessMinor === null || (economyMinor === undefined && businessMinor === undefined)) {
        setError("Enter at least one valid cabin price within the supported fare limit.");
        return;
      }
      body = { ...body, economyPriceMinor: economyMinor, businessPriceMinor: businessMinor };
    }

    operation.current = true;
    setBusy(true);
    setError("");
    const result = type === "prices"
      ? await submitFlightAction("/api/admin/flight-prices", "PATCH", body)
      : await submitFlightAction("/api/admin/flight-cancel", "POST", body);
    setBusy(false);
    operation.current = false;

    if (result.ok) {
      dialog.current?.close();
      setFeedback({ success: true, text: type === "prices" ? `Prices updated for ${flight.flightNumber}.` : `Flight ${flight.flightNumber} cancelled.` });
      startRefresh(() => router.refresh());
      return;
    }
    if (result.status === 409 || result.status === 0 || result.status >= 500) {
      dialog.current?.close();
      setFeedback({ success: false, text: result.message });
      startRefresh(() => router.refresh());
      return;
    }
    setError(result.message);
  }

  const columnHeader = "px-4 py-3 text-left text-xs font-bold uppercase tracking-wide text-muted-foreground";
  const cell = "min-w-0 px-4 py-3 xl:py-4";
  return (
    <div className="min-w-0 space-y-4">
      <div className="grid gap-3 rounded-2xl border border-border bg-white p-4 sm:grid-cols-[minmax(0,2fr)_1fr_1fr]">
        <div className="min-w-0 space-y-1.5">
          <label htmlFor="flight-filter" className="block text-sm font-bold">Search flights</label>
          <div className="relative">
            <Search aria-hidden="true" className="pointer-events-none absolute left-3 top-3.5 size-4 text-muted-foreground" />
            <input id="flight-filter" type="search" className={`${fieldClass} pl-9`} value={query} onChange={event => setQuery(event.target.value)} placeholder="Flight number, route or airline" />
          </div>
        </div>
        <div className="min-w-0 space-y-1.5">
          <label htmlFor="flight-status" className="block text-sm font-bold">Flight status</label>
          <select id="flight-status" className={fieldClass} value={status} onChange={event => setStatus(event.target.value)}>
            <option value="">All statuses</option>
            {Object.entries(statuses).map(([value, { label }]) => <option key={value} value={value}>{label}</option>)}
          </select>
        </div>
        <div className="min-w-0 space-y-1.5">
          <label htmlFor="flight-airline" className="block text-sm font-bold">Airline</label>
          <select id="flight-airline" className={fieldClass} value={airline} onChange={event => setAirline(event.target.value)}>
            <option value="">All airlines</option>
            {airlines.map(([code, name]) => <option key={code} value={code}>{name}</option>)}
          </select>
        </div>
      </div>
      {feedback.text && (
        <p role={feedback.success ? "status" : "alert"} className={`flex items-start gap-2 rounded-xl border p-3 text-sm font-semibold ${feedback.success ? "border-emerald-200 bg-emerald-50 text-emerald-900" : "border-red-200 bg-red-50 text-red-900"}`}>
          {feedback.success && <CheckCircle2 aria-hidden="true" className="mt-0.5 size-4 shrink-0" />}
          {feedback.text}
        </p>
      )}
      <p aria-live="polite" className="text-sm text-muted-foreground">Showing {filtered.length} of {flights.length} flights. The API returns up to 100 flights ordered by departure time, latest first.</p>
      {filtered.length === 0 ? (
        <div className="rounded-2xl border border-border bg-white p-10 text-center">
          <Plane aria-hidden="true" className="mx-auto mb-3 size-6 text-primary" />
          <h2 className="font-extrabold">{flights.length ? "No matching flights" : "No flights yet"}</h2>
          <p className="mt-1 text-sm text-muted-foreground">{flights.length ? "Change your search or filters to see more flights." : "Create a flight to see it here."}</p>
          {flights.length > 0 && <Button type="button" variant="outline" className="mt-4" onClick={() => { setQuery(""); setStatus(""); setAirline(""); }}>Clear filters</Button>}
        </div>
      ) : (
        <div className="overflow-hidden rounded-2xl border border-border bg-white">
          <table aria-label="Flights" className="block w-full border-collapse xl:table">
            <thead className="sr-only bg-[#eef4fb] xl:not-sr-only xl:table-header-group">
              <tr>
                <th scope="col" className={columnHeader}>Flight</th>
                <th scope="col" className={columnHeader}>Local schedule</th>
                <th scope="col" className={columnHeader}>Cabin prices</th>
                <th scope="col" className={columnHeader}>Status</th>
                <th scope="col" className={columnHeader}>Actions</th>
              </tr>
            </thead>
            <tbody className="block divide-y divide-border xl:table-row-group">
              {filtered.map(flight => {
                const upcoming = flight.status === "SCHEDULED" && Date.parse(flight.departureAt) > observedAt;
                const fullAvailability = flight.availableEconomy === flight.aircraft.economySeats && flight.availableBusiness === flight.aircraft.businessSeats;
                const statusView = statuses[flight.status];
                return (
                  <tr key={flight.id} className="grid grid-cols-2 xl:table-row">
                    <th scope="row" className={`${cell} text-left align-top`}>
                      <span className="block font-extrabold">{flight.flightNumber}</span>
                      <span className="mt-1 block text-xs font-medium text-muted-foreground">{flight.airline.name} · {flight.aircraft.model}</span>
                      <span className="mt-1 block text-sm font-bold">{flight.departureAirport.iataCode} → {flight.arrivalAirport.iataCode}</span>
                    </th>
                    <td className={`${cell} row-start-2 sm:row-start-auto xl:align-top`}>
                      <span className="mb-1 block text-xs font-bold text-muted-foreground xl:sr-only">Local schedule</span>
                      <span className="block text-sm leading-5">{flight.departureAirport.iataCode} <time dateTime={flight.departureAt}>{formatBookingDateTime(flight.departureAt, flight.departureAirport.timezone)}</time></span>
                      <span className="mt-1 block text-sm leading-5">{flight.arrivalAirport.iataCode} <time dateTime={flight.arrivalAt}>{formatBookingDateTime(flight.arrivalAt, flight.arrivalAirport.timezone)}</time></span>
                    </td>
                    <td className={`${cell} row-start-2 sm:row-start-auto xl:align-top`}>
                      <span className="mb-1 block text-xs font-bold text-muted-foreground xl:sr-only">Cabin prices</span>
                      <span className="block text-sm leading-5">Economy {formatFlightPrice(flight.economyPriceMinor, flight.currency)}</span>
                      <span className="mt-1 block text-sm leading-5">Business {formatFlightPrice(flight.businessPriceMinor, flight.currency)}</span>
                    </td>
                    <td className={`${cell} col-start-2 row-start-1 text-right sm:col-start-auto sm:row-start-auto sm:text-left xl:align-top`}>
                      <span className={`inline-flex rounded-full px-2.5 py-1 text-xs font-bold ${statusView.classes}`}>{statusView.label}</span>
                    </td>
                    <td className={`${cell} col-span-2 border-t border-border xl:border-0 xl:align-top`}>
                      {upcoming ? (
                        <div className="flex flex-wrap items-start gap-2">
                          <Button type="button" size="sm" variant="outline" disabled={busy || refreshing} onClick={() => open("prices", flight)}><PencilLine aria-hidden="true" /> Edit prices</Button>
                          {fullAvailability && <Button type="button" size="sm" variant="outline" disabled={busy || refreshing} onClick={() => open("cancel", flight)}><Ban aria-hidden="true" /> Cancel flight</Button>}
                          {!fullAvailability && <span className="basis-full text-xs text-muted-foreground">Cancellation requires all seats to be available.</span>}
                        </div>
                      ) : <span className="text-sm text-muted-foreground">Flight changes closed</span>}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      <dialog ref={dialog} aria-labelledby="flight-dialog-title" onCancel={event => { if (operation.current) event.preventDefault(); }}
        className="fixed inset-0 m-auto w-[min(28rem,calc(100%_-_2rem))] rounded-2xl border border-border bg-white p-5 text-foreground shadow-xl backdrop:bg-slate-950/45 sm:p-6">
        {editing && (
          <form key={`${editing.flight.id}-${editing.type}`} onSubmit={apply} aria-busy={busy} className="space-y-4">
            <div>
              <h2 id="flight-dialog-title" className="text-xl font-extrabold tracking-tight">{editing.type === "prices" ? "Update flight prices" : "Cancel flight?"}</h2>
              <p className="mt-1 text-sm font-semibold text-muted-foreground">{editing.flight.flightNumber} · {editing.flight.departureAirport.iataCode} to {editing.flight.arrivalAirport.iataCode}</p>
            </div>
            {editing.type === "prices" ? (
              <fieldset disabled={busy} className="grid gap-3 sm:grid-cols-2">
                <legend className="sr-only">Cabin prices</legend>
                {[{ id: "economy", label: "Economy", value: editing.flight.economyPriceMinor },
                  { id: "business", label: "Business", value: editing.flight.businessPriceMinor }].map(({ id, label, value }) => (
                  <label key={id} className="space-y-1.5 text-sm font-bold">
                    <span>{label} price ({editing.flight.currency})</span>
                    <input name={id} inputMode="decimal" maxLength={15} className={fieldClass} defaultValue={priceInput(value, editing.flight.currency)} />
                  </label>
                ))}
              </fieldset>
            ) : <p className="text-sm leading-6 text-muted-foreground">Cancellation removes this flight from passenger searches. The backend checks for active reservations before accepting it.</p>}
            {error && <p role="alert" className="rounded-xl bg-red-50 p-3 text-sm font-semibold text-red-800">{error}</p>}
            <div className="flex flex-wrap gap-3">
              <Button type="button" variant="outline" disabled={busy} onClick={() => dialog.current?.close()}>{editing.type === "prices" ? "Close" : "Keep flight"}</Button>
              <Button type="submit" disabled={busy} className={editing.type === "cancel" ? "bg-[#a62c29] text-white hover:bg-[#8d2421]" : undefined}>
                {busy && <LoaderCircle aria-hidden="true" className="motion-safe:animate-spin" />}
                {editing.type === "prices" ? "Save prices" : "Cancel this flight"}
              </Button>
            </div>
          </form>
        )}
      </dialog>
    </div>
  );
}
