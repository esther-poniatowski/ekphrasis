import type { JSX } from "preact";
import { useEffect, useId, useState } from "preact/hooks";
import type { Commit, Field, MappingField, SequenceField } from "../../../../domain";
import {
  compose,
  loadComposition,
  type Composition,
  type CompositionDeclaration,
} from "../../../../domain/form/composition";
import { useFormContext } from "../form-context";
import { Icon } from "../icon";

function child(parent: Field, key: string): Field | undefined {
  return "children" in parent
    ? parent.children.find((field) => field.path.at(-1) === key)
    : undefined;
}

function text(field: Field | undefined): string | undefined {
  return field !== undefined && "value" in field && typeof field.value === "string"
    ? field.value
    : undefined;
}

type ValueRow = { index: number; text: Field };

function rowsOf(
  field: SequenceField,
  declaration: CompositionDeclaration,
): Map<string, ValueRow> | null {
  const rows = new Map<string, ValueRow>();
  for (const [index, item] of field.items.entries()) {
    const id = text(child(item, declaration.valueId));
    const value = child(item, declaration.valueText);
    if (
      !id ||
      value === undefined ||
      !("value" in value) ||
      value.mismatch !== null ||
      (value.value !== null && typeof value.value !== "string") ||
      rows.has(id)
    )
      return null;
    rows.set(id, { index, text: value });
  }
  return rows;
}

type Loaded = { composition: Composition } | { error: string };

export function CompositionSection({
  parent,
  field,
  declaration,
  readOnly,
  raw,
}: {
  readonly parent: MappingField;
  readonly field: SequenceField;
  readonly declaration: CompositionDeclaration;
  readonly readOnly: boolean;
  readonly raw: JSX.Element;
}): JSX.Element {
  const link = text(child(parent, declaration.source)) ?? "";
  return (
    <LinkedComposition
      key={link}
      link={link}
      field={field}
      declaration={declaration}
      readOnly={readOnly}
      raw={raw}
    />
  );
}

function LinkedComposition({
  link,
  field,
  declaration,
  readOnly,
  raw,
}: {
  readonly link: string;
  readonly field: SequenceField;
  readonly declaration: CompositionDeclaration;
  readonly readOnly: boolean;
  readonly raw: JSX.Element;
}): JSX.Element {
  const { loadCompositionSource } = useFormContext();
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  const [showRaw, setShowRaw] = useState(false);
  useEffect(() => {
    if (!link || loadCompositionSource === undefined) return;
    let active = true;
    void loadCompositionSource(link)
      .then((data) => loadComposition(data, declaration))
      .then(
        (composition) => {
          if (active) setLoaded({ composition });
        },
        (error: unknown) => {
          if (active) setLoaded({ error: problem(error) });
        },
      );
    return () => {
      active = false;
    };
  }, [link, declaration, loadCompositionSource]);
  if (!link || loadCompositionSource === undefined) return raw;
  if (loaded === null) return <p role="status">Loading the composition template…</p>;
  if ("error" in loaded)
    return (
      <>
        <p role="alert">{loaded.error}</p>
        {raw}
      </>
    );
  const rows = rowsOf(field, declaration);
  if (
    rows === null ||
    [...rows.keys()].some((id) => !loaded.composition.slots.some((slot) => slot.id === id))
  ) {
    return (
      <>
        <p role="alert">
          Correct invalid, duplicate or unrecognized values below to compose the text.
        </p>
        {raw}
      </>
    );
  }
  return (
    <section class="ekphrasis-group" data-path={field.id}>
      <div class="ekphrasis-group-body">
        <button type="button" onClick={() => setShowRaw(!showRaw)}>
          {showRaw ? "Show composition fields" : "Show raw values"}
        </button>
        {showRaw ? (
          raw
        ) : (
          <SlotFields
            composition={loaded.composition}
            declaration={declaration}
            field={field}
            rows={rows}
            readOnly={readOnly || field.lock !== null}
            refresh={async () => {
              const next = loadComposition(await loadCompositionSource(link), declaration);
              if (
                next.template !== loaded.composition.template ||
                JSON.stringify(next.slots) !== JSON.stringify(loaded.composition.slots) ||
                next.tokens.source !== loaded.composition.tokens.source
              ) {
                setLoaded({ composition: next });
                throw new Error("The template changed. Review the fields before copying again.");
              }
            }}
          />
        )}
      </div>
    </section>
  );
}

