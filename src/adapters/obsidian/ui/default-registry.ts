/**
 * Registry holding the controls shipped with ekphrasis.
 */
import { ControlRegistry } from "./control-registry";
import { BooleanControl } from "./controls/boolean-control";
import { ChoiceControl } from "./controls/choice-control";
import { ChoicesControl } from "./controls/choices-control";
import { DateControl } from "./controls/date-control";
import { TargetReferenceControl } from "./controls/target-reference-control";
import { ReferenceControl } from "./controls/reference-control";
import { RenderedControl } from "./controls/rendered-control";
import { NumberControl, TextControl } from "./controls/text-control";
import { GroupSection } from "./sections/group-section";
import { GraphSection } from "./sections/graph-section";
import { KeyedRecordsSection } from "./sections/keyed-records-section";
import { SequenceSection } from "./sections/sequence-section";
import { KeyedTableSection, TableSection } from "./sections/table-section";
import { TreeSection } from "./sections/tree-section";

export function createDefaultRegistry(): ControlRegistry {
  return new ControlRegistry({
    scalar: TextControl,
    mapping: GroupSection,
    sequence: SequenceSection,
  })
    .registerScalar(["label", "text", "duration"], TextControl)
    .registerScalar(["date"], DateControl)
    .registerScalar(["reference"], ReferenceControl)
    .registerScalar(["target-reference"], TargetReferenceControl)
    .registerScalar(["markdown-line", "markdown", "latex"], RenderedControl)
    .registerScalar(["number"], NumberControl)
    .registerScalar(["boolean"], BooleanControl)
    .registerScalar(["choice"], ChoiceControl)
    .registerMapping(["group", "alternatives"], GroupSection)
    .registerMapping(["graph"], GraphSection)
    .registerMapping(["keyed-table"], KeyedTableSection)
    .registerMapping(["keyed-records"], KeyedRecordsSection)
    .registerSequence(["list", "records"], SequenceSection)
    .registerSequence(["table"], TableSection)
    .registerSequence(["tree"], TreeSection)
    .registerSequence(["choices"], ChoicesControl);
}
