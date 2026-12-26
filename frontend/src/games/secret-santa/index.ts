import { lazy } from "react";
import type { GameModule } from "../types";
import { SecretSantaGlyph } from "./Glyph";
import { isSantaSetupValid, santaSetupIssue, toApiSantaSetup } from "./setup";
import type { SantaPayload, SantaSetup } from "./types";

export const secretSantaModule: GameModule<SantaSetup, SantaPayload> = {
  key: "secret-santa",
  name: "Secret Santa",
  description:
    "Draw names in secret. Everyone gets one person to buy a gift for, and the draw makes one circle, so nobody gives to the person who gives to them.",
  hook: "Who did you get?",
  howToPlay: {
    goal: "Get a gift for the person on your card",
    onYourTurn: "Write a few gift ideas, open your card in private, and ask your person questions without giving yourself away",
    points: "None. The host reveals the whole circle when gifts are swapped",
  },
  category: "reflex",
  accent: "leaf",
  Glyph: SecretSantaGlyph,
  minPlayers: 3,
  maxPlayers: 12,
  defaultSetup: { note: "", budget: "", exchangeDate: "", hostSeesAll: false },
  isSetupValid: isSantaSetupValid,
  setupIssue: santaSetupIssue,
  toApiSetup: toApiSantaSetup,
  SetupForm: lazy(() => import("./SetupForm").then((m) => ({ default: m.SecretSantaSetupForm }))),
  GameScreen: lazy(() => import("./GameScreen").then((m) => ({ default: m.SecretSantaGameScreen }))),
};