function SlotFields({
  composition,
  declaration,
  field,
  rows,
  readOnly,
  refresh,
}: {
  readonly composition: Composition;
  readonly declaration: CompositionDeclaration;
  readonly field: SequenceField;
  readonly rows: ReadonlyMap<string, ValueRow>;
  readonly readOnly: boolean;
  readonly refresh: () => Promise<void>;
}): JSX.Element {
  const { editAll, paintIcon } = useFormContext();
  const controlsId = useId();
  const [copied, setCopied] = useState<{ slot: string; value: string } | null>(null);
  const [message, setMessage] = useState("");
  const [drafts, setDrafts] = useState<ReadonlyMap<string, string>>(new Map());
  const slots = new Map(composition.slots.map((slot) => [slot.id, slot]));
  const order = [
    ...composition.used,
    ...composition.slots.map((slot) => slot.id).filter((id) => !composition.used.includes(id)),
  ];
  const values = new Map(order.map((id) => [id, drafts.get(id) ?? text(rows.get(id)?.text) ?? ""]));
  const result = compose(composition, values);
  const save = (id: string, value: string): void => {
    const row = rows.get(id);
    const index = field.items.length;
    const path = [...field.path, index];
    const edits: readonly Commit[] =
      row === undefined
        ? value.trim()
          ? [
              { path: [...path, declaration.valueId], value: id },
              { path: [...path, declaration.valueText], value },
            ]
          : []
        : !value.trim()
          ? [{ kind: "remove-item", path: [...field.path, row.index] }]
          : value === text(row.text)
            ? []
            : [{ path: row.text.path, value }];
    if (edits.length !== 0 && !editAll(edits)) {
      setMessage("The value could not be saved. Check the source before retrying.");
      return;
    }
    setDrafts((previous) => {
      const updated = new Map(previous);
      updated.delete(id);
      return updated;
    });
  };
  const copy = async (
    view: (Window & typeof globalThis) | null,
    slot: string | null,
    value: string,
    label: string,
  ): Promise<void> => {
    setCopied(null);
    setMessage("");
    try {
      if (!view?.navigator.clipboard) throw new Error("The clipboard is unavailable.");
      if (slot === null) {
        await copyComposition(view, value, refresh);
      } else {
        await view.navigator.clipboard.writeText(value);
      }
      if (slot !== null) setCopied({ slot, value });
      setMessage(slot === null ? "Copied." : `Copied ${label}.`);
    } catch (error: unknown) {
      setMessage(`Could not copy. ${problem(error)}`);
    }
  };
  return (
    <>
      {order.map((id, index) => {
        const slot = slots.get(id)!;
        const label = id.replace(/[-_]/g, " ");
        const inputId = `${controlsId}-${index}`;
        const value = values.get(id) ?? "";
        const wasCopied = copied?.slot === id && copied.value === value;
        const copyLabel = `Copy ${label} field`;
        return (
          <div class="ekphrasis-field" key={id}>
            <div class="ekphrasis-field-label">
              <label for={inputId}>
                {label}
                {slot.required ? " *" : ""}
              </label>
              <button
                type="button"
                class="clickable-icon ekphrasis-composition-copy"
                aria-label={copyLabel}
                title={wasCopied ? "Copied" : copyLabel}
                disabled={!value.trim()}
                onClick={(event) =>
                  void copy(event.currentTarget.ownerDocument.defaultView, id, value, label)
                }
              >
                <Icon
                  icon={wasCopied ? "check" : "copy"}
                  class="ekphrasis-field-icon"
                  paint={paintIcon}
                />
              </button>
            </div>
            <textarea
              id={inputId}
              class="ekphrasis-control"
              rows={3}
              value={value}
              aria-required={slot.required}
              readOnly={readOnly || !!rows.get(id)?.text.lock}
              title={slot.description}
              onInput={(event) => {
                const value = event.currentTarget.value;
                setDrafts((previous) => new Map(previous).set(id, value));
                setCopied(null);
                setMessage("");
              }}
              onBlur={(event) => {
                if (drafts.has(id)) save(id, event.currentTarget.value);
              }}
            />
          </div>
        );
      })}
      <button
        type="button"
        disabled={result.missing.length !== 0}
        onClick={(event) =>
          void copy(
            event.currentTarget.ownerDocument.defaultView,
            null,
            result.text,
            declaration.copyLabel,
          )
        }
      >
        {declaration.copyLabel}
      </button>
      {result.missing.length !== 0 && (
        <p>Fill {result.missing.map((id) => id.replace(/[-_]/g, " ")).join(", ")} to copy.</p>
      )}
      <span role="status">{message}</span>
    </>
  );
}

/** Begins the clipboard write in the click handler while the linked source is checked. */
async function copyComposition(
  view: Window & typeof globalThis,
  text: string,
  refresh: () => Promise<void>,
): Promise<void> {
  const { clipboard } = view.navigator;
  if (typeof view.ClipboardItem !== "function" || typeof clipboard.write !== "function") {
    await refresh();
    await clipboard.writeText(text);
    return;
  }
  const content = refresh().then(() => new view.Blob([text], { type: "text/plain" }));
  const write = (async () => {
    await clipboard.write([new view.ClipboardItem({ "text/plain": content })]);
  })();
  await Promise.all([content, write]);
}

function problem(error: unknown): string {
  return error instanceof Error ? error.message : "The composition could not be loaded.";
}
