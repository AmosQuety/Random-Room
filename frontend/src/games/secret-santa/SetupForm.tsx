import { fieldInputClass } from "../../components/styles";
import { Field } from "../../components/ui";
import type { SetupFormProps } from "../types";
import { MAX_BUDGET_LENGTH, MAX_NOTE_LENGTH, type SantaSetup } from "./types";

export function SecretSantaSetupForm({ value, onChange }: SetupFormProps<SantaSetup>) {
  const update = (patch: Partial<SantaSetup>) => onChange({ ...value, ...patch });
  return (
    <div className="flex flex-col gap-6">
      <Field id="santa-budget" label="Budget (optional)" hint="How much each gift should cost.">
        <input
          id="santa-budget"
          aria-describedby="santa-budget-hint"
          value={value.budget}
          maxLength={MAX_BUDGET_LENGTH}
          placeholder="UGX 20,000"
          onChange={(e) => update({ budget: e.target.value })}
          className={fieldInputClass}
        />
      </Field>

      <Field id="santa-date" label="Gift swap day (optional)" hint="The day everyone brings their gift.">
        <input
          id="santa-date"
          type="date"
          aria-describedby="santa-date-hint"
          value={value.exchangeDate}
          onChange={(e) => update({ exchangeDate: e.target.value })}
          className={fieldInputClass}
        />
      </Field>

      <Field id="santa-note" label="A note for everyone (optional)" hint="Anything else, like where you meet.">
        <input
          id="santa-note"
          aria-describedby="santa-note-hint"
          value={value.note}
          maxLength={MAX_NOTE_LENGTH}
          placeholder="Bring it wrapped. We swap after the service."
          onChange={(e) => update({ note: e.target.value })}
          className={fieldInputClass}
        />
      </Field>

      <label className="flex min-h-11 cursor-pointer items-start gap-3 rounded-lg border-2 border-ink bg-card p-4">
        <input
          type="checkbox"
          checked={value.hostSeesAll}
          onChange={(e) => update({ hostSeesAll: e.target.checked })}
          className="mt-1 size-5 shrink-0 accent-[var(--accent)]"
        />
        <span>
          <span className="block font-bold">Let me see every match</span>
          <span className="block text-sm text-muted">
            Useful if you run the draw for others. Everyone is told you can see it, and if you play you will also know
            who your own Santa is.
          </span>
        </span>
      </label>

      <p className="text-sm text-muted">
        When you start, everyone writes a few gift ideas while you choose who should not draw whom, such as couples.
        Then you draw names. Everyone goes into one gift circle, nobody gives to the person who gives to them, and a new
        game in the same room avoids last time's pairs. You need at least 3 players.
      </p>
    </div>
  );
}
