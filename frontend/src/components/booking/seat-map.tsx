"use client";

import { Armchair, Check } from "lucide-react";
import { useId, useRef, useState, type KeyboardEvent } from "react";
import type { CabinSeatMap } from "@/lib/booking-contract";
import type { Cabin } from "@/lib/flights";
import { cn } from "@/lib/utils";

type Seat = CabinSeatMap["seats"][number];

function getRows(seats: Seat[]) {
  const rows = new Map<number, Map<string, Seat>>();
  for (const seat of seats) {
    const row = rows.get(seat.rowNumber) ?? new Map<string, Seat>();
    row.set(seat.seatLetter, seat);
    rows.set(seat.rowNumber, row);
  }
  return [...rows].sort(([first], [second]) => first - second);
}

const seatStyles = {
  available: "border-[#91afd9] bg-white text-[#21446d] hover:border-primary hover:bg-[#eaf3ff]",
  selected: "border-primary bg-primary text-white",
  booked: "border-[#e2e7ef] bg-[#e9edf3] text-[#475974]",
};

export function SeatMap({
  label,
  cabin,
  map,
  assignments,
  onChange,
  disabled,
}: {
  label: string;
  cabin: Cabin;
  map: CabinSeatMap;
  assignments: string[];
  onChange: (passenger: number, seat: string) => void;
  disabled: boolean;
}) {
  const headingId = useId();
  const keyboardId = useId();
  const refs = useRef(new Map<string, HTMLButtonElement>());
  const [passenger, setPassenger] = useState(0);
  const [focusedSeat, setFocusedSeat] = useState("");
  const rows = getRows(map.seats);
  const columns = [...new Set(map.seats.map((seat) => seat.seatLetter))].sort();
  const owners = new Map(assignments.flatMap((number, index) => number ? [[number, index] as const] : []));
  const isSelectable = (seat: Seat | undefined): seat is Seat => Boolean(seat && seat.status === "AVAILABLE"
    && (owners.get(seat.seatNumber) === undefined || owners.get(seat.seatNumber) === passenger));
  const selectableSeats = map.seats.filter(isSelectable);
  const tabStop = selectableSeats.find((seat) => seat.seatNumber === focusedSeat)?.seatNumber
    || assignments[passenger]
    || selectableSeats[0]?.seatNumber;
  const assignedCount = owners.size;
  const rowColumns = { gridTemplateColumns: `2rem repeat(${columns.length}, minmax(2.25rem, 1fr))` };

  function navigateSeat(event: KeyboardEvent<HTMLButtonElement>, seat: Seat) {
    if (!["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown", "Home", "End"].includes(event.key)) return;
    event.preventDefault();
    const rowIndex = rows.findIndex(([number]) => number === seat.rowNumber);
    const columnIndex = columns.indexOf(seat.seatLetter);
    const row = rows[rowIndex][1];
    let next: Seat | undefined;
    if (event.key === "ArrowUp" || event.key === "ArrowDown") {
      const candidates = event.key === "ArrowUp" ? rows.slice(0, rowIndex).reverse() : rows.slice(rowIndex + 1);
      next = candidates.map(([, entry]) => entry.get(seat.seatLetter)).find(isSelectable);
    } else {
      const candidates = event.key === "ArrowLeft" ? columns.slice(0, columnIndex).reverse()
        : event.key === "ArrowRight" ? columns.slice(columnIndex + 1)
          : event.key === "Home" ? columns : [...columns].reverse();
      next = candidates.map((letter) => row.get(letter)).find(isSelectable);
    }
    if (next) refs.current.get(next.seatNumber)?.focus();
  }

  function selectSeat(seat: Seat) {
    if (disabled || !isSelectable(seat)) return;
    const current = assignments[passenger] === seat.seatNumber;
    onChange(passenger, current ? "" : seat.seatNumber);
    if (!current) {
      const next = assignments.findIndex((assignment, index) => index !== passenger && !assignment);
      if (next >= 0) setPassenger(next);
    }
  }

  return (
    <section aria-labelledby={headingId} className="min-w-0 rounded-2xl border border-border bg-white p-4 sm:p-6">
      <div className="mb-4 flex flex-wrap items-start justify-between gap-2">
        <div>
          <h2 id={headingId} className="text-xl font-extrabold tracking-tight">{label} seat map</h2>
          <p className="mt-1 text-sm font-semibold text-muted-foreground">
            {map.flightNumber} · {map.aircraft} · {cabin === "BUSINESS" ? "Business" : "Economy"}
          </p>
        </div>
        <p className="rounded-full bg-[#edf5ff] px-3 py-1.5 text-xs font-extrabold text-[#164887]" aria-live="polite">
          {assignedCount} of {assignments.length} selected
        </p>
      </div>
      <div className="mb-4 flex flex-wrap gap-2" role="group" aria-label={`${label} passengers`}>
        {assignments.map((seat, index) => (
          <button
            key={index}
            type="button"
            aria-label={`Select seats for passenger ${index + 1}`}
            aria-pressed={index === passenger}
            disabled={disabled}
            onClick={() => setPassenger(index)}
            className={cn(
              "inline-flex min-h-10 items-center gap-1.5 rounded-lg border px-2.5 text-xs font-bold focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:opacity-60 sm:text-sm",
              index === passenger ? "border-primary bg-[#e9f3ff] text-[#113f88]" : "border-border text-muted-foreground hover:bg-accent",
            )}
          >
            Passenger {index + 1}
            {seat && <span className="rounded bg-white px-1.5 py-0.5 text-[#164887]">{seat}</span>}
          </button>
        ))}
      </div>
      <ul className="mb-3 flex flex-wrap items-center gap-x-4 gap-y-2 text-xs font-semibold text-muted-foreground" aria-label="Seat legend">
        {(["available", "selected", "booked"] as const).map((state) => (
          <li key={state} className="inline-flex items-center gap-1.5 capitalize">
            <span aria-hidden="true" className={cn("size-3.5 rounded-sm border", seatStyles[state])} />
            {state}
          </li>
        ))}
      </ul>
      {map.seats.length === 0 ? (
        <p role="status" className="rounded-xl bg-[#f0f5fc] p-4 text-sm text-muted-foreground">The selected cabin has no seats to display.</p>
      ) : (
        <>
          <p id={keyboardId} className="mb-3 text-xs leading-5 text-muted-foreground">
            Use the arrow keys to move between available seats. Press Enter or Space to select.
          </p>
          <div
            role="group"
            aria-label={`${label} seats`}
            aria-describedby={keyboardId}
            className="max-h-[24rem] overflow-auto overscroll-contain rounded-xl border border-[#dae5f5] bg-[#f5f9ff] p-2 sm:px-4"
          >
            <div className="mx-auto w-max min-w-full max-w-lg space-y-1.5 sm:w-fit">
              <div className="sticky top-0 z-10 grid gap-1.5 bg-[#f5f9ff] py-1.5 text-center text-xs font-extrabold text-[#4a6283]" style={rowColumns} aria-hidden="true">
                <span />
                {columns.map((letter) => <span key={letter}>{letter}</span>)}
              </div>
              {rows.map(([row, seats]) => (
                <div key={row} className="grid items-center gap-1.5" style={rowColumns}>
                  <span aria-hidden="true" className="text-center text-xs font-extrabold tabular-nums text-[#4a6283]">{row}</span>
                  {columns.map((letter) => {
                    const seat = seats.get(letter);
                    if (!seat) return <span aria-hidden="true" key={letter} className="size-9" />;
                    const owner = owners.get(seat.seatNumber);
                    const status = seat.status === "BOOKED" ? "booked" : owner === undefined ? "available" : "selected";
                    const description = status === "selected" ? `selected for passenger ${(owner ?? 0) + 1}` : status;
                    return (
                      <button
                        key={letter}
                        ref={(element) => {
                          if (element) refs.current.set(seat.seatNumber, element);
                          else refs.current.delete(seat.seatNumber);
                        }}
                        type="button"
                        aria-label={`Seat ${seat.seatNumber}, ${description}`}
                        aria-pressed={status === "selected"}
                        aria-disabled={owner !== undefined && owner !== passenger ? true : undefined}
                        disabled={seat.status === "BOOKED" || disabled}
                        tabIndex={seat.seatNumber === tabStop ? 0 : -1}
                        onClick={() => selectSeat(seat)}
                        onFocus={() => setFocusedSeat(seat.seatNumber)}
                        onKeyDown={(event) => navigateSeat(event, seat)}
                        className={cn(
                          "grid h-9 w-full place-items-center rounded-md border text-xs font-extrabold tabular-nums focus-visible:z-10 disabled:cursor-not-allowed",
                          seatStyles[status],
                        )}
                      >
                        {status === "booked" ? <Armchair aria-hidden="true" className="size-3.5" />
                          : status === "selected" ? <Check aria-hidden="true" className="size-4" />
                            : seat.seatLetter}
                      </button>
                    );
                  })}
                </div>
              ))}
            </div>
          </div>
        </>
      )}
    </section>
  );
}
