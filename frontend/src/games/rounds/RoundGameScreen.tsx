import { unjoinedNames } from "../../lib/players";
import type { ReactNode } from "react";
import { CheckIcon, FlagIcon, PlayIcon } from "../../components/icons";
import { Scoreboard } from "../../components/Scoreboard";
import { Button, Eyebrow } from "../../components/ui";
import { WhatNowBox } from "../../components/WhatNowBox";
import type { GameScreenProps } from "../types";
import { Countdown } from "./Countdown";
import { GameOver, ProgressChips } from "./parts";
import type { RoundPayload } from "./types";
import { useCountdown } from "./useCountdown";

export interface InputContext<TPrompt> {
  prompt: TPrompt;
  me: string;
  players: string[];
  disabled: boolean;
  submit: (answer: unknown) => void;
}

interface Props<TPrompt, TResult, TAnswer> extends GameScreenProps<RoundPayload<TPrompt, TResult, TAnswer>> {
  /** What one point is called on the scoreboard, e.g. "agreed". */
  scoreUnit: string;
  /** One line under the round number, e.g. "Would you rather..." */
  lead?: string;
  renderPrompt: (prompt: TPrompt) => ReactNode;
  renderInput: (context: InputContext<TPrompt>) => ReactNode;
  /** Shown once a player has answered, in place of the input. */
  renderMyAnswer: (answer: TAnswer, prompt: TPrompt) => ReactNode;
  renderResult: (result: TResult, prompt: TPrompt, me: string) => ReactNode;
}

interface PromptProps {
  phase: "collecting" | "revealed";
  round: number;
  totalRounds: number;
  referee: boolean;
  isHost: boolean;
  iAnswered: boolean;
  /** Participants who have not answered yet. */
  waitingOn: number;
  busy: boolean;
  onAction: (action: string) => void;
}

/** What this person should do now. A game that reveals by itself still lets the host reveal early. */
function RoundPrompt({ phase, round, totalRounds, referee, isHost, iAnswered, waitingOn, busy, onAction }: PromptProps) {
  const lastRound = round >= totalRounds;
  const NextIcon = lastRound ? FlagIcon : PlayIcon;
  const revealNow = (variant: "accent" | "secondary") => (
    <Button variant={variant} size={variant === "accent" ? "lg" : "md"} disabled={busy} onClick={() => onAction("reveal")}>
      <PlayIcon className="size-4" /> Reveal now
    </Button>
  );

  if (phase === "revealed") {
    const heading = <span className="sr-only">{`Round ${round} results are in. `}</span>;
    if (!isHost) return <WhatNowBox state="waiting">{heading}Waiting for the host to move on.</WhatNowBox>;
    return (
      <WhatNowBox
        state="move"
        action={
          <Button variant="accent" size="lg" disabled={busy} onClick={() => onAction("next")}>
            <NextIcon className="size-4" /> {lastRound ? "Finish game" : "Next round"}
          </Button>
        }
      >
        {heading}
        {lastRound ? "That was the last round. Finish the game." : "Move on to the next round."}
      </WhatNowBox>
    );
  }

  const heading = <span className="sr-only">{`Round ${round} of ${totalRounds}. `}</span>;
  if (referee) {
    return (
      <WhatNowBox state="move" action={revealNow("accent")}>
        {heading}You are refereeing. Reveal the answers when you are ready.
      </WhatNowBox>
    );
  }
  const early = isHost ? revealNow("secondary") : undefined;
  if (!iAnswered) {
    return (
      <WhatNowBox state="move" action={early}>
        {heading}Give your answer.
      </WhatNowBox>
    );
  }
  return (
    <WhatNowBox state="waiting" action={early}>
      {heading}
      {waitingOn === 0 ? "Everyone has answered." : `Answer locked in. Waiting for ${waitingOn} ${waitingOn === 1 ? "player" : "players"}.`}
    </WhatNowBox>
  );
}

/**
 * The screen for every prompt-and-answer game: lobby, the prompt with a countdown and private answering,
 * the shared reveal, host controls, and the scoreboard. A game supplies only how its prompt, input and result look.
 */
