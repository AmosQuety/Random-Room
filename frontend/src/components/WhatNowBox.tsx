import type { ReactNode } from "react";

interface Props {
  /** "move": this person has something to do. "waiting": they are waiting on someone else. */
  state: "move" | "waiting";
  /** One short sentence saying what to do, or who everyone is waiting for. */
  children: ReactNode;
  /** The one main button for this person, if the move has one. */
  action?: ReactNode;
  /** Extra controls that belong to this step but are not the main action. */
  extra?: ReactNode;
  /** Read out at once instead of politely, for moments where a second counts (the buzzer). */
  urgent?: boolean;
}

const LABEL = { move: "Your move", waiting: "Waiting" } as const;

/**
 * Tells the player what to do now, in words first: the label and the sentence carry the meaning, colour and border only
 * support them. It is the one live region that says it, so the same line is never read out twice.
 */
export function WhatNowBox({ state, children, action, extra, urgent = false }: Props) {
  const style = state === "move" ? "border-solid bg-accent-soft" : "border-dashed bg-card";
  return (
    <section role="status" aria-live={urgent ? "assertive" : "polite"} aria-label="What to do now" className={`flex flex-col gap-3 rounded-xl border-2 border-ink px-4 py-4 sm:px-5 ${style}`}>
      <p className="font-mono text-xs font-bold uppercase tracking-widest text-muted">{LABEL[state]}</p>
      <p className="font-display text-2xl font-black leading-tight sm:text-3xl">{children}</p>
      {action && <div className="flex flex-wrap items-center gap-3">{action}</div>}
      {extra}
    </section>
  );
}
