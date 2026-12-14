import { useEffect, useState } from "react";
import { FlagIcon, PlayIcon } from "../../components/icons";
import { Scoreboard } from "../../components/Scoreboard";
import { Button, Eyebrow } from "../../components/ui";
import { WhatNowBox } from "../../components/WhatNowBox";
import { GameOver, HostScoreNotes, NotJoinedNote } from "../rounds/parts";
import type { GameScreenProps } from "../types";
import type { WheelPayload } from "./types";
import { Wheel } from "./Wheel";

const SPIN_MS = 4000;

const reducedMotion = () => typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)").matches === true;

/**
 * Holds the result text back until the disc has stopped, unless the page loaded with the result already there.
 * Turn is remounted per spin (key), so each spin starts un-landed.
 */
function useLanded(hasResult: boolean): boolean {
  const [landed, setLanded] = useState(hasResult);
  useEffect(() => {
    if (!hasResult || landed) return;
    const timer = setTimeout(() => setLanded(true), reducedMotion() ? 0 : SPIN_MS);
    return () => clearTimeout(timer);
  }, [hasResult, landed]);
  return landed;
}

type Prompt = { state: "move" | "waiting"; text: string };

interface TurnProps {
  payload: WheelPayload;
  players: GameScreenProps<WheelPayload>["players"];
  me: string;
  isHost: boolean;
  referee: boolean;
  live: boolean;
  busy: boolean;
  onAction: GameScreenProps<WheelPayload>["onAction"];
}

/** What this person should do right now, in one sentence. The server's rules decide who may act; this only says so. */
function turnPrompt({ payload, me, isHost, referee }: TurnProps, landed: boolean): Prompt {
  const { spinner, last, awarded } = payload;
  const mySpin = spinner === me;
  const lastSpin = payload.round >= payload.totalRounds;
  if (payload.phase === "ready") {
    if (referee) return { state: "waiting", text: `You are refereeing. ${spinner} is spinning.` };
    return mySpin ? { state: "move", text: "Spin the wheel." } : { state: "waiting", text: `${spinner} is spinning.` };
  }
  if (!landed) return { state: "waiting", text: "The wheel is spinning." };
  const playersAward = (payload.awardMode ?? "host") === "players";
  if (awarded) {
    const next = lastSpin ? "Finish the game." : "Move on to the next spin.";
    return isHost ? { state: "move", text: `${spinner} got the point. ${next}` } : { state: "waiting", text: `${spinner} got the point. Waiting for the host to move on.` };
  }
  if (mySpin) {
    const who = playersAward ? "Another player" : "The host";
    return { state: "move", text: `Do what it says: ${last?.label}. ${who} decides whether you earn the point.` };
  }
  if (playersAward) return { state: "move", text: `Did ${spinner} do it? Give them the point if they did.` };
  return isHost
    ? { state: "move", text: `Did ${spinner} do it? Give them the point, or move on.` }
    : { state: "waiting", text: `${spinner} is doing it. The host decides whether they earn the point.` };
}

/** Until the point is decided the host has two equal choices; the filled button only appears once the point is settled. */
function SpunActions({ payload, me, isHost, live, busy, onAction }: TurnProps) {
  const { spinner, awarded } = payload;
  const lastSpin = payload.round >= payload.totalRounds;
  const playersAward = (payload.awardMode ?? "host") === "players";
  const canGivePoint = live && !awarded && (playersAward ? spinner !== me : isHost);
  const nextLabel = lastSpin ? "Finish game" : "Next spin";
  const moveOnLabel = playersAward ? "Move on without a point" : `No point, ${nextLabel.toLowerCase()}`;
  const NextIcon = lastSpin ? FlagIcon : PlayIcon;
  return (
    <>
      {canGivePoint && (
        <Button variant="secondary" disabled={busy} onClick={() => onAction("award")}>
          Give {spinner} the point
        </Button>
      )}
      {isHost && live && !awarded && (
        <Button variant="secondary" disabled={busy} onClick={() => onAction("next")}>
          {moveOnLabel}
        </Button>
      )}
      {isHost && live && awarded && (
        <Button variant="accent" size="lg" disabled={busy} onClick={() => onAction("next")}>
          <NextIcon className="size-4" /> {nextLabel}
        </Button>
      )}
    </>
  );
}

function Turn(props: TurnProps) {
  const { payload, players, me, live, busy, onAction } = props;
  const landed = useLanded(payload.last !== null);
  const prompt = turnPrompt(props, landed);
  const showLanded = landed && payload.last !== null;
  const spinAction =
    payload.phase === "ready" && !props.referee && payload.spinner === me ? (
      <Button variant="accent" size="lg" disabled={!live || busy} onClick={() => onAction("spin")}>
        <PlayIcon className="size-4" /> Spin the wheel
      </Button>
    ) : null;

  return (
    <>
      <WhatNowBox state={prompt.state} action={spinAction ?? (payload.phase === "spun" && landed ? <SpunActions {...props} /> : undefined)}>
        {showLanded && <span className="sr-only">{`${payload.last?.player} landed on: ${payload.last?.label}. `}</span>}
        {prompt.text}
      </WhatNowBox>

      <section aria-labelledby="turn-heading" className="flex flex-col gap-5 rounded-xl border-2 border-ink bg-card p-5 shadow-ticket sm:p-6">
        <p id="turn-heading" className="font-mono text-xs font-bold uppercase tracking-widest text-muted">
          Spin {payload.round} of {payload.totalRounds}
        </p>

        <Wheel key={payload.round} segments={payload.segments} target={payload.last?.index ?? null} />

        {payload.phase === "ready" && payload.spinner !== me && <NotJoinedNote name={payload.spinner} players={players} />}

        {showLanded && (
          <p className="rounded-lg border-2 border-ink bg-accent-soft px-4 py-3 font-display text-xl font-black motion-safe:animate-stamp">
            {payload.last?.player} landed on: {payload.last?.label}
          </p>
        )}

        <details className="text-sm">
          <summary className="min-h-11 cursor-pointer py-2 font-semibold">Everything on the wheel</summary>
          <ol className="list-decimal pl-6">
            {payload.segments.map((s, i) => (
              <li key={i}>{s}</li>
            ))}
          </ol>
        </details>
      </section>
    </>
  );
}

export function SpinWheelGameScreen({ me, isHost, referee, players, session, payload, busy, onAction }: GameScreenProps<WheelPayload>) {
  const live = session.status === "Active";
  const over = session.status === "Completed" || payload.phase === "complete";

  return (
    <>
      {session.status === "Waiting" && (
        <section className="rounded-xl border-2 border-dashed border-ink bg-card p-6 text-center">
          <Eyebrow>Ready when you are</Eyebrow>
          <p className="mt-2 font-display text-3xl font-black">Take turns on the wheel</p>
        </section>
      )}

      {(payload.phase === "ready" || payload.phase === "spun") && !over && (
        <Turn key={payload.round} payload={payload} players={players} me={me} isHost={isHost} referee={referee} live={live} busy={busy} onAction={onAction} />
      )}

      {over && <GameOver scoreboard={payload.scoreboard} />}

      <Scoreboard rows={payload.scoreboard.map((s) => ({ name: s.player, score: s.score }))} me={me} unit="points" />
      <HostScoreNotes notes={payload.hostScoring} />
    </>
  );
}
