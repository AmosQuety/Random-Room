import { useState } from "react";
import { FlagIcon } from "../../components/icons";
import { Button, Eyebrow } from "../../components/ui";
import { WhatNowBox } from "../../components/WhatNowBox";
import { unjoinedNames } from "../../lib/players";
import { HostBar, ProgressChips } from "../rounds/parts";
import type { GameScreenProps } from "../types";
import type { SantaPayload } from "./types";

type Props = GameScreenProps<SantaPayload>;

/**
 * The player's own card. It starts closed so the name is never on screen by accident (phones get passed around at a
 * party), and it is remounted for each draw (key), so a card from an older draw never stays open.
 */
function MyCard({ payload, live, busy, onAction }: Pick<Props, "payload" | "busy" | "onAction"> & { live: boolean }) {
  const [open, setOpen] = useState(false);

  const openCard = () => {
    setOpen(true);
    if (live && !payload.iLooked) onAction("look");
  };

  const prompt = open
    ? "Keep this name to yourself, and get them a gift."
    : payload.iLooked
      ? "Your card is closed. Open it again whenever you need to."
      : "Open your card where nobody can see your screen.";

  return (
    <>
      <WhatNowBox
        state={payload.iLooked && !open ? "waiting" : "move"}
        action={
          open ? (
            <Button variant="secondary" onClick={() => setOpen(false)}>
              Close my card
            </Button>
          ) : (
            <Button variant="accent" size="lg" disabled={busy} onClick={openCard}>
              {payload.iLooked ? "Open my card again" : "Open my card"}
            </Button>
          )
        }
      >
        {prompt}
      </WhatNowBox>

      {open && payload.myRecipient && (
        <section aria-label="Your card" className="rounded-xl border-2 border-ink bg-accent-soft p-6 text-center shadow-ticket motion-safe:animate-stamp">
          <p className="font-mono text-xs font-bold uppercase tracking-widest text-muted">You are getting a gift for</p>
          <p className="mt-2 font-display text-4xl font-black sm:text-5xl">{payload.myRecipient}</p>
        </section>
      )}
    </>
  );
}

/** Two presses for anything that changes everyone's card or ends the game, so a stray tap cannot undo the draw. */
function HostControls({ payload, busy, onAction }: Pick<Props, "payload" | "busy" | "onAction">) {
  const [confirming, setConfirming] = useState<null | "redraw" | "reveal">(null);
  const everyoneLooked = payload.notLookedYet.length === 0;

  if (confirming === "redraw")
    return (
      <HostBar>
        <p className="text-sm font-semibold">Everyone gets a new person, and cards already opened stop counting.</p>
        <Button variant="accent" disabled={busy} onClick={() => { setConfirming(null); onAction("redraw"); }}>
          Yes, draw again
        </Button>
        <Button variant="secondary" onClick={() => setConfirming(null)}>
          Keep this draw
        </Button>
      </HostBar>
    );

  if (confirming === "reveal")
    return (
      <HostBar>
        <p className="text-sm font-semibold">Everyone will see who gives to whom, and the game ends.</p>
        <Button variant="accent" disabled={busy} onClick={() => { setConfirming(null); onAction("reveal"); }}>
          <FlagIcon className="size-4" /> Yes, reveal everyone
        </Button>
        <Button variant="secondary" onClick={() => setConfirming(null)}>
          Not yet
        </Button>
      </HostBar>
    );

  return (
    <HostBar>
      <Button variant="secondary" disabled={busy} onClick={() => setConfirming("redraw")}>
        Draw names again
      </Button>
      <Button variant={everyoneLooked ? "accent" : "secondary"} disabled={busy} onClick={() => setConfirming("reveal")}>
        Reveal the gift circle
      </Button>
    </HostBar>
  );
}

function Circle({ pairs }: { pairs: NonNullable<SantaPayload["pairs"]> }) {
  return (
    <section aria-labelledby="circle-heading" className="flex flex-col gap-4 rounded-xl border-2 border-ink bg-card p-5 shadow-ticket sm:p-6">
      <p id="circle-heading" className="font-mono text-xs font-bold uppercase tracking-widest text-muted">
        The gift circle
      </p>
      <ol className="flex flex-col gap-2">
        {pairs.map((pair) => (
          <li key={pair.giver} className="rounded-lg border-2 border-ink bg-paper px-4 py-3 font-semibold">
            {pair.giver} <span className="text-muted">gives to</span> {pair.receiver}
          </li>
        ))}
      </ol>
    </section>
  );
}

export function SecretSantaGameScreen({ me, isHost, referee, players, session, payload, busy, onAction }: Props) {
  const live = session.status === "Active";
  const over = session.status === "Completed" || payload.phase === "complete";
  const drawn = payload.phase === "drawn" && !over;
  const mine = payload.pairs?.find((p) => p.giver === me);

  const looked = Object.fromEntries(
    players.filter((p) => p.plays !== false).map((p) => [p.name, !payload.notLookedYet.includes(p.name)]),
  );

  return (
    <>
      {session.status === "Waiting" && (
        <section className="rounded-xl border-2 border-dashed border-ink bg-card p-6 text-center">
          <Eyebrow>Ready when you are</Eyebrow>
          <p className="mt-2 font-display text-3xl font-black">Names are drawn when the host starts</p>
        </section>
      )}

      {payload.note && (
        <p className="rounded-lg border-2 border-ink bg-card px-4 py-3">
          <span className="font-mono text-xs font-bold uppercase tracking-widest text-muted">From the host: </span>
          {payload.note}
        </p>
      )}

      {payload.phase === "drawn" && payload.inCircle && <MyCard key={payload.draw} payload={payload} live={live} busy={busy} onAction={onAction} />}

      {drawn && !payload.inCircle && (
        <WhatNowBox state="waiting">
          {referee
            ? "You are running the draw and are not in it. Reveal the circle once gifts are swapped."
            : `You are not in this draw. ${isHost ? "Draw names again to include everyone." : "Ask the host to draw again."}`}
        </WhatNowBox>
      )}

      {drawn && (
        <section aria-label="Who has opened their card" className="rounded-xl border-2 border-ink bg-card p-5">
          <ProgressChips done={looked} verb="opened their card" notJoined={unjoinedNames(players)} />
          {isHost && live && <div className="mt-4"><HostControls key={payload.draw} payload={payload} busy={busy} onAction={onAction} /></div>}
        </section>
      )}

      {over && !payload.pairs && payload.circleSize > 0 && (
        <p className="text-sm text-muted">The host ended the game without revealing the circle, so every card stays secret.</p>
      )}

      {over && payload.pairs && (
        <>
          <section className="surface-dark rounded-xl border-2 border-ink bg-ink p-6 text-center text-paper shadow-ticket motion-safe:animate-stamp">
            <p className="font-mono text-xs uppercase tracking-[0.3em] text-mustard">Revealed</p>
            <p className="mt-2 font-display text-3xl font-black sm:text-4xl">
              {mine ? `You were Secret Santa for ${mine.receiver}` : "Here is everyone's Secret Santa"}
            </p>
          </section>
          <Circle pairs={payload.pairs} />
        </>
      )}

    </>
  );
}
