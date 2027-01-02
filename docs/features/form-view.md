---
tags:
  - feature
index: "[Features](docs/features/_index.md)"
aliases:
  - Form view
---
# Form view

An instance bound to a schema is displayed by the form view as a form, in which each field is filled in place. Each edit is committed to the file without a submission step, as specified for [saving](saving.md).

## Layout

In an editable form, the properties stated in the record and every property required by the schema are displayed initially. An absent field is also displayed when a current conditional rule requires it, or when an issue lies at it or within it. All displayed properties follow schema order. The remaining optional properties stay available through *+ Add a field*, except those that the current values [exclude](#^conditional-selector). Selecting an optional property displays a draft control without changing the file. The property is written by its first committed value. An uncommitted property is removed by the action *Discard*, together with every nested draft in that branch. A revealed property stays a draft until it is discarded: clearing its committed value removes its key, while the empty control stays in the form with *Discard*. ^optional-drafts

An optional property present in the file carries the action *Remove*, beside its control or in the heading of its section. The key is removed with its whole value by this action, as specified for [removed fields](saving.md#^removed-fields), so a toggle and a collection can leave the file as a text can. The removed property then leaves the form, even when the author had revealed it, and returns to *+ Add a field* unless the current values [exclude](#^conditional-selector) it. A property required by the schema or by a current [conditional rule](#^conditional-controls), and a locked property, carry no such action. The alternatives are compared in the [decision on optional field removal](../adr/optional-field-removal.md).

Three contexts modify this initial display. First, a read-only form offers no optional-property selector. Second, moving from the outline or the issue summary reveals the selected field and its hidden ancestors. Third, a table retains every declared column. All rows share the same column structure.

The form header states the title and the instructions of the form, when the schema declares them, then the schema binding. When run context is supplied by an external checker, its label and value are stated next in the header, followed by its explanation and the properties that the checker states, each under its name, when present. For example, the completion target applied to a partial record can be stated by a scoped research checker. This context appears even when the checker reports no issue, and it remains visually separate from the validation summary.

Each displayed field occupies one concise row, as the properties of a note do in Obsidian, with three parts:

- the label, opened by the [icon of the kind](#^kind-icons) of the field, followed by its name in bold. A formula between single dollar signs in the name renders inline through the math renderer of Obsidian. The name is taken from the keyword `title` or else from the key, and marked when the schema requires the field, or when a [conditional rule](#^conditional-controls) requires it under the current values, or when a current issue reports it as missing. A declared property without a title displays its key with underscores and hyphens read as spaces, as *empty hint* for `empty_hint`. A key admitted by a pattern, such as an identifier, displays as written. The help button of the field closes the label on its right, so the help buttons of the rows align;
- the control of its [kind](field-kinds.md), in the remaining width of the row;
- a status marker, a bar at the left of the control, showing whether the field is missing, invalid or holding a warning. The bar lies in the gap between the label and the control, so it never moves the control.

Every control holding text takes one font size and one appearance, in a row as in a cell. The font size is that of the inputs of Obsidian, set by the variable `--font-ui-small` of the theme. The appearance is that of the form fields of the theme: a fill, white in the light theme, a gray border and rounded corners. The rule covers the inputs, the multi-line inputs, the dropdowns and the rendered values. A single-line control takes the height of an input of Obsidian, and the name of its label stands level with its first line. A dropdown draws its arrow inside its own frame, so it takes the width and the height of the other controls.

The icon of each kind is drawn from the Lucide set bundled with Obsidian. Where Obsidian gives a property type an icon, the kind closest to that type takes the same icon: ^kind-icons

| Kind | Icon | Property type of Obsidian with this icon |
| --- | --- | --- |
| `label` | `whole-word` | None |
| `text` | `text` | Text |
| `markdown-line` | `letter-text` | None |
| `markdown` | `pilcrow` | None |
| `latex` | `sigma` | None |
| `number` | `binary` | Number |
| `boolean` | `check-square` | Checkbox |
| `choice` | `circle-dot` | None |
| `date` | `calendar` | Date |
| `duration` | `timer` | None |
| `reference` | `crosshair` | None |
| `target-reference` | `link` | None |
| `choices` | `list-checks` | None |
| `list` | `list` | List |
| `group` | `braces` | None |
| `graph` | `waypoints` | None |
| `table` | `table` | None |
| `tree` | `git-fork` | None |
| `keyed-table` | `table-properties` | None |
| `records` | `layers` | None |
| `keyed-records` | `key-round` | None |
| `alternatives` | `split` | None |

A group opens a section headed by its label. An item of a sequence is headed by its position, followed by the name that the [outline](outline.md) gives to the item, such as `#2 wrong-sign`, so a folded item stays recognizable. A name longer than two lines is cut, and its tooltip displays it whole. The fields of the group are indented under that heading, along a light vertical guide that marks the extent of the group. The heading takes the columns of the row of a field, without a line under it: its icon and its name align with those of the fields at the same depth, and its help button stands in line with theirs. The guide takes the colour of the indentation guides of Obsidian at half their strength, and their full colour while the pointer is over the group. Each group and each collection can be collapsed and expanded. The button in the margin at the left of its heading folds it alone, and the guide runs down from under that button. Every section can be folded or unfolded at once by the commands *Collapse all* and *Expand all*, or by the two buttons of the same names in the header of the view. These buttons display in the form view only. The sections folded when the form opens are fixed by the keyword `x-collapsed` of the schema.

Each item of a sequence carries two buttons moving it one position up or down, and a button removing it. Each entry of a mapping keyed by identifiers carries a button removing it. An item, a row or an entry is added by a button below each collection. That button also shows that a collection is empty, so an empty collection displays no message. The new entry displays as a draft until a value is committed inside it, as specified for [saving](saving.md#^structural-edits). The layout thereby satisfies the [requirement on visible structure](../requirements.md#^visible-structure).

## Text and focus

The text of the form can be selected and copied, including the labels, the schema path and the messages. When the author returns to the view, the focus returns to the field that held it last, unless the click that returns to the view focuses another field.

## Instructions and examples

The instructions and the examples of a field, declared by the [keywords of the schema](schemas.md#^field-keywords), are displayed by a help button at the right of its label. They appear in the row below that label and its control, so the control keeps its place. A second click hides them, so the form stays compact while the author needs no help, as the [requirement on instructions on demand](../requirements.md#^instructions-on-demand) demands. The button responds to a click, and to the keys `Enter` and `Space` while it holds the focus. The button ignores hover, since touch devices have no hover. A field carries the button when its schema declares the keyword `description` or `examples`, or when an admitted value of the field carries a description. The instructions are rendered as Markdown. The descriptions of the admitted values of a field of kind `choice` or `choices` follow them under *Options*, in two columns: the title and the value of each option, then its description, so the descriptions start on one column. They display on demand rather than always. The examples come last, each written as in the file. The button shows the information icon, distinct from the circled question mark of a locked value. Three places carry the button besides the label of a scalar field: ^option-descriptions

- the heading of a group or a collection, whose instructions display below the heading, also while the section is folded;
- the header of each column of a table, whose instructions display above the table under the name of the column, since the cells of a column share them. The button stands apart from the name of the column;
- the title of the form, for the instructions of the root schema.

The instructions of every field show at once through the button with the information icon in the header of the view, or through the command *Show all instructions*. Once every instruction is shown, the same button hides them all, as does the command *Hide all instructions*. The button displays in the form view only, and is marked as active while every instruction is shown. The folding of the sections stays unchanged: the instructions of a folded group display below its heading, and those of its fields display once it unfolds. A help button still shows or hides the instructions of its own field afterwards.

An empty control displays the first example as placeholder text, after the mark `—` of an [unfilled value](#^unfilled-display).

## Rendered values

The value of a field of kind `markdown-line`, `markdown` or `latex` is displayed rendered as in a note, as the [requirement on rendered content](../requirements.md#^rendered-content) demands. A click on the rendered value opens the control on the text of the value, and leaving the control renders the value again. The focus reached by the keyboard opens the control as a click does. The values render through the renderers of Obsidian, as the decision on [field rendering](../adr/field-rendering.md) records. Therefore, links, callouts and formulas display as in any note. A value of kind `markdown-line` displays inline, and a value of kind `latex` as a display formula. The formula is centred in its control or its cell, unless the keyword `x-align` of its schema sets it on the left. Three cases depart from the click that opens the control:

- an empty value displays its control at once, with its placeholder;
- a read-only value, locked or disabled, displays rendered, and a click on it opens no control;
- a click on a link of the rendered value follows the link, and an internal link opens its note, resolved from the folder of the instance.

Each rendering blocks input for a few milliseconds, so the values of a long instance render in batches. The values that enter the visible area render first, in the order of the form, and the other values follow. A batch renders at most fifteen values, and ends earlier once 40 ms have elapsed. Therefore, a batch of long values stays under 50 ms, since the browser counts a longer task as blocking input. Between two batches, the form yields to input. Until its rendering runs, a value displays as its plain text. A batch longer than 50 ms is reported in the developer console, with its number of values. ^batched-rendering

## Unfilled values

An absent field or a field holding an [unfilled value](schemas.md#^unfilled-values) displays an empty control. The empty state of each control is marked by the sign `—`, except for the checkboxes of a field of kind `choices` and for the selector of addresses. ^unfilled-display

- a text control displays `—` as placeholder text, followed by the first example of the field when the field has one, and otherwise by the expected form for a field of kind `date` or `duration`;
- a dropdown selects its empty option, labelled `—`, and lists no unfilled value among its options;
- a toggle has no empty state, so it displays turned off and followed by `—`. Its key leaves the file through the action *Remove*.

A null answer displays as `null`. In a dropdown, this answer has a separate option. In other controls, the action *Set null* is offered when the field declares null as a possible value. The author must confirm before a filled collection is replaced. To clear the answer, use the action *Clear* or select `—` in the dropdown. The [rules for cleared values](saving.md#^cleared-values) apply.

## Issues

Each missing or invalid field is highlighted, and its messages display below its control. Missing fields and invalid fields take different colours, so an author can finish filling before correcting. A missing field takes the accent colour of the required marker, and an invalid value the colour of errors. A group containing an issue carries the number of its issues in its heading, so a collapsed group still signals its issues. The [outline](outline.md) marks the same fields.

The issues of the instance are summarized at the top of the form, in a box titled *Validation*, written in the colour of errors. The box holds one line for each mark of issue present: missing fields, invalid values, then warnings. Each line opens with the count of its issues, such as `3 missing fields`, and names each field holding an issue of that kind. A click on a name moves the form to its field, as a click on an entry of the [outline](outline.md) does. Several fields can share one label, so a field is named by the trail of the names from the top of the form, such as `rows › bob › name`, with each item named as in the outline. Under these lines, the box lists each issue whose path designates no field of the form, with its path. Such an issue concerns the root, or a required property absent from the properties of its group. The same property is also reported as a defect of the schema. This box and the box of schema defects align the start of their messages after the longest path.

## Conditional rules

Two rules of [validation](validation.md) also act on the controls: `required-when` and `forbidden-when`. Therefore, the author sees which fields the current values require or forbid, without discovering the rules by trial. Each rule acts while its condition holds under the current values: ^conditional-controls

- an absent field required by a rule `required-when` appears automatically and is marked as required, like a field required by the schema. If the rule ceases to apply before a value is committed, the field disappears again. A field stays visible once it holds a committed value;
- an unfilled field forbidden by a rule `forbidden-when` is disabled and greyed, together with the fields inside it. A note below the field states the condition, such as *This field stays unfilled while `aim` equals `description`.*

When a forbidden field still holds a value, the field stays editable, since a disabled control cannot clear its value. Its issue displays below its control, in the colour of its severity. Once its value is cleared, the field is disabled. The standard keywords `if`, `then`, `else` and `dependentRequired` change no displayed control: their conditions are reported as issues only. They do change the selector of absent fields.

The selector *+ Add a field* offers an absent optional field only while the current values let the field hold a value. The selector is computed again after each commit, so a field enters or leaves it as soon as an edit changes the condition. Three declarations exclude a field from the selector: ^conditional-selector

- the schema `false`, applied to the field or to a group containing it, such as `findings: false` in a branch `else`, or `additionalProperties: false` in a branch that does not declare the field;
- a rule `forbidden-when` whose condition holds, for the field or for a group containing it;
- a constraint on the containing mapping that forbids the key by its presence alone. For example, `not: {required: [repository]}` excludes `repository`. Under `not`, an `anyOf` of such constraints excludes each named key separately.

The conditions of the schema are read by the validator, so the selector offers no field that the validator then reports as one that must stay unfilled. A field stays offered when a constraint depends on its value or on a combination of keys. For example, `not: {required: [a, b]}` leaves both keys available. A field also stays offered when only one alternative of a `oneOf` or of an `anyOf` excludes it. An exclusion removes no displayed field: a field holding a value stays editable and removable, with its message, and a revealed draft stays until it is discarded.

## Locked values

A field stays read-only when its schema, an applicable layer of its composed schema, or an ancestor schema declares `readOnly: true`. An ancestor declaration locks every descendant. A circled question mark follows the label and explains that the schema prevents the form from changing the value.

A field can also display a value written elsewhere in the file: a value reached through an alias, such as `*nominal`, or merged from another mapping by the key `<<`. The text of such a value lies at its anchor, outside the field. Therefore, the field stays read-only, and the circled question mark reveals where the value is edited: at its anchor, or in the merged mapping.

## Keys outside the schema

A key present in the file and absent from the schema displays as YAML text in a read-only area at the end of its group. Such a key can be edited in the source view only. When the schema forbids additional properties, the key also raises an issue.

## Schema defects

Schema defects are reported at the top of the form. If `x-kind` names an unknown kind, the kind is derived from the other keywords. The following defects are also reported:

- a malformed rule declaration;
- a schema refused by the validator;
- a required property absent from the properties of its group, of the schemas that its group composes, and of the alternatives of its group, since the form displays no field for it. The property may be required by a rule `required-when`, or by a keyword `required` or `dependentRequired` applying to the group, such as one inside a branch `then`;
- a value of the keyword `x-unfilled` enumerated by a field, through `enum`, `const` or a `oneOf` of `const` values, since the form displays that value as an empty control;
- a conflict between the schemas [composed](schemas.md#^composition) for one field, such as disjoint types, disjoint admitted values or alternatives declared by several `oneOf`;
- an impossible path in a built-in rule, such as a `unique-by` key absent from a closed item schema. The check covers paths within the current record;
- a declared kind incompatible with the field type, or a presentation keyword outside its scope, such as `x-list-layout` on a string;
- a malformed or unknown value of the keywords `x-composition`, `x-tree-role`, `x-graph-role`, `x-unit-choices`, `x-target-collections`, `x-target-records`, `x-reference` or `x-identifier`;
- a blank label or a repeated label within a group or selector. The form compares the displayed text, including labels derived from keys.

The schema is checked even for an empty sequence. The path of a defect uses `[*]` for sequence items and `*` for mapping entries.

The form cannot open if a schema file is missing or malformed. An unresolved `$ref` also prevents the form from opening. The schema path and the reason for the failure are displayed in the form view. The author can open the source view.

## Source view

The YAML text of the instance is displayed by the source view in an editor with YAML syntax highlighting, as the [requirement on source access](../requirements.md#^source-access) demands. To switch between the form view and the source view, two controls are available:

- a button in the header of the view;
- the command *Toggle form and source view*.

A pane in the source view stays in the source view when another file opens in it, as the user decided on 2026-10-20, so an author editing YAML text moves from file to file in that view. This rule holds for a source view chosen by the author. The source view displayed for a file bound to no schema, or after a failure of the form, ends with its file. A note opened in the pane replaces the view of ekphrasis, so the next YAML file opened there displays its form.

Both views edit the same file, so each view displays the edits of the other after a switch. When the text fails to parse, the form view displays the parse error with its line and its column, and offers to open the source view. A form displayed before the error stays visible under the error, as specified for [changes from outside](saving.md). The editor of the source view is supplied by ekphrasis, as the decision on the [source view](../adr/source-view.md) records.
