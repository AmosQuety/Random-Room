import { useEffect, useRef } from "react";
import { unjoinedNames } from "../../lib/players";
import { CheckIcon, FlagIcon, PlayIcon } from "../../components/icons";
import { Scoreboard } from "../../components/Scoreboard";
import { Button, Eyebrow } from "../../components/ui";
import { WhatNowBox } from "../../components/WhatNowBox";
import { GameOver, NotJoinedNote, ProgressChips } from "../rounds/parts";
import { choiceBadgeClass, choiceButtonClass } from "../rounds/styles";
import type { GameScreenProps } from "../types";
import { StatementForm } from "./StatementForm";
import type { TwoTruthsPayload, TwoTruthsResult } from "./types";

function Reveal({ result, me }: { result: TwoTruthsResult; me: string }) {
  return (
    <div className="flex flex-col gap-3">
      <ol className="flex flex-col gap-3">
        {result.statements.map((text, i) => {
          const isLie = i === result.lie;
          const voters = result.votes[i];
          return (
            <li key={i} className={`rounded-lg border-2 border-ink p-3 ${isLie ? "bg-tomato-soft" : "bg-card"}`}>
              <p className="flex items-start justify-between gap-3 font-display text-lg font-bold">
                <span>{text}</span>
                <span className="shrink-0 rounded-md border-2 border-ink bg-card px-2 py-0.5 font-mono text-xs uppercase tracking-widest">
                  {isLie ? "The lie" : "True"}
                </span>
              </p>
              <p className="mt-1 text-sm text-muted">
                {voters.length === 0 ? "Nobody voted for this one." : `Voted lie: ${voters.join(", ")}`}
                {voters.includes(me) && " (you)"}
              </p>
            </li>
          );
        })}
      </ol>
      <p className="text-sm">
        {result.fooled.length === 0 ? "Nobody was fooled." : `Fooled: ${result.fooled.join(", ")}.`}{" "}
        {result.caught.length === 0 ? "" : `Caught it: ${result.caught.join(", ")}.`}
      </p>
    </div>
  );
}

interface PromptProps {
  payload: TwoTruthsPayload;
  me: string;
  isHost: boolean;
  referee: boolean;
  busy: boolean;
  onAction: GameScreenProps<TwoTruthsPayload>["onAction"];
}

/** What this person should do now: the storyteller writes, everyone else spots the lie, the host reveals and moves on. */
function TwoTruthsPrompt({ payload, me, isHost, referee, busy, onAction }: PromptProps) {
  const lead = referee ? "You are refereeing. " : "";
  const storyteller = payload.storyteller ?? "";
  const isStoryteller = storyteller === me;
  const lastRound = payload.round >= payload.totalRounds;

  if (payload.phase === "submitting") {
    if (isStoryteller) return <WhatNowBox state="move">Write two true things about yourself and one lie, then mark the lie.</WhatNowBox>;
    const skip = isHost ? (
      <Button variant="secondary" size="md" disabled={busy} onClick={() => onAction("skip")}>
        Skip {storyteller}
      </Button>
    ) : undefined;
    return <WhatNowBox state="waiting" action={skip}>{`${lead}Waiting for ${storyteller} to write two truths and a lie.`}</WhatNowBox>;
  }

  if (payload.phase === "revealed") {
    if (!isHost) return <WhatNowBox state="waiting">Waiting for the host to move on.</WhatNowBox>;
    return (
      <WhatNowBox
        state="move"
        action={
          <Button variant="accent" size="lg" disabled={busy} onClick={() => onAction("next")}>
            {lastRound ? <FlagIcon className="size-4" /> : <PlayIcon className="size-4" />}
            {lastRound ? "Finish game" : "Next storyteller"}
          </Button>
        }
      >
        {lastRound ? "That was the last storyteller. Finish the game." : "Move on to the next storyteller."}
      </WhatNowBox>
    );
  }

  const revealNow = (variant: "accent" | "secondary") => (
    <Button variant={variant} size={variant === "accent" ? "lg" : "md"} disabled={busy} onClick={() => onAction("reveal")}>
      <PlayIcon className="size-4" /> Reveal now
    </Button>
  );
  const early = isHost ? revealNow("secondary") : undefined;
  const left = Object.values(payload.voted).filter((done) => !done).length;
  const waitingOn = left === 0 ? "Everyone has voted." : `Waiting for ${left} ${left === 1 ? "player" : "players"} to vote.`;
  if (referee) return <WhatNowBox state="move" action={revealNow("accent")}>{`${lead}Reveal the lie when you are ready. ${waitingOn}`}</WhatNowBox>;
  if (isStoryteller) return <WhatNowBox state="waiting" action={early}>{`Your statements are up. Keep a straight face. ${waitingOn}`}</WhatNowBox>;
  if (payload.myVote === null) return <WhatNowBox state="move" action={early}>Which one is the lie? Tap it.</WhatNowBox>;
  return <WhatNowBox state="waiting" action={early}>{`Vote locked in. ${waitingOn}`}</WhatNowBox>;
}

