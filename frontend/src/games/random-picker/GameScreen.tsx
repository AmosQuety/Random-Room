import { WhatNowBox } from "../../components/WhatNowBox";
import type { GameScreenProps } from "../types";
import { ActivityTimeline } from "./ActivityTimeline";
import { FinalResult } from "./FinalResult";
import { PlayerCard } from "./PlayerCard";
import type { RandomPickerPayload } from "./types";

export function RandomPickerGameScreen({ me, referee, players, session, payload, busy, onAction }: GameScreenProps<RandomPickerPayload>) {
  // The referee never gets a card, even if their seat were listed.
  const merged = (referee ? players.filter((p) => p.name !== me) : players).map((p) => ({
    ...p,
    ...(payload.players[p.name] ?? { hasTriggered: false, result: null }),
  }));

  return (
    <>
      {session.status === "Active" && <PickPrompt referee={referee} mine={merged.find((p) => p.name === me)} waitingOn={merged.filter((p) => !p.hasTriggered).length} />}

      <p className="text-lg text-muted">
        The system picks between{" "}
        {payload.choices.map((choice, i) => (
          <span key={choice}>
            {i > 0 && (i === payload.choices.length - 1 ? " and " : ", ")}
            <strong className="text-ink">{choice}</strong>
          </span>
        ))}
        . Nobody chooses for themselves.
      </p>

      {session.status === "Completed" && <FinalResult roundNumber={session.number} tally={payload.tally} />}

      <section aria-labelledby="participants-heading">
        <h2 id="participants-heading" className="mb-3 font-mono text-sm font-bold uppercase tracking-widest">
          Participants
        </h2>
        <ul className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {merged.map((p) => (
            <PlayerCard
              key={p.name}
              player={p}
              isMe={p.name === me}
              canTrigger={session.status === "Active" && !p.hasTriggered}
              rolling={busy}
              onTrigger={() => onAction("trigger")}
            />
          ))}
        </ul>
      </section>

      <ActivityTimeline activity={payload.activity} />
    </>
  );
}

interface PromptProps {
  referee: boolean;
  /** My own card, if I am playing. */
  mine: { hasTriggered: boolean } | undefined;
  waitingOn: number;
}

function PickPrompt({ referee, mine, waitingOn }: PromptProps) {
  if (referee) return <WhatNowBox state="waiting">You are refereeing. Each player presses their own button.</WhatNowBox>;
  if (mine && !mine.hasTriggered) return <WhatNowBox state="move">Tap "Pick for me".</WhatNowBox>;
  return <WhatNowBox state="waiting">{waitingOn === 0 ? "Everyone has picked." : `Waiting for ${waitingOn} ${waitingOn === 1 ? "player" : "players"} to pick.`}</WhatNowBox>;
}
