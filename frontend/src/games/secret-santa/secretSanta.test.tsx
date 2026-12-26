import { fireEvent, render, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import type { PlayerView, SessionView } from "../../lib/types";
import { secretSantaModule } from ".";
import { SecretSantaGameScreen } from "./GameScreen";
import { formatExchangeDate, isRealDate, santaSetupIssue, toApiSantaSetup } from "./setup";
import type { SantaPayload } from "./types";

const NAMES = ["Amos", "Lydia", "James", "Jacob"];
const PLAYERS: PlayerView[] = NAMES.map((name) => ({ name, online: true, claimed: true }));
const ACTIVE: SessionView = { id: "s", number: 1, status: "Active", startedAt: null, endedAt: null };
const COMPLETED: SessionView = { ...ACTIVE, status: "Completed" };

function payload(overrides: Partial<SantaPayload> = {}): SantaPayload {
  return {
    phase: "drawn",
    note: "",
    budget: "UGX 20,000",
    exchangeDate: "",
    hostSeesAll: false,
    draw: 1,
    circleSize: 4,
    myInCircle: true,
    myRecipient: "Lydia",
    myRecipientWishes: "Books by Chimamanda",
    myWishes: "",
    myCardOpened: false,
    notLookedYet: [...NAMES],
    withWishes: [],
    myChatWithPerson: [],
    myChatWithSanta: [],
    myExclusions: null,
    myPeek: null,
    myRepeatsFromLastGame: null,
    pairs: null,
    ...overrides,
  };
}

function renderScreen(p: SantaPayload, { me = "Amos", isHost = false, referee = false, session = ACTIVE, players = PLAYERS } = {}) {
  const onAction = vi.fn();
  const ui = (next: SantaPayload) => (
    <SecretSantaGameScreen me={me} isHost={isHost} referee={referee} players={players} session={session} payload={next} busy={false} onAction={onAction} />
  );
  const view = render(ui(p));
  return { onAction, rerender: (next: SantaPayload) => view.rerender(ui(next)) };
}

describe("Secret Santa before the draw", () => {
  const gathering = (overrides: Partial<SantaPayload> = {}) =>
    payload({ phase: "gathering", draw: 0, circleSize: 0, myInCircle: false, myRecipient: null, notLookedYet: [], ...overrides });

  it("lets a player save a wish list", () => {
    const { onAction } = renderScreen(gathering(), { me: "Lydia" });
    fireEvent.change(screen.getByRole("textbox", { name: "Your wish list" }), { target: { value: "  A warm scarf " } });
    fireEvent.click(screen.getByRole("button", { name: "Save my wish list" }));
    expect(onAction).toHaveBeenCalledWith("wish", { text: "A warm scarf" });
  });

  it("shows who has written a wish list, never what is in it", () => {
    renderScreen(gathering({ withWishes: ["Lydia", "James"] }), { me: "Jacob" });
    expect(screen.getByText("2 of 4 wrote a wish list")).toBeInTheDocument();
  });

  it("lets the host keep two people apart and draw names", () => {
    const { onAction } = renderScreen(gathering({ myExclusions: [{ a: "James", b: "Jacob" }] }), { isHost: true });
    const panel = screen.getByRole("region", { name: "Keep apart" });
    expect(panel).toHaveTextContent("James and Jacob");

    fireEvent.change(within(panel).getByRole("combobox", { name: "First person" }), { target: { value: "Amos" } });
    fireEvent.change(within(panel).getByRole("combobox", { name: "Second person" }), { target: { value: "Lydia" } });
    fireEvent.click(within(panel).getByRole("button", { name: "Keep them apart" }));
    expect(onAction).toHaveBeenCalledWith("exclude", { a: "Amos", b: "Lydia" });

    fireEvent.click(within(panel).getByRole("button", { name: "Remove" }));
    expect(onAction).toHaveBeenCalledWith("include", { a: "James", b: "Jacob" });

    fireEvent.click(screen.getByRole("button", { name: "Draw names" }));
    expect(onAction).toHaveBeenCalledWith("draw");
  });

  it("gives players no exclusions and no draw button", () => {
    renderScreen(gathering(), { me: "Lydia" });
    expect(screen.queryByRole("region", { name: "Keep apart" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Draw names" })).not.toBeInTheDocument();
  });

  it("shows the budget, the swap day and that the host can see every match", () => {
    renderScreen(gathering({ exchangeDate: "2026-12-31", note: "Bring it wrapped", hostSeesAll: true }), { me: "Lydia" });
    const details = screen.getByRole("region", { name: "Gift swap details" });
    expect(details).toHaveTextContent("UGX 20,000");
    expect(details).toHaveTextContent(formatExchangeDate("2026-12-31"));
    expect(details).toHaveTextContent("Bring it wrapped");
    expect(details).toHaveTextContent("The host can see every match in this game.");
  });
});

describe("Secret Santa after the draw", () => {
  it("keeps the card closed until the player opens it, then records the look once", () => {
    const { onAction } = renderScreen(payload());
    expect(screen.queryByRole("region", { name: "Your card" })).not.toBeInTheDocument();
    expect(screen.queryByText("Books by Chimamanda", { exact: false })).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Open my card" }));

    const card = screen.getByRole("region", { name: "Your card" });
    expect(card).toHaveTextContent("Lydia");
    expect(card).toHaveTextContent("Books by Chimamanda");
    expect(onAction).toHaveBeenCalledTimes(1);
    expect(onAction).toHaveBeenCalledWith("look");
  });

  it("lets a player close the card and open it again without counting a second look", () => {
    const { onAction } = renderScreen(payload({ myCardOpened: true, notLookedYet: ["James"] }));

    fireEvent.click(screen.getByRole("button", { name: "Open my card again" }));
    fireEvent.click(screen.getByRole("button", { name: "Close my card" }));

    expect(screen.queryByRole("region", { name: "Your card" })).not.toBeInTheDocument();
    expect(onAction).not.toHaveBeenCalled();
  });

  it("closes an open card when the host draws again", () => {
    const { rerender } = renderScreen(payload());
    fireEvent.click(screen.getByRole("button", { name: "Open my card" }));

    rerender(payload({ draw: 2, myRecipient: "James" }));

    expect(screen.queryByRole("region", { name: "Your card" })).not.toBeInTheDocument();
  });

  it("lets a Santa ask their person a question, showing only 'You' and the person", () => {
    const { onAction } = renderScreen(payload({ myCardOpened: true, myChatWithPerson: [{ fromMe: false, text: "Size 38" }] }));
    fireEvent.click(screen.getByRole("button", { name: "Open my card again" }));

    const chat = screen.getByRole("region", { name: "Ask Lydia" });
    expect(chat).toHaveTextContent("Size 38");
    fireEvent.change(within(chat).getByRole("textbox", { name: "Message for Lydia" }), { target: { value: "Thanks!" } });
    fireEvent.click(within(chat).getByRole("button", { name: "Send" }));
    expect(onAction).toHaveBeenCalledWith("message", { to: "person", text: "Thanks!" });
  });

  it("lets a person answer their Santa without the Santa being named", () => {
    const { onAction } = renderScreen(payload({ myChatWithSanta: [{ fromMe: false, text: "Favourite colour?" }] }), { me: "Lydia" });

    const chat = screen.getByRole("region", { name: "Your Santa" });
    expect(chat).toHaveTextContent("Your SantaFavourite colour?");
    fireEvent.change(within(chat).getByRole("textbox", { name: "Message for Your Santa" }), { target: { value: "Green" } });
    fireEvent.click(within(chat).getByRole("button", { name: "Send" }));
    expect(onAction).toHaveBeenCalledWith("message", { to: "santa", text: "Green" });
  });

  it("shows who still has to open their card", () => {
    renderScreen(payload({ notLookedYet: ["James", "Jacob"] }));
    expect(screen.getByText("2 of 4 opened their card")).toBeInTheDocument();
  });

  it("asks the host to confirm before drawing again or revealing", () => {
    const { onAction } = renderScreen(payload(), { isHost: true });

    fireEvent.click(screen.getByRole("button", { name: "Draw names again" }));
    expect(onAction).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Yes, draw again" }));
    expect(onAction).toHaveBeenCalledWith("redraw");

    fireEvent.click(screen.getByRole("button", { name: "Reveal the gift circle" }));
    fireEvent.click(screen.getByRole("button", { name: /yes, reveal everyone/i }));
    expect(onAction).toHaveBeenCalledWith("reveal");
  });

  it("tells the host whether anyone has last game's person", () => {
    renderScreen(payload({ myRepeatsFromLastGame: 0 }), { isHost: true });
    expect(screen.getByText("Nobody has the same person as last game.")).toBeInTheDocument();
  });

  it("shows the host every match when host peek is on", () => {
    const pairs = [
      { giver: "Amos", receiver: "Lydia" },
      { giver: "Lydia", receiver: "James" },
      { giver: "James", receiver: "Jacob" },
      { giver: "Jacob", receiver: "Amos" },
    ];
    renderScreen(payload({ hostSeesAll: true, myPeek: pairs }), { isHost: true });
    expect(screen.getByRole("region", { name: "Every match" })).toHaveTextContent("James gives to Jacob");
  });

  it("gives players no host controls", () => {
    renderScreen(payload(), { me: "Lydia" });
    expect(screen.queryByRole("button", { name: "Draw names again" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Reveal the gift circle" })).not.toBeInTheDocument();
  });

  it("tells a refereeing host they run the draw and are not in it", () => {
    renderScreen(payload({ myInCircle: false, myRecipient: null, circleSize: 3, notLookedYet: ["Lydia", "James", "Jacob"] }), {
      isHost: true,
      referee: true,
      players: PLAYERS.map((p) => (p.name === "Amos" ? { ...p, plays: false } : p)),
    });

    expect(screen.getByText("You are running the draw and are not in it.", { exact: false })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Open my card" })).not.toBeInTheDocument();
    expect(screen.queryByRole("region", { name: "Your Santa" })).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Reveal the gift circle" })).toBeInTheDocument();
  });

  it("shows everyone the whole circle after the reveal", () => {
    const pairs = [
      { giver: "Amos", receiver: "Lydia" },
      { giver: "Lydia", receiver: "James" },
      { giver: "James", receiver: "Jacob" },
      { giver: "Jacob", receiver: "Amos" },
    ];
    renderScreen(payload({ phase: "complete", pairs }), { me: "James", session: COMPLETED });

    expect(screen.getByText("You were Secret Santa for Jacob")).toBeInTheDocument();
    const circle = screen.getByRole("region", { name: "The gift circle" });
    expect(circle).toHaveTextContent("Amos gives to Lydia");
    expect(circle).toHaveTextContent("Jacob gives to Amos");
  });

  it("keeps every card secret when the host ends the game without revealing", () => {
    renderScreen(payload({ myCardOpened: true }), { session: COMPLETED });

    expect(screen.queryByRole("region", { name: "The gift circle" })).not.toBeInTheDocument();
    expect(screen.getByText(/without revealing the circle/i)).toBeInTheDocument();
  });
});

describe("Secret Santa setup", () => {
  const ready = secretSantaModule.defaultSetup;

  it("is ready with nothing filled in", () => {
    expect(santaSetupIssue(ready)).toBeNull();
  });

  it("refuses a note or budget longer than the server takes", () => {
    expect(santaSetupIssue({ ...ready, note: "x".repeat(121) })).toMatch(/120 characters/);
    expect(santaSetupIssue({ ...ready, budget: "x".repeat(41) })).toMatch(/40 characters/);
  });

  it("checks the swap day is a real date", () => {
    expect(isRealDate("2026-12-31")).toBe(true);
    expect(isRealDate("2026-02-30")).toBe(false);
    expect(santaSetupIssue({ ...ready, exchangeDate: "2026-02-30" })).toMatch(/real date/);
  });

  it("sends trimmed text and the host peek choice", () => {
    expect(toApiSantaSetup({ note: "  Wrap it  ", budget: " 20k ", exchangeDate: "2026-12-31", hostSeesAll: true })).toEqual({
      note: "Wrap it",
      budget: "20k",
      exchangeDate: "2026-12-31",
      hostSeesAll: true,
    });
  });

  it("needs 3 players, so nobody can end up giving to the person who gives to them", () => {
    expect(secretSantaModule.minPlayers).toBe(3);
  });
});
