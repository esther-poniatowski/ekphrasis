/**
 * Text form of a logical target in the reference control: the label that the control displays,
 * the reading of a label typed by the user, and the state that the control reports for a value.
 *
 * A label writes a target as `repository / id#unit`, where the repository and the unit are
 * optional. A typed label lets the user cite a record of another repository, which the index of
 * the vault does not list among the choices.
 */
import { readTarget, type Target } from "@anagraphe/read";

const REPOSITORY_SEPARATOR = " / ";
const UNIT_SEPARATOR = "#";

/** The label of a target, as the control displays it and as the user may type it. */
export function labelOf(target: Target): string {
  const repository =
    target.repository === undefined ? "" : target.repository + REPOSITORY_SEPARATOR;
  const unit = target.unit === undefined ? "" : UNIT_SEPARATOR + target.unit;
  return repository + (target.id ?? "") + unit;
}

/**
 * The target that a typed label writes, or `null` when the text is no valid target.
 *
 * Examples: `criteria.set#check`, `obelos / criteria.obelos.claim-checks#stated-assumptions`.
 */
export function parseTargetLabel(text: string): Target | null {
  const trimmed = text.trim();
  if (trimmed === "") return null;
  const cut = trimmed.indexOf(REPOSITORY_SEPARATOR);
  const repository = cut < 0 ? undefined : trimmed.slice(0, cut).trim();
  const rest = cut < 0 ? trimmed : trimmed.slice(cut + REPOSITORY_SEPARATOR.length).trim();
  const hash = rest.indexOf(UNIT_SEPARATOR);
  const id = hash < 0 ? rest : rest.slice(0, hash);
  const unit = hash < 0 ? undefined : rest.slice(hash + UNIT_SEPARATOR.length);
  const value = {
    ...(repository === undefined ? {} : { repository }),
    ...(id === "" ? {} : { id }),
    ...(unit === undefined ? {} : { unit }),
  };
  const reading = readTarget(value);
  return reading.ok && reading.target.id !== undefined ? reading.target : null;
}

/** What the control reports for its current value. */
export type ReferenceState =
  | { readonly kind: "empty" }
  | { readonly kind: "resolved" }
  | { readonly kind: "unverified"; readonly repository: string }
  | { readonly kind: "invalid" };

/** The destination of a target, as far as the state of the control needs it. */
export interface DestinationStatus {
  readonly status: string;
  readonly repository?: string;
}

/**
 * The state of a value: a local unit, a target and its destination, or a written text.
 *
 * A target of another repository is unverified, not invalid: the index of the vault holds no
 * record of that repository, and the resolver of that repository checks the target.
 */
export function referenceState(
  current: string,
  local: readonly string[],
  destination: DestinationStatus | null,
  isTarget: boolean,
): ReferenceState {
  if (current === "") return { kind: "empty" };
  if (!isTarget) return local.includes(current) ? { kind: "resolved" } : { kind: "invalid" };
  if (destination === null || destination.status === "found") return { kind: "resolved" };
  if (destination.status === "unverified" && destination.repository !== undefined) {
    return { kind: "unverified", repository: destination.repository };
  }
  return { kind: "invalid" };
}
