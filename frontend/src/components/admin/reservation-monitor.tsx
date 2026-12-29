"use client";

import { useState } from "react";
import { formatBookingDateTime } from "@/components/bookings/booking-time";
import type { AdminReservation } from "@/lib/admin-contract";
import { formatFlightPrice } from "@/lib/flights";
import { ManagementEmpty, ManagementSearch, ManagementTable, managementCellClass, managementInputClass } from "./catalog-table";

export function ReservationMonitor({ reservations }: { reservations: AdminReservation[] }) {
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("all");
  const query = search.trim().toLowerCase();
  const filtered = reservations.filter(({ pnr, user, flight, status: bookingStatus }) => (
    (status === "all" || bookingStatus === status)
    && [pnr, `${user.firstName} ${user.lastName}`, user.email, flight.flightNumber].some((value) => value.toLowerCase().includes(query))
  ));

  return (
    <div className="min-w-0 space-y-4">
      <div className="grid items-end gap-3 rounded-2xl border border-border bg-white p-4 sm:grid-cols-[minmax(0,2fr)_1fr]">
        <ManagementSearch label="Search by PNR, flight, or customer" value={search} onChange={setSearch} />
        <label className="block min-w-0 space-y-1.5 text-sm font-bold">
          <span>Reservation status</span>
          <select className={managementInputClass} value={status} onChange={(event) => setStatus(event.target.value)}>
            <option value="all">All statuses</option>
            <option value="CONFIRMED">Confirmed</option>
            <option value="CANCELLED">Cancelled</option>
          </select>
        </label>
      </div>
      <p role="status" className="text-sm font-semibold text-muted-foreground">
        {filtered.length} of {reservations.length} reservations shown. The API returns up to 50 recent reservations.
      </p>
      {filtered.length ? (
        <ManagementTable caption="Reservations" columns={["PNR", "Customer", "Flight", "Travelers", "Status", "Demo value", "Created (UTC)"]}>
          {filtered.map(({ pnr, user, flight, tripLeg, cabin, passengerCount, status: bookingStatus, totalPriceMinor, currency, createdAt }) => (
            <tr key={pnr}>
              <th scope="row" className={`${managementCellClass} font-mono text-xs font-extrabold tracking-wider text-[#184778]`}>{pnr}</th>
              <td className={`${managementCellClass} min-w-44`}>
                <p className="break-words font-extrabold">{user.firstName} {user.lastName}</p>
                <p className="mt-0.5 break-all text-xs font-semibold text-muted-foreground">{user.email}</p>
              </td>
              <td className={`${managementCellClass} min-w-40`}>
                <p className="font-extrabold">{flight.flightNumber}{tripLeg && <span className="font-semibold text-muted-foreground"> · {tripLeg === "OUTBOUND" ? "Outbound" : "Return"}</span>}</p>
                <time dateTime={flight.departureAt} className="mt-0.5 block text-xs text-muted-foreground">{formatBookingDateTime(flight.departureAt, "UTC")} UTC</time>
              </td>
              <td className={managementCellClass}><p className="font-extrabold tabular-nums">{passengerCount}</p><p className="text-xs text-muted-foreground">{cabin === "BUSINESS" ? "Business" : "Economy"}</p></td>
              <td className={managementCellClass}>
                <span className={`inline-flex rounded-full px-2.5 py-1 text-xs font-bold ${bookingStatus === "CANCELLED" ? "bg-[#ffeded] text-[#8c201c]" : "bg-[#e6f5ed] text-[#1a5a3e]"}`}>
                  {bookingStatus === "CANCELLED" ? "Cancelled" : "Confirmed"}
                </span>
              </td>
              <td className={`${managementCellClass} whitespace-nowrap font-extrabold tabular-nums`}>{formatFlightPrice(totalPriceMinor, currency)}</td>
              <td className={`${managementCellClass} whitespace-nowrap text-muted-foreground`}><time dateTime={createdAt}>{formatBookingDateTime(createdAt, "UTC")}</time></td>
            </tr>
          ))}
        </ManagementTable>
      ) : (
        <ManagementEmpty title={reservations.length ? "No matching reservations" : "No reservations available"}
          description={reservations.length ? "Change your search or status filter to see more results." : "The reservation list returned no records."} />
      )}
    </div>
  );
}
