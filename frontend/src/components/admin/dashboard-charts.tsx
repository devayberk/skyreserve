"use client";

import {
  Bar, BarChart, CartesianGrid, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis,
} from "recharts";

const count = new Intl.NumberFormat("en");
const percent = new Intl.NumberFormat("en", { style: "percent", maximumFractionDigits: 2 });

type Part = { name: string; value: number; fill: string };

function Breakdown({ parts }: { parts: Part[] }) {
  return (
    <dl className="grid grid-cols-2 gap-3 border-t border-border pt-3">
      {parts.map(({ name, value, fill }) => (
        <div key={name} className="min-w-0">
          <dt className="flex items-center gap-2 text-xs font-bold text-muted-foreground">
            <span aria-hidden="true" className="size-2 shrink-0 rounded-full" style={{ backgroundColor: fill }} />{name}
          </dt>
          <dd className="mt-0.5 text-lg font-extrabold tabular-nums">{count.format(value)}</dd>
        </div>
      ))}
    </dl>
  );
}

export function DashboardCharts({ confirmed, cancelled, booked, available, occupancyRate }: {
  confirmed: number; cancelled: number; booked: number; available: number; occupancyRate: number;
}) {
  const reservations = [
    { name: "Confirmed", value: confirmed, fill: "#215dd4" },
    { name: "Cancelled", value: cancelled, fill: "#9cafcb" },
  ];
  const seats = [
    { name: "Booked", value: booked, fill: "#215dd4" },
    { name: "Available", value: available, fill: "#ccdbf1" },
  ];
  const label = percent.format(occupancyRate / 100);

  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <section aria-labelledby="reservation-chart-title" className="min-w-0 rounded-2xl border border-[#dce5f0] bg-white p-5">
        <h2 id="reservation-chart-title" className="text-lg font-extrabold tracking-tight">Reservations by status</h2>
        {confirmed + cancelled > 0 ? (
          <div className="mt-3 h-48 w-full min-w-0" aria-hidden="true" data-chart="reservations">
            <ResponsiveContainer width="100%" height="100%" initialDimension={{ width: 320, height: 192 }}>
              <BarChart data={reservations} margin={{ top: 8, bottom: 0, right: 8, left: 0 }} accessibilityLayer={false}>
                <CartesianGrid vertical={false} stroke="#e5edf8" />
                <XAxis dataKey="name" axisLine={false} tickLine={false} tick={{ fontSize: 12, fill: "#4c5f7c" }} />
                <YAxis width={42} allowDecimals={false} axisLine={false} tickLine={false} tick={{ fontSize: 11, fill: "#4c5f7c" }} />
                <Tooltip cursor={{ fill: "#edf4ff" }} />
                <Bar dataKey="value" name="Reservations" maxBarSize={64} radius={[6, 6, 0, 0]} isAnimationActive={false} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        ) : <p className="flex min-h-48 items-center text-sm text-muted-foreground">No reservations yet.</p>}
        <Breakdown parts={reservations} />
      </section>
      <section aria-labelledby="seats-chart-title" className="min-w-0 rounded-2xl border border-[#dce5f0] bg-white p-5">
        <h2 id="seats-chart-title" className="text-lg font-extrabold tracking-tight">Seat occupancy</h2>
        {booked + available > 0 ? (
          <div className="relative mt-3 h-48 w-full min-w-0" data-chart="seats">
            <div aria-hidden="true" className="absolute inset-0">
              <ResponsiveContainer width="100%" height="100%" initialDimension={{ width: 320, height: 192 }}>
                <PieChart accessibilityLayer={false}>
                  <Pie data={seats} dataKey="value" nameKey="name" innerRadius={67} outerRadius={89} strokeWidth={0} rootTabIndex={-1} isAnimationActive={false} />
                  <Tooltip />
                </PieChart>
              </ResponsiveContainer>
            </div>
            <div className="pointer-events-none absolute inset-0 grid content-center justify-items-center">
              <p data-metric="occupancyRate" className="text-2xl font-extrabold tracking-tight tabular-nums">{label}</p>
              <p className="text-xs font-bold text-muted-foreground">Occupied</p>
            </div>
          </div>
        ) : <p className="flex min-h-48 items-center text-sm text-muted-foreground">No seats in the catalog yet.</p>}
        <Breakdown parts={seats} />
      </section>
    </div>
  );
}
