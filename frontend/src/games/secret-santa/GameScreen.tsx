import { useState } from "react";
import { FlagIcon } from "../../components/icons";
import { fieldInputClass, sectionHeadingClass } from "../../components/styles";
import { Button, Eyebrow } from "../../components/ui";
import { WhatNowBox } from "../../components/WhatNowBox";
import { unjoinedNames } from "../../lib/players";
import { HostBar, ProgressChips } from "../rounds/parts";
import type { GameScreenProps } from "../types";
import { formatExchangeDate } from "./setup";
import { MAX_MESSAGE_LENGTH, MAX_WISH_LENGTH, type SantaChatLine, type SantaPayload } from "./types";

type Props = GameScreenProps<SantaPayload>;
type Act = Props["onAction"];

/** Budget, swap day, note, and whether the host can see every match: the facts everyone plays by. */
function Details({ payload }: { payload: SantaPayload }) {
  const rows: [string, string][] = [];
  if (payload.budget) rows.push(["Budget", payload.budget]);
  if (payload.exchangeDate) rows.push(["Gift swap", formatExchangeDate(payload.exchangeDate)]);
  if (payload.note) rows.push(["From the host", payload.note]);
  if (rows.length === 0 && !payload.hostSeesAll) return null;
  return (
    <section aria-label="Gift swap details" className="flex flex-col gap-1 rounded-lg border-2 border-ink bg-card px-4 py-3">
      {rows.map(([label, value]) => (
        <p key={label}>
          <span className="font-mono text-xs font-bold uppercase tracking-widest text-muted">{label}: </span>
          {value}
        </p>
      ))}
      {payload.hostSeesAll && <p className="text-sm font-semibold">The host can see every match in this game.</p>}
    </section>
  );
}

/** The player's own gift ideas. Only they and their Santa ever see them. */
function WishEditor({ saved, busy, onAction }: { saved: string; busy: boolean; onAction: Act }) {
  const [text, setText] = useState(saved);
  const changed = text.trim() !== saved;
  return (
    <section aria-labelledby="wish-heading" className="flex flex-col gap-3 rounded-xl border-2 border-ink bg-card p-5">
      <h3 id="wish-heading" className={sectionHeadingClass}>
        Your wish list
      </h3>
      <p className="-mt-1 text-sm text-muted">A few gift ideas for your Santa. Only they will see this.</p>
      <textarea
        aria-labelledby="wish-heading"
        value={text}
        maxLength={MAX_WISH_LENGTH}
        rows={3}
        placeholder="Books, a warm scarf, anything with football"
        onChange={(e) => setText(e.target.value)}
        className={fieldInputClass}
      />
      <div className="flex flex-wrap items-center gap-3">
        <Button variant="secondary" disabled={busy || !changed} onClick={() => onAction("wish", { text: text.trim() })}>
          Save my wish list
        </Button>
        {!changed && saved && <span className="text-sm text-muted">Saved</span>}
      </div>
    </section>
  );
}

/** One side of a Santa chat. The Santa is never named, to the person or anyone else. */
function Chat({ title, hint, lines, to, theirLabel, busy, onAction }: {
  title: string;
  hint: string;
  lines: SantaChatLine[];
  to: "person" | "santa";
  theirLabel: string;
  busy: boolean;
  onAction: Act;
}) {
  const [text, setText] = useState("");
  const send = () => {
    if (!text.trim()) return;
    onAction("message", { to, text: text.trim() });
    setText("");
  };
  return (
    <section aria-label={title} className="flex flex-col gap-3 rounded-xl border-2 border-ink bg-card p-5">
      <h3 className={sectionHeadingClass}>{title}</h3>
      <p className="-mt-1 text-sm text-muted">{hint}</p>
      {lines.length > 0 && (
        <ol className="flex flex-col gap-2">
          {lines.map((line, i) => (
            <li key={i} className={`max-w-[85%] rounded-lg border-2 border-ink px-3 py-2 ${line.fromMe ? "self-end bg-accent-soft" : "self-start bg-paper"}`}>
              <span className="block font-mono text-xs font-bold uppercase tracking-widest text-muted">{line.fromMe ? "You" : theirLabel}</span>
              {line.text}
            </li>
          ))}
        </ol>
      )}
      <form
        className="flex gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          send();
        }}
      >
        <input aria-label={`Message for ${theirLabel}`} value={text} maxLength={MAX_MESSAGE_LENGTH} onChange={(e) => setText(e.target.value)} className={fieldInputClass} />
        <Button type="submit" variant="secondary" disabled={busy || !text.trim()}>
          Send
        </Button>
      </form>
    </section>
  );
}

/**
 * The player's own card. It starts closed so the name is never on screen by accident (phones get passed around at a
 * party), and it is remounted for each draw (key), so a card from an older draw never stays open.
 */
