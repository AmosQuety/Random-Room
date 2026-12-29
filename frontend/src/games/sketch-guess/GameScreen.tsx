import { useCallback, useState } from "react";
import { FlagIcon, PlayIcon } from "../../components/icons";
import { Scoreboard } from "../../components/Scoreboard";
import { fieldInputClass } from "../../components/styles";
import { Button, Eyebrow } from "../../components/ui";
import { WhatNowBox } from "../../components/WhatNowBox";
import { Countdown } from "../rounds/Countdown";
import { GameOver, NotJoinedNote } from "../rounds/parts";
import { useCountdown } from "../rounds/useCountdown";
import type { GameScreenProps } from "../types";
import { Board } from "./Board";
import { OUTCOME_TEXT, type SketchPayload, type Stroke } from "./types";

function GuessForm({ disabled, left, onGuess }: { disabled: boolean; left: number; onGuess: (text: string) => void }) {
  const [text, setText] = useState("");
  const clean = text.trim();
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        if (clean && !disabled) {
          onGuess(clean);
          setText("");
        }
      }}
      className="flex flex-col gap-2"
    >
      <label htmlFor="sketch-guess" className="font-bold">
        Your guess
      </label>
      <div className="flex flex-col gap-3 sm:flex-row">
        <input id="sketch-guess" value={text} maxLength={40} autoComplete="off" onChange={(e) => setText(e.target.value)} className={fieldInputClass} />
        <Button type="submit" variant="accent" size="lg" disabled={!clean || disabled || left === 0}>
          Guess
        </Button>
      </div>
      <p className="text-sm text-muted">{left} guesses left this round</p>
    </form>
  );
}

interface PromptProps {
  payload: SketchPayload;
  me: string;
  isHost: boolean;
  referee: boolean;
  busy: boolean;
  onAction: GameScreenProps<SketchPayload>["onAction"];
}

/**
 * What this person should do now. The drawer's word sits in the box itself, so the board starts higher on the screen;
 * the word is only ever in the drawer's own payload.
 */
function SketchPrompt({ payload, me, isHost, referee, busy, onAction }: PromptProps) {
  const lastRound = payload.round >= payload.totalRounds;
  const drawer = payload.drawer ?? "";
  if (payload.phase === "revealed") {
    if (!isHost) return <WhatNowBox state="waiting">Waiting for the host to move on.</WhatNowBox>;
    return (
      <WhatNowBox
        state="move"
        action={
          <Button variant="accent" size="lg" disabled={busy} onClick={() => onAction("next")}>
            {lastRound ? <FlagIcon className="size-4" /> : <PlayIcon className="size-4" />}
            {lastRound ? "Finish game" : "Next round"}
          </Button>
        }
      >
        {lastRound ? "That was the last round. Finish the game." : "Move on to the next round."}
      </WhatNowBox>
    );
  }

  const isDrawer = drawer === me;
  const controls =
    isDrawer || isHost ? (
      <>
        {isDrawer && (
          <Button variant="secondary" size="md" disabled={busy} onClick={() => onAction("skip")}>
            Skip this word
          </Button>
        )}
        {isHost && (
          <Button variant="secondary" size="md" disabled={busy} onClick={() => onAction("reveal")}>
            Reveal now
          </Button>
        )}
      </>
    ) : undefined;

  if (isDrawer) {
    return (
      <WhatNowBox state="move" action={controls} extra={<p className="text-sm">Only you can see the word. No letters or numbers in the drawing.</p>}>
        Draw: <span className="text-accent-ink">{payload.word}</span>
      </WhatNowBox>
    );
  }
  if (referee) return <WhatNowBox state="waiting" action={controls}>{`You are refereeing. ${drawer} is drawing.`}</WhatNowBox>;
  if (payload.myGuessesLeft === 0) return <WhatNowBox state="waiting" action={controls}>No guesses left. Waiting for the round to end.</WhatNowBox>;
  return <WhatNowBox state="move" action={controls}>{`Watch ${drawer} draw and type your guess.`}</WhatNowBox>;
}

