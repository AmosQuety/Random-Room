import { MAX_BUDGET_LENGTH, MAX_NOTE_LENGTH, type SantaSetup } from "./types";

const DATE = /^\d{4}-\d{2}-\d{2}$/;

/** A real calendar day in yyyy-mm-dd form, as the server checks it. */
export function isRealDate(value: string): boolean {
  if (!DATE.test(value)) return false;
  const [y, m, d] = value.split("-").map(Number);
  const date = new Date(Date.UTC(y, m - 1, d));
  return date.getUTCFullYear() === y && date.getUTCMonth() === m - 1 && date.getUTCDate() === d;
}

/** The exchange day in words, read as a calendar day so no time zone can move it. */
export function formatExchangeDate(value: string): string {
  if (!isRealDate(value)) return value;
  const [y, m, d] = value.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d)).toLocaleDateString(undefined, { weekday: "long", day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });
}

/** Mirrors the server's checks, so the host hears about a problem on the setup step. */
export function santaSetupIssue(setup: SantaSetup): string | null {
  if (setup.note.trim().length > MAX_NOTE_LENGTH) return `Keep the note to ${MAX_NOTE_LENGTH} characters.`;
  if (setup.budget.trim().length > MAX_BUDGET_LENGTH) return `Keep the budget to ${MAX_BUDGET_LENGTH} characters.`;
  if (setup.exchangeDate && !isRealDate(setup.exchangeDate)) return "Pick a real date for the gift swap, or leave it empty.";
  return null;
}

export const isSantaSetupValid = (setup: SantaSetup): boolean => santaSetupIssue(setup) === null;

export const toApiSantaSetup = (setup: SantaSetup) => ({
  note: setup.note.trim(),
  budget: setup.budget.trim(),
  exchangeDate: setup.exchangeDate,
  hostSeesAll: setup.hostSeesAll,
});
