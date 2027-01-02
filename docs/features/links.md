---
tags:
  - feature
index: "[Features](docs/features/_index.md)"
aliases:
  - Links
---
# Links

A link can designate a field of a YAML instance, from a value of a form or from a note of the vault, as the [requirement on field links](../requirements.md#^field-links) demands. Following such a link opens the instance in the form view at that field. The links of a value also resolve as in a note, as the [requirement on links in values](../requirements.md#^links-in-values) demands.

## Links in values

The links of a value of kind `markdown-line` or `markdown` are rendered by the Markdown renderer of Obsidian, as the [form view](form-view.md) specifies. Therefore, each link of a value resolves as in a note stored in the folder of the instance:

- the relative path of a Markdown link `[text](path)` resolves from the folder of the instance, and a space of the path must be written as `%20`, unless the destination is enclosed in angle brackets;
- a wikilink `[[name]]` resolves by the name of its target, as in any note;
- a subpath `#heading` or `#^block` designates a part of the note reached.

## Field links by path

A field link by path appends the [field path](field-paths.md) of the field to the path of the instance, after a hash sign. The field path starts from the root of the target instance, so the link resolves from the target file alone. The two links below designate the epistemic aim of a question record, as a Markdown link and as a wikilink:

```markdown
[epistemic aim](../questions/intermittency.yml#task.epistemic_aim)
[[intermittency.yml#task.epistemic_aim]]
```

Three further forms of a link by path are admitted:

- a link without a hash sign, such as `[[intermittency.yml]]`, designates the root of the instance;
- a link with an empty path, such as `[[#task.epistemic_aim]]`, designates a field of the instance holding the link;
- a Markdown link whose path or field path holds spaces, each written as `%20`, or left as typed when the destination is enclosed in angle brackets, as in `[aim](<my records/intermittency.yml#task.epistemic_aim>)`.

A link to a note takes the same form, as `[[note#Heading]]` does. Therefore, the subpath of a link is read as a field path only when the path of the link resolves to a YAML file. The path must hold the extension of the file, `.yml` or `.yaml`, since Obsidian resolves no link to a YAML file without its extension, and a click on such a link creates a note.

A wikilink is ended by Obsidian at its first `]]`. Therefore, a wikilink whose field path ends with a bracket must carry a displayed text, as `[[links.yml#foils[1]|turbulent]]`: without it, `[[links.yml#foils[1]]]` designates the malformed path `foils[1` and leaves a bracket after the link. A bracket inside the field path needs no displayed text, as in `[[links.yml#foils[1].name]]`.

## Field links by identifier

A field link by identifier names the record by the value of its identifier, then the field by its field path. Such a link stays valid after a move or a rename of the file of the record, as long as the identifier of the record stays unchanged. The link is a URI of Obsidian handled by ekphrasis, as the [decision on record identifiers](../adr/record-identifiers.md) records:

```markdown
[epistemic aim](obsidian://ekphrasis?id=quest.pendulum.sustained-oscillation&field=task.epistemic_aim)
```

The URI takes three parameters, each percent-encoded:

| Parameter | Value | Absence |
| --- | --- | --- |
| `id` | Identifier of the record | Makes the link malformed |
| `field` | Field path of the field, such as `maturity%5B%22task.aim%22%5D` for `maturity["task.aim"]` | Designates the root of the record |
| `vault` | Name of the vault | Leaves the choice of the vault to Obsidian |

The identifiers of records and their reading are owned by Anagraphe. These identifiers are read through the read package `@anagraphe/read`, whose live index holds every record of the vault: each YAML or JSON document and each Markdown note. In the schema of a record type, the field holding the identifier may be named by the keyword `x-identifier`, which Anagraphe declares and whose value is a dotted path of property names. When the schema of a record declares no `x-identifier`, the identifier is the value of the key `id` of its frontmatter, or of its top level then of its block `metadata`. A value outside the pattern of a record identifier declares no identifier.

The binding of each YAML record to its schema, by its modeline, its binding key or a path rule, is supplied by Ekphrasis, as is the loading of that schema. A record that the index reads without the schema that its binding names takes its identifier from the default key `id`, and the index reports it as one of its [problems](#problems-of-the-index). A file matched by the setting *Excluded paths* stays out of the index. The file `anagraphe.yml` of the vault is named by the setting *Anagraphe configuration*. The record registry, whose retired identifiers lead to their successors, is named by the section `records` of this file, and the identity of the vault, which a logical target names, by its section `repository`. Without that file, the vault has no record registry, and its identity derives from the name of its folder. A section `records` without the key `path` names the hidden file `.record-registry.yml`, which Obsidian leaves out of its file list and Ekphrasis reads directly. When the vault holds only the former default, `record-registry.yml`, the configuration has a problem, whose message names the two remedies. When the configuration cannot be read whole, such as a section `records` that is no mapping or a key `path` that is empty or leaves the vault, or when the vault ends without an identity, the value concerned falls back to its default: a notice reports the problem once, the developer console repeats it at each build, and the [setup diagnostic](setup-diagnostic.md#index-checks) reports it in its index check. The specification versions that the read package of the plugin implements are declared in the plugin manifest, under the key `anagrapheRead`, so that Anagraphe compares them with its own read side.

The index follows the changes of the vault and of the settings:

- a file created, changed or renamed is read;
- a deleted file leaves the index;
- a record registry kept in a hidden file, whose changes Obsidian does not report, is compared every two seconds by its modification time and its size, and read again after a change;
- a change of a schema file or of the schema registry reads again every record that depends on it;
- a change of the path rules, of the excluded paths, of the schema registry or of the configuration of Anagraphe reads every file again.

In the same reading, the value of each record bound through its binding key is kept under its logical contract. The entries that a field of kind [`reference`](field-kinds.md#^reference-kind) may name are read from these values. The logical target held by the [link of a graph node](field-kinds.md#^graph-node-link) is also resolved through the same index.

A form field whose schema references the logical target of Anagraphe displays its keys and a link to the target. Open a record from the link beside the field or table row. If the target names a unit, the link opens the record and focuses that field. For a target that cannot be resolved, the reason why the link is unavailable is shown.

The link displays **Open** by default. To use another label, such as **Open message**, set the keyword `x-target-link-label` on the schema of the target field.

An identifier declared by several files is ambiguous: a link to it opens no file, and a notice lists the files. Files of different record types can also declare the same identifier. A link to an unknown identifier also leaves every file closed, and a notice names that identifier, with the invalid record registry when the index follows no retired identifier. A link to an identifier that the record registry retires opens the record of its successor. The index is built once Obsidian has loaded the vault, so a link by identifier followed while Obsidian starts waits for that build.

## Problems of the index

Each problem of the index is reported instead of being passed over silently. None of these defects is detected by Ekphrasis. The problems reported are the records that the binding of Ekphrasis leaves without their schema, and each defect that the index of `@anagraphe/read` records, under the kind of the finding that Anagraphe reports for the same defect. A notice reports each new problem once while it lasts, and the developer console lists it. After each build of the index, the developer console lists every problem again. When a build or a change yields several new problems, the notice groups them by kind, with the count of each group and its first files. When an update of the index fails, the error is written in the developer console, and each kind of failure is reported once by a notice until an update completes. The kind of a failure is the name and the message of its error.

The problems are the following:

- `contract-mismatch`: a record bound by its binding key follows its schema only when the schema declares the same constant under that key. Otherwise the record is read as unbound. The notice names the record, its contract and its schema, and the form of the record reports the same mismatch in its message *Schema not loaded*.
- `unreadable-schema`: the schema of the record cannot be read, such as a missing file or a file that is not valid YAML. The notice names the record and the schema with the reason, as the form of the record does.
- `invalid-binding`: the binding of the record does not resolve, such as a malformed identifier under the binding key, an unreadable schema registry or a version that the registry does not hold. The record is read as unbound, and the notice names the record and the cause, as its form does.
- `unreadable-record`: the document of the record, or the frontmatter of a note, cannot be parsed, so the index reads no identifier and no link by identifier reaches the record. The notice names the record and the parse error.
- `missing-identifier`: the schema of the record declares the field of its identifier by `x-identifier`, and the record leaves that field empty, so no link by identifier reaches it. A record whose schema declares no identifier, and whose default key `id` holds none, has no problem.
- `invalid-identifier`: the identifier of the record lies outside the pattern `record-id`, so no link by identifier reaches it. The same kind covers a later key path of the metadata of the record that holds another identifier, and a unit identifier outside the pattern `unit-id`. The notice names the record, the value and its JSON Pointer.
- `duplicate-identifier`: several records hold the same identifier, so a link by identifier opens none of them. The notice names, for each record, the identifier and the other records that hold it. A link to that identifier keeps its own notice, which lists the files.
- `unknown-unit-reference`: a value of a field declaring `x-units` names no unit of the record that the field admits. The notice names the record, the value and its JSON Pointer.
- `invalid-identifier-declaration`, `invalid-target-contract` and `invalid-units-declaration`: a keyword `x-identifier`, `x-target-contract` or `x-units` of a schema is malformed. The notice names the schema, the JSON Pointer of the keyword and the reason, then the records whose schema is that file or refers to it. The kind `unresolved-schema-reference` of a `$ref` naming no schema node is reported the same way. Such a `$ref` is already refused by the schema loader of Ekphrasis, so it is recorded in the index as `unreadable-schema` instead.
- `invalid-record-registry`: the record registry violates its contract `anagraphe:record-registry@1`, so the index follows no retired identifier. The notice names the registry and each defect. A link to an identifier that no record declares then also names the invalid registry, and the [setup diagnostic](setup-diagnostic.md#index-checks) reports the defects.

## Following a link

Following a field link, from a value of a form or from a note, opens the target instance in the form view. Then, the form moves to the field, as a click on an entry of the [outline](outline.md) does: the groups containing the field expand, and its control receives the focus. A pane displaying the source view of the instance switches to the form view when the link designates a field that the instance holds. When the field path designates no field of the instance, the form opens at its top, and a notice names the path not found.

The file of a link by path is opened by Obsidian, which then passes the subpath of the link to the view of ekphrasis. A field path percent-encoded by a Markdown link, such as `nested[%22a%20key%22]`, is read decoded when its written form holds no valid field path. A link by identifier reaches ekphrasis through the handler of its URI, and a click on such a URI in a value is followed by ekphrasis directly. Any other external link of a value, such as `https://…`, keeps the behaviour of Obsidian: a web address opens in the browser.

A malformed field link followed from a value of a form, or through a URI of ekphrasis, opens no file, and a notice states its defect. A link followed from a note reaches ekphrasis only once Obsidian has opened its file. Therefore, a malformed field path in a note leaves the form at its top, with the same notice. The defects are the following:

- a wikilink not closed by `]]`, or a Markdown link outside the form `[text](destination)`;
- a space in the destination of a Markdown link, outside angle brackets;
- a hash sign followed by no field path;
- a malformed field path, or a field path holding a wildcard, since a link designates one field;
- a malformed percent-encoding;
- a URI of ekphrasis without the parameter `id`, or repeating a parameter.

## Writing links

Two aids are available to write field links:

- typing a hash sign after the path of an instance in a Markdown link, as in `[aim](intermittency.yml#`, suggests the field paths of that instance, as Obsidian suggests the headings of a note. In a wikilink, the suggestion of headings of Obsidian takes over, so no field path is suggested there;
- a link to the focused field is copied by the command *Copy link to field*, by identifier when a valid identifier designates this record alone, and else by path.

The paths starting with the text typed after the hash sign are suggested first, then the paths and the names containing it, ignoring case. A selected path is written into the destination of the link with its percent signs, spaces, parentheses and angle brackets percent-encoded, such as `nested["a%20key"]`. Inside angle brackets, only the percent signs and the angle brackets are encoded. The selection then closes the link by `)`, or by `>)` inside angle brackets, unless the text after the cursor already closes it, and the cursor moves after the closing parenthesis.

A record is linked by its identifier only when no other file declares that identifier, since a link to an ambiguous identifier opens no file. Otherwise, a link by path is copied. When the identifier is declared by several files, it is named in the notice of the command. A link by identifier is a Markdown link in either link format, since a wikilink cannot hold a URI. A link by path is written in the link format chosen in the settings of Obsidian, Markdown link or wikilink. The text of the link is the label of the field. An item of a list is labelled by its position only, such as `#2`, so the text of a link to an item joins the label of its list and the label of the item, such as `Foils #2`. An item of a list of lists joins the label of every list containing it, such as `grid #1 #2`. The root of an untitled record carries an empty label, so a link by identifier to it takes the identifier as its text. The note that will receive the link is unknown at the copy, so the path of the link starts from the vault root. Such a link resolves from a note stored in a subfolder, also when the settings of Obsidian ask for relative paths. Before the copy of a link by path, the link written is parsed by the command. When the parsed link designates another field, no link is copied, and the link written is shown in a notice. The link written designates another field when the link format alters a bracket, a quote or a space of the field path.
