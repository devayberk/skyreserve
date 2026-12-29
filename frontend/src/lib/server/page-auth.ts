import "server-only";

import { redirect } from "next/navigation";
import { readAuthSession } from "@/lib/server/auth-session";

export const getPageSession = readAuthSession;

export async function requirePageSession(path: "/profile" | "/profile/change-password" | "/admin") {
  const session = await getPageSession();

  if (session.status === "anonymous") {
    redirect(`/login?${new URLSearchParams({ next: path })}`);
  }

  return session;
}
