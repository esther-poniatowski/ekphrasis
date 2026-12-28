/** Project declared edges onto the existing records, preserving each joint set of sources. */
import { readTarget } from "@anagraphe/read";
import { instanceValue } from "../validation/instance-data";
import type { Field, MappingField } from "./model";
import { entryName } from "./outline";

interface Endpoint {
  readonly label: string;
  readonly local?: LocalNode;
}

interface LocalNode {
  readonly record: Field;
  readonly identifier: Field;
}

export interface LinkRow {
  readonly record: MappingField;
  readonly label: string;
  readonly sources: readonly Endpoint[];
  readonly target: Endpoint;
  readonly relation: string;
  readonly condition: string;
}

export interface RecordLinks {
  readonly incoming: readonly LinkRow[];
  readonly outgoing: readonly LinkRow[];
}

/** Find the declared fields of a record, including references inside annotated list entries. */
function fields(field: Field): Field[] {
  if ("children" in field) return field.children.flatMap(fields);
  if ("items" in field) return field.items.flatMap(fields);
  return [field];
}

/** An external address must never acquire a local link merely because its unit name matches. */
function endpoint(field: Field, nodes: ReadonlyMap<string, LocalNode | null>): Endpoint {
  if ("value" in field && typeof field.value === "string") {
    const label = field.value;
    const local = field.targetReference?.local.includes(label) && nodes.get(label);
    return local ? { label, local } : { label };
  }
  const address = field.node && readTarget(instanceValue(field.node));
  if (!address?.ok) return { label: "—" };
  const { repository, id, unit } = address.target;
  return { label: (repository ? repository + "/" : "") + id + "#" + unit };
}

/** Build the two directions of navigation once per form. Ambiguous units receive no links. */
export function recordLinks(root: Field): ReadonlyMap<string, RecordLinks> {
  const index = new Map<string, { incoming: LinkRow[]; outgoing: LinkRow[] }>();
  const nodes = new Map<string, LocalNode | null>();
  if (!("children" in root)) return index;
  const collections = root.children.filter((field) => field.kind === "records");
  for (const collection of collections) {
    if (collection.graphRole !== "nodes" || !("items" in collection)) continue;
    for (const item of collection.items) {
      const id = fields(item).find((field) => field.graphRole === "node-id");
      if (!id || !("value" in id) || typeof id.value !== "string" || !id.value) continue;
      nodes.set(id.value, nodes.has(id.value) ? null : { record: item, identifier: id });
    }
  }
  for (const node of nodes.values()) {
    if (node) index.set(node.record.uid, { incoming: [], outgoing: [] });
  }
  for (const collection of collections) {
    if (collection.graphRole !== "edges" || !("items" in collection)) continue;
    for (const record of collection.items) {
      if (!("children" in record)) continue;
      const values = fields(record);
      const sources = values.filter((field) => field.graphRole === "edge-source");
      const targets = values.filter((field) => field.graphRole === "edge-target");
      if (targets.length !== 1 || !targets[0]) continue;
      const text = (role: string): string => {
        const field = values.find((value) => value.graphRole === role);
        return field && "value" in field && typeof field.value === "string" ? field.value : "";
      };
      const row: LinkRow = {
        record,
        label: entryName(record),
        sources: sources.map((field) => endpoint(field, nodes)),
        target: endpoint(targets[0], nodes),
        relation: text("edge-kind"),
        condition: text("edge-label"),
      };
      if (row.target.local) index.get(row.target.local.record.uid)?.incoming.push(row);
      for (const source of new Set(row.sources.map((part) => part.local))) {
        if (source) index.get(source.record.uid)?.outgoing.push(row);
      }
    }
  }
  return index;
}
