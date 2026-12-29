import type { ReactNode } from "react";
import { redirect } from "next/navigation";
import { CircleAlert, RotateCw } from "lucide-react";
import { UnavailableAccount } from "@/components/auth/account-page";
import { Button } from "@/components/ui/button";
import type { AdminPagePath } from "@/lib/auth-contract";
import { getPageSession } from "@/lib/server/page-auth";

export function AdminPageHeading({ title, description, actions }: {
  title: string;
  description?: string;
  actions?: ReactNode;
}) {
  return (
    <header className="flex flex-wrap items-end justify-between gap-x-5 gap-y-4">
      <div className="min-w-0">
        <h1 className="text-3xl font-extrabold tracking-[-0.06em] text-[#102448] sm:text-4xl">{title}</h1>
        {description && <p className="mt-1.5 max-w-2xl text-sm leading-6 text-muted-foreground">{description}</p>}
      </div>
      {actions}
    </header>
  );
}

export async function AdminDataIssue({ path, title, error }: {
  path: AdminPagePath;
  title?: string;
  error: { status: number; message: string };
}) {
  if (error.status === 401) {
    const session = await getPageSession();
    if (session.status === "refresh-required") return <UnavailableAccount path={path} restoring />;
    redirect(`/login?${new URLSearchParams({ next: path })}`);
  }
  if (error.status === 403) redirect("/profile?notice=admin-required");

  return (
    <main id="main-content" tabIndex={-1} className="space-y-5">
      <AdminPageHeading title={title ?? "Administration"} />
      <section aria-labelledby="admin-error" className="rounded-2xl border border-border bg-white p-6">
        <CircleAlert aria-hidden="true" className="mb-3 size-6 text-primary" />
        <h2 id="admin-error" className="text-xl font-extrabold">Data temporarily unavailable</h2>
        <p className="mt-1.5 text-sm leading-6 text-muted-foreground">{error.message}</p>
        <Button asChild variant="outline" className="mt-4">
          <a href={path}><RotateCw aria-hidden="true" /> Try again</a>
        </Button>
      </section>
    </main>
  );
}
