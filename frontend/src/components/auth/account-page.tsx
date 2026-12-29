import type { ReactNode } from "react";
import Link from "next/link";
import { ArrowLeft, CircleUserRound, LockKeyhole, Mail, ShieldCheck } from "lucide-react";

const icons = {
  account: CircleUserRound,
  security: LockKeyhole,
  email: Mail,
  admin: ShieldCheck,
};

export function AccountPage({
  title,
  description,
  icon = "account",
  children,
  wide = false,
}: {
  title: string;
  description: string;
  icon?: keyof typeof icons;
  children: ReactNode;
  wide?: boolean;
}) {
  const Icon = icons[icon];
  return (
    <main
      id="main-content"
      tabIndex={-1}
      className="min-h-[calc(100svh-11rem)] bg-[radial-gradient(ellipse_at_top,#e4efff_0%,#f5f8fd_65%)] px-4 py-10 sm:px-8 sm:py-14"
    >
      <div className={`mx-auto w-full ${wide ? "max-w-2xl" : "max-w-lg"}`}>
        <Link href="/" className="mb-4 inline-flex min-h-9 items-center gap-2 rounded-sm text-sm font-bold text-[#154497] hover:underline">
          <ArrowLeft aria-hidden="true" className="size-4" /> Back to SkyReserve
        </Link>
        <section aria-labelledby="account-title" className="rounded-3xl border border-border bg-white p-5 shadow-[0_22px_55px_-40px_#20498375] sm:p-9">
          <div className="mb-6">
            <span className="mb-4 inline-grid size-12 place-items-center rounded-2xl bg-[#e9f3ff] text-[#1558d5]">
              <Icon aria-hidden="true" className="size-6" />
            </span>
            <h1 id="account-title" className="text-3xl leading-tight font-extrabold tracking-[-0.055em] sm:text-4xl">
              {title}
            </h1>
            <p className="mt-2 max-w-md text-sm leading-6 text-muted-foreground sm:text-base">{description}</p>
          </div>
          {children}
        </section>
      </div>
    </main>
  );
}

export function UnavailableAccount({ restoring, path }: { restoring: boolean; path: string }) {
  return (
    <AccountPage
      title={restoring ? "Restoring your session" : "Account temporarily unavailable"}
      description={restoring
        ? "SkyReserve is checking your existing session."
        : "We couldn’t reach the account service. Try again in a moment."}
    >
      <p role="status" className="text-sm text-muted-foreground">
        {restoring ? "This page will open when your session is ready." : "Your account details will load when the service is available."}
      </p>
      <a href={path} className="mt-3 inline-flex min-h-10 items-center rounded-md font-bold text-[#154497] hover:underline">Try again</a>
    </AccountPage>
  );
}