export function SketchGuessGameScreen({ me, isHost, referee, players, session, payload, busy, onAction }: GameScreenProps<SketchPayload>) {
  const live = session.status === "Active";
  const over = session.status === "Completed" || payload.phase === "complete";
  const drawing = live && payload.phase === "drawing";
  const isDrawer = payload.drawer === me;
  const secondsLeft = useCountdown(payload.timer, drawing, () => onAction("tick"));

  const sendStrokes = useCallback((strokes: Stroke[]) => onAction("strokes", { strokes }), [onAction]);
  const undo = useCallback(() => onAction("undo"), [onAction]);
  const clear = useCallback(() => onAction("clear"), [onAction]);

  return (
    <>
      {live && payload.drawer !== null && !over && (payload.phase === "drawing" || payload.phase === "revealed") && (
        <SketchPrompt payload={payload} me={me} isHost={isHost} referee={referee} busy={busy} onAction={onAction} />
      )}

      {session.status === "Waiting" && (
        <section className="rounded-xl border-2 border-dashed border-ink bg-card p-6 text-center">
          <Eyebrow>Ready when you are</Eyebrow>
          <p className="mt-2 font-display text-3xl font-black">Draw it, guess it</p>
        </section>
      )}

      {payload.drawer !== null && !over && (
        <section aria-labelledby="sketch-heading" className="flex flex-col gap-5 rounded-xl border-2 border-ink bg-card p-5 shadow-ticket sm:p-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p id="sketch-heading" className="font-mono text-xs font-bold uppercase tracking-widest text-muted">
              Round {payload.round} of {payload.totalRounds}
            </p>
            {drawing && secondsLeft !== null && payload.timeLimitSeconds !== null && <Countdown secondsLeft={secondsLeft} totalSeconds={payload.timeLimitSeconds} />}
          </div>

          <p className="font-display text-2xl font-black sm:text-3xl">{isDrawer ? "You are drawing" : `${payload.drawer} is drawing`}</p>
          <NotJoinedNote name={payload.drawer} players={players} />


          <Board
            strokes={payload.strokes}
            canDraw={drawing && isDrawer}
            label={isDrawer ? "Your drawing board" : `${payload.drawer}'s drawing`}
            onStrokes={sendStrokes}
            onUndo={undo}
            onClear={clear}
          />

          {drawing && !isDrawer && !referee && <GuessForm disabled={busy} left={payload.myGuessesLeft} onGuess={(text) => onAction("guess", { text })} />}

          {payload.guesses.length > 0 && (
            <div>
              <p className="mb-1 font-mono text-xs font-bold uppercase tracking-widest text-muted">Guesses</p>
              <ul aria-label="Guesses so far" className="flex flex-col gap-1 text-sm">
                {payload.guesses.slice(-8).map((g, i) => (
                  <li key={i}>
                    <strong>{g.player}:</strong> {g.text}
                  </li>
                ))}
              </ul>
            </div>
          )}

          {payload.phase === "revealed" && payload.result && (
            <div className="rounded-lg border-2 border-ink bg-card p-4 motion-safe:animate-stamp">
              <p className="font-display text-xl font-black">
                The word was <span className="text-accent-ink">{payload.result.word}</span>
              </p>
              <p className="mt-1 text-sm">
                {payload.result.outcome === "guessed" ? `${payload.result.guesser} guessed it.` : `${payload.drawer} ${OUTCOME_TEXT[payload.result.outcome]}.`}
              </p>
            </div>
          )}

        </section>
      )}

      {over && <GameOver scoreboard={payload.scoreboard} />}

      <Scoreboard rows={payload.scoreboard.map((s) => ({ name: s.player, score: s.score }))} me={me} unit="points" />
    </>
  );
}
