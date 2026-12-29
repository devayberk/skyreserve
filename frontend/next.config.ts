import type { NextConfig } from "next";

const securityHeaders = [
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Permissions-Policy", value: "camera=(), geolocation=(), microphone=(), payment=(), usb=()" },
];

const nextConfig: NextConfig = {
  devIndicators: false,
  logging: { incomingRequests: false },
  output: "standalone",
  poweredByHeader: false,
  async headers() {
    const privateSources = [
      "/:accountPath(login|register|forgot-password|reset-password|verify-email|profile|admin)/:rest*",
      "/flights/:bookingPath(checkout|confirmed)/:rest*",
      "/bookings/:rest*",
    ];
    return [
      { source: "/:path*", headers: securityHeaders },
      ...privateSources.map((source) => ({
        source,
        headers: [
          { key: "Cache-Control", value: "private, no-store, max-age=0" },
          { key: "Referrer-Policy", value: "no-referrer" },
        ],
      })),
    ];
  },
};

export default nextConfig;