function MyCard({ payload, live, busy, onAction }: { payload: SantaPayload; live: boolean; busy: boolean; onAction: Act }) {
  const [open, setOpen] = useState(false);

  const openCard = () => {
    setOpen(true);
    if (live && !payload.myCardOpened) onAction("look");
  };

  const prompt = open
    ? "Keep this name to yourself, and get them a gift."
    : payload.myCardOpened
      ? "Your card is closed. Open it again whenever you need to."
      : "Open your card where nobody can see your screen.";

  return (
    <>
      <WhatNowBox
        state={payload.myCardOpened && !open ? "waiting" : "move"}
        action={
          open ? (
            <Button variant="secondary" onClick={() => setOpen(false)}>
              Close my card
            </Button>
          ) : (
            <Button variant="accent" size="lg" disabled={busy} onClick={openCard}>
              {payload.myCardOpened ? "Open my card again" : "Open my card"}
            </Button>
          )
        }
      >
        {prompt}
      </WhatNowBox>

      {open && payload.myRecipient && (
        <>
          <section aria-label="Your card" className="rounded-xl border-2 border-ink bg-accent-soft p-6 text-center shadow-ticket motion-safe:animate-stamp">
            <p className="font-mono text-xs font-bold uppercase tracking-widest text-muted">You are getting a gift for</p>
            <p className="mt-2 font-display text-4xl font-black sm:text-5xl">{payload.myRecipient}</p>
            <p className="mt-4 text-left">
              <span className="font-mono text-xs font-bold uppercase tracking-widest text-muted">Their wish list: </span>
              {payload.myRecipientWishes || "Nothing yet. Ask them below without giving yourself away."}
            </p>
          </section>
          {live && (
            <Chat
              title={`Ask ${payload.myRecipient}`}
              hint="They see your messages as coming from their Santa, never your name."
              lines={payload.myChatWithPerson ?? []}
              to="person"
              theirLabel={payload.myRecipient}
              busy={busy}
              onAction={onAction}
            />
          )}
        </>
      )}
    </>
  );
}

/** Who must not draw whom, set by the host before the draw. Only the host is sent the list. */
function Exclusions({ payload, names, busy, onAction }: { payload: SantaPayload; names: string[]; busy: boolean; onAction: Act }) {
  const [a, setA] = useState("");
  const [b, setB] = useState("");
  const list = payload.myExclusions ?? [];
  return (
    <section aria-labelledby="exclusions-heading" className="flex flex-col gap-3 rounded-xl border-2 border-ink bg-card p-5">
      <h3 id="exclusions-heading" className={sectionHeadingClass}>
        Keep apart
      </h3>
      <p className="-mt-1 text-sm text-muted">People who should not draw each other, like couples. Only you see this list.</p>
      {list.length > 0 && (
        <ul className="flex flex-col gap-2">
          {list.map((e) => (
            <li key={`${e.a}|${e.b}`} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border-2 border-ink bg-paper px-3 py-2">
              <span className="font-semibold">
                {e.a} and {e.b}
              </span>
              <Button variant="secondary" size="sm" disabled={busy} onClick={() => onAction("include", { a: e.a, b: e.b })}>
                Remove
              </Button>
            </li>
          ))}
        </ul>
      )}
      <div className="flex flex-wrap items-end gap-2">
        <select aria-label="First person" value={a} onChange={(e) => setA(e.target.value)} className={fieldInputClass}>
          <option value="">Pick someone</option>
          {names.map((n) => (
            <option key={n}>{n}</option>
          ))}
        </select>
        <select aria-label="Second person" value={b} onChange={(e) => setB(e.target.value)} className={fieldInputClass}>
          <option value="">Pick someone</option>
          {names.filter((n) => n !== a).map((n) => (
            <option key={n}>{n}</option>
          ))}
        </select>
        <Button
          variant="secondary"
          disabled={busy || !a || !b || a === b}
          onClick={() => {
            onAction("exclude", { a, b });
            setA("");
            setB("");
          }}
        >
          Keep them apart
        </Button>
      </div>
    </section>
  );
}

