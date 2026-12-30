/** Selects a local unit or an Anagraphe target in the form row that holds the reference. */
import { readTarget, type Target } from "@anagraphe/read";
import type { JSX } from "preact";
import { useState } from "preact/hooks";
import { instanceValue } from "../../../../domain";
import type { ScalarControlProps } from "../control-registry";
import { useFormContext } from "../form-context";
import { LogicalTargetLink } from "../logical-target-link";

function labelOf(target: Target): string {
  const repository = target.repository === undefined ? "" : target.repository + " / ";
  return repository + target.id + "#" + target.unit;
}

export function TargetReferenceControl({ field, readOnly }: ScalarControlProps): JSX.Element {
  const { edit, targetChoices, targets } = useFormContext();
  const [query, setQuery] = useState<string | null>(null);
  const reference = field.targetReference;
  const reading = field.node?.kind === "mapping" ? readTarget(instanceValue(field.node)) : null;
  const current = reading?.ok ? labelOf(reading.target) : String(field.value ?? "");
  const destination = reading?.ok ? targets(reading.target) : null;
  const local = reference?.local ?? [];
  const invalid = reading?.ok
    ? destination !== null && destination.status !== "found"
    : current !== "" && !local.includes(current);
  const search = query?.trim().toLowerCase() ?? "";
  const matches = (label: string) => label.toLowerCase().includes(search);
  const external = query === null ? [] : (targetChoices?.(reference?.contracts ?? []) ?? []);
  const choices = [
    ...local.map((unit) => ({ value: unit, label: unit, context: "this record" })),
    ...external.map((target) => ({
      value: target,
      label: labelOf(target),
      context: "source record",
    })),
  ]
    .filter((choice) => matches(choice.label))
    .slice(0, 20);

  const pick = (target: string | Target): void => {
    edit({ kind: "set-reference", path: field.path, value: target });
    setQuery(null);
  };

  return (
    <div
      onFocusOut={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setQuery(null);
      }}
    >
      <input
        class="ekphrasis-control"
        aria-label={"Select " + field.label}
        placeholder="Search claims and record units"
        value={query ?? current}
        readOnly={readOnly}
        onFocus={() => {
          if (!readOnly) setQuery("");
        }}
        onInput={(event) => setQuery(event.currentTarget.value)}
        onKeyDown={(event) => {
          if (event.key === "Escape") setQuery(null);
          if (event.key === "Enter" && query !== null && choices.length === 1) {
            event.preventDefault();
            const [only] = choices;
            if (only !== undefined) pick(only.value);
          }
        }}
      />
      {query === null && <LogicalTargetLink field={field} />}
      {query !== null && (
        <div>
          {choices.map(({ value, label, context }) => (
            <div key={context + label}>
              <button type="button" onClick={() => pick(value)}>
                {label}
              </button>
              {" · "}
              {context}
            </div>
          ))}
          {choices.length === 0 && <span>No matching claim or record unit.</span>}
        </div>
      )}
      {invalid && <div role="status">This reference cannot be resolved.</div>}
    </div>
  );
}
