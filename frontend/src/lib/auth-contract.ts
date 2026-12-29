import { safeBookingRedirect } from "@/lib/booking-navigation";

export type SessionUser = {
  id: string;
  firstName: string;
  lastName: string;
  email: string;
  role: "USER" | "ADMIN";
  emailVerifiedAt: string | null;
  createdAt?: string;
};

export const adminPagePaths = [
  "/admin", "/admin/flights", "/admin/flights/new", "/admin/users",
  "/admin/reservations", "/admin/airports", "/admin/airlines", "/admin/aircraft",
] as const;

export type AdminPagePath = typeof adminPagePaths[number];

const redirectPaths = new Set<string>([
  "/",
  "/profile",
  "/profile/change-password",
  "/verify-email",
  "/bookings",
  ...adminPagePaths,
]);

const emailActionFlowPattern = /^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/;
const bookingPagePattern = /^\/bookings\/[A-Z0-9]{6}(?:\/ticket)?$/;

export function isEmailActionFlow(value: string | null | undefined): value is string {
  return typeof value === "string" && emailActionFlowPattern.test(value);
}

export function safeAuthRedirect(value: string | null | undefined, fallback = "/profile"): string {
  if (value && redirectPaths.has(value)) return value;
  if (value && value.trim() === value && bookingPagePattern.test(value)) return value;
  const booking = value ? safeBookingRedirect(value) : null;
  if (booking) return booking;
  return redirectPaths.has(fallback) ? fallback : "/profile";
}
