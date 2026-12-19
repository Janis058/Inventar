import { sqlite } from "@workspace/db";

// Reuse the statement while checking both inventory and trash reservations.
const existingNumber = sqlite.prepare(
  "SELECT nummer FROM tools WHERE nummer = ? UNION ALL SELECT nummer FROM trash_numbers WHERE nummer = ?",
);

export function generateNummer(reserved?: ReadonlySet<number>): number {
  for (let attempt = 0; attempt < 200; attempt++) {
    const number = Math.floor(Math.random() * 90000) + 10000;
    if (!reserved?.has(number) && !existingNumber.get(number, number))
      return number;
  }
  throw new Error("Konnte keine eindeutige Werkzeugnummer generieren");
}
