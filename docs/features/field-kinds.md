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
| `choice` | One of the admitted values | Dropdown | `enum`, or `oneOf` of `const` values |
| `date` | Calendar date written `YYYY-MM-DD` | Single-line input, with a button opening a calendar | `type: string` with `format: date` |
| `duration` | ISO 8601 duration, such as `PT1H30M` | Single-line input | `type: string` with `format: duration` |
| `reference` | Identifier of an entry of another record | Single-line input suggesting the entries found | `type: string` with a well-formed `x-reference` |

The input of the kinds `text`, `markdown-line` and `latex` wraps a long value onto several lines, and grows to show the whole value, so that the end of the value stays editable. A value on one line stays on one line in the file: the key `Enter` commits it instead of inserting a line break, and a line break pasted into the input becomes a space. A value already holding a line break, such as a block scalar written in the source, keeps its line breaks, so that an edit loses no line of it: the key `Enter` inserts a line break, and a pasted line break stays. The kind `markdown-line` still reports such a value, by its implicit rule below.

Two kinds carry an implicit rule. The kind `label` admits one word only, and the kind `markdown-line` admits no line break. [Validation](validation.md) checks both rules like any declared rule. In a `oneOf` of `const` values, each value may carry a `title` and a `description`. The dropdown displays the title, and the instructions of the field list the descriptions on demand, as the [form view](form-view.md#^option-descriptions) specifies.

The kinds `date` and `duration` follow the keyword `format`, which also checks their values, as [validation](validation.md) states. Their input admits any text, so a partial or invalid value stays visible beside its issue. An empty input shows the expected form after the mark `—`: `YYYY-MM-DD` for a date, and `ISO 8601, such as PT1H30M` for a duration, unless the field has an example. The button beside a date opens the calendar of the platform. A date chosen there replaces the text of the input and commits at once, and `Cmd+Z` restores the previous text. Every other value of `format`, such as `date-time`, keeps the kind `text`. The variants of dates left open by the roadmap, such as partial dates and ranges, are outside these two kinds, as the [decision on date and duration kinds](../adr/date-duration-kinds.md) records. ^temporal-kinds

## References

A field of kind `reference` names one entry of a collection held by other records, such as one of the streams that a catalog declares. The keyword `x-reference` of its schema names the records and the collection, as the [decision on entry references](../adr/entry-references.md) records:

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

The input suggests the identifiers of the entries found, filtered by the typed text, and still admits any text. [Validation](validation.md) reports a value naming no entry. The suggestions and the check read the same index as the [links by identifier](links.md), so neither acts before that index has read the vault: the open forms are refreshed once it has. A later change of the entries of a reference, such as a stream added to the catalog, also refreshes the open forms. A malformed keyword is reported as a [schema defect](form-view.md), and the kind of its field is derived from the other keywords. A field declaring `x-kind` together with `x-reference` keeps its declared control, and its value is still checked. ^reference-kind

### Text or address

A field whose `anyOf` admits a string and an [Anagraphe target](links.md) requiring `id` opens in the mode of its saved value. A string opens in *Text* and a mapping in *Address*. An empty field opens in *Text*.

Choose the other mode to prepare a replacement. The saved value stays until the author commits text or selects an address. Choosing the saved mode again before the first edit restores its control.

The string branch can declare `x-kind` as `text`, `label`, `markdown-line` or `markdown`. The form reads the field declaration when the string branch supplies none. The address selector uses the admitted contracts, the requirement for a unit and the restriction on the repository key.

## Collection kinds

A collection kind holds several values, each filled through the control of its own kind:

| Kind | Value in the YAML file | Control | Derived from |
| --- | --- | --- | --- |
| `choices` | Sequence of admitted values, each at most once | Checkboxes | `type: array` with `items.enum` and `uniqueItems: true` |
| `list` | Sequence of scalars | Compact inline inputs or expanded rows of inputs, with a toggle between them | `type: array` with scalar `items` |
| `group` | Mapping with declared keys | Collapsible section, holding one field per key | `type: object` with `properties` |
| `table` | Sequence of mappings whose values are scalars | Table with one row per item and one column per key, with buttons to add, remove and reorder rows | `type: array` whose `items` declare scalar properties only |
| `tree` | Ordered node mappings, each carrying its depth | Nested read-only outline; editable values retain the `records` control | `x-kind` only |
| `keyed-table` | Mapping from identifiers to mappings whose values are scalars | Table whose first column holds the identifier, with an input naming a new entry and buttons removing entries | `type: object` whose `additionalProperties` or `patternProperties` declare scalar properties only |
| `records` | Sequence of mappings with nested values | Sequence of collapsible groups, with buttons to add, remove and reorder groups | `type: array` whose `items` declare a nested property |
| `keyed-records` | Mapping from identifiers to mappings with nested values | Sequence of collapsible groups, each headed by its identifier, with an input naming a new entry and buttons removing entries | `type: object` whose `additionalProperties` or `patternProperties` declare a nested property |
| `alternatives` | Value matching one of several subschemas | Selector of the alternative, followed by the fields of the selected alternative | `oneOf` of object schemas |

A field of kind `list` opens in the compact layout. The declaration `x-list-layout: expanded` overrides that default. The compact layout follows list-valued Obsidian properties and edits its scalar items inline. By contrast, the expanded layout places one control per row.

Both layouts let the author:

- edit an item;
- add an item;
- remove an item;
- reorder items.

A control at the field toggles between the layouts. During that view, the chosen layout stays active while the view displays the file. When the view closes or displays another file, it forgets the choice. Therefore, reopening the file restores the layout declared by its schema, or the compact default. Switching layouts changes no source text. The [rationale for list layouts](../adr/list-layouts.md) compares the alternatives. ^list-layouts

Each column of a table takes the kind of its property, so a cell can hold a scalar control or a nested field. A column of kind `choice` takes the width of its dropdown. An alternative nested in a cell displays its selector and selected fields on one row. The other columns share the remaining width of the table. A table grows by one row at a time. The new row displays as a draft, and its first committed cell writes it into the file, as specified for [new entries](saving.md#^structural-edits). An issue on a cell displays in that cell. A new entry of a keyed kind is named before its draft displays, and its identifier must differ from the identifiers already present.

In a read-only table, a value of kind `label` displays as an unbroken literal token, and a value of kind `latex` displays as an inline formula. A table wider or taller than its viewport scrolls within a keyboard-focusable region, while its column headings remain visible during vertical scrolling.

A cell of kind `list` displays its items as one summary: one token per item, in the order of the file, wrapped within the width of the column. An empty list displays the mark `—` of an [unfilled value](form-view.md#^unfilled-display). In an editable cell, the summary acts as a button. A click on it, or the key `Enter` or `Space` while it holds the focus, opens below it the control that a row of the form displays for the list, and a second activation closes that control. A read-only or disabled cell displays the summary alone, so it offers no control. The token of an item holding an issue carries the mark of that issue. While the control is closed, the issues of the list and of its items display below the summary. The summary is a display of the cell, not one of the [layouts of a list](#^list-layouts).

A read-only field of kind `tree` displays the nodes in producer order as a nested outline. Each scalar node property declares its role through the keyword `x-tree-role`. The depth role fixes the parent of each node. The remaining roles fix the displayed label, identifier and details. The producer retains control of the nodes, their order and their domain semantics. A writable field of kind `tree` retains the ordinary `records` control because Ekphrasis defines no inline tree editor. ^tree-kind

Two collections of kind `records` at the root can link their items in the form. The keyword `x-graph-role` marks the collections as `nodes` and `edges`. Each node identifies itself through a field of role `node-id`. Each edge has one `edge-target` and can have several `edge-source` fields, including references in a list. The local references declare their collections through `x-units`. Optional fields of role `edge-kind` and `edge-label` display the relation and its qualification.

The expanded node lists the edges that conclude it under *Conclusion of* and the edges that use it under *Used in*. Each row groups the sources of one edge. Selecting a link reveals its original record in the form. External addresses display as text. ^record-links

A read-only field of kind `graph` displays schema-declared nodes and directed edges on a graph canvas. The keyword `x-graph-role` identifies the arrays that hold nodes and edges. The same keyword identifies their endpoints and every displayed node or edge property. The producer supplies the text shown for each node, along with optional links, markers and shapes. The producer also supplies roots, status axes and edge labels. Two layouts serve different research tasks over this same graph. The default layered layout shows how an inquiry proceeds from its starting problem through activities and products. Successive directed ranks run from top to bottom, while parallel branches occupy neighboring columns. With a declared root, this layout places its incoming source and activity ancestors in the preceding ranks, followed by its outgoing route and then independent components. If the producer omits a root, the layered layout opens on the complete graph. The network layout shows how the nodes in the current scope connect. Switching layouts retains the selected node and the current scope; *Show whole graph* adds the independent components. Deterministic forces place the network nodes. The resulting global topology includes cross-links, cycles and independent components. A researcher can drag a network card within the current view. Dragging changes only view-local coordinates. The generated YAML and producer semantics stay unchanged. The reset control recomputes every card's coordinates. The *Cards* selector controls the displayed detail. A minimal card retains the marker, kind and a single-line caption. A compact card adds status. An expanded card adds labelled category, family, identifier and status-axis details. The visible cards form one stop in the Tab sequence. An arrow key first moves to an incident card in its direction and otherwise to the nearest visible card. *Home* and *End* move to the first and last visible cards in top-left reading order. Each move announces the card and the incoming or outgoing relation followed. *Enter* or *Space* applies the existing focus selection to the current card. Focus controls can narrow either layout to immediate relations or complete directed routes without moving surviving cards. The *Nodes* disclosure groups values by category, kind, activity family and status. Checked values combine by union within one facet and by intersection across facets. The activity-family facet applies only to nodes that declare a family, so the products and sources around a filtered activity stream remain available. Node filtering removes incident edges and prevents route tracing through hidden nodes. The selected node and complete-graph coordinates persist while that node satisfies the filters. The *Relations* disclosure groups edges by broad relation layer and by individual relation kind whenever either group offers more than one choice. Checked values combine by union within each group and by intersection between the groups. A registered edge-kind title labels its choice; an unregistered kind uses its normalized identifier. Clearing a layer or kind removes its edges from the current projection and from route tracing, but retains the selected node and the coordinates computed for the complete graph. Both disclosures report visible and hidden counts after all filters and focus constraints. Ekphrasis also supplies scrolling, zoom and selection. A writable field of kind `graph` retains the ordinary `group` control because Ekphrasis defines no graph editor. ^graph-kind

The field of role `node-link` holds the link followed from the label of a node, as a string or as a logical target. A string is followed as a link of a note, and a web address opens in the browser. A mapping is read as a [logical target](https://github.com/esther-poniatowski/anagraphe/blob/main/docs/specification/logical-targets.md) of Anagraphe, `{repository, id, unit}`, which the schema of the producer declares through the definition `target` of the addressing resource of Anagraphe. The read package of Anagraphe reads the target and resolves it through the [index of records](links.md#field-links-by-identifier), and the label links the file of its record. A target naming a unit opens the record at that unit: the field path of the unit in a YAML record, or its block in a note. A target naming another repository than the vault is not verified, since the vault does not hold its records: the label stays plain text after a marker. A target whose identifier no record of the vault declares, or several files declare, or whose record holds no such unit, also leaves the label as plain text after a marker. The title of the label states the reason. A mapping that is no logical target is marked in the same way. Until the index has read the records of the vault, the label stays plain text without a marker. ^graph-node-link

A graph may declare one mapping with the role `presentation`. The mapping carries a versioned profile, category fallbacks, node-kind recipes, edge-kind recipes and compatible layout identifiers. Ekphrasis reads only safe identifier tokens from this profile. A node recipe may select a Lucide icon and a text-marker fallback. An edge recipe selects one renderer-owned arrowhead from `arrow`, `diamond`, `circle` and `none`. The recipe may also hide the visible caption. When the recipe hides it, relation filters and keyboard navigation retain the semantic title. Category, node-kind and edge recipes may expose semantic style tokens through `data-category-style`, `data-kind-style` and `data-style`. These tokens select renderer-owned or user-authored CSS and never inject CSS, dimensions, colours or components. A registered title, icon, marker or edge caption takes precedence over the corresponding legacy field. Missing, unknown or unsafe recipes fall back to the legacy node and edge fields, so a retained graph without a profile renders as before. Ekphrasis resolves compatible layout identifiers through renderer-owned strategies. Each strategy declares its required graph structure, placement algorithm, edge routing and interaction capabilities. An incompatible or unknown strategy does not appear in the *Layout* selector. A known recommended strategy fixes the initial selection. The raw node category and kind remain available through `data-category` and `data-kind`. ^graph-presentation-profile

The setting *Graph presentation overrides* changes the visual recipes of one producer profile within the current vault. The setting accepts a JSON list keyed by profile identifier and version. The following entry changes one node kind and one edge kind, restricts the layout selector, and selects the remaining layout initially:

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

The profile identifier and version must both match. The first entry for a profile is the only admitted entry; the settings editor reports a duplicate instead of saving it. Each valid local property replaces the corresponding producer property. The remaining properties continue through the producer profile, legacy node or edge value, and renderer fallback. An unknown Lucide icon displays the marker fallback. An override may register a missing category, node kind or edge kind. However, it cannot replace the producer-owned category of a registered node kind or the relation layer of a registered edge kind. Its compatible layouts can only narrow the layouts admitted by the producer. When the local list admits no producer layout, Ekphrasis retains the producer layouts. An unknown recommendation retains the producer recommendation. A new recommendation applies when the graph next opens; it does not replace a layout selected in an open graph. The editor identifies unknown keys, unsafe identifiers, duplicate profiles and invalid values, then retains the preceding valid setting. The stored-data parser still ignores each invalid unit independently, so damaged plugin data cannot prevent a producer profile from rendering. The setting changes no generated YAML file.

Style values name DOM hooks rather than CSS declarations. Add an Obsidian CSS snippet to give a hook its line colour, width or dash pattern. For example, a node-kind style named `question` can select `.ekphrasis-graph-node[data-kind-style="question"]`, and an edge style named `evidence` can select `.ekphrasis-graph-edge[data-style="evidence"]`. The snippet remains vault-local, while the JSON setting only selects its safe identifier. ^graph-presentation-overrides

A field of kind `alternatives` displays the fields of the alternative that its value matches. Choosing another alternative in the selector displays the fields of that alternative, each written by its first edit. Choosing another alternative also removes from the file each key that belongs to the previous alternative only, so the value never matches two alternatives, as the user decided on 2026-10-20. A key shared by both alternatives stays. When the removed keys were the only keys of a block mapping, the mapping is left with an empty value, and the first field filled in the new alternative is written in block form. When a removed key holds a filled value, a confirmation lists the fields whose values would be lost, and cancelling keeps the previous alternative. Every value counts as filled, except the null value and the unfilled values. A collection counts as filled when it holds a filled entry. A single commit removes all the keys. Therefore, when one key cannot be removed, the form keeps the previous alternative, and the file stays unchanged. Selecting `—` in the selector removes no key.
