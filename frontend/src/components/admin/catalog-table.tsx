"use client";

import { Database, Search } from "lucide-react";
import { useState, type ReactNode } from "react";
import type { AdminAirline, AdminAirport, AdminAircraft } from "@/lib/admin-contract";

export const managementInputClass = "h-11 w-full min-w-0 rounded-lg border border-[#aebfd7] bg-white px-3 text-sm text-foreground shadow-sm focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary";
export const managementCellClass = "px-4 py-3 align-top sm:px-5";

export function ManagementSearch({ label, value, onChange }: { label: string; value: string; onChange: (value: string) => void }) {
  return (
    <label className="block min-w-0 space-y-1.5 text-sm font-bold">
      <span>{label}</span>
      <span className="relative block">
        <Search aria-hidden="true" className="pointer-events-none absolute left-3 top-3.5 size-4 text-muted-foreground" />
        <input type="search" value={value} onChange={(event) => onChange(event.target.value)}
          className={`${managementInputClass} pl-9`} />
      </span>
    </label>
  );
}

export function ManagementEmpty({ title, description }: { title: string; description: string }) {
  return (
    <div className="rounded-2xl border border-border bg-white p-6 text-center sm:p-9">
      <Database aria-hidden="true" className="mx-auto mb-3 size-7 text-primary" />
      <h2 className="text-lg font-extrabold tracking-tight">{title}</h2>
      <p className="mt-2 text-sm leading-6 text-muted-foreground">{description}</p>
    </div>
  );
}

export function ManagementTable({ caption, columns, children }: {
  caption: string;
  columns: string[];
  children: ReactNode;
}) {
  return (
    <div role="region" aria-label={`${caption} table`} tabIndex={0}
      className="w-full overflow-x-auto rounded-2xl border border-border bg-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary">
      <table className="w-full min-w-[40rem] text-left text-sm">
        <caption className="sr-only">{caption}</caption>
        <thead className="border-b border-border bg-[#f2f7fc] text-xs font-bold text-[#385271]">
          <tr>{columns.map((column) => <th key={column} scope="col" className="px-4 py-3 sm:px-5">{column}</th>)}</tr>
        </thead>
        <tbody className="divide-y divide-border">{children}</tbody>
      </table>
    </div>
  );
}

type CatalogItem = { id: string; code: string; cells: (string | number)[] };
type Catalog = { title: string; columns: string[]; fields: string; items: CatalogItem[] };
type CatalogProps =
  | { kind: "airports"; records: AdminAirport[] }
  | { kind: "airlines"; records: AdminAirline[] }
  | { kind: "aircraft"; records: AdminAircraft[] };

function describeCatalog(source: CatalogProps): Catalog {
  if (source.kind === "airports") {
    return {
      title: "Airports",
      columns: ["IATA code", "Airport", "City", "Country", "Time zone"],
      fields: "code, airport, city, or country",
      items: source.records.map(({ id, iataCode, name, city, country, timezone }) => ({
        id, code: iataCode, cells: [name, city, country, timezone],
      })),
    };
  }
  if (source.kind === "airlines") {
    return {
      title: "Airlines",
      columns: ["IATA code", "Airline", "Country"],
      fields: "code, airline, or country",
      items: source.records.map(({ id, iataCode, name, country }) => ({
        id, code: iataCode, cells: [name, country],
      })),
    };
  }
  return {
    title: "Aircraft",
    columns: ["Aircraft code", "Manufacturer", "Model", "Economy seats", "Business seats"],
    fields: "code, manufacturer, or model",
    items: source.records.map(({ id, code, manufacturer, model, economySeats, businessSeats }) => ({
      id, code, cells: [manufacturer, model, economySeats, businessSeats],
    })),
  };
}

export function CatalogTable(props: CatalogProps) {
  const { title, columns, fields, items } = describeCatalog(props);
  const [search, setSearch] = useState("");
  const text = search.trim().toLowerCase();
  const visible = items.filter(({ code, cells }) => [code, ...cells].some((value) => String(value).toLowerCase().includes(text)));

  return (
    <div className="min-w-0 space-y-4">
      {items.length > 0 && (
        <div className="rounded-2xl border border-border bg-white p-4">
          <div className="max-w-sm">
            <ManagementSearch label={`Search by ${fields}`} value={search} onChange={setSearch} />
          </div>
        </div>
      )}
      <p role="status" className="text-sm font-semibold text-muted-foreground">
        {visible.length} of {items.length} records
      </p>
      {visible.length ? (
        <ManagementTable caption={title} columns={columns}>
          {visible.map(({ id, code, cells }) => (
            <tr key={id} className="transition-colors hover:bg-[#f6faff]">
              <th scope="row" className={`${managementCellClass} font-mono text-xs font-extrabold tracking-wider text-[#184778]`}>{code}</th>
              {cells.map((value, index) => (
                <td key={columns[index + 1]} className={`${managementCellClass} ${index === 0 ? "font-semibold" : "text-muted-foreground"}`}>{value}</td>
              ))}
            </tr>
          ))}
        </ManagementTable>
      ) : (
        <ManagementEmpty title={items.length ? "No matching records" : "No records available"}
          description={items.length ? "Change your search to see more records." : "The catalog returned no records."} />
      )}
    </div>
  );
}
