"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { LogOut, Menu } from "lucide-react";
import { useEffect, useState, type MouseEvent } from "react";
import { Button } from "@/components/ui/button";
import { withBrowserSessionLock } from "@/lib/client-auth";
import type { SessionUser } from "@/lib/auth-contract";
import { rateLimitMessage, readRetryAfter } from "@/lib/rate-limit";

type NavigationProps = {
  status: "authenticated" | "refresh-required" | "anonymous" | "unavailable";
  user?: SessionUser;
};

type SessionState = "active" | "ended" | "unavailable" | { retryAfter: number; message: string };

async function checkSession(): Promise<SessionState> {
  const check = () => fetch("/api/auth/me", { cache: "no-store" });
  const current = await check();
  if (current.ok) return "active";
  if (current.status !== 401) return "unavailable";

  return withBrowserSessionLock(async () => {
    const latest = await check();
    if (latest.ok) return "active";
    if (latest.status !== 401) return "unavailable";
    const response = await fetch("/api/auth/refresh", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: "{}",
      cache: "no-store",
    });
    if (response.ok) return "active";
    if (response.status === 429) {
      const retryAfter = readRetryAfter(response) || 60;
      return { retryAfter, message: rateLimitMessage("Too many session renewal requests.", retryAfter) };
    }
    if (response.status === 409) return (await check()).ok ? "active" : "unavailable";
    if (response.status === 401) {
      const session = await check();
      if (session.ok) return "active";
      if (session.status !== 401) return "unavailable";
      const cleared = await fetch("/api/auth/logout", { method: "POST", cache: "no-store" });
      return cleared.ok ? "ended" : "unavailable";
    }
    return "unavailable";
  });
}

export function AccountNavigation({ status, user }: NavigationProps) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [sessionNotice, setSessionNotice] = useState("");
  const canAdminister = user?.role === "ADMIN" && Boolean(user.emailVerifiedAt);

  useEffect(() => {
    if (status === "anonymous") return;

    let active = true;
    let checking = false;
    let retryTimer: number | undefined;
    let retryAt = 0;

    async function updateSession() {
      if (checking || Date.now() < retryAt || document.visibilityState !== "visible") return;
      checking = true;
      try {
        const result = await checkSession();
        if (!active) return;
        if (typeof result === "object") {
          retryAt = Date.now() + result.retryAfter * 1_000;
          setSessionNotice(result.message);
          return;
        }
        if (result !== "unavailable") setSessionNotice("");
        if (result === "ended" || (result === "active" && status !== "authenticated")) {
          router.refresh();
        } else if (result === "unavailable" && status === "refresh-required" && retryTimer === undefined) {
          retryTimer = window.setTimeout(() => void updateSession(), 2_000);
        }
      } catch {
        // A later focus or interval retries a temporary network failure.
      } finally {
        checking = false;
      }
    }

    if (status !== "authenticated") void updateSession();
    const timer = window.setInterval(() => void updateSession(), 60_000);
    window.addEventListener("focus", updateSession);
    document.addEventListener("visibilitychange", updateSession);
    return () => {
      active = false;
      window.clearInterval(timer);
      window.clearTimeout(retryTimer);
      window.removeEventListener("focus", updateSession);
      document.removeEventListener("visibilitychange", updateSession);
    };
  }, [router, status]);

  async function signOut() {
    setBusy(true);
    setError("");
    try {
      const response = await withBrowserSessionLock(() => fetch("/api/auth/logout", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: "{}",
        cache: "no-store",
      }));
      if (!response.ok) {
        setError("We couldn’t sign you out. Please try again.");
        return;
      }
      router.replace("/");
      router.refresh();
    } catch {
      setError("We couldn’t sign you out. Check your connection and try again.");
    } finally {
      setBusy(false);
    }
  }

  function closeMenu(event: MouseEvent<HTMLAnchorElement>) {
    event.currentTarget.closest("details")?.removeAttribute("open");
  }

  function accountLinks(mobile = false) {
    const linkClass = mobile
      ? "flex min-h-11 w-full items-center rounded-lg px-3 font-bold hover:bg-accent"
      : "nav-link inline-flex whitespace-nowrap";
    if (status === "refresh-required") {
      return <span role="status" className="px-2 text-xs font-semibold text-muted-foreground">{sessionNotice || "Restoring session…"}</span>;
    }

    if (!user) {
      return (
        <>
          <Link href="/login" prefetch={false} className={linkClass} onClick={closeMenu}>Sign in</Link>
          <Link href="/register" prefetch={false} className={`${linkClass} ${mobile ? "" : "text-[#154497]"}`} onClick={closeMenu}>Create account</Link>
        </>
      );
    }

    return (
      <>
        {canAdminister && <Link href="/admin" prefetch={false} className={linkClass} onClick={closeMenu}>Admin</Link>}
        <Link href="/bookings" prefetch={false} className={linkClass} onClick={closeMenu}>My Bookings</Link>
        <Link href="/profile" prefetch={false} className={linkClass} onClick={closeMenu}>Profile</Link>
        <Button type="button" variant="ghost" disabled={busy} onClick={signOut} className={mobile ? "min-h-11 w-full justify-start px-3" : "h-10 px-2 text-[#154497]"}>
          <LogOut aria-hidden="true" />
          {busy ? "Signing out…" : "Sign out"}
        </Button>
      </>
    );
  }

  return (
    <div className="relative">
      <div className="hidden items-center gap-3 md:flex lg:gap-5">{accountLinks()}</div>
      <details className="group md:hidden" onKeyDown={(event) => {
        if (event.key === "Escape") {
          const summary = event.currentTarget.querySelector("summary");
          event.currentTarget.open = false;
          summary?.focus();
        }
      }}>
        <summary className="flex size-10 cursor-pointer list-none items-center justify-center rounded-full border border-[#d5e1f5] text-[#154497] hover:bg-[#f0f6ff] [&::-webkit-details-marker]:hidden">
          <Menu aria-hidden="true" className="size-5" />
          <span className="sr-only">Account menu</span>
        </summary>
        <div className="absolute right-0 top-12 z-20 min-w-48 rounded-xl border border-border bg-white p-2 text-sm shadow-xl">
          <Link href="/#flight-search" className="flex min-h-11 items-center rounded-lg px-3 font-bold hover:bg-accent min-[390px]:hidden" onClick={closeMenu}>Find flights</Link>
          {accountLinks(true)}
        </div>
      </details>
      {error && (
        <p role="alert" className="absolute right-0 top-full z-30 mt-2 w-56 max-w-[80vw] rounded-xl border border-red-200 bg-white p-3 text-sm text-red-800">
          {error}
        </p>
      )}
      {sessionNotice && status !== "refresh-required" && (
        <p role="status" className="absolute right-0 top-full z-30 mt-2 w-56 max-w-[80vw] rounded-xl border border-border bg-white p-3 text-sm">
          {sessionNotice}
        </p>
      )}
    </div>
  );
}
