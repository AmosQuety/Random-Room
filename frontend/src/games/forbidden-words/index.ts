import { lazy } from "react";
import { normalizeAnswer } from "../../lib/text";
import { roundSetupFor, type RoundSetupState } from "../rounds/setup";
import type { GameModule } from "../types";
import { ForbiddenGlyph } from "./Glyph";
import { kit, type CardInput } from "./kit";
import type { ForbiddenPayload } from "./types";

const base = roundSetupFor(kit);

/** The server refuses two cards for the same word, ignoring case and punctuation. */
function duplicateWordIssue(setup: RoundSetupState<CardInput>): string | null {
  const words = setup.custom.filter(kit.isFilled).map((c) => normalizeAnswer(c.word));
  return new Set(words).size === words.length ? null : "Each card needs a different word.";
}

const setupIssue = (setup: RoundSetupState<CardInput>) => base.setupIssue(setup) ?? duplicateWordIssue(setup);

export const forbiddenWordsModule: GameModule<RoundSetupState<CardInput>, ForbiddenPayload> = {
  key: "forbidden-words",
  name: "Forbidden Words",
  description: "Describe the secret word without saying the forbidden ones while everyone else guesses. A judge who can see the card calls out slips.",
  hook: "Say it without saying it.",
  howToPlay: { goal: "Get the word guessed", onYourTurn: "Describe it without the banned words, or guess", points: "1 each for guesser and describer; a slip costs the describer 1" },
  category: "word",
  accent: "tomato",
  Glyph: ForbiddenGlyph,
  minPlayers: 3,
  maxPlayers: 12,
  ...base,
  isSetupValid: (setup) => setupIssue(setup) === null,
  setupIssue,
  // The server calls the host's prompts "cards" for this game.
  toApiSetup: (setup) => {
    const { prompts, ...rest } = base.toApiSetup(setup) as { prompts: unknown[] } & Record<string, unknown>;
    return { ...rest, cards: prompts };
  },
  SetupForm: lazy(() => import("./SetupForm").then((m) => ({ default: m.ForbiddenSetupForm }))),
  GameScreen: lazy(() => import("./GameScreen").then((m) => ({ default: m.ForbiddenGameScreen }))),
};
