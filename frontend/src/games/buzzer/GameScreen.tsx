import { FlagIcon, PlayIcon } from "../../components/icons";
import { Scoreboard } from "../../components/Scoreboard";
import { Button, Eyebrow } from "../../components/ui";
import { WhatNowBox } from "../../components/WhatNowBox";
import { GameOver, HostScoreNotes } from "../rounds/parts";
import type { GameScreenProps } from "../types";
import type { BuzzerPayload } from "./types";

const buzzClass =
  "grid min-h-40 w-full place-items-center rounded-full border-4 border-ink bg-accent px-6 py-8 font-display text-4xl font-black text-on-accent shadow-ticket transition active:translate-x-0.5 active:translate-y-0.5 active:shadow-none disabled:cursor-not-allowed disabled:bg-paper disabled:text-muted disabled:shadow-none sm:min-h-52 sm:text-5xl";

interface PromptProps {
  payload: BuzzerPayload;
  me: string;
  isHost: boolean;
  referee: boolean;
  busy: boolean;
  onAction: GameScreenProps<BuzzerPayload>["onAction"];
}

/** What this person should do now. The host reads the prompts and judges; everyone else buzzes. */
function BuzzerPrompt({ payload, me, isHost, referee, busy, onAction }: PromptProps) {
  const lead = referee ? "You are refereeing. " : "";
  const lastRound = payload.round >= payload.totalRounds;
  const skip = (
    <Button variant="secondary" size="md" disabled={busy} onClick={() => onAction("skip")}>
      Skip round
    </Button>
  );
  const outcome = payload.winner ? `${payload.winner} got it.` : "Nobody got that one.";

  if (isHost) {
    if (payload.phase === "waiting") {
      return (
        <WhatNowBox
          state="move"
          urgent
          action={
            <>
              <Button variant="accent" size="lg" disabled={busy} onClick={() => onAction("open")}>
                <PlayIcon className="size-4" /> Open the buzzers
              </Button>
              {skip}
            </>
          }
        >
          {lead}Read the prompt out loud, then open the buzzers.
        </WhatNowBox>
      );
    }
    if (payload.phase === "open" && payload.buzzed) {
      return (
        <WhatNowBox
          state="move"
          urgent
          action={
            <>
              <Button variant="accent" size="lg" disabled={busy} onClick={() => onAction("correct")}>
                Correct
              </Button>
              <Button variant="secondary" size="md" disabled={busy} onClick={() => onAction("wrong")}>
                Wrong
              </Button>
              {skip}
            </>
          }
        >
          {`${payload.buzzed} buzzed first. Is their answer right?`}
        </WhatNowBox>
      );
    }
    if (payload.phase === "open") {
      return (
        <WhatNowBox state="waiting" urgent action={skip}>
          {lead}The buzzers are open. Waiting for someone to buzz.
        </WhatNowBox>
      );
    }
    return (
      <WhatNowBox
        state="move"
        urgent
        action={
          <Button variant="accent" size="lg" disabled={busy} onClick={() => onAction("next")}>
            {lastRound ? <FlagIcon className="size-4" /> : <PlayIcon className="size-4" />}
            {lastRound ? "Finish game" : "Next round"}
          </Button>
        }
      >
        {`${outcome} ${lastRound ? "That was the last round." : "Move on to the next round."}`}
      </WhatNowBox>
    );
  }

  if (payload.phase === "waiting") return <WhatNowBox state="waiting" urgent>Get ready. The host will open the buzzers.</WhatNowBox>;
  if (payload.phase === "open" && payload.buzzed === me) return <WhatNowBox state="move" urgent>You buzzed first. Answer out loud.</WhatNowBox>;
  if (payload.phase === "open" && payload.buzzed) return <WhatNowBox state="waiting" urgent>{`${payload.buzzed} buzzed first. Waiting for the host to judge.`}</WhatNowBox>;
  if (payload.phase === "open" && payload.lockedOut.includes(me)) return <WhatNowBox state="waiting" urgent>You missed this one. Wait for the next round.</WhatNowBox>;
  if (payload.phase === "open") return <WhatNowBox state="move" urgent>Buzzers open. Buzz now!</WhatNowBox>;
  return <WhatNowBox state="waiting" urgent>{`${outcome} Waiting for the host to move on.`}</WhatNowBox>;
}

function Round({ payload, me, isHost, live, busy, onAction }: { payload: BuzzerPayload; me: string; isHost: boolean; live: boolean; busy: boolean; onAction: GameScreenProps<BuzzerPayload>["onAction"] }) {
  const canBuzz = live && !isHost && payload.phase === "open" && payload.buzzed === null && !payload.lockedOut.includes(me);

  return (
    <section aria-labelledby="prompt-heading" className="flex flex-col gap-5 rounded-xl border-2 border-ink bg-card p-5 shadow-ticket sm:p-6">
      <p id="prompt-heading" className="font-mono text-xs font-bold uppercase tracking-widest text-muted">
        Round {payload.round} of {payload.totalRounds}
      </p>
      <p className="font-display text-2xl font-black leading-tight sm:text-3xl">{payload.prompt}</p>

      {!isHost && (
        <button type="button" disabled={!canBuzz || busy} onClick={() => onAction("buzz")} className={buzzClass}>
          {payload.phase === "open" && payload.buzzed === null && canBuzz ? "BUZZ" : payload.buzzed === me ? "You're up" : "Buzz"}
        </button>
      )}

      {payload.lockedOut.length > 0 && <p className="text-sm text-muted">Missed this round: {payload.lockedOut.join(", ")}</p>}
    </section>
  );
}

export function BuzzerGameScreen({ me, isHost, referee, session, payload, busy, onAction }: GameScreenProps<BuzzerPayload>) {
  const live = session.status === "Active";
  const over = session.status === "Completed" || payload.phase === "complete";

  return (
    <>
      {live && payload.prompt !== null && !over && <BuzzerPrompt payload={payload} me={me} isHost={isHost} referee={referee} busy={busy} onAction={onAction} />}

      {session.status === "Waiting" && (
        <section className="rounded-xl border-2 border-dashed border-ink bg-card p-6 text-center">
          <Eyebrow>Ready when you are</Eyebrow>
          <p className="mt-2 font-display text-3xl font-black">Fingers on the buzzers</p>
          {isHost && <p className="mt-1 text-muted">You read the prompts and judge answers.</p>}
        </section>
      )}

      {payload.prompt !== null && !over && <Round payload={payload} me={me} isHost={isHost} live={live} busy={busy} onAction={onAction} />}

      {over && <GameOver scoreboard={payload.scoreboard} />}

      <Scoreboard rows={payload.scoreboard.map((s) => ({ name: s.player, score: s.score }))} me={me} unit="points" />
      <HostScoreNotes notes={payload.hostScoring} />
    </>
  );
}
