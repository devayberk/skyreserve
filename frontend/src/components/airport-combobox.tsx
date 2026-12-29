"use client";

import { ChevronDown } from "lucide-react";
import { useEffect, useState, type KeyboardEvent, type ReactNode } from "react";
import type { Airport } from "@/lib/airports";

function normalize(value: string) {
  return value.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase().replace(/ı/g, "i");
}

function airportLabel(airport: Airport) {
  return `${airport.city} (${airport.iataCode})`;
}

export function AirportCombobox({
  id,
  label,
  selected,
  excludedAirport,
  airports,
  icon,
  fieldClassName,
  labelClassName,
  invalid,
  onChange,
}: {
  id: string;
  label: string;
  selected: string;
  excludedAirport: string;
  airports: Airport[];
  icon: ReactNode;
  fieldClassName: string;
  labelClassName: string;
  invalid: boolean;
  onChange: (value: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState<string | null>(null);
  const [activeIndex, setActiveIndex] = useState(-1);
  const selectedAirport = airports.find((airport) => airport.iataCode === selected);
  const query = normalize(draft?.trim() ?? "");
  const words = query.split(/\s+/).filter(Boolean);
  const listboxId = `${id}-options`;

  const options = airports
    .filter((airport) => {
      const text = normalize(`${airport.iataCode} ${airport.city} ${airport.name} ${airport.country}`);
      return airport.iataCode !== excludedAirport && words.every((word) => text.includes(word));
    })
    .sort((a, b) => {
      const rank = (airport: Airport) =>
        normalize(airport.iataCode) === query ? 0
          : normalize(airport.iataCode).startsWith(query) ? 1
            : normalize(airport.city).startsWith(query) ? 2
              : 3;
      return rank(a) - rank(b);
    });
  const activeOption = options[activeIndex];
  const listboxOpen = open && options.length > 0;
  const optionId = (code: string) => `${id}-airport-${code}`;
  const activeId = open && activeOption ? optionId(activeOption.iataCode) : undefined;

  useEffect(() => {
    if (activeId) document.getElementById(activeId)?.scrollIntoView({ block: "nearest" });
  }, [activeId]);

  function close() {
    setOpen(false);
    setActiveIndex(-1);
  }

  function select(airport: Airport) {
    setDraft(null);
    onChange(airport.iataCode);
    close();
  }

  function handleKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      setOpen(true);
      const direction = event.key === "ArrowDown" ? 1 : -1;
      const step = direction > 0 || activeIndex >= 0 ? activeIndex + direction : options.length - 1;
      setActiveIndex(Math.max(0, Math.min(options.length - 1, step)));
    } else if (event.key === "Enter" && open && (activeOption || (!selected && options.length === 1))) {
      event.preventDefault();
      select(activeOption ?? options[0]);
    } else if (event.key === "Escape" && open) {
      event.preventDefault();
      close();
    }
  }

  return (
    <div className={`relative ${fieldClassName}`}>
      <label htmlFor={id} className={labelClassName}>{label}</label>
      <div className="relative flex min-w-0 items-center gap-2">
        {icon}
        <input
          id={id}
          role="combobox"
          aria-autocomplete="list"
          aria-expanded={listboxOpen}
          aria-controls={listboxOpen ? listboxId : undefined}
          aria-activedescendant={activeId}
          aria-invalid={invalid}
          aria-describedby={invalid ? "flight-form-error" : undefined}
          autoComplete="off"
          autoCorrect="off"
          spellCheck={false}
          placeholder="Select airport"
          value={draft ?? (selectedAirport ? airportLabel(selectedAirport) : airports.length === 0 ? selected : "")}
          onChange={(event) => {
            setDraft(event.target.value);
            setOpen(true);
            setActiveIndex(-1);
            if (selected) onChange("");
          }}
          onFocus={(event) => {
            event.currentTarget.select();
            setOpen(true);
          }}
          onClick={() => setOpen(true)}
          onBlur={close}
          onKeyDown={handleKeyDown}
          disabled={airports.length === 0}
          required
          className="min-h-6 w-full min-w-0 bg-transparent pr-4 text-sm font-semibold text-[#102446] outline-none placeholder:text-[#425773] disabled:cursor-not-allowed"
        />
        <ChevronDown aria-hidden="true" className="pointer-events-none absolute right-0 size-3.5 text-[#526780]" />
      </div>
      {open && (
        <div className="absolute inset-x-0 top-[calc(100%+0.35rem)] z-30 overflow-hidden rounded-xl border border-[#d8e2ee] bg-white shadow-xl">
          {listboxOpen ? (
            <ul id={listboxId} role="listbox" aria-label={`${label} airports`} className="max-h-64 overflow-y-auto overscroll-contain p-1">
              {options.map((airport, index) => (
                <li
                  key={airport.iataCode}
                  id={optionId(airport.iataCode)}
                  role="option"
                  aria-selected={index === activeIndex || (activeIndex === -1 && selected === airport.iataCode)}
                  onMouseDown={(event) => event.preventDefault()}
                  onClick={() => select(airport)}
                  className={`flex cursor-pointer items-center gap-3 rounded-lg px-2.5 py-2 hover:bg-[#eff6ff] ${index === activeIndex ? "bg-[#e9f2ff]" : ""}`}
                >
                  <span className="w-10 shrink-0 rounded-md bg-[#e9f1fd] py-1 text-center text-xs font-extrabold tracking-wide text-[#154497]">{airport.iataCode}</span>
                  <span className="min-w-0">
                    <span className="block truncate text-sm font-bold">{airport.city}</span>
                    <span className="block truncate text-xs text-[#425773]">{airport.name}, {airport.country}</span>
                  </span>
                </li>
              ))}
            </ul>
          ) : (
            <p role="status" className="px-3 pb-3 pt-2 text-sm text-[#425773]">No matching airports.</p>
          )}
        </div>
      )}
    </div>
  );
}
