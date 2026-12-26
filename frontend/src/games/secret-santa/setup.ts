import { MAX_NOTE_LENGTH, type SantaSetup } from "./types";

/** Mirrors the server's one check, so the host hears about it on the setup step. */
export function santaSetupIssue(setup: SantaSetup): string | null {
  if (setup.note.trim().length > MAX_NOTE_LENGTH) return `Keep the note to ${MAX_NOTE_LENGTH} characters.`;
  return null;
}

export const isSantaSetupValid = (setup: SantaSetup): boolean => santaSetupIssue(setup) === null;

export const toApiSantaSetup = (setup: SantaSetup) => ({ note: setup.note.trim() });
