import type { HowToPlayText } from "../games/types";

interface Props {
  text: HowToPlayText;
  /** Open before the game starts, closed (one tap to open) while it is being played. */
  open: boolean;
}

const ROWS: { label: string; key: keyof HowToPlayText }[] = [
  { label: "Goal", key: "goal" },
  { label: "On your turn", key: "onYourTurn" },
  { label: "Points", key: "points" },
];

/** Three plain lines, text only, so it costs almost nothing on a slow connection. */
export function HowToPlay({ text, open }: Props) {
  return (
    <details open={open} className="rounded-xl border-2 border-ink bg-card px-4 py-1">
      <summary className="min-h-11 cursor-pointer py-2.5 font-mono text-xs font-bold uppercase tracking-widest">How to play</summary>
      <dl className="grid gap-x-4 gap-y-2 pb-3 sm:grid-cols-[8rem_1fr]">
        {ROWS.map(({ label, key }) => (
          <div key={key} className="contents">
            <dt className="font-mono text-xs font-bold uppercase tracking-widest text-muted sm:pt-1">{label}</dt>
            <dd>{text[key]}</dd>
          </div>
        ))}
      </dl>
    </details>
  );
}
