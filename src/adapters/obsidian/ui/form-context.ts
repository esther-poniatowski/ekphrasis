/**
 * Context shared by the components of one form: the registry of controls, the commits of values
 * and of structural edits, the confirmation of a loss of values, the commit delay, the reasons of
 * the refused commits, the issues of validation, the constraints of the conditional rules, the
 * absent fields that the schema admits, the folded state of the sections, the shown instructions,
 * the rendering of values, the painter of icons, the entries that references may name, the records
 * that logical targets name, and the move of the form to a field.
 */
import { createContext } from "preact";
import { useContext } from "preact/hooks";
import type {
  GraphPresentationOverride,
  CheckerContext,
  ChoiceScope,
  ReferenceLookup,
  TargetLookup,
  TargetChoices,
} from "../../../application";
import type {
  JsonValue,
  Commit,
  ConstraintIndex,
  Field,
  FieldAdmission,
  IssueIndex,
  RecordLinks,
  ScalarValue,
  YamlPath,
} from "../../../domain";
import type { ControlRegistry } from "./control-registry";
import type { FoldState } from "./fold-state";
import type { HelpState } from "./help-state";
import type { IconPainter } from "./icon";
import type { OptionalFieldState } from "./optional-field-state";
import type { RenderScheduler } from "./rendering/render-queue";
import type { ValueRenderer } from "./rendering/value-renderer";

/** Switch of alternative waiting for a confirmation, since it would remove filled values. */
export interface LossRequest {
  /** Title of the chosen alternative. */
  readonly alternative: string;
  /** Labels of the fields whose values would be removed. */
  readonly fields: readonly string[];
}

export interface FormContextValue {
  readonly draftScopes?: (field: Field) => Promise<readonly ChoiceScope[] | null>;
  readonly fieldContexts?: readonly CheckerContext[];
  readonly registry: ControlRegistry;
  readonly choicesFor?: (field: Field) => readonly Field[];
  readonly links?: ReadonlyMap<string, RecordLinks>;
  /** Commits `value` at the field of path `path`; the value `null` clears the field. */
  readonly commit: (path: YamlPath, value: ScalarValue) => void;
  /** Commits a structural edit: an item inserted, removed or moved, or an entry removed. */
  readonly edit: (commit: Commit) => void;
  /**
   * Commits the structural edits `commits` as one change, written only when every edit is, and
   * returns whether the text now holds them.
   */
  readonly editAll: (commits: readonly Commit[]) => boolean;
  /** Asks the author to confirm `request`, resolved to `true` when the author confirms. */
  readonly confirmLoss: (request: LossRequest) => Promise<boolean>;
  /** Pause of typing, in milliseconds, after which a text control commits. */
  readonly commitDelay: number;
  /** Reasons of the refused commits, by printed field path. */
  readonly errors: ReadonlyMap<string, string>;
  /** Issues of the instance, placed at their fields. */
  readonly issues: IssueIndex;
  /** Fields required or forbidden by the conditional rules under the current values. */
  readonly constraints: ConstraintIndex;
  /** Absent fields in which the schema admits a value under the current values. */
  readonly admission: FieldAdmission;
  readonly folds: FoldState;
  readonly help: HelpState;
  /** Absent optional fields selected as drafts in the open instance. */
  readonly optionalFields: OptionalFieldState;
  /** Renderer of the values of kind `markdown`, `markdown-line` and `latex`. */
  readonly renderer: ValueRenderer;
  /** Scheduler of the renderings, which renders the visible values first. */
  readonly scheduler: RenderScheduler;
  /** Painter of the icons of the field kinds. */
  readonly paintIcon: IconPainter;
  /** Entries of the records of the vault that a field of kind `reference` may name. */
  readonly references: ReferenceLookup;
  /** Files of the records of the vault that a logical target names. */
  readonly targets: TargetLookup;
  readonly targetChoices?: (
    contracts: readonly string[],
    scopes?: Parameters<TargetChoices>[2],
  ) => ReturnType<TargetChoices>;
  readonly loadCompositionSource?: (link: string) => Promise<JsonValue>;
  /** Safe vault-local visual overrides for producer graph-presentation profiles. */
  readonly graphPresentationOverrides: readonly GraphPresentationOverride[];
  /** Moves the form to the field at `path`, unfolding the sections containing it. */
  readonly reveal: (path: YamlPath) => void;
}

export const FormContext = createContext<FormContextValue | null>(null);

export function useFormContext(): FormContextValue {
  const value = useContext(FormContext);
  if (value === null) throw new Error("A field component was rendered outside a form.");
  return value;
}