/** Two presses for anything that changes everyone's card or ends the game, so a stray tap cannot undo the draw. */
function HostControls({ payload, busy, onAction }: { payload: SantaPayload; busy: boolean; onAction: Act }) {
  const [confirming, setConfirming] = useState<null | "redraw" | "reveal">(null);
  const everyoneLooked = payload.notLookedYet.length === 0;

  if (confirming === "redraw")
    return (
      <HostBar>
        <p className="text-sm font-semibold">Everyone gets a new person, cards already opened stop counting, and the chats start again.</p>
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

function Circle({ pairs, label, heading }: { pairs: NonNullable<SantaPayload["pairs"]>; label: string; heading: string }) {
  return (
    <section aria-label={label} className="flex flex-col gap-4 rounded-xl border-2 border-ink bg-card p-5 shadow-ticket sm:p-6">
      <p className="font-mono text-xs font-bold uppercase tracking-widest text-muted">{heading}</p>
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

function repeatsLine(repeats: number | null | undefined): string | null {
  if (repeats === null || repeats === undefined) return null;
  if (repeats === 0) return "Nobody has the same person as last game.";
  return `${repeats} ${repeats === 1 ? "person has" : "people have"} the same person as last game, because the exclusions left no other way.`;
}

export function SecretSantaGameScreen({ me, isHost, referee, players, session, payload, busy, onAction }: Props) {
  const live = session.status === "Active";
  const over = session.status === "Completed" || payload.phase === "complete";
  const gathering = payload.phase === "gathering" && !over;
  const drawn = payload.phase === "drawn" && !over;
  const playing = !referee && players.some((p) => p.name === me && p.plays !== false);
  const names = players.filter((p) => p.plays !== false).map((p) => p.name);
  const mine = payload.pairs?.find((p) => p.giver === me);
  const repeats = isHost ? repeatsLine(payload.myRepeatsFromLastGame) : null;

  const looked = Object.fromEntries(names.map((n) => [n, !payload.notLookedYet.includes(n)]));
  const wished = Object.fromEntries(names.map((n) => [n, (payload.withWishes ?? []).includes(n)]));

  return (
    <>
      {session.status === "Waiting" && (
        <section className="rounded-xl border-2 border-dashed border-ink bg-card p-6 text-center">
          <Eyebrow>Ready when you are</Eyebrow>
          <p className="mt-2 font-display text-3xl font-black">Wish lists open when the host starts</p>
        </section>
      )}

      <Details payload={payload} />

      {gathering && (
        <>
          <WhatNowBox
            state={isHost || playing ? "move" : "waiting"}
            action={
              isHost && live ? (
                <Button variant="accent" size="lg" disabled={busy} onClick={() => onAction("draw")}>
                  Draw names
                </Button>
              ) : undefined
            }
          >
            {isHost
              ? referee
                ? "Choose who should not draw whom, then draw names when the wish lists are in."
                : "Write your wish list and choose who should not draw whom, then draw names."
              : "Write a few gift ideas. The host will draw names soon."}
          </WhatNowBox>
          {playing && <WishEditor saved={payload.myWishes ?? ""} busy={busy} onAction={onAction} />}
          <section aria-label="Who has written a wish list" className="rounded-xl border-2 border-ink bg-card p-5">
            <ProgressChips done={wished} verb="wrote a wish list" notJoined={unjoinedNames(players)} />
          </section>
          {isHost && live && <Exclusions payload={payload} names={names} busy={busy} onAction={onAction} />}
        </>
      )}

      {payload.phase === "drawn" && payload.myInCircle && <MyCard key={payload.draw} payload={payload} live={live} busy={busy} onAction={onAction} />}

      {drawn && !payload.myInCircle && (
        <WhatNowBox state="waiting">
          {referee
            ? "You are running the draw and are not in it. Reveal the circle once gifts are swapped."
            : `You are not in this draw. ${isHost ? "Draw names again to include everyone." : "Ask the host to draw again."}`}
        </WhatNowBox>
      )}

      {drawn && payload.myInCircle && live && (
        <Chat
          key={`santa-${payload.draw}`}
          title="Your Santa"
          hint="Whoever drew you can ask you things here. You never see their name."
          lines={payload.myChatWithSanta ?? []}
          to="santa"
          theirLabel="Your Santa"
          busy={busy}
          onAction={onAction}
        />
      )}

      {drawn && payload.myInCircle && live && <WishEditor key={`wish-${payload.draw}`} saved={payload.myWishes ?? ""} busy={busy} onAction={onAction} />}

      {drawn && (
        <section aria-label="Who has opened their card" className="rounded-xl border-2 border-ink bg-card p-5">
          <ProgressChips done={looked} verb="opened their card" notJoined={unjoinedNames(players)} />
          {repeats && <p className="mt-3 text-sm">{repeats}</p>}
          {isHost && live && (
            <div className="mt-4">
              <HostControls key={payload.draw} payload={payload} busy={busy} onAction={onAction} />
            </div>
          )}
        </section>
      )}

      {drawn && isHost && payload.myPeek && <Circle pairs={payload.myPeek} label="Every match" heading="Every match (only you can see this)" />}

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
          <Circle pairs={payload.pairs} label="The gift circle" heading="The gift circle" />
        </>
      )}
    </>
  );
}
