import { FlagIcon } from "./icons";
import { ConfirmButton } from "./ConfirmButton";
import { Eyebrow } from "./ui";

interface Props {
  busy: boolean;
  onEnd: () => void;
}

/** Controls that stay out of the way of the main action: ending a live game. Starting lives in the "what now" box. */
export function HostControls({ busy, onEnd }: Props) {
  return (
    <section aria-label="Host controls" className="flex flex-wrap items-center gap-3 rounded-xl border-2 border-dashed border-ink px-4 py-3">
      <Eyebrow>Host controls</Eyebrow>
      <ConfirmButton
        variant="dark"
        disabled={busy}
        question="End the game for everyone?"
        confirmLabel="Yes, end the game"
        cancelLabel="Keep playing"
        onConfirm={onEnd}
      >
        <FlagIcon className="size-4" /> End game
      </ConfirmButton>
    </section>
  );
}
