import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import type { SessionStatus } from "../lib/types";
import { SessionPrompt } from "./SessionPrompt";

interface Options {
  isHost?: boolean;
  hostPlays?: boolean;
  requiresReferee?: boolean;
}

function renderPrompt(status: SessionStatus, options: Options = {}) {
  const handlers = { onStart: vi.fn(), onNewRound: vi.fn(), onHostPlaysChange: vi.fn() };
  render(
    <SessionPrompt
      status={status}
      isHost={options.isHost ?? true}
      busy={false}
      hostPlays={options.hostPlays ?? false}
      requiresReferee={options.requiresReferee ?? false}
      {...handlers}
    />,
  );
  return handlers;
}

describe("SessionPrompt", () => {
  it("starts a waiting game with one press", () => {
    const { onStart } = renderPrompt("Waiting");

    fireEvent.click(screen.getByRole("button", { name: "Start game" }));

    expect(onStart).toHaveBeenCalledTimes(1);
  });

  it("tells a player who is not the host to wait, without any button", () => {
    renderPrompt("Waiting", { isHost: false });

    expect(screen.getByRole("status")).toHaveTextContent("Waiting for the host to start the game.");
    expect(screen.queryByRole("button")).not.toBeInTheDocument();
  });

  it("says nothing while the game is live, because the game screen speaks then", () => {
    renderPrompt("Active");

    expect(screen.queryByRole("status")).not.toBeInTheDocument();
    expect(screen.queryByRole("button")).not.toBeInTheDocument();
  });

  it("says that a new game starts the scores again", () => {
    const { onNewRound } = renderPrompt("Completed");

    expect(screen.getByText(/scores start again from zero/i)).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Start new game" }));

    expect(onNewRound).toHaveBeenCalledTimes(1);
  });

  it("offers no new game to a player who is not the host", () => {
    renderPrompt("Completed", { isHost: false });

    expect(screen.queryByRole("button", { name: "Start new game" })).not.toBeInTheDocument();
    expect(screen.queryByRole("checkbox")).not.toBeInTheDocument();
  });

  describe("play in the next game", () => {
    it("is not offered before the first game", () => {
      renderPrompt("Waiting");
      expect(screen.queryByRole("checkbox", { name: "Play in the next game" })).not.toBeInTheDocument();
    });

    it("asks to play when ticked and explains what changes", () => {
      const { onHostPlaysChange } = renderPrompt("Completed");
      const toggle = screen.getByRole("checkbox", { name: "Play in the next game" });

      expect(toggle).not.toBeChecked();
      expect(toggle).toHaveAccessibleDescription(/appear on the scoreboard.*Spin the Wheel.*only when you are the judge/);
      fireEvent.click(toggle);

      expect(onHostPlaysChange).toHaveBeenCalledWith(true);
    });

    it("says the choice applies from the next game, not the one on screen", () => {
      renderPrompt("Completed");

      expect(screen.getByRole("checkbox", { name: "Play in the next game" })).toHaveAccessibleDescription(/applies from the next game/i);
    });

    it("asks to referee again when unticked", () => {
      const { onHostPlaysChange } = renderPrompt("Completed", { hostPlays: true });

      fireEvent.click(screen.getByRole("checkbox", { name: "Play in the next game" }));

      expect(onHostPlaysChange).toHaveBeenCalledWith(false);
    });

    it("is disabled with the reason when the game always needs a referee", () => {
      renderPrompt("Completed", { requiresReferee: true });
      const toggle = screen.getByRole("checkbox", { name: "Play in the next game" });

      expect(toggle).toBeDisabled();
      expect(toggle).toHaveAccessibleDescription("In this game the host always judges, so the host cannot play.");
    });
  });
});
