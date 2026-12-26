export type SantaPhase = "lobby" | "drawn" | "complete";

export interface SantaPair {
  giver: string;
  receiver: string;
}

/** The server sends each person only their own card; the whole circle arrives only once the host reveals it. */
export interface SantaPayload {
  phase: SantaPhase;
  note: string;
  /** Goes up each time the host draws again, so a card from an older draw is never shown as current. */
  draw: number;
  circleSize: number;
  inCircle: boolean;
  myRecipient: string | null;
  iLooked: boolean;
  notLookedYet: string[];
  pairs: SantaPair[] | null;
}

export interface SantaSetup {
  note: string;
}

export const MAX_NOTE_LENGTH = 120;
