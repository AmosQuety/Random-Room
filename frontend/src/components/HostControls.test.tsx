import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { HostControls } from "./HostControls";

describe("HostControls", () => {
  it("asks before ending a live game for everyone", () => {
    const onEnd = vi.fn();
    render(<HostControls busy={false} onEnd={onEnd} />);

    fireEvent.click(screen.getByRole("button", { name: "End game" }));
    expect(onEnd).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole("button", { name: "Yes, end the game" }));
    expect(onEnd).toHaveBeenCalledTimes(1);
  });
});
