"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { LayoutDashboard, MapPinned, Plane, PlaneTakeoff, Ticket, UsersRound, Warehouse } from "lucide-react";

const primary = [
  { href: "/admin", label: "Dashboard", icon: LayoutDashboard },
  { href: "/admin/flights", label: "Flights", icon: PlaneTakeoff },
  { href: "/admin/users", label: "Users", icon: UsersRound },
  { href: "/admin/reservations", label: "Reservations", icon: Ticket },
];

const catalogs = [
  { href: "/admin/airports", label: "Airports", icon: MapPinned },
  { href: "/admin/airlines", label: "Airlines", icon: Plane },
  { href: "/admin/aircraft", label: "Aircraft", icon: Warehouse },
];

export function AdminNavigation({ mobile = false }: { mobile?: boolean }) {
  const pathname = usePathname();
  const entries = (items: typeof primary) => items.map(({ href, label, icon: Icon }) => {
    const active = pathname === href || (href !== "/admin" && pathname.startsWith(`${href}/`));
    const color = mobile
      ? active ? "bg-[#e9f2ff] text-[#16458f]" : "text-[#294369] hover:bg-[#f2f6fc]"
      : active ? "bg-[#203d6b] text-white" : "text-[#d4e2f8] hover:bg-white/10 hover:text-white";

    return (
      <li key={href}>
        <Link
          href={href} prefetch={false} aria-current={active ? "page" : undefined}
          onClick={(event) => event.currentTarget.closest("details")?.removeAttribute("open")}
          className={`flex min-h-11 items-center gap-3 rounded-lg px-3 text-sm font-bold transition-colors ${color}`}
        >
          <Icon aria-hidden="true" className="size-4 shrink-0" /> {label}
        </Link>
      </li>
    );
  });
  return (
    <nav aria-label="Admin navigation">
      <ul className="space-y-1">{entries(primary)}</ul>
      <p className={`mb-1.5 mt-6 px-3 text-xs font-bold ${mobile ? "text-[#4c5f7c]" : "text-[#adc4e6]"}`}>Catalogs</p>
      <ul className="space-y-1">{entries(catalogs)}</ul>
    </nav>
  );
}
