import { readTarget, type Target } from "@anagraphe/read";
import type { JSX } from "preact";
import type { TargetDestination } from "../../../application";
import { instanceValue, type Field } from "../../../domain";
import { useFormContext } from "./form-context";

export type TargetLink =
  | { readonly status: "link"; readonly href: string }
  | { readonly status: "unverified" | "unresolved"; readonly reason: string };

/** Follow a logical target without changing the mapping that holds it. */
export function LogicalTargetLink({ field }: { readonly field: Field }): JSX.Element | null {
  if (!("logicalTarget" in field) || !field.logicalTarget || field.node === null || field.unfilled)
    return null;
  const reading = readTarget(instanceValue(field.node));
  if (!reading.ok) return null;
  return <RecordLink target={reading.target} label={field.logicalTarget.label ?? "Open"} />;
}

/** Resolve a stored or derived address through the same live record index. */
export function RecordLink({
  target,
  label,
}: {
  readonly target: Target;
  readonly label: string;
}): JSX.Element | null {
  const { targets, renderer } = useFormContext();
  const destination = targets(target);
  if (destination === null) return null;

  const link = destinationLink(destination);
  if (link.status !== "link") {
    return (
      <span title={link.reason} aria-label={link.reason}>
        Link unavailable
      </span>
    );
  }
  const { id, unit } = target;
  const destinationName = unit === undefined ? "record " + id : "unit " + unit + " in " + id;
  return (
    <a
      class="internal-link"
      href={link.href}
      aria-label={label + " · " + destinationName}
      onClick={(event) => {
        event.preventDefault();
        renderer.follow(link.href, event.metaKey || event.ctrlKey);
      }}
    >
      {label}
    </a>
  );
}

/** Form link whose logical target leads to `destination`. */
export function destinationLink(destination: TargetDestination): TargetLink {
  switch (destination.status) {
    case "found":
      return { status: "link", href: `${destination.path}${destination.subpath}` };
    case "unverified":
      return {
        status: "unverified",
        reason: `The target names the repository ${destination.repository}, whose records the vault does not hold, so it is not verified.`,
      };
    case "repository":
      return { status: "unresolved", reason: "The target names the vault itself, and no record." };
    case "duplicate":
      return {
        status: "unresolved",
        reason: `The identifier ${destination.identifier} is declared by several files: ${destination.paths.join(", ")}.`,
      };
    case "unknown":
      return {
        status: "unresolved",
        reason:
          destination.cause === undefined
            ? `No record of the vault declares the identifier ${destination.identifier}.`
            : `No record of the vault declares the identifier ${destination.identifier}, and ${destination.cause}.`,
      };
    case "retired":
      return {
        status: "unresolved",
        reason: `The identifier ${destination.identifier} is retired, and no record of the vault holds its successor.`,
      };
    case "unknown-unit":
      return {
        status: "unresolved",
        reason: `The record ${destination.path} holds no unit ${destination.unit}.`,
      };
    case "ambiguous-unit":
      return {
        status: "unresolved",
        reason: `The record ${destination.path} holds several units ${destination.unit}.`,
      };
  }
}
