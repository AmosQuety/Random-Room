export type SantaPhase = "lobby" | "gathering" | "drawn" | "complete";

export interface SantaPair {
  giver: string;
  receiver: string;
}

export interface SantaExclusion {
  a: string;
  b: string;
}

/** One chat line as this viewer sees it: the server never says which Santa wrote it. */
export interface SantaChatLine {
  fromMe: boolean;
  text: string;
}

/**
 * The server sends each person only their own card, the wish list of the person they give to and their own two chats.
 * Every field that differs between viewers starts with "my"; myExclusions, myRepeatsFromLastGame and myPeek go to the
 * host only. The whole circle (pairs) arrives for everyone at the reveal.
 */
export interface SantaPayload {
  phase: SantaPhase;
  note: string;
  budget?: string;
  exchangeDate?: string;
  hostSeesAll?: boolean;
  /** Goes up each time the host draws again, so a card from an older draw is never shown as current. */
  draw: number;
  circleSize: number;
  myInCircle: boolean;
  myRecipient: string | null;
  myRecipientWishes?: string;
  myWishes?: string;
  myCardOpened: boolean;
  notLookedYet: string[];
  withWishes?: string[];
  myChatWithPerson?: SantaChatLine[];
  myChatWithSanta?: SantaChatLine[];
  myExclusions?: SantaExclusion[] | null;
  /** Every match, for the host before the reveal, only when the setup lets the host see them. */
  myPeek?: SantaPair[] | null;
  myRepeatsFromLastGame?: number | null;
  pairs: SantaPair[] | null;
}

export interface SantaSetup {
  note: string;
  budget: string;
  /** yyyy-mm-dd, as a date input gives it, or empty. */
  exchangeDate: string;
  hostSeesAll: boolean;
}

export const MAX_NOTE_LENGTH = 120;
export const MAX_BUDGET_LENGTH = 40;
export const MAX_WISH_LENGTH = 300;
export const MAX_MESSAGE_LENGTH = 200;
