import { Avatar } from "../../components/Avatar";
import { CheckIcon, FlagIcon, PlayIcon } from "../../components/icons";
import { Scoreboard } from "../../components/Scoreboard";
import { Button, Eyebrow } from "../../components/ui";
import { WhatNowBox } from "../../components/WhatNowBox";
import { GameOver, ProgressChips } from "../rounds/parts";
import { choiceButtonClass } from "../rounds/styles";
import type { GameScreenProps } from "../types";
import { FactForm } from "./FactForm";
import type { GuessWhoPayload, GuessWhoResult } from "./types";

function Reveal({ result, me }: { result: GuessWhoResult; me: string }) {
  return (
    <div className="flex flex-col gap-3">
      <p className="font-display text-xl font-black">
        Written by <span className="text-accent-ink">{result.author}</span>
      </p>
      <p className="text-sm">
        {result.correct.length === 0 ? "Nobody guessed it." : `Guessed it: ${result.correct.join(", ")}.`}
      </p>
      <ul className="flex flex-col gap-1 text-sm text-muted">
        {result.guesses.map((g) => (
          <li key={g.player}>
            {g.player}
            {g.player === me ? " (you)" : ""} guessed {g.guessed}
            {g.guessed === result.author ? " - right" : ""}
          </li>
        ))}
      </ul>
    </div>
  );
}

interface PromptProps {
  payload: GuessWhoPayload;
  isHost: boolean;
  referee: boolean;
  busy: boolean;
  onAction: GameScreenProps<GuessWhoPayload>["onAction"];
}

/** What this person should do now: write a fact, then guess whose each fact is. The host begins, reveals and moves on. */
function GuessWhoPrompt({ payload, isHost, referee, busy, onAction }: PromptProps) {
  const lead = referee ? "You are refereeing. " : "";
  const lastRound = payload.round >= payload.totalRounds;

  if (payload.phase === "submitting") {
    const submitted = Object.values(payload.submitted).filter(Boolean).length;
    const begin = (variant: "accent" | "secondary") => (
      <Button variant={variant} size={variant === "accent" ? "lg" : "md"} disabled={busy || submitted < 2} onClick={() => onAction("begin")}>
        <PlayIcon className="size-4" /> Begin with {submitted} {submitted === 1 ? "fact" : "facts"}
      </Button>
    );
    const needsMore = submitted < 2 ? <p className="text-sm">The game needs at least 2 facts to begin.</p> : undefined;
    if (!referee && payload.myFact === null) {
      return (
        <WhatNowBox state="move" action={isHost ? begin("secondary") : undefined}>
          Write one fact about yourself that the others may not know.
        </WhatNowBox>
      );
    }
    if (isHost) {
      return (
        <WhatNowBox state="move" action={begin("accent")} extra={needsMore}>
          {lead}
          {`${submitted} ${submitted === 1 ? "fact is" : "facts are"} in. Begin when you are ready.`}
        </WhatNowBox>
      );
    }
    return <WhatNowBox state="waiting">Your fact is in. Waiting for the host to begin.</WhatNowBox>;
  }

  if (payload.phase === "revealed") {
    if (!isHost) return <WhatNowBox state="waiting">Waiting for the host to move on.</WhatNowBox>;
    return (
      <WhatNowBox
        state="move"
        action={
          <Button variant="accent" size="lg" disabled={busy} onClick={() => onAction("next")}>
            {lastRound ? <FlagIcon className="size-4" /> : <PlayIcon className="size-4" />}
            {lastRound ? "Finish game" : "Next fact"}
          </Button>
        }
      >
        {lastRound ? "That was the last fact. Finish the game." : "Move on to the next fact."}
      </WhatNowBox>
    );
  }

  const revealNow = (variant: "accent" | "secondary") => (
    <Button variant={variant} size={variant === "accent" ? "lg" : "md"} disabled={busy} onClick={() => onAction("reveal")}>
      <PlayIcon className="size-4" /> Reveal now
    </Button>
  );
  const early = isHost ? revealNow("secondary") : undefined;
  const left = Math.max(0, payload.guessesNeeded - payload.guessCount);
  const waitingOn = left === 0 ? "Everyone has guessed." : `Waiting for ${left} more ${left === 1 ? "guess" : "guesses"}.`;
  if (referee) return <WhatNowBox state="move" action={revealNow("accent")}>{`${lead}Reveal who wrote it when you are ready. ${waitingOn}`}</WhatNowBox>;
  if (payload.isMine) return <WhatNowBox state="waiting" action={early}>{`This one is yours. Keep a straight face. ${waitingOn}`}</WhatNowBox>;
  if (payload.myGuess === null) return <WhatNowBox state="move" action={early}>Who wrote it? Pick a player.</WhatNowBox>;
  return <WhatNowBox state="waiting" action={early}>{`You guessed ${payload.myGuess}. ${waitingOn}`}</WhatNowBox>;
}

