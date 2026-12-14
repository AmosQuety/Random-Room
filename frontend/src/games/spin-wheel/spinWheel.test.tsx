import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { PlayerView, SessionView } from "../../lib/types";
import { SpinWheelGameScreen } from "./GameScreen";
import { isWheelSetupValid, toApiWheelSetup } from "./setup";
import type { WheelPayload, WheelSetup } from "./types";
import { rotationFor } from "./wheelMath";

const PLAYERS: PlayerView[] = ["Amos", "Lydia"].map((name) => ({ name, online: true, claimed: true }));
const ACTIVE: SessionView = { id: "s", number: 1, status: "Active", startedAt: null, endedAt: null };

function payload(overrides: Partial<WheelPayload> = {}): WheelPayload {
  return {
    phase: "ready",
    round: 1,
    totalRounds: 2,
    segments: ["Sing", "Dance", "Joke"],
    spinner: "Amos",
    last: null,
    awarded: false,
    scoreboard: PLAYERS.map((p) => ({ player: p.name, score: 0 })),
    ...overrides,
  };
}

function renderScreen(p: WheelPayload, me = "Amos", isHost = false) {
  const onAction = vi.fn();
  render(<SpinWheelGameScreen me={me} isHost={isHost} referee={false} players={PLAYERS} session={ACTIVE} payload={p} busy={false} onAction={onAction} />);
  return onAction;
}

describe("Spin the Wheel screen", () => {
  it("lets only the spinner spin, and sends no result of its own", () => {
    const onAction = renderScreen(payload());
    fireEvent.click(screen.getByRole("button", { name: /spin the wheel/i }));
    expect(onAction).toHaveBeenCalledWith("spin");
  });

  it("disables the button for everyone else and names who is up", () => {
    renderScreen(payload(), "Lydia");
    expect(screen.queryByRole("button", { name: /spin the wheel/i })).not.toBeInTheDocument();
    expect(screen.getByRole("status")).toHaveTextContent("Waiting");
    expect(screen.getByRole("status")).toHaveTextContent("Amos is spinning.");
  });

  it("announces the server's result and shows host controls once spun", () => {
    const onAction = renderScreen(payload({ phase: "spun", last: { player: "Lydia", index: 1, label: "Dance" }, spinner: "Lydia" }), "Amos", true);
    expect(screen.getByRole("status")).toHaveTextContent("Lydia landed on: Dance");
    fireEvent.click(screen.getByRole("button", { name: /give lydia the point/i }));
    expect(onAction).toHaveBeenCalledWith("award");
    fireEvent.click(screen.getByRole("button", { name: /no point, next spin/i }));
    expect(onAction).toHaveBeenCalledWith("next");
  });

  describe("while the wheel is turning", () => {
    afterEach(() => vi.useRealTimers());

    function renderAsHost(p: WheelPayload) {
      const ui = (next: WheelPayload) => (
        <SpinWheelGameScreen me="Amos" isHost referee={false} players={PLAYERS} session={ACTIVE} payload={next} busy={false} onAction={vi.fn()} />
      );
      const view = render(ui(p));
      return (next: WheelPayload) => view.rerender(ui(next));
    }

    it("holds back the result of every spin, not only the first", () => {
      vi.useFakeTimers();
      const show = renderAsHost(payload({ totalRounds: 3 }));
      const spun = (round: number) => payload({ phase: "spun", round, totalRounds: 3, last: { player: "Amos", index: 1, label: "Dance" } });

      show(spun(1));
      act(() => void vi.advanceTimersByTime(4000));
      expect(screen.getByRole("button", { name: /no point, next spin/i })).toBeEnabled();

      show(payload({ round: 2, totalRounds: 3 }));
      show(spun(2));

      // Neither shown nor announced early, and no decision to make while the disc is still turning.
      expect(screen.getByRole("status")).toHaveTextContent("The wheel is spinning.");
      expect(screen.getByRole("status")).not.toHaveTextContent(/landed on/);
      expect(screen.queryByRole("button", { name: /next spin/i })).not.toBeInTheDocument();

      act(() => void vi.advanceTimersByTime(4000));
      expect(screen.getByRole("status")).toHaveTextContent("Amos landed on: Dance");
      expect(screen.getByRole("button", { name: /no point, next spin/i })).toBeEnabled();
    });
  });

  it("does not offer host controls to a player", () => {
    renderScreen(payload({ phase: "spun", last: { player: "Amos", index: 1, label: "Dance" } }), "Lydia", false);
    expect(screen.queryByRole("button", { name: /give amos the point|next spin/i })).not.toBeInTheDocument();
  });

  it("offers the final spin as finishing the game", () => {
    renderScreen(payload({ phase: "spun", round: 2, last: { player: "Lydia", index: 0, label: "Sing" }, spinner: "Lydia", awarded: true }), "Amos", true);
    expect(screen.getByRole("button", { name: /finish game/i })).toBeInTheDocument();
  });

  it("stops the disc with the chosen segment under the pointer", () => {
    const count = 4;
    for (let index = 0; index < count; index++) {
      const middleOfSegment = ((index + 0.5) * 360) / count;
      expect((rotationFor(index, count) + middleOfSegment) % 360).toBeCloseTo(0);
    }
  });

  it("shows game over when complete", () => {
    renderScreen(payload({ phase: "complete", spinner: null }));
    expect(screen.getByText(/game over/i)).toBeInTheDocument();
  });
});

