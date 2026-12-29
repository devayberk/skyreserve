import Link from "next/link";
import { Button } from "@/components/ui/button";

export default function NotFound() {
  return (
    <main id="main-content" tabIndex={-1} className="site-container py-16 sm:py-24">
      <section className="mx-auto max-w-xl rounded-2xl border border-border bg-white p-6 sm:p-10">
        <h1 className="text-3xl font-extrabold tracking-tight">Page not found</h1>
        <p className="mt-3 text-sm leading-6 text-muted-foreground">
          This address may have changed. You can start a flight search from the home page.
        </p>
        <Button asChild className="mt-6">
          <Link href="/">Back to home</Link>
        </Button>
      </section>
    </main>
  );
}