export function GuessWhoGameScreen({ me, isHost, referee, players, session, payload, busy, onAction }: GameScreenProps<GuessWhoPayload>) {
  const live = session.status === "Active";
  const over = session.status === "Completed" || payload.phase === "complete";

  return (
    <>
      {live && !over && (payload.phase === "submitting" || ((payload.phase === "voting" || payload.phase === "revealed") && payload.text !== null)) && (
        <GuessWhoPrompt payload={payload} isHost={isHost} referee={referee} busy={busy} onAction={onAction} />
      )}

      {session.status === "Waiting" && (
        <section className="rounded-xl border-2 border-dashed border-ink bg-card p-6 text-center">
          <Eyebrow>Ready when you are</Eyebrow>
          <p className="mt-2 font-display text-3xl font-black">Everyone writes one fact</p>
        </section>
      )}

      {payload.phase === "submitting" && live && (
        <section aria-labelledby="facts-heading" className="flex flex-col gap-5 rounded-xl border-2 border-ink bg-card p-5 shadow-ticket sm:p-6">
          <h2 id="facts-heading" className="font-display text-2xl font-black sm:text-3xl">
            Write your fact
          </h2>
          {referee ? null : payload.myFact === null ? (
            <FactForm disabled={busy} onSubmit={(text) => onAction("submit", { text })} />
          ) : (
            <div className="rounded-lg border-2 border-ink bg-leaf-soft px-4 py-3">
              <p className="flex items-center gap-2 font-bold">
                <CheckIcon className="size-4" /> Your fact is in
              </p>
              <p className="mt-1">{payload.myFact}</p>
            </div>
          )}
          <ProgressChips done={payload.submitted} verb="submitted" />
        </section>
      )}

      {(payload.phase === "voting" || payload.phase === "revealed") && payload.text !== null && !over && (
        <section aria-labelledby="fact-heading" className="flex flex-col gap-5 rounded-xl border-2 border-ink bg-card p-5 shadow-ticket sm:p-6">
          <p id="fact-heading" className="font-mono text-xs font-bold uppercase tracking-widest text-muted">
            Fact {payload.round} of {payload.totalRounds}
          </p>
          <blockquote className="font-display text-2xl font-black leading-tight sm:text-3xl">&ldquo;{payload.text}&rdquo;</blockquote>

          {payload.phase === "voting" &&
            !referee &&
            !payload.isMine &&
            (payload.myGuess !== null ? (
              <p className="flex items-center gap-2 rounded-lg border-2 border-ink bg-leaf-soft px-4 py-3 font-bold">
                <CheckIcon className="size-4" /> You guessed {payload.myGuess}
              </p>
            ) : (
              <div>
                <p className="mb-2 text-sm text-muted">Who wrote it?</p>
                <div className="grid gap-3 sm:grid-cols-2">
                  {players
                    .filter((p) => p.name !== me)
                    .map((p) => (
                      <button key={p.name} type="button" disabled={busy || !live} onClick={() => onAction("guess", { player: p.name })} className={choiceButtonClass}>
                        <Avatar name={p.name} />
                        {p.name}
                      </button>
                    ))}
                </div>
              </div>
            ))}

          {payload.phase === "voting" && (
            <p className="text-sm text-muted">
              {payload.guessCount} of {payload.guessesNeeded} have guessed
            </p>
          )}

          {payload.phase === "revealed" && payload.result && (
            <div className="motion-safe:animate-stamp">
              <Reveal result={payload.result} me={me} />
            </div>
          )}

        </section>
      )}

      {over && <GameOver scoreboard={payload.scoreboard} />}

      <Scoreboard rows={payload.scoreboard.map((s) => ({ name: s.player, score: s.score }))} me={me} unit="correct guesses" />
    </>
  );
}
