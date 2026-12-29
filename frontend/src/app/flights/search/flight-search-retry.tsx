"use client";

import { useTransition } from "react";
import { useRouter } from "next/navigation";
import { RotateCw } from "lucide-react";
import { Button } from "@/components/ui/button";

export function FlightSearchRetry({ label = "Try again", pendingLabel = "Retrying…" }: { label?: string; pendingLabel?: string }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();

  return (
    <Button type="button" variant="outline" disabled={pending} onClick={() => startTransition(() => router.refresh())}>
      <RotateCw aria-hidden="true" className={pending ? "motion-safe:animate-spin" : undefined} />
      {pending ? pendingLabel : label}
    </Button>
  );
}
