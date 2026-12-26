import { fieldInputClass } from "../../components/styles";
import { Field } from "../../components/ui";
import type { SetupFormProps } from "../types";
import { MAX_NOTE_LENGTH, type SantaSetup } from "./types";

export function SecretSantaSetupForm({ value, onChange }: SetupFormProps<SantaSetup>) {
  return (
    <div className="flex flex-col gap-6">
      <Field
        id="santa-note"
        label="A note for everyone (optional)"
        hint="Shown on every card, for example the budget and the day you swap gifts."
      >
        <input
          id="santa-note"
          aria-describedby="santa-note-hint"
          value={value.note}
          maxLength={MAX_NOTE_LENGTH}
          placeholder="Budget UGX 20,000. We swap gifts on Sunday."
          onChange={(e) => onChange({ ...value, note: e.target.value })}
          className={fieldInputClass}
        />
      </Field>
      <p className="text-sm text-muted">
        Everyone in the room goes into one gift circle when you start. Each person sees only who they give to, and nobody
        gives to the person who gives to them. You need at least 3 players.
      </p>
    </div>
  );
}
