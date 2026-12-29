import { randomBytes } from "node:crypto";

export function generateTicketNumber() {
  return "SR-" + randomBytes(8)
    .toString("hex")
    .toUpperCase();
}
