/** Inline navigation through the existing form. A row is one record, even with several inputs. */
import type { JSX } from "preact";
import type { LinkRow, RecordLinks } from "../../../../domain";
import { useFormContext } from "../form-context";

export function LinkRows({
  links,
  current,
}: {
  readonly links: RecordLinks;
  readonly current: string;
}): JSX.Element | null {
  const { reveal, folds } = useFormContext();
  const endpoint = ({ label, local }: LinkRow["target"]) =>
    local && local.record.uid !== current ? (
      <button
        type="button"
        class="ekphrasis-field-link"
        onClick={() => reveal(local.identifier.path)}
      >
        {label}
      </button>
    ) : (
      label
    );
  const rows = (items: readonly LinkRow[]) =>
    items.map((row) => (
      <li key={row.record.uid}>
        <button
          type="button"
          class="ekphrasis-field-link"
          onClick={() => {
            folds.unfold([row.record.uid]);
            reveal(row.record.path);
          }}
        >
          {row.label}
        </button>
        {row.relation && (
          <span>
            {" · "}
            {row.relation}
          </span>
        )}
        <div>
          {row.sources.map((source, i) => (
            <span key={i}>
              {i > 0 && " + "}
              {endpoint(source)}
            </span>
          ))}
          {" → "}
          {endpoint(row.target)}
        </div>
        {row.condition && <div>{row.condition}</div>}
      </li>
    ));
  if (!links.incoming.length && !links.outgoing.length) return null;
  return (
    <div class="ekphrasis-record-links">
      {links.incoming.length > 0 && (
        <>
          <strong>Conclusion of</strong>
          <ul>{rows(links.incoming)}</ul>
        </>
      )}
      {links.outgoing.length > 0 && (
        <>
          <strong>Used in</strong>
          <ul>{rows(links.outgoing)}</ul>
        </>
      )}
    </div>
  );
}
