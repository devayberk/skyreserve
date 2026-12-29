import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { ArrowUpRight } from "lucide-react";
import "@fontsource-variable/manrope";
import "./globals.css";
import { Button } from "@/components/ui/button";
import { AccountNavigation } from "@/components/auth/account-navigation";
import { getPageSession } from "@/lib/server/page-auth";

export const metadata: Metadata = {
  title: "SkyReserve | Find your next flight",
  description: "Search one-way and round-trip flights with SkyReserve.",
  icons: { icon: "/skyreserve-mark.svg" },
};

function Brand({ inFooter = false }: { inFooter?: boolean }) {
  return (
    <Link href="/" className="brand" aria-label="SkyReserve home">
      <Image src="/skyreserve-mark.svg" alt="" width={38} height={38} />
      <span className={inFooter ? "text-white" : "text-[#102448]"}>SkyReserve</span>
    </Link>
  );
}

export default async function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  const session = await getPageSession();

  return (
    <html lang="en">
      <body>
        <a className="skip-link" href="#main-content">Skip to main content</a>
        <header className="site-header">
          <div className="site-container flex h-full items-center justify-between gap-3">
            <Brand />
            <nav aria-label="Main navigation" className="flex items-center gap-2 sm:gap-4 lg:gap-7">
              <Link className="nav-link hidden lg:inline-flex" href="/#destinations" prefetch={false}>
                Destinations
              </Link>
              <Button asChild variant="outline" className="hidden h-9 rounded-full border-[#d5e1f5] bg-[#f8fbff] px-3 text-[#154497] min-[390px]:inline-flex sm:h-10 sm:px-4">
                <Link href="/#flight-search" prefetch={false}>
                  Find flights <ArrowUpRight aria-hidden="true" className="size-3.5" />
                </Link>
              </Button>
              <AccountNavigation status={session.status} user={session.status === "authenticated" ? session.user : undefined} />
            </nav>
          </div>
        </header>
        {children}
        <footer className="site-footer">
          <div className="site-container flex flex-wrap items-center justify-between gap-x-8 gap-y-6 py-8">
            <Brand inFooter />
            <nav aria-label="Footer navigation" className="flex flex-wrap gap-x-6 gap-y-2 text-sm font-semibold">
              <Link href="/#flight-search" prefetch={false}>Find flights</Link>
              <Link href="/#destinations" prefetch={false}>Destinations</Link>
            </nav>
            <p className="text-sm text-[#b8c9e4]">© {new Date().getFullYear()} SkyReserve</p>
          </div>
        </footer>
      </body>
    </html>
  );
}
