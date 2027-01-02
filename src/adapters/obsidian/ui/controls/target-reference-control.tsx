/** Selects a local unit or an Anagraphe target in the form row that holds the reference. */
import { normalize, readTarget, sameTarget, type Target } from "@anagraphe/read";
import type { JSX } from "preact";
import { useLayoutEffect, useRef, useState } from "preact/hooks";
import type { ChoiceScope } from "../../../../application";
import { instanceValue, isJsonObject, type ReferenceTextKind } from "../../../../domain";
import type { ScalarControlProps } from "../control-registry";
import { useFormContext } from "../form-context";
import { LogicalTargetLink, RecordLink } from "../logical-target-link";
import { RenderedControl } from "./rendered-control";
import { labelOf, parseTargetLabel, referenceState } from "./target-text";
import { TextControl } from "./text-control";

export function TargetReferenceControl(props: ScalarControlProps): JSX.Element {
  const mixed = props.field.mixed;
  return mixed ? <MixedControl {...props} kind={mixed.textKind} /> : <AddressControl {...props} />;
}

/** Switch the editor without replacing the saved value until the author supplies a replacement. */
function MixedControl(
  props: ScalarControlProps & { readonly kind: ReferenceTextKind },
): JSX.Element {
  const { field, readOnly } = props;
  const { edit } = useFormContext();
  const saved = field.node?.kind === "mapping" ? "address" : "text";
  const [draft, setDraft] = useState<"address" | "text" | null>(null);
  const mode = draft ?? saved;
  const display = mode === saved ? field : { ...field, node: null, value: null, unfilled: true };
  const { kind } = props;
  const Text = kind === "markdown-line" || kind === "markdown" ? RenderedControl : TextControl;
  const commitText = (value: typeof field.value): void => {
    if (value === null && saved === "text") props.onCommit(null);
    if (typeof value !== "string" || value.length === 0) return;
    edit({ kind: "set-reference", path: field.path, value });
    setDraft(null);
  };
  return (
    <div data-mixed={mode}>
      {!readOnly && (
        <div>
          <button
            type="button"
            aria-pressed={mode === "text"}
            onClick={() => setDraft(saved === "text" ? null : "text")}
          >
            Text
          </button>
          <button
            type="button"
            aria-pressed={mode === "address"}
            onClick={() => setDraft(saved === "address" ? null : "address")}
          >
            Address
          </button>
        </div>
      )}
      {mode === "text" ? (
        <Text field={{ ...display, kind }} readOnly={readOnly} onCommit={commitText} />
      ) : (
        <AddressControl {...props} field={display} onPick={() => setDraft(null)} />
      )}
    </div>
  );
}

