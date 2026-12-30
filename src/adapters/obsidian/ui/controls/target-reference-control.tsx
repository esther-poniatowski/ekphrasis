/** Selects a local unit or an Anagraphe target in the form row that holds the reference. */
import { readTarget, type Target } from "@anagraphe/read";
import type { JSX } from "preact";
import { useLayoutEffect, useRef, useState } from "preact/hooks";
import { instanceValue } from "../../../../domain";
import type { ScalarControlProps } from "../control-registry";
import { useFormContext } from "../form-context";
import { LogicalTargetLink, RecordLink } from "../logical-target-link";
import { labelOf, parseTargetLabel, referenceState } from "./target-text";

export function TargetReferenceControl({ field, readOnly }: ScalarControlProps): JSX.Element {
  const { edit, targetChoices, targets, fieldContexts } = useFormContext();
  const contexts = fieldContexts?.filter((item) => item.path === field.id) ?? [];
  const scopes = contexts.flatMap((item) => (item.choiceScope ? [item.choiceScope] : []));
  const details = contexts.filter((item) => !item.choiceScope);
  const [outside, setOutside] = useState(false);
  const [query, setQuery] = useState<string | null>(null);
  const options = useRef<HTMLDivElement>(null);
  const open = query !== null;
  useLayoutEffect(() => {
    if (open) options.current?.scrollIntoView({ block: "nearest", inline: "nearest" });
  }, [open]);
  const reference = field.targetReference;
  const reading = field.node?.kind === "mapping" ? readTarget(instanceValue(field.node)) : null;
  const current = reading?.ok ? labelOf(reading.target) : String(field.value ?? "");
  const destination = reading?.ok ? targets(reading.target) : null;
  const local = reference?.local ?? [];
  const state = referenceState(current, local, destination, reading?.ok === true);
  const search = query?.trim().toLowerCase() ?? "";
  const matches = (label: string) => label.toLowerCase().includes(search);
  const external =
    query === null ? [] : (targetChoices?.(reference?.contracts ?? [], scopes) ?? []);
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
    setOutside(false);
    edit({ kind: "set-reference", path: field.path, value: target });
    setQuery(null);
  };

  return (
    <div
      onFocusOut={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget as Node | null)) {
          setOutside(false);
          setQuery(null);
        }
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
        onInput={(event) => {
          setOutside(false);
          setQuery(event.currentTarget.value);
        }}
        onKeyDown={(event) => {
          if (event.key === "Escape") {
            setOutside(false);
            setQuery(null);
          }
          if (event.key === "Enter" && query !== null) {
            const typed = parseTargetLabel(query);
            if (typed !== null && scopes.length > 0 && query.includes("#")) {
              event.preventDefault();
              const exact = external.find((target) => labelOf(target) === labelOf(typed));
              if (exact) pick(exact);
              else setOutside(true);
            } else if (choices.length === 1) {
              event.preventDefault();
              const [only] = choices;
              if (only !== undefined) pick(only.value);
            } else if (typed !== null && scopes.length === 0) {
              // A record of another repository is absent from the choices, so its label is typed.
              event.preventDefault();
              pick(typed);
            }
          }
        }}
      />
      {query === null && <LogicalTargetLink field={field} />}
      {query === null && details.length > 0 && (
        <div>
          {details.map((item, index) => (
            <div key={index}>
              {(details[index - 1]?.label !== item.label ||
                details[index - 1]?.checker !== item.checker) && <span>{item.label} </span>}
              {item.target ? <RecordLink target={item.target} label={item.value} /> : item.value}
            </div>
          ))}
        </div>
      )}
      {open && (
        <div ref={options} class="ekphrasis-target-choices">
          {choices.map(({ value, label, context }) => (
            <div key={context + label}>
              <button
                type="button"
                // Keep the input focused until the click. Some hosts blur it without
                // focusing the button, which would remove the choice before activation.
                onMouseDown={(event) => event.preventDefault()}
                onClick={() => pick(value)}
              >
                {label}
              </button>
              {" · "}
              {context}
            </div>
          ))}
          {outside && <span role="status">This address is outside the permitted records.</span>}
          {!outside && choices.length === 0 && scopes.length > 0 && (
            <span>No matching unit in the permitted records.</span>
          )}
          {choices.length === 0 && scopes.length === 0 && (
            <span>
              No matching claim or record unit. Type a target as repository / id#unit, then press
              Enter.
            </span>
          )}
        </div>
      )}
      {state.kind === "invalid" && <div role="status">This reference cannot be resolved.</div>}
      {state.kind === "unverified" && (
        <div role="status">
          This reference names the repository {state.repository}, whose records the vault does not
          hold. The check of that repository verifies it.
        </div>
      )}
    </div>
  );
}
