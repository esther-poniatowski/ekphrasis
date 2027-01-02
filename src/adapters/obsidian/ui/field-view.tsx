/**
 * Display of one field of the form model, through the control registered for its kind.
 *
 * A field forbidden by a rule `forbidden-when` under the current values is disabled while it is
 * unfilled. A forbidden field that still holds a value stays editable, so the author can clear
 * it, and its issue displays like any other; once cleared, the field is disabled.
 */
import type { ComponentChildren, JSX } from "preact";
import type { Field } from "../../../domain";
import { useDisabling } from "./disabled-note";
import { FieldRow } from "./field-row";
import { useFormContext } from "./form-context";

export function FieldView({
  field,
  actions = null,
}: {
  readonly field: Field;
  /** Actions of the field as an item or an entry of its collection, such as moving it. */
  readonly actions?: ComponentChildren;
}): JSX.Element {
  const { registry, commit, errors } = useFormContext();
  const disabled = useDisabling(field) !== null;
  const locked = field.lock !== null || disabled;
  if (isNullAnswer(field) && field.kind !== "choice") {
    return (
      <FieldRow field={field} error={errors.get(field.id) ?? null} actions={actions}>
        <NullAnswer field={field} readOnly={locked} />
      </FieldRow>
    );
  }
  if (field.mismatch !== null) {
    return (
      <FieldRow field={field} actions={actions}>
        <pre
          class="ekphrasis-yaml-text"
          title="This value does not have the shape the schema declares."
        >
          {field.mismatch}
        </pre>
      </FieldRow>
    );
  }
  if (field.canSetNull && field.kind !== "choice" && !locked) {
    actions = (
      <>
        {actions}
        <SetNull field={field} />
      </>
    );
  }
  switch (field.kind) {
    case "graph":
    case "group":
    case "keyed-table":
    case "keyed-records":
    case "alternatives": {
      const Control = registry.mapping(field.kind);
      return <Control field={field} readOnly={locked} actions={actions} />;
    }
    case "choices":
    case "list":
    case "table":
    case "tree":
    case "records": {
      const Control = registry.sequence(field.kind);
      return <Control field={field} readOnly={locked} actions={actions} />;
    }
    default: {
      const Control = registry.scalar(field.kind);
      return (
        <FieldRow field={field} error={errors.get(field.id) ?? null} actions={actions}>
          <Control
            field={field}
            readOnly={locked}
            onCommit={(value) => commit(field.path, value)}
          />
        </FieldRow>
      );
    }
  }
}

/** A scalar null can occupy a field whose other values are collections. */
export function isNullAnswer(field: Field): boolean {
  return !field.unfilled && field.node?.kind === "scalar" && field.node.value === null;
}

/** Display the stored answer even in a locked field. */
export function NullAnswer({
  field,
  readOnly,
}: {
  readonly field: Field;
  readonly readOnly: boolean;
}): JSX.Element {
  const { commit } = useFormContext();
  return (
    <span>
      <code>null</code>
      {!readOnly && (
        <button
          type="button"
          aria-label={`Clear ${field.label}`}
          onClick={() => commit(field.path, null)}
        >
          Clear
        </button>
      )}
    </span>
  );
}

/** Confirm the loss of a collection before replacing it with a single scalar. */
export function SetNull({ field }: { readonly field: Field }): JSX.Element {
  const { edit, confirmLoss } = useFormContext();
  const set = async (): Promise<void> => {
    if (!field.unfilled && field.node?.kind !== "scalar") {
      const confirmed = await confirmLoss({ alternative: "null", fields: [field.label] });
      if (!confirmed) return;
    }
    edit({ kind: "set-null", path: field.path });
  };
  return (
    <button type="button" aria-label={`Set ${field.label} to null`} onClick={() => void set()}>
      Set null
    </button>
  );
}
