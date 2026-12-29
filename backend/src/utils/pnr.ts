import { randomInt } from "node:crypto";

const characters = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

export function generatePNR() {
  return Array.from(
    { length: 6 },
    () => characters[randomInt(characters.length)]
  ).join("");
}
