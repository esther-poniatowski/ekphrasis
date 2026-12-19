/**
 * Fields of a mapping, its way to reveal an absent optional property, then its extra keys.
 *
 * The selector offers an absent optional field only while the schema and the rules
 * `forbidden-when` let it hold a value under the current values of the record.
 *
 * An optional field present in the file carries an action removing its key with its whole value,
 * scalar or collection, so a field without an empty state, such as a toggle, can leave the file. A field required by the schema or by a current conditional rule offers no removal.
 */
import type { JSX } from "preact";
import type { ConstraintIndex, Field, MappingField, YamlPath } from "../../../../domain";
import { FieldView } from "../field-view";
import { useFormContext } from "../form-context";
import { CompositionSection } from "./composition-section";
import { ExtraEntries } from "./extra-entries";
import { ActionButton } from "./item-actions";

export function FieldList({
  field,
  readOnly = false,
}: {
  readonly field: MappingField;
  readonly readOnly?: boolean;
}): JSX.Element {
  const { admission, constraints, edit, issues, optionalFields, reveal, choicesFor } =
    useFormContext();
  const remove = (child: Field): void => {
    // A mapping left without keys holds an empty value, so its next field is written in block form.
    edit({ kind: "remove-entry", path: child.path, emptyAsNull: true });
    optionalFields.hide(child.uid);
  };
  const isCurrent = (child: Field): boolean =>
    child.required ||
    child.node !== null ||
    optionalFields.isShown(child.uid) ||
    constraints.requires(child.id) ||
    issues.countWithin(child.path) > 0;
  const children = choicesFor ? field.children.flatMap(choicesFor) : field.children;
  const displayed = children.filter(isCurrent);
  const available = readOnly
    ? []
    : children.filter(
        (child) =>
          !isCurrent(child) &&
          child.node === null &&
          child.lock === null &&
          constraints.forbidding(child.path) === null &&
          admission.admits(child),
      );
  return (
    <>
      {displayed.map((child) => {
        const raw = (
          <FieldView
            key={child.id}
            field={child}
            actions={
              readOnly ? null : isOptionalDraft(child, optionalFields.isShown(child.uid)) ? (
                <ActionButton
                  label={`Discard ${child.label}`}
                  symbol="✕"
                  onClick={() => optionalFields.hide(child.uid)}
                />
              ) : isRemovable(child, constraints) ? (
                <ActionButton
                  label={`Remove ${child.label}`}
                  symbol="✕"
                  onClick={() => remove(child)}
                />
              ) : null
            }
          />
        );
        const declaration = field.compositionDeclaration;
        return declaration &&
          child.path.at(-1) === declaration.values &&
          "items" in child &&
          child.mismatch === null ? (
          <CompositionSection
            key={child.id}
            parent={field}
            field={child}
            declaration={declaration}
            readOnly={readOnly}
            raw={raw}
          />
        ) : (
          raw
        );
      })}
      {available.length > 0 && (
        <OptionalFieldAdder parent={field} fields={available} onChoose={reveal} />
      )}
      <ExtraEntries entries={field.extraEntries} />
    </>
  );
}

/** Whether `field` is an optional draft that can be hidden without changing the source. */
function isOptionalDraft(field: Field, shown: boolean): boolean {
  return shown && !field.required && field.node === null && field.lock === null;
}

/**
 * Whether the key of `field` can be removed from the file: the field is present, optional under
 * the schema and the current conditional rules, and editable.
 */
function isRemovable(field: Field, constraints: ConstraintIndex): boolean {
  return (
    field.node !== null &&
    !field.required &&
    field.lock === null &&
    typeof field.path.at(-1) === "string" &&
    !constraints.requires(field.id)
  );
}

/** Selector revealing one absent optional property of `parent` as a draft. */
function OptionalFieldAdder({
  parent,
  fields,
  onChoose,
}: {
  readonly parent: MappingField;
  readonly fields: readonly Field[];
  readonly onChoose: (path: YamlPath) => void;
}): JSX.Element {
  return (
    <select
      class="dropdown ekphrasis-optional-field-adder"
      aria-label={
        parent.id === "" ? "Add an optional field" : `Add an optional field to ${parent.label}`
      }
      value=""
      onChange={(event) => {
        const field = fields.find((candidate) => candidate.uid === event.currentTarget.value);
        if (field !== undefined) onChoose(field.path);
      }}
    >
      <option value="">+ Add a field</option>
      {fields.map((field) => (
        <option key={field.uid} value={field.uid}>
          {field.label}
        </option>
      ))}
    </select>
  );
}
