---
tags:
  - feature
index: "[Features](docs/features/_index.md)"
aliases:
  - Field kinds
---
# Field kinds

Each field is filled through the control of its kind, as the [requirement on typed controls](../requirements.md#^typed-controls) demands. The kind of a field is declared by the keyword `x-kind` of its schema, or else derived from the standard keywords of that schema. A declared kind overrides the derived one, for instance to display a sequence of mappings with many scalar keys as collapsible groups instead of a table.

## Scalar kinds

A scalar kind holds one value per field:

| Kind | Value in the YAML file | Control | Derived from |
| --- | --- | --- | --- |
| `label` | One word, without spaces | Single-line input | `x-kind` only |
| `text` | One line of plain text | Single-line input | `type: string` |
| `markdown-line` | One line of inline Markdown | Single-line input, with a rendered display | `x-kind` only |
| `markdown` | Paragraphs of Markdown | Multi-line input, with a rendered display | `x-kind` only |
| `latex` | LaTeX formula, without delimiters | Single-line input, with a display formula aligned by the keyword `x-align` | `x-kind` only |
| `number` | Integer or decimal number | Single-line input with a decimal keyboard | `type: number` or `type: integer` |
| `boolean` | `true` or `false` | Toggle | `type: boolean` |
| `choice` | One of the admitted values | Dropdown | `enum`, `const`, or `oneOf` of `const` values |
| `date` | Calendar date written `YYYY-MM-DD` | Single-line input, with a button opening a calendar | `type: string` with `format: date` |
| `duration` | ISO 8601 duration, such as `PT1H30M` | Single-line input | `type: string` with `format: duration` |
| `reference` | Identifier of an entry of another record | Single-line input suggesting the entries found | `type: string` with a well-formed `x-reference` |
| `target-reference` | Text, or address of a record or of one of its units | Selector of addresses, with a [text mode](#text-or-address) when the field admits a text | `anyOf` of a string and an [Anagraphe target](links.md) requiring `id`, or `oneOf` of a string declaring `x-units` and a target requiring `id` and `unit` |

The input of the kinds `text`, `markdown-line` and `latex` wraps a long value onto several lines, and grows to show the whole value, so that the end of the value stays editable. A value on one line stays on one line in the file: the key `Enter` commits it instead of inserting a line break, and a line break pasted into the input becomes a space. A value already holding a line break, such as a block scalar written in the source, keeps its line breaks, so that an edit loses no line of it: the key `Enter` inserts a line break, and a pasted line break stays. The kind `markdown-line` still reports such a value, by its implicit rule below.

Two kinds carry an implicit rule. A value of kind `label` must be one word only, and a value of kind `markdown-line` must hold no line break. Both rules are checked by [validation](validation.md) like any declared rule. In a `oneOf` of `const` values, each value may carry a `title` and a `description`. The title is displayed in the dropdown, and the descriptions are listed on demand in the instructions of the field, as the [form view](form-view.md#^option-descriptions) specifies.

The kinds `date` and `duration` follow the keyword `format`, which also checks their values, as [validation](validation.md) states. Their input admits any text, so a partial or invalid value stays visible beside its issue. An empty input shows the expected form after the mark `—`: `YYYY-MM-DD` for a date, and `ISO 8601, such as PT1H30M` for a duration, unless the field has an example. The calendar of the platform is opened by the button beside a date. A date chosen there replaces the text of the input and commits at once, and the previous text is restored by the key `Cmd+Z`, `Ctrl+Z` outside macOS. Every other value of `format`, such as `date-time`, keeps the kind `text`. The variants of dates left open by the roadmap, such as partial dates and ranges, are outside these two kinds, as the [decision on date and duration kinds](../adr/date-duration-kinds.md) records. ^temporal-kinds

## References

A field of kind `reference` names one entry of a collection held by other records, such as one of the streams that a catalog declares. The records and the collection are named by the keyword `x-reference` of its schema, as the [decision on entry references](../adr/entry-references.md) records:

```yaml
stream:
  type: string
  x-reference: { schema: 'example:catalog@1', collection: streams }
host:
  type: string
  x-reference: { schema: 'example:team@1', collection: members, key: id }
```

The keyword holds three keys:

| Key | Value | Absence |
| --- | --- | --- |
| `schema` | Logical contract of the records holding the entries, as their field `_schema` declares it | Makes the keyword malformed |
| `collection` | [Field path](field-paths.md) of the collection, from the root of each record, without wildcard | Makes the keyword malformed |
| `key` | Field path of the identifier, from each entry, without wildcard | The entries of a mapping are named by their keys, and the items of a sequence by their text |

Only the records bound through their field `_schema` hold entries, and every record bound to the named contract contributes its entries. A value other than a non-empty text names no entry, such as an identifier field holding a number. The keyword is read through `$ref` and `allOf`, so one shared definition can declare it for many fields.

The identifiers of the entries found are suggested in the input, filtered by the typed text, and any text is still admitted. A value naming no entry is reported by [validation](validation.md). The suggestions and the check read the same index as the [links by identifier](links.md), so neither acts before that index has read the vault: the open forms are refreshed once it has. A later change of the entries of a reference, such as a stream added to the catalog, also refreshes the open forms. A malformed keyword is reported as a [schema defect](form-view.md), and the kind of its field is derived from the other keywords. A field declaring `x-kind` together with `x-reference` keeps its declared control, and its value is still checked. ^reference-kind

### Text or address

A field whose `anyOf` admits a string and an [Anagraphe target](links.md) requiring `id` opens in the mode of its saved value. A string opens in *Text* and a mapping in *Address*. An empty field opens in *Text*.

Choose the other mode to prepare a replacement. The saved value stays until the author commits text or selects an address. Choosing the saved mode again before the first edit restores its control.

The string branch can declare `x-kind` as `text`, `label`, `markdown-line` or `markdown`. When the string branch supplies none, the field declaration is read instead. The admitted contracts, the requirement for a unit and the restriction on the repository key are applied by the address selector.

## Collection kinds

A collection kind holds several values, each filled through the control of its own kind:

| Kind | Value in the YAML file | Control | Derived from |
| --- | --- | --- | --- |
| `choices` | Sequence of admitted values, each at most once | Checkboxes | `type: array` with `uniqueItems: true` and `items` admitting listed values, as for the kind `choice` |
| `list` | Sequence of scalars | Compact inline inputs or expanded rows of inputs, with a toggle between them | `type: array` with scalar `items` |
| `group` | Mapping with declared keys | Collapsible section, holding one field per key | `type: object` with `properties` |
| `table` | Sequence of mappings whose values are scalars | Table with one row per item and one column per key, with buttons to add, remove and reorder rows | `type: array` whose `items` declare scalar properties only |
| `graph` | Mapping holding sequences of nodes and edges | [Graph canvas](#^graph-kind) when the field is read-only, and otherwise the control of a `group` | `x-kind` only |
| `tree` | Ordered node mappings, each carrying its depth | Nested read-only outline; editable values retain the `records` control | `x-kind` only |
| `keyed-table` | Mapping from identifiers to mappings whose values are scalars | Table whose first column holds the identifier, with an input naming a new entry and buttons removing entries | `type: object` whose `additionalProperties` or `patternProperties` declare scalar properties only |
| `records` | Sequence of mappings with nested values | Sequence of collapsible groups, with buttons to add, remove and reorder groups | `type: array` whose `items` declare a nested property |
| `keyed-records` | Mapping from identifiers to mappings with nested values | Sequence of collapsible groups, each headed by its identifier, with an input naming a new entry and buttons removing entries | `type: object` whose `additionalProperties` or `patternProperties` declare a nested property |
| `alternatives` | Value matching one of several subschemas | Selector of the alternative, followed by the fields of the selected alternative | `oneOf` of object schemas, each declaring `properties` |

A field of kind `list` opens in the compact layout. The declaration `x-list-layout: expanded` overrides that default. The compact layout follows list-valued Obsidian properties and edits its scalar items inline. By contrast, the expanded layout places one control per row.

In both layouts, the author can:

- edit an item;
- add an item;
- remove an item;
- reorder items.

The layout is switched by a control at the field. The chosen layout stays active while the view displays the file. When the view closes or displays another file, the choice is forgotten. Therefore, when the file is reopened, the layout declared by its schema is restored, or the compact default. No source text is changed by a switch of layout. The alternatives are compared in the [rationale for list layouts](../adr/list-layouts.md). ^list-layouts

Each column of a table takes the kind of its property, so a cell can hold a scalar control or a nested field. A column of kind `choice` takes the width of its dropdown. An alternative nested in a cell displays its selector and selected fields on one row. The other columns share the remaining width of the table. A table grows by one row at a time. The new row displays as a draft, and its first committed cell writes it into the file, as specified for [new entries](saving.md#^structural-edits). An issue on a cell displays in that cell. A new entry of a keyed kind is named before its draft displays, and its identifier must differ from the identifiers already present.

In a read-only table, a value of kind `label` displays as an unbroken literal token, and a value of kind `latex` displays as an inline formula. A table wider or taller than its viewport scrolls within a keyboard-focusable region, while its column headings remain visible during vertical scrolling.

A cell of kind `list` displays its items as one summary: one token per item, in the order of the file, wrapped within the width of the column. An empty list displays the mark `—` of an [unfilled value](form-view.md#^unfilled-display). In an editable cell, the summary acts as a button. A click on it, or the key `Enter` or `Space` while it holds the focus, opens below it the control that a row of the form displays for the list, and a second activation closes that control. A read-only or disabled cell displays the summary alone, so it offers no control. The token of an item holding an issue carries the mark of that issue. While the control is closed, the issues of the list and of its items display below the summary. The summary is a display of the cell, not one of the [layouts of a list](#^list-layouts).

The nodes of a read-only field of kind `tree` are displayed in producer order as a nested outline. The role of each scalar node property is declared by the keyword `x-tree-role`. The parent of each node is fixed by the depth role. The displayed label, identifier and details are fixed by the remaining roles. The producer retains control of the nodes, their order and their domain semantics. A writable field of kind `tree` retains the ordinary `records` control because Ekphrasis defines no inline tree editor. ^tree-kind

Two collections of kind `records` at the root can link their items in the form. The collections must be marked as `nodes` and `edges` by the keyword `x-graph-role`. Each node must be identified by a field of role `node-id`. Each edge must have one `edge-target` and can have several `edge-source` fields, including references in a list. The collections of the local references must be declared through `x-units`. The relation and its qualification are displayed from optional fields of role `edge-kind` and `edge-label`.

The expanded node lists the edges that conclude it under *Conclusion of* and the edges that use it under *Used in*. Each row groups the sources of one edge. Selecting a link reveals its original record in the form. External addresses display as text. ^record-links

Schema-declared nodes and directed edges are displayed on a graph canvas by a read-only field of kind `graph`. The arrays that hold nodes and edges are identified by the keyword `x-graph-role`. Their endpoints and every displayed node or edge property are identified by the same keyword. The text shown for each node is supplied by the producer, along with optional links, markers and shapes. Roots, status axes and edge labels are also supplied by the producer. Three layouts serve different research tasks over this same graph. The default layered layout shows the progress of an inquiry from its starting problem through activities and products. Successive directed ranks run from top to bottom, while parallel branches occupy neighboring columns. With a declared root, this layout places its incoming source and activity ancestors in the preceding ranks, followed by its outgoing route and then independent components. If the producer omits a root, the layered layout opens on the complete graph. The connections between the nodes in the current scope are shown by the network layout. In the map layout, each node is drawn as a typed point with a short label, and each edge as a directed line without a caption. Switching layouts retains the selected node and the current scope; the independent components are added by the control *Show whole graph*. The network nodes are placed by deterministic forces. The resulting global topology includes cross-links, cycles and independent components. A researcher can drag a network card within the current view. Dragging changes only view-local coordinates. The generated YAML and producer semantics stay unchanged. The coordinates of every card are recomputed by the reset control. The displayed detail is controlled by the selector *Cards*, which the map layout does not offer. A minimal card retains the marker, kind and a single-line caption. A compact card adds status. An expanded card adds labelled category, family, identifier and status-axis details. The visible cards form one stop in the Tab sequence. An arrow key first moves to an incident card in its direction and otherwise to the nearest visible card. *Home* and *End* move to the first and last visible cards in top-left reading order. Each move announces the card and the incoming or outgoing relation followed. *Enter* or *Space* applies the existing focus selection to the current card. Each layout can be narrowed by the focus controls to immediate relations or complete directed routes, without moving surviving cards. Values are grouped by category, kind, activity family and status in the disclosure *Nodes*. Checked values combine by union within one facet and by intersection across facets. The activity-family facet applies only to nodes that declare a family, so the products and sources around a filtered activity stream remain available. Node filtering removes incident edges and prevents route tracing through hidden nodes. The selected node and complete-graph coordinates persist while that node satisfies the filters. Edges are grouped by broad relation layer and by individual relation kind in the disclosure *Relations* whenever either group offers more than one choice. Checked values combine by union within each group and by intersection between the groups. A registered edge-kind title labels its choice; an unregistered kind uses its normalized identifier. Clearing a layer or kind removes its edges from the current projection and from route tracing, but retains the selected node and the coordinates computed for the complete graph. Visible and hidden counts are reported in both disclosures after all filters and focus constraints. Scrolling, zoom and selection are also available. A writable field of kind `graph` retains the ordinary `group` control because Ekphrasis defines no graph editor. ^graph-kind

The link followed from the label of a node is held by the field of role `node-link`, as a string or as a logical target. A string is followed as a link of a note, and a web address opens in the browser. A mapping is read as a [logical target](https://github.com/esther-poniatowski/anagraphe/blob/main/docs/specification/logical-targets.md) of Anagraphe, `{repository, id, unit}`, which the schema of the producer declares through the definition `target` of the addressing resource of Anagraphe. The target is read by the read package of Anagraphe and resolved through the [index of records](links.md#field-links-by-identifier), and the label links the file of its record. A target naming a unit opens the record at that unit: the field path of the unit in a YAML record, or its block in a note. A target naming another repository than the vault is not verified, since the vault does not hold its records: the label stays plain text after a marker. A target whose identifier no record of the vault declares, or several files declare, or whose record holds no such unit, also leaves the label as plain text after a marker. The title of the label states the reason. A mapping that is no logical target is marked in the same way. Until the index has read the records of the vault, the label stays plain text without a marker. ^graph-node-link

A graph may declare one mapping with the role `presentation`. The mapping carries a versioned profile, category fallbacks, node-kind recipes, edge-kind recipes and compatible layout identifiers. Apart from titles and text markers, only safe identifier tokens are read from this profile. A node recipe may select a Lucide icon and a text-marker fallback. An edge recipe selects one renderer-owned arrowhead from `arrow`, `diamond`, `circle` and `none`. The recipe may also hide the visible caption. When the recipe hides it, relation filters and keyboard navigation retain the semantic title. Category, node-kind and edge recipes may expose semantic style tokens through `data-category-style`, `data-kind-style` and `data-style`. These tokens select renderer-owned or user-authored CSS and never inject CSS, dimensions, colours or components. A registered title, icon, marker or edge caption takes precedence over the corresponding legacy field. Missing, unknown or unsafe recipes fall back to the legacy node and edge fields, so a retained graph without a profile renders as before. Compatible layout identifiers are resolved through renderer-owned strategies. Each strategy declares its required graph structure, placement algorithm, edge routing and interaction capabilities. An incompatible or unknown strategy does not appear in the *Layout* selector. A known recommended strategy fixes the initial selection. The raw node category and kind remain available through `data-category` and `data-kind`. ^graph-presentation-profile

The visual recipes of one producer profile are changed within the current vault by the setting *Graph presentation overrides*. The value of this setting must be a JSON list keyed by profile identifier and version. In the following entry, one node kind and one edge kind are changed, the layout selector is restricted, and the remaining layout is selected initially:

```json
[
  {
    "profile": "project-workflow",
    "version": 1,
    "layouts": {
      "recommended": "force-directed",
      "compatible": ["force-directed"]
    },
    "categories": {
      "artifact": { "title": "Research product", "marker": "◇", "style": "product" }
    },
    "nodeKinds": {
      "question": { "title": "Question", "icon": "circle-help", "style": "question" }
    },
    "edgeKinds": {
      "supports": { "title": "supports", "style": "evidence", "arrow": "diamond", "caption": "hide" }
    }
  }
]
```

The profile identifier and version must both match. The first entry for a profile is the only admitted entry; a duplicate is reported by the settings editor instead of being saved. Each valid local property replaces the corresponding producer property. The remaining properties continue through the producer profile, legacy node or edge value, and renderer fallback. An unknown Lucide icon displays the marker fallback. An override may register a missing category, node kind or edge kind. An override that registers a missing node kind must also name the category of its nodes, since the entry has no effect otherwise. However, an override cannot replace the producer-owned category of a registered node kind or the relation layer of a registered edge kind. The compatible layouts of an override can only narrow the layouts admitted by the producer. When the local list admits no producer layout, the producer layouts are retained. An unknown recommendation retains the producer recommendation. A new recommendation applies when the graph next opens; it does not replace a layout selected in an open graph. Unknown keys, unsafe identifiers, duplicate profiles and invalid values are identified by the editor, which then retains the preceding valid setting. Each invalid unit is still ignored independently by the stored-data parser, so damaged plugin data cannot prevent a producer profile from rendering. No generated YAML file is changed by the setting.

Style values name DOM hooks rather than CSS declarations. To give a hook its line colour, width or dash pattern, add an Obsidian CSS snippet. For example, a node-kind style named `question` can select `.ekphrasis-graph-node[data-kind-style="question"]`, and an edge style named `evidence` can select `.ekphrasis-graph-edge[data-style="evidence"]`. The snippet remains vault-local, while the JSON setting only selects its safe identifier. ^graph-presentation-overrides

In a field of kind `alternatives`, the fields of the current choice are shown with the selector. A new choice reveals its fields. Each new field is written by its first edit.

A switch removes the keys exclusive to the previous choice. The user chose this rule on 2026-10-20. Shared keys stay. Both alternatives can match the shared keys before the first edit. If no keys remain, the [last key rule](saving.md#^structural-edits) applies.

The author must confirm before a filled field is discarded. A null answer counts as filled under the [contract policy](schemas.md#^unfilled-values). A single filled entry makes the whole collection count as filled. Each field with a value at risk is named in the prompt. Cancelling keeps the previous alternative.

All the exclusive keys are removed by a single commit. If any key must stay, the previous alternative and the file stay intact. Selecting `—` removes no key.
