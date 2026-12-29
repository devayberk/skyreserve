import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { ArrowUpRight, Menu, UserRound } from "lucide-react";
import { AdminNavigation } from "@/components/admin/admin-navigation";
import { getPageSession } from "@/lib/server/page-auth";
import "./admin.css";

export const metadata: Metadata = { robots: { index: false, follow: false } };

export default async function AdminLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  const session = await getPageSession();
  if (session.status !== "authenticated" || session.user.role !== "ADMIN" || !session.user.emailVerifiedAt) return children;

  return (
    <div data-admin-shell className="min-h-screen bg-[#f4f7fc] text-[#12264a] lg:grid lg:grid-cols-[14.5rem_minmax(0,1fr)]">
      <aside className="sticky top-0 hidden h-screen overflow-y-auto bg-[#0d2144] px-4 py-5 lg:block">
        <Link href="/admin" prefetch={false} className="mb-7 flex min-h-11 items-center gap-2.5 rounded-md px-2 text-lg font-extrabold tracking-tight text-white focus-visible:outline-[#c4e6ff]">
          <Image src="/skyreserve-mark.svg" width={32} height={32} alt="" /> SkyReserve
        </Link>
        <AdminNavigation />
      </aside>
      <div className="min-w-0">
        <header className="relative z-20 flex min-h-16 items-center justify-between gap-3 border-b border-[#dce5f0] bg-white px-4 sm:px-7 lg:px-8">
          <div className="flex min-w-0 items-center gap-2.5">
            <details className="lg:hidden">
              <summary className="flex size-10 cursor-pointer list-none items-center justify-center rounded-lg border border-border text-[#16458f] hover:bg-accent [&::-webkit-details-marker]:hidden">
                <Menu aria-hidden="true" className="size-5" /><span className="sr-only">Open admin menu</span>
              </summary>
              <div className="absolute left-4 top-14 w-60 max-w-[calc(100%-2rem)] rounded-xl border border-border bg-white p-3 shadow-lg">
                <AdminNavigation mobile />
              </div>
            </details>
            <span className="truncate text-sm font-extrabold tracking-tight sm:text-base">Administration</span>
          </div>
          <nav aria-label="Admin account" className="flex shrink-0 items-center gap-2 sm:gap-4">
            <Link href="/" prefetch={false} className="inline-flex min-h-10 items-center gap-1 rounded-md px-1.5 text-xs font-bold text-[#154497] hover:underline sm:text-sm">
              View site <ArrowUpRight aria-hidden="true" className="size-3.5" />
            </Link>
            <Link href="/profile" prefetch={false} className="grid size-9 place-items-center rounded-full border border-[#c9dcf3] bg-[#eaf3ff] text-[#154497]" aria-label="Your profile">
              <UserRound aria-hidden="true" className="size-4" />
            </Link>
          </nav>
        </header>
        <div className="mx-auto max-w-[95rem] px-4 py-6 sm:px-7 lg:px-8 lg:py-8">{children}</div>
      </div>
    </div>
  );
}
