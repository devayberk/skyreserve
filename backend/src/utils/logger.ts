type InfoEvent = "api.started" | "api.stopping" | "seed.admin_ready";

type WarningEvent =
  | "mail.booking_confirmation_failed"
  | "mail.booking_cancellation_failed"
  | "mail.password_reset_failed"
  | "mail.verification_failed";

type ErrorEvent =
  | "api.listen_failed"
  | "api.shutdown_failed"
  | "admin.dashboard_failed"
  | "admin.flight_management_failed"
  | "admin.user_status_failed"
  | "auth.login_failed"
  | "auth.logout_failed"
  | "auth.register_failed"
  | "auth.session_lookup_failed"
  | "auth.session_refresh_failed"
  | "booking.cancellation_failed"
  | "booking.creation_failed"
  | "booking.round_trip_creation_failed"
  | "flight.search_failed"
  | "flight.round_trip_search_failed"
  | "flight.seat_map_failed"
  | "http.handler_failed"
  | "http.response_incomplete"
  | "rate_limit.cleanup_failed"
  | "rate_limit.store_failed"
  | "seed.admin_failed"
  | "seed.catalog_failed"
  | "seed.flights_failed"
  | "seed.seats_failed";

type Level = "info" | "warn" | "error";

type ResponseLog = {
  requestId: string;
  method: string;
  route?: string;
  status: number;
  durationMs: number;
};

function write(level: Level, event: string, fields?: ResponseLog) {
  const record = JSON.stringify({ time: new Date().toISOString(), level, event, ...fields });
  if (level === "error") {
    console.error(record);
  } else if (level === "warn") {
    console.warn(record);
  } else {
    console.log(record);
  }
}

export const logger = {
  info: (event: InfoEvent) => write("info", event),
  warn: (event: WarningEvent) => write("warn", event),
  error: (event: ErrorEvent) => write("error", event),
  response: (fields: ResponseLog) =>
    write(fields.status >= 500 ? "error" : "info", "http.response", fields)
};