/** After a vote the buttons are disabled, so focus moves to the confirmation instead of falling back to the page. */
function VoteLockedIn() {
  const ref = useRef<HTMLParagraphElement>(null);
  useEffect(() => {
    if (ref.current && (document.activeElement === document.body || document.activeElement?.closest("[data-lie-choices]"))) ref.current.focus();
  }, []);
  return (
    <p ref={ref} tabIndex={-1} className="flex items-center gap-2 font-bold outline-offset-4">
      <CheckIcon className="size-4" /> Vote locked in.
    </p>
  );
}

export function TwoTruthsGameScreen({ me, isHost, referee, players, session, payload, busy, onAction }: GameScreenProps<TwoTruthsPayload>) {
  const live = session.status === "Active";
  const over = session.status === "Completed" || payload.phase === "complete";
  const isStoryteller = payload.storyteller === me;

  return (
    <>
      {live && payload.storyteller && !over && <TwoTruthsPrompt payload={payload} me={me} isHost={isHost} referee={referee} busy={busy} onAction={onAction} />}

      {session.status === "Waiting" && (
        <section className="rounded-xl border-2 border-dashed border-ink bg-card p-6 text-center">
          <Eyebrow>Ready when you are</Eyebrow>
          <p className="mt-2 font-display text-3xl font-black">{payload.totalRounds} storytellers</p>
        </section>
      )}

      {payload.storyteller && !over && (
        <section aria-labelledby="turn-heading" className="flex flex-col gap-5 rounded-xl border-2 border-ink bg-card p-5 shadow-ticket sm:p-6">
          <div>
            <p className="font-mono text-xs font-bold uppercase tracking-widest text-muted">
              Round {payload.round} of {payload.totalRounds}
            </p>
            <h2 id="turn-heading" className="mt-1 font-display text-2xl font-black sm:text-3xl">
              {isStoryteller ? "Your turn to fool everyone" : `${payload.storyteller}'s turn`}
            </h2>
          </div>

          {payload.phase === "submitting" &&
            (isStoryteller ? (
              <StatementForm disabled={busy || !live} onSubmit={(body) => onAction("submit", body)} />
            ) : (
              <NotJoinedNote name={payload.storyteller} players={players} />
            ))}

          {payload.phase === "voting" && payload.statements && (
            <>
              {isStoryteller || referee ? (
                <div className="flex flex-col gap-3">
                  <p className="text-sm text-muted">{referee ? "The statements the players are voting on." : "Your statements. Keep a straight face."}</p>
                  <ol className="flex flex-col gap-2">
                    {payload.statements.map((text, i) => (
                      <li key={i} className="flex items-start justify-between gap-3 rounded-lg border-2 border-ink bg-paper p-3 font-semibold">
                        <span>{text}</span>
                        {payload.myLie === i && <span className="shrink-0 font-mono text-xs uppercase tracking-widest text-tomato">Your lie</span>}
                      </li>
                    ))}
                  </ol>
                </div>
              ) : (
                <div className="flex flex-col gap-3">
                  <p className="text-sm text-muted">Which one is the lie?</p>
                  <div data-lie-choices className="flex flex-col gap-3">
                    {payload.statements.map((text, i) => (
                      <button
                        key={i}
                        type="button"
                        disabled={busy || !live || payload.myVote !== null}
                        aria-pressed={payload.myVote === i}
                        onClick={() => onAction("vote", { choice: i })}
                        className={`${choiceButtonClass} ${payload.myVote === i ? "!bg-accent-soft ring-4 ring-mustard/60" : ""}`}
                      >
                        <span className={choiceBadgeClass}>{i + 1}</span>
                        {text}
                      </button>
                    ))}
                  </div>
                  {payload.myVote !== null && <VoteLockedIn />}
                </div>
              )}
              <ProgressChips done={payload.voted} verb="voted" notJoined={unjoinedNames(players)} />
            </>
          )}

          {payload.result && payload.phase === "revealed" && (
            <div className="motion-safe:animate-stamp">
              <Reveal result={payload.result} me={me} />
            </div>
          )}

        </section>
      )}

      {over && <GameOver scoreboard={payload.scoreboard} />}

      <Scoreboard rows={payload.scoreboard.map((s) => ({ name: s.player, score: s.score }))} me={me} unit="points" />
    </>
  );
}