describe("Spin the Wheel setup", () => {
  const setup = (patch: Partial<WheelSetup>): WheelSetup => ({ segments: [""], useBuiltIn: true, spins: 6, ...patch });

  it("is valid with only the built-in challenges", () => expect(isWheelSetupValid(setup({}))).toBe(true));

  it("needs two segments when the built-ins are off", () => {
    expect(isWheelSetupValid(setup({ useBuiltIn: false, segments: ["One"] }))).toBe(false);
    expect(isWheelSetupValid(setup({ useBuiltIn: false, segments: ["One", "Two"] }))).toBe(true);
  });

  it("rejects duplicates and too many segments", () => {
    expect(isWheelSetupValid(setup({ segments: ["Same", " same "] }))).toBe(false);
    expect(isWheelSetupValid(setup({ segments: Array.from({ length: 13 }, (_, i) => `S${i}`) }))).toBe(false);
  });

  it("sends trimmed, non-empty segments", () => {
    expect(toApiWheelSetup(setup({ segments: [" A ", "", "B"], spins: 3 }))).toEqual({ segments: ["A", "B"], useBuiltIn: true, spins: 3 });
  });

  describe("who gives the point", () => {
    const spun = (overrides: Partial<WheelPayload> = {}) =>
      payload({ phase: "spun", last: { player: "Amos", index: 1, label: "Dance" }, ...overrides });

    it("lets the host award another player's spin, and no other player", () => {
      const onAction = renderScreen(spun({ spinner: "Lydia", awardMode: "host" }), "Amos", true);
      fireEvent.click(screen.getByRole("button", { name: /give lydia the point/i }));
      expect(onAction).toHaveBeenCalledWith("award");
    });

    it("gives the host two equal choices until the point is decided", () => {
      renderScreen(spun({ spinner: "Lydia", awardMode: "host" }), "Amos", true);
      expect(screen.getByRole("button", { name: /give lydia the point/i })).toBeEnabled();
      expect(screen.getByRole("button", { name: /no point, next spin/i })).toBeEnabled();
      expect(screen.queryByRole("button", { name: /^next spin$/i })).not.toBeInTheDocument();
    });

    it("shows the filled next button only once the point is given", () => {
      renderScreen(spun({ spinner: "Lydia", awardMode: "host", awarded: true }), "Amos", true);
      expect(screen.getByRole("button", { name: /^next spin$/i })).toBeEnabled();
      expect(screen.queryByRole("button", { name: /give lydia the point/i })).not.toBeInTheDocument();
    });

    it("shows a player nothing to award when the host is not the one spinning", () => {
      renderScreen(spun({ spinner: "Lydia", awardMode: "host" }), "James", false);
      expect(screen.queryByRole("button", { name: /give lydia the point/i })).not.toBeInTheDocument();
    });

    it("does not let the host award themselves: when the host spins, another player gives the point", () => {
      renderScreen(spun({ spinner: "Amos", awardMode: "players" }), "Amos", true);
      expect(screen.queryByRole("button", { name: /give amos the point/i })).not.toBeInTheDocument();
      expect(screen.getByText(/another player decides whether you earn the point/i)).toBeInTheDocument();
      expect(screen.getByRole("button", { name: /move on without a point/i })).toBeEnabled();
    });

    it("gives every other player the button when the host is the one spinning", () => {
      const onAction = renderScreen(spun({ spinner: "Amos", awardMode: "players" }), "Lydia", false);
      fireEvent.click(screen.getByRole("button", { name: /give amos the point/i }));
      expect(onAction).toHaveBeenCalledWith("award");
    });

    it("takes the button away once the point is given", () => {
      renderScreen(spun({ spinner: "Amos", awardMode: "players", awarded: true }), "Lydia", false);
      expect(screen.queryByRole("button", { name: /give amos the point/i })).not.toBeInTheDocument();
    });
  });

  it("lists what the host decided about scores, including moving on without a point", () => {
    renderScreen(payload({ hostScoring: [
      { round: 1, player: "Lydia", points: 1, reason: "The host gave the point" },
      { round: 2, player: "James", points: 0, reason: "The host moved on without giving a point" },
    ] }), "Lydia");
    const notes = screen.getByRole("region", { name: /host decisions about scores/i });
    expect(notes).toHaveTextContent("The host gave the point");
    expect(notes).toHaveTextContent("no points");
    expect(notes).toHaveTextContent("moved on without giving a point");
  });

  it("shows no host-decision list when there is nothing to list", () => {
    renderScreen(payload({ hostScoring: [] }), "Lydia");
    expect(screen.queryByRole("region", { name: /host decisions about scores/i })).not.toBeInTheDocument();
  });
});
