import type { SessionStatus } from "../lib/types";
import { HostPlaysToggle } from "./HostPlaysToggle";
import { PlayIcon, PlusIcon } from "./icons";
import { Button } from "./ui";
import { WhatNowBox } from "./WhatNowBox";

interface Props {
  status: SessionStatus;
  isHost: boolean;
  busy: boolean;
  onStart: () => void;
  onNewRound: () => void;
  hostPlays: boolean;
  /** The game always needs a referee (Buzzer), so the host cannot choose to play. */
  requiresReferee: boolean;
  onHostPlaysChange: (plays: boolean) => void;
}

/**
 * The "what now" box before a game starts and after it ends, the same for every game. While a game is live each game
 * screen says what to do itself, because only it knows whose turn it is.
 */
export function SessionPrompt({ status, isHost, busy, onStart, onNewRound, hostPlays, requiresReferee, onHostPlaysChange }: Props) {
  if (status === "Active") return null;
  if (!isHost) {
    return <WhatNowBox state="waiting">{status === "Waiting" ? "Waiting for the host to start the game." : "Game over. Waiting for the host to start a new one."}</WhatNowBox>;
  }
  if (status === "Waiting") {
    return (
      <WhatNowBox
        state="move"
        action={
          <Button variant="accent" size="lg" disabled={busy} onClick={onStart}>
            <PlayIcon className="size-4" /> Start game
          </Button>
        }
      >
        Start the game when everyone is here.
      </WhatNowBox>
    );
  }
  return (
    <WhatNowBox
      state="move"
      action={
        <Button variant="accent" size="lg" disabled={busy} onClick={onNewRound}>
          <PlusIcon className="size-4" /> Start new game
        </Button>
      }
      extra={
        <>
          <p className="text-sm text-muted">Scores start again from zero.</p>
          <HostPlaysToggle checked={hostPlays && !requiresReferee} disabled={busy || requiresReferee} requiresReferee={requiresReferee} onChange={onHostPlaysChange} />
        </>
      }
    >
      Game over. Start a new game when you are ready.
    </WhatNowBox>
  );
}
