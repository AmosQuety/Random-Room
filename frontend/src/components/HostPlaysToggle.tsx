interface ToggleProps {
  checked: boolean;
  disabled: boolean;
  requiresReferee: boolean;
  onChange: (plays: boolean) => void;
}

// Only offered between games: the server refuses it during one, because a game is built from who plays.
export function HostPlaysToggle({ checked, disabled, requiresReferee, onChange }: ToggleProps) {
  const hint = requiresReferee
    ? "In this game the host always judges, so the host cannot play."
    : "This applies from the next game, not the one on screen. If you play, you appear on the scoreboard, another player gives you points in Spin the Wheel, and in Forbidden Words you can flag a slip only when you are the judge.";
  return (
    <div className="basis-full">
      <label className="flex items-center gap-2 font-semibold">
        <input
          type="checkbox"
          checked={checked}
          disabled={disabled}
          onChange={(e) => onChange(e.target.checked)}
          aria-describedby="host-plays-hint"
          className="size-5 shrink-0 accent-[var(--accent)]"
        />
        Play in the next game
      </label>
      <p id="host-plays-hint" className="mt-1 text-sm text-muted">
        {hint}
      </p>
    </div>
  );
}
