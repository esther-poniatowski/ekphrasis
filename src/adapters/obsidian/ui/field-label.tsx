/**
 * Label of a field, as Obsidian labels a property: the icon of its kind, its name, the markers of
 * a required field and of a locked value, and the help button of a field with instructions, at the
 * right of the label. The note that explains a lock follows the row. A field is marked required
 * when the schema requires it, when a rule `required-when` requires it under the current values,
 * or when a current finding reports it missing.
 *
 * The explanation of a lock is revealed by a click on its badge rather than by a tooltip: no
 * hover exists on touch devices, and no tooltip mechanism displayed on the badge inside Obsidian.
 */
import type { JSX } from "preact";
import { useId, useState } from "preact/hooks";
import type { Field, FieldLock } from "../../../domain";
import { guidanceOf, HelpButton, hasGuidance } from "./field-help";
import { useFormContext } from "./form-context";
import { Icon, KIND_ICONS } from "./icon";
import { FieldName } from "./rendering/rendered-value";

const LOCK_NOTES: Readonly<Record<FieldLock, string>> = {
  alias: "This value comes from an anchor elsewhere in the file; edit it at its anchor.",
  merge: "This value is merged from another mapping by a merge key; edit it in that mapping.",
  "read-only": "The schema declares this value read-only; the form displays it without editing it.",
};

/** Whether the note of a lock is shown, shared by the badge and the note it reveals. */
export interface LockDisclosure {
  readonly shown: boolean;
  readonly toggle: () => void;
  readonly noteId: string;
}

export function useLockDisclosure(): LockDisclosure {
  const [shown, setShown] = useState(false);
  const noteId = useId();
  return { shown, toggle: () => setShown((current) => !current), noteId };
}

export function FieldLabel({
  field,
  disclosure,
  itemName = null,
}: {
  readonly field: Field;
  readonly disclosure: LockDisclosure;
  /** Name of an item, displayed after its position, or `null` when the label suffices. */
  readonly itemName?: string | null;
}): JSX.Element {
  const { constraints, issues, paintIcon } = useFormContext();
  const required =
    field.required ||
    constraints.requires(field.id) ||
    issues.at(field.id).some((item) => item.missing);
  return (
    <div class="ekphrasis-field-label">
      <Icon icon={KIND_ICONS[field.kind]} paint={paintIcon} class="ekphrasis-field-icon" />
      <span class="ekphrasis-field-name">
        <FieldName label={field.label} />
        {itemName !== null && (
          <span class="ekphrasis-item-name" title={itemName}>
            {` ${itemName}`}
          </span>
        )}
      </span>
      {required && (
        <span class="ekphrasis-required" aria-label="required">
          *
        </span>
      )}
      {field.lock !== null && (
        <button
          type="button"
          class="ekphrasis-lock"
          aria-label="Why is this value read-only?"
          aria-expanded={disclosure.shown}
          aria-controls={disclosure.noteId}
          onClick={disclosure.toggle}
        >
          <HelpIcon />
        </button>
      )}
      {hasGuidance(guidanceOf(field)) && <HelpButton helpKey={field.uid} label={field.label} />}
    </div>
  );
}

/**
 * Circled question mark of the Lucide icon set, which Obsidian uses. The icon is inlined rather
 * than drawn by `setIcon` of Obsidian, so the components load without Obsidian in unit tests.
 */
function HelpIcon(): JSX.Element {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      stroke-width="2"
      stroke-linecap="round"
      stroke-linejoin="round"
      aria-hidden="true"
    >
      <circle cx="12" cy="12" r="10" />
      <path d="M9.09 9a3 3 0 0 1 5.83 1c0 2-3 3-3 3" />
      <path d="M12 17h.01" />
    </svg>
  );
}

/** Explanation of the lock of `field`, displayed while its badge is toggled on. */
export function LockNote({
  field,
  disclosure,
}: {
  readonly field: Field;
  readonly disclosure: LockDisclosure;
}): JSX.Element | null {
  if (field.lock === null || !disclosure.shown) return null;
  return (
    <div id={disclosure.noteId} class="ekphrasis-lock-note">
      {LOCK_NOTES[field.lock]}
    </div>
  );
}
