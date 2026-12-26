import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import type { PlayerView, SessionView } from "../../lib/types";
import { secretSantaModule } from ".";
import { SecretSantaGameScreen } from "./GameScreen";
import { santaSetupIssue, toApiSantaSetup } from "./setup";
import type { SantaPayload } from "./types";

const NAMES = ["Amos", "Lydia", "James", "Jacob"];
const PLAYERS: PlayerView[] = NAMES.map((name) => ({ name, online: true, claimed: true }));
const ACTIVE: SessionView = { id: "s", number: 1, status: "Active", startedAt: null, endedAt: null };
const COMPLETED: SessionView = { ...ACTIVE, status: "Completed" };

function payload(overrides: Partial<SantaPayload> = {}): SantaPayload {
  return {
    phase: "drawn",
    note: "Budget UGX 20,000",
    draw: 1,
    circleSize: 4,
    inCircle: true,
    myRecipient: "Lydia",
    iLooked: false,
    notLookedYet: [...NAMES],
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

describe("Secret Santa screen", () => {
  it("keeps the card closed until the player opens it, then records the look once", () => {
    const { onAction } = renderScreen(payload());
    expect(screen.queryByText("Lydia", { selector: "p" })).not.toBeInTheDocument();
    expect(screen.queryByRole("region", { name: "Your card" })).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Open my card" }));

    expect(screen.getByRole("region", { name: "Your card" })).toHaveTextContent("You are getting a gift forLydia");
    expect(onAction).toHaveBeenCalledTimes(1);
    expect(onAction).toHaveBeenCalledWith("look");
  });

  it("lets a player close the card and open it again without counting a second look", () => {
    const { onAction } = renderScreen(payload({ iLooked: true, notLookedYet: ["James"] }));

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
    expect(screen.queryByText("James", { selector: "section[aria-label='Your card'] p" })).not.toBeInTheDocument();
  });

  it("shows the host's note and who still has to open their card", () => {
    renderScreen(payload({ notLookedYet: ["James", "Jacob"] }));

    expect(screen.getByText("Budget UGX 20,000")).toBeInTheDocument();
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

  it("gives players no host controls", () => {
    renderScreen(payload(), { me: "Lydia" });

    expect(screen.queryByRole("button", { name: "Draw names again" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Reveal the gift circle" })).not.toBeInTheDocument();
  });

  it("tells a refereeing host they run the draw and are not in it", () => {
    renderScreen(payload({ inCircle: false, myRecipient: null, circleSize: 3, notLookedYet: ["Lydia", "James", "Jacob"] }), {
      isHost: true,
      referee: true,
      players: PLAYERS.map((p) => (p.name === "Amos" ? { ...p, plays: false } : p)),
    });

    expect(screen.getByRole("status")).toHaveTextContent("You are running the draw and are not in it.");
    expect(screen.queryByRole("button", { name: "Open my card" })).not.toBeInTheDocument();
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
    renderScreen(payload({ iLooked: true }), { session: COMPLETED });

    expect(screen.queryByRole("region", { name: "The gift circle" })).not.toBeInTheDocument();
    expect(screen.getByText(/without revealing the circle/i)).toBeInTheDocument();
  });
});

describe("Secret Santa setup", () => {
  it("is ready with no note at all", () => {
    expect(santaSetupIssue(secretSantaModule.defaultSetup)).toBeNull();
  });

  it("refuses a note longer than the server takes", () => {
    expect(santaSetupIssue({ note: "x".repeat(121) })).toMatch(/120 characters/);
  });

  it("sends the trimmed note", () => {
    expect(toApiSantaSetup({ note: "  Budget 20k  " })).toEqual({ note: "Budget 20k" });
  });

  it("needs 3 players, so nobody can end up giving to the person who gives to them", () => {
    expect(secretSantaModule.minPlayers).toBe(3);
  });
});