function AddressControl({
  field,
  readOnly,
  onPick,
}: ScalarControlProps & { readonly onPick?: () => void }): JSX.Element {
  const { edit, targetChoices, targets, fieldContexts, draftScopes } = useFormContext();
  const contexts = fieldContexts?.filter((item) => item.path === field.id) ?? [];
  const savedScopes = contexts.flatMap((item) => (item.choiceScope ? [item.choiceScope] : []));
  const details = contexts.filter((item) => !item.choiceScope);
  const [outside, setOutside] = useState<"record" | "unit" | null>(null);
  const [query, setQuery] = useState<string | null>(null);
  const options = useRef<HTMLDivElement>(null);
  const open = query !== null;
  const [preview, setPreview] = useState<{
    field: typeof field;
    scopes: readonly ChoiceScope[] | null;
  } | null>(null);
  const requiresChoices = field.rules.some(
    (rule) => isJsonObject(rule) && rule["choices"] === true,
  );
  const resolve =
    requiresChoices || (field.node === null && savedScopes.length === 0) ? draftScopes : undefined;
  const pending = resolve !== undefined && preview?.field !== field;
  const failed =
    (requiresChoices && !resolve) ||
    (resolve !== undefined && preview?.field === field && preview.scopes === null);
  const checkerScopes = resolve ? (preview?.scopes ?? []) : savedScopes;
  const scopes = [...checkerScopes, ...(field.targetReference?.scopes ?? [])];
  useLayoutEffect(() => {
    if (!open || !resolve) return;
    let active = true;
    const receive = (scopes: readonly ChoiceScope[] | null): void => {
      if (active) setPreview({ field, scopes });
    };
    void resolve(field).then(receive, () => receive(null));
    return () => {
      active = false;
      setPreview(null);
    };
  }, [field, open, resolve]);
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
  const indexed =
    !open || pending || failed ? null : targetChoices?.(reference?.contracts ?? [], scopes);
  const external = indexed?.targets ?? [];
  const repository = indexed?.repository ?? null;
  const collections = reference?.collections;
  // The index resolves the owning collection, even when two records reuse a unit label.
  const admitted = (target: Target): boolean => {
    if (
      field.mixed &&
      ((field.mixed.requireUnit && target.unit === undefined) ||
        (!field.mixed.allowRepository && target.repository !== undefined))
    )
      return false;
    if (
      scopes.some(
        (scope) =>
          scope.targets && !scope.targets.some((entry) => sameTarget(entry, target, repository)),
      )
    )
      return false;
    if (!collections) return true;
    const result = targets(target);
    const unit = result?.status === "found" ? result.unit : undefined;
    return !!unit && collections.get(unit.contract)?.includes(unit.collection) === true;
  };
  const choices = [
    ...local.filter(matches).map((unit) => ({ value: unit, label: unit, context: "this record" })),
    ...external
      .filter(
        (target) =>
          (matches(labelOf(target)) || matches(labelOf(normalize(target, repository)))) &&
          admitted(target),
      )
      .map((target) => ({
        value: target,
        label: labelOf(target),
        context: "source record",
      })),
  ].slice(0, 20);

  const pick = (target: string | Target): void => {
    setOutside(null);
    edit({ kind: "set-reference", path: field.path, value: target });
    onPick?.();
    setQuery(null);
  };

  return (
    <div
      onFocusOut={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget as Node | null)) {
          setOutside(null);
          setQuery(null);
        }
      }}
    >
      <input
        class="ekphrasis-control"
        aria-label={"Select " + field.label}
        placeholder={
          requiresChoices ? "Search permitted addresses" : "Search claims and record units"
        }
        value={query ?? current}
        readOnly={readOnly}
        onFocus={() => {
          if (!readOnly) setQuery("");
        }}
        onInput={(event) => {
          setOutside(null);
          setQuery(event.currentTarget.value);
        }}
        onKeyDown={(event) => {
          if (event.key === "Escape") {
            setOutside(null);
            setQuery(null);
          }
          if (event.key === "Enter" && query !== null) {
            if (pending || failed) {
              event.preventDefault();
              return;
            }
            const typed = parseTargetLabel(query);
            const exact = typed && external.find((target) => sameTarget(target, typed, repository));
            if (field.mixed && typed && !admitted(exact ?? typed)) {
              event.preventDefault();
              setOutside("record");
              return;
            }
            const restricted =
              (field.mixed !== undefined && !!reference?.contracts.length) ||
              scopes.length > 0 ||
              (collections !== undefined &&
                (!typed?.repository || typed.repository === repository));
            if (
              typed !== null &&
              restricted &&
              (field.mixed || requiresChoices || query.includes("#"))
            ) {
              event.preventDefault();
              if (!exact) setOutside("record");
              else if (!admitted(exact)) setOutside(requiresChoices ? "record" : "unit");
              else pick(exact);
            } else if (choices.length === 1) {
              event.preventDefault();
              const [only] = choices;
              if (only !== undefined) pick(only.value);
            } else if (typed !== null && !restricted) {
              // Unrestricted fields also admit addresses outside the vault's index.
              event.preventDefault();
              pick(exact ?? typed);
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
          {outside === "record" && (
            <span role="status">This address is outside the permitted choices.</span>
          )}
          {outside === "unit" && (
            <span role="status">This unit belongs to a collection that this field excludes.</span>
          )}
          {!outside && !pending && !failed && choices.length === 0 && scopes.length > 0 && (
            <span>No matching permitted address.</span>
          )}
          {pending && <span role="status">Checking permitted choices…</span>}
          {failed && (
            <span role="status">
              Could not check permitted choices. Reopen the selector to retry.
            </span>
          )}
          {!outside && !pending && !failed && choices.length === 0 && scopes.length === 0 && (
            <span>
              {field.mixed && !field.mixed.allowRepository
                ? "No matching address. Enter a record identifier" +
                  (field.mixed.requireUnit ? " and unit as id#unit." : " or id#unit.")
                : "No matching claim or record unit. Type a target as repository / id#unit, then press Enter."}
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
