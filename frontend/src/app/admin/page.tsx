import type { Metadata } from "next";
import { Armchair, PlaneTakeoff, ReceiptText, Ticket, UsersRound } from "lucide-react";
import { AdminDataIssue, AdminPageHeading } from "@/components/admin/admin-page";
import { DashboardCharts } from "@/components/admin/dashboard-charts";
import { formatFlightPrice } from "@/lib/flights";
import { getAdminDashboard } from "@/lib/server/admin";

export const metadata: Metadata = { title: "Admin dashboard | SkyReserve" };
const number = new Intl.NumberFormat("en");

export default async function DashboardPage() {
  const result = await getAdminDashboard();
  if (!result.ok) return <AdminDataIssue title="Dashboard" path="/admin" error={result} />;

  const data = result.data;
  const indicators = [
    { key: "users", label: "Total users", value: data.users, icon: UsersRound, accent: "bg-[#e7f0ff] text-[#1954bf]" },
    { key: "flights", label: "Total flights", value: data.flights, icon: PlaneTakeoff, accent: "bg-[#e4f3fb] text-[#1b638e]" },
    { key: "reservations", label: "Reservations", value: data.reservations, icon: ReceiptText, accent: "bg-[#edeefe] text-[#4a49a5]" },
    { key: "tickets", label: "Tickets", value: data.tickets, icon: Ticket, accent: "bg-[#e7f4f0] text-[#226956]" },
    { key: "totalSeats", label: "Total seats", value: data.totalSeats, icon: Armchair, accent: "bg-[#e8effa] text-[#385a91]" },
  ];

  return (
    <main id="main-content" tabIndex={-1} className="space-y-6">
      <AdminPageHeading title="Dashboard" description="Current totals for accounts, flights, and demo reservations." />
      <section aria-label="SkyReserve totals" className="grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
        {indicators.map(({ key, label, value, icon: Icon, accent }) => (
          <div key={key} className="flex min-w-0 items-start gap-3 rounded-xl border border-[#dce5f0] bg-white p-4 shadow-[0_10px_28px_-26px_#183a64] xl:flex-col">
            <span className={`grid size-10 shrink-0 place-items-center rounded-lg ${accent}`}>
              <Icon aria-hidden="true" className="size-[1.1rem]" />
            </span>
            <dl className="min-w-0">
              <dt className="text-sm font-bold text-muted-foreground">{label}</dt>
              <dd data-metric={key} className="mt-1 text-2xl font-extrabold tracking-tight tabular-nums">{number.format(value)}</dd>
            </dl>
          </div>
        ))}
      </section>

      <DashboardCharts confirmed={data.confirmed} cancelled={data.cancelled} booked={data.bookedSeats}
        available={data.availableSeats} occupancyRate={data.occupancyRate} />

      <div className="grid gap-4 lg:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)]">
        <section aria-labelledby="demo-values-title" className="min-w-0 rounded-2xl border border-[#dce5f0] bg-white p-5">
          <h2 id="demo-values-title" className="text-lg font-extrabold tracking-tight">Demo reservation values</h2>
          <p className="mt-1 text-sm text-muted-foreground">Confirmed demo booking values, grouped by currency.</p>
          {data.demoBookingValues.length ? (
            <dl className="mt-3 divide-y divide-border">
              {data.demoBookingValues.map(({ currency, _sum }) => (
                <div key={currency} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 py-2.5">
                  <dt className="text-sm font-bold text-[#30527e]">{currency}</dt>
                  <dd className="break-words text-base font-extrabold tabular-nums">
                    {_sum.totalPriceMinor === null ? "Unavailable" : formatFlightPrice(_sum.totalPriceMinor, currency)}
                  </dd>
                </div>
              ))}
            </dl>
          ) : <p className="mt-4 text-sm text-muted-foreground">No confirmed demo reservations.</p>}
        </section>
        <section aria-labelledby="network-counts" className="rounded-2xl border border-[#dce5f0] bg-white p-5">
          <h2 id="network-counts" className="text-lg font-extrabold tracking-tight">Network and trips</h2>
          <dl className="mt-3 grid grid-cols-3 gap-3">
            {([["Airports", data.airports], ["Airlines", data.airlines], ["Round trips", data.roundTrips]] as const).map(([label, amount]) => (
              <div key={label} className="rounded-lg bg-[#eff5ff] p-3">
                <dt className="text-xs font-bold text-[#405f8c]">{label}</dt>
                <dd className="mt-1 text-xl font-extrabold tabular-nums">{number.format(amount)}</dd>
              </div>
            ))}
          </dl>
        </section>
      </div>
    </main>
  );
}