export function RoundGameScreen<TPrompt, TResult, TAnswer>({
  me,
  isHost,
  referee,
  players,
  session,
  payload,
  busy,
  onAction,
  scoreUnit,
  lead,
  renderPrompt,
  renderInput,
  renderMyAnswer,
  renderResult,
}: Props<TPrompt, TResult, TAnswer>) {
  const live = session.status === "Active";
  const collecting = live && payload.phase === "collecting";
  const revealed = payload.phase === "revealed" || payload.phase === "complete";
  const over = session.status === "Completed" || payload.phase === "complete";
  const secondsLeft = useCountdown(payload.timer, collecting, () => onAction("tick"));
  const iAnswered = payload.answered[me] ?? false;
  const names = players.map((p) => p.name);

  return (
    <>
      {live && payload.prompt !== null && !over && (collecting || payload.phase === "revealed") && (
        <RoundPrompt
          phase={collecting ? "collecting" : "revealed"}
          round={payload.round}
          totalRounds={payload.totalRounds}
          referee={referee}
          isHost={isHost}
          iAnswered={iAnswered}
          waitingOn={Object.values(payload.answered).filter((done) => !done).length}
          busy={busy}
          onAction={onAction}
        />
      )}

      {session.status === "Waiting" && (
        <section className="rounded-xl border-2 border-dashed border-ink bg-card p-6 text-center">
          <Eyebrow>Ready when you are</Eyebrow>
          <p className="mt-2 font-display text-3xl font-black">{payload.totalRounds} rounds</p>
          {payload.timeLimitSeconds ? <p className="mt-1 text-muted">{payload.timeLimitSeconds} seconds per round.</p> : null}
        </section>
      )}

      {payload.prompt !== null && !over && (
        <section aria-labelledby="round-heading" className="flex flex-col gap-5 rounded-xl border-2 border-ink bg-card p-5 shadow-ticket sm:p-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p id="round-heading" className="font-mono text-xs font-bold uppercase tracking-widest text-muted">
              Round {payload.round} of {payload.totalRounds}
            </p>
            {secondsLeft !== null && payload.timeLimitSeconds !== null && (
              <Countdown secondsLeft={secondsLeft} totalSeconds={payload.timeLimitSeconds} />
            )}
          </div>

          {lead && <p className="-mb-3 font-mono text-sm font-bold uppercase tracking-widest text-accent-ink">{lead}</p>}
          <div>{renderPrompt(payload.prompt)}</div>

          {collecting &&
            !referee &&
            (payload.myAnswer !== null ? (
              <div className="rounded-lg border-2 border-ink bg-leaf-soft px-4 py-3">
                <p className="flex items-center gap-2 font-bold">
                  <CheckIcon className="size-4" /> Locked in
                </p>
                <div className="mt-1">{renderMyAnswer(payload.myAnswer, payload.prompt)}</div>
              </div>
            ) : (
              renderInput({
                prompt: payload.prompt,
                me,
                players: names,
                disabled: busy || iAnswered,
                submit: (answer) => onAction("answer", answer),
              })
            ))}

          {collecting && <ProgressChips done={payload.answered} notJoined={unjoinedNames(players)} />}

          {revealed && payload.result !== null && (
            <div className="motion-safe:animate-stamp">{renderResult(payload.result, payload.prompt, me)}</div>
          )}
        </section>
      )}

      {over && <GameOver scoreboard={payload.scoreboard} />}

      {over && revealed && payload.prompt !== null && payload.result !== null && (
        <section aria-label="Last round" className="rounded-xl border-2 border-ink bg-card p-5">
          <div className="mb-3">{renderPrompt(payload.prompt)}</div>
          {renderResult(payload.result, payload.prompt, me)}
        </section>
      )}

      <Scoreboard rows={payload.scoreboard.map((s) => ({ name: s.player, score: s.score }))} me={me} unit={scoreUnit} />
    </>
  );
}
