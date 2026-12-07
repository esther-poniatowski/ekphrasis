/**
 * Public interface of the domain layer.
 *
 * The domain layer depends on no other layer and on no host API. Its only library is the read
 * package of Anagraphe, `@anagraphe/read`, which owns the grammar of field paths, logical targets
 * and record identifiers; the domain imports these readings from the package, and exports none.
 */
export * from "./model";
export * from "./files/vault-paths";
export * from "./binding/binding";
export { GlobPattern, globDefect, type GlobDefect } from "./binding/glob";
export { readModeline } from "./binding/modeline";
export {
  parseSchemaIdentifier,
  readSchemaDeclaration,
  readSchemaField,
  type SchemaIdentifier,
  type SchemaFieldDeclaration,
} from "./binding/schema-field";
export {
  readSchemaRegistry,
  SUPPORTED_REGISTRY_VERSIONS,
  type RegistryDefect,
  type RegistryReading,
  type SchemaRegistry,
} from "./binding/registry";
export * from "./schema/json";
export { collectReferences, parseReference } from "./schema/reference";
export * from "./schema/schema-set";
export { SchemaView, type PropertySchema } from "./schema/schema-view";
export { DEFAULT_BINDING_KEY, declaredContract, isBindingKey } from "./schema/binding-key";
export { instanceSkeleton } from "./creation/instance-skeleton";
export * from "./form/kinds";
export * from "./form/model";
export { buildFormModel } from "./form/builder";
export { fieldChain } from "./form/navigation";
export {
  buildOutline,
  entryName,
  fieldTrail,
  restrictToIssues,
  searchOutline,
  type OutlineEntry,
  type OutlineMatch,
} from "./form/outline";
export { placeField } from "./form/templates";
export { ItemIdentities, type ItemChange, type SequenceIdentifiers } from "./form/item-identities";
export * from "./edit/scalar-style";
export * from "./edit/source-edit";
export { valueFromText } from "./edit/input-value";
export { expectedTree, sameContent, type CommitEffect } from "./edit/expected-tree";
export {
  planCommit,
  REFUSALS,
  type Commit,
  type CommitPlan,
  type EntryRemoval,
  type ItemInsertion,
  type ItemMove,
  type ItemRemoval,
  type ScalarCommit,
  type SequenceChange,
} from "./edit/commit-plan";
export { planAlternativeSwitch, type AlternativeSwitch } from "./edit/alternative-switch";
export {
  validatorDocuments,
  documentUri,
  type ValidatorDocument,
} from "./schema/validator-documents";
export { UnfilledValues } from "./validation/unfilled";
export { InstanceData, instanceValue, pruneUnfilled } from "./validation/instance-data";
export {
  dominantMark,
  IssueIndex,
  issue,
  MARK_ORDER,
  markOf,
  MISSING_MESSAGE,
  type Issue,
  type IssueMark,
  type IssueOrigin,
  type IssuePlace,
  type Severity,
} from "./validation/issues";
export { isJsonPointer, locateFinding } from "./validation/finding-location";
export {
  issuesFromValidatorErrors,
  pathOfPointer,
  type ValidatorError,
} from "./validation/validator-errors";
export {
  NO_HOST,
  parseDeclaration,
  RuleDeclarationError,
  type Checker,
  type CheckerEnvironment,
  type Constraint,
  type RuleDeclaration,
} from "./validation/rules/declaration";
export { ConstraintIndex } from "./validation/constraints";
export { checkRules, PREDEFINED_CHECKERS, type RuleReport } from "./validation/rules/run";
export { undeclaredRequirements } from "./validation/undeclared-requirements";
export { admittedUnfilledValues } from "./validation/admitted-unfilled";
export { compositionConflicts } from "./validation/composition-conflicts";
export {
  FieldLinkError,
  fieldLinkOfLinktext,
  fieldLinkOfQuery,
  fieldLinkOfUri,
  fieldOfFollowedSubpath,
  fieldOfSubpath,
  LINK_ACTION,
  LINK_PARAMETERS,
  parseFieldLink,
  printIdentifierUri,
  printSubpath,
  type FieldLink,
  type RecordTarget,
} from "./links/field-link";
export {
  identifierDeclaration,
  identifierDefects,
  readIdentifier,
  type IdentifierDeclaration,
} from "./links/record-identifier";
export { IdentifierIndex, type IdentifierResolution } from "./links/identifier-index";
export { readLogicalTarget, type LogicalTarget } from "./links/logical-target";
export {
  entryIdentifiers,
  referenceDeclaration,
  referenceDefects,
  referenceOf,
  unknownEntryMessage,
  type EntryReference,
  type ReferenceDeclaration,
  type ReferenceEntries,
} from "./links/entry-reference";
export { EntryIndex } from "./links/entry-index";
export {
  completionInsertion,
  destinationText,
  fieldPathCompletions,
  subpathQueryAt,
  type CompletionInsertion,
  type FieldPathCompletion,
  type SubpathQuery,
} from "./links/link-completion";
