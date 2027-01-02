# Changelog

Every notable change to the project is recorded in this changelog. The format follows [Keep a Changelog](https://keepachangelog.com/). The version numbers follow [Semantic Versioning](https://semver.org/).

## [Unreleased]

### Added

- *Null as a value* lets a contract treat null as an answer.
  The form displays `null` for this answer. Clearing a required
  key writes a scalar placeholder or removes the key. An absent
  required key raises a missing-field issue.

- Forms report impossible local rule paths, incompatible field kinds and misplaced
  presentation keywords, and blank or ambiguous labels before an author fills the record.

### Changed

- The plugin reads findings through version 0.2.0 of the package
  `@elenchos/profile`. That version adds the writer of a producer log,
  and the plugin calls only the functions that check a log, split the
  name that locates a finding and resolve its locus.

## [0.19.3] - 2027-01-02

### Fixed

- The selector recognizes a local address with or without the repository
  name and checks both spellings against the permitted targets.

## [0.19.2] - 2027-01-02

### Fixed

- Field labels, table headings and help headings render inline formulas
  through the math renderer of Obsidian.

## [0.19.1] - 2027-01-02

### Fixed

- Fields that admit a string or an Anagraphe target offer *Text* and
  *Address*. The saved value stays until the author commits a replacement.
- *Add a field* hides keys that a mapping forbids by their presence alone.
  An existing prohibited key remains removable.

## [0.18.0] - 2027-01-01

### Added

- A selector reads `x-target-records` to limit choices for each named
  contract to the record selected in the form. In an argument graph,
  this limits claims to the selected set while keeping both kinds of
  derivation results available.

## [0.17.0] - 2026-12-31

### Added

- A target selector reads `x-target-collections` to limit the units it
  offers for each contract. It rejects a typed local address when the
  unit belongs to another collection.

## [0.16.2] - 2026-12-31

### Fixed

- When a researcher adds a row, the inline selector checks which records
  the new field admits before offering choices. The check uses a temporary
  copy of the record. The first selection writes the row.

## [0.16.1] - 2026-12-30

### Fixed

- The inline target selector keeps its choices visible above the status bar and preserves input focus until the click selects the unit.

## [0.16.0] - 2026-12-30

### Added

- The field of a logical target accepts a typed label, such as `obelos / criteria.obelos.claim-checks#stated-assumptions`, after the key Enter. A record of another repository, which the choices of the vault do not list, can therefore be cited.

### Changed

- A long item name in a heading is cut after two lines, and its tooltip displays it whole.
- A logical target of another repository is reported as unverified, with the name of its repository, instead of a reference that cannot be resolved. The index of the vault holds no record of that repository, and the check of that repository verifies the target.

### Fixed

- An alternative whose schema refers to itself through a mapping property is built only when the author opens it, and its nested values are kept. The form of such a schema exceeded the call stack.
- The selector *+ Add a field* offers an absent field only while the current values let it hold a value, and follows each edit. The selector offered a field excluded by the schema `false` in a branch `then` or `else`, or forbidden by a rule `forbidden-when`, so the author learned of the exclusion only after filling or revealing the field.
- A filled field that the schema excludes, such as by the schema `false` in a branch `else`, is reported as a field that must stay unfilled. Its message was *boolean schema is false*.

## [0.14.0] - 2026-12-30

### Added

- A logical target with `x-kind: target-reference` offers units from the
  contracts declared by its schema. The selected unit opens from the form.

## [0.13.0] - 2026-12-29

### Added

- Checklists can follow schema-declared record links to filter choices
  using a selected unit and a separate collection of candidates.

### Fixed

- Folded entries display their names alongside their positions.

## [0.12.1] - 2026-12-29

### Fixed

- The Anagraphe reader now resolves references to moves nested in messages
  and exchanges. The index reports an unknown move at its reference.

## [0.12.0] - 2026-12-29

### Added

- Checklists can use `choices-from` to select labels from related records.
  A witness can fix one variable while another admits a general parameter.
  The form keeps an excluded selection visible for removal.

## [0.11.0] - 2026-12-28

### Added

- Forms can show links between records through `x-graph-role`. Each node lists the records that lead to it and those that use it, with all inputs grouped by record.

## [0.10.0] - 2026-12-24

### Added

- A choice field can use `x-unit-choices` to offer values according to the unit selected in a sibling reference. A saved value outside the permitted choices stays visible for removal.

## [0.9.1] - 2026-12-24

### Fixed

- When a schema admits a local label or an annotated reference to the same units, adding an item opens the inline selector and offers the optional annotations. Existing labels remain editable.

## [0.9.0] - 2026-12-24

### Added

- A single inline selector accepts a claim from the current record or a unit from the live Anagraphe index when the schema admits both.

## [0.8.2] - 2026-12-19

### Fixed

- Forms show editable fields for structured values in mixed-type schemas. A field forbidden by its schema is unavailable as an editing control.

## [0.8.1] - 2026-12-15

### Fixed

- The console lists each problem of the index once when Obsidian starts. The first check of a hidden record registry ran during the first build of a large vault, and listed every problem as new before the build listed them all again. The checks of the registry now start once that build has reported its problems.

## [0.8.0] - 2026-12-14

### Changed

- **Breaking**: the read package `@anagraphe/read` is raised to its release 0.15.0, whose default record registry is the hidden file `.record-registry.yml`. A vault whose section `records` names no path and that holds only `record-registry.yml` has a configuration problem, reported by a notice and by the setup diagnostic with its two remedies: rename the file, or declare `records: {path: record-registry.yml}`.

### Fixed

- The index of records and the setup diagnostic read a record registry kept in a hidden file, which Obsidian leaves out of its file index. The registry counted as absent, so a link to a renamed identifier reported an unknown one. A change of that file is noticed by its modification time and its size, compared every two seconds, since Obsidian reports no event for it.

## [0.7.0] - 2026-12-11

### Changed

- **Breaking**: the Python interpreter and the record that the outline was placed are stored in the local storage that Obsidian keeps for the vault on each machine, under the keys `ekphrasis:python-interpreter` and `ekphrasis:outline-placed`, and no longer in the data file `data.json` of the plugin. Both values vary from one machine to another, so a repository that tracks the data file recorded the absolute path of one machine and a state of the interface. When the local storage lacks a value and the data file holds its legacy key, `pythonInterpreter` or `outlinePlaced`, the plugin copies the legacy value into the local storage; when both hold a value, the local storage wins. The plugin no longer writes either key into the data file, so its next save of the settings removes them. Each machine that opens a vault therefore sets its own interpreter, and the outline opens once per vault and machine. A data file that holds only shared settings stays byte-identical when the plugin saves its settings, whatever interpreter the machine sets.
- **Breaking**: the plugin requires Obsidian 1.8.7, the first version that offers the local storage of a vault to plugins, instead of 1.5.0.

## [0.6.0] - 2026-12-11

### Added

- The package `@ekphrasis/configuration` exports `SETTINGS_DEFAULTS`, the default of each setting that the projection owns, `driftedSettings`, which names each owned setting whose value in the data file of the plugin differs from a projection, and `mergeProjection`, which replaces the owned settings of a data file by a projection and keeps every other key. A tool that installs the plugin compared the whole data file with the projection, so the settings of the machine, the state of the interface and the defaults that the plugin writes back read as a drift, and a new projection deleted them.

### Changed

- The projection writes each override of graphs in the form that the plugin stores, with its `categories`, `nodeKinds` and `edgeKinds`, empty when the file omits them, and without an empty `layouts`.

### Fixed

- A long value of a rendered kind, such as `markdown-line`, wraps within its column of a table. The table took the width of its widest content, so a rendered value stayed on one line and widened the table beyond the form. The table now takes the width of the form, and a cell that cannot break, such as a locked label or a formula, still widens the table, whose region scrolls.

## [0.5.1] - 2026-12-10

### Changed

- The field path of a validator error is converted by `fromPointer` of `@anagraphe/read`, and a JSON Pointer of a `$ref` or of `x-composition` is read through `pointerTokens`. The local decoders are removed, and `pathOfPointer` leaves the domain. A pointer holding an invalid escape, such as `~2`, now designates nothing instead of a key spelled with the escape.
- The setup diagnostic checks the findings log of a command against the findings profile of Elenchos, through `violations` of `@elenchos/profile`, and lists each violation. A log that breaks the profile, which the diagnostic called a valid SARIF 2.1.0 log, now yields a warning when Ekphrasis can still convert it. The pass message states conformance to the profile.
- The lint check of the layers fails on an import of an outer layer through its barrel, such as `../application`, and admits in the domain and application layers only the libraries that `docs/architecture/layers.md` lists, so a Node built-in or another library there fails too. The test `tests/toolchain/layer-rule.test.ts` plants one import of each forbidden kind.
- A malformed declaration `x-composition`, which the form ignored without a word, yields a schema issue of the field for each defect, such as a key without a nonempty text or a value that is no JSON Pointer.
- A stored setting of malformed form, which took its default without a word, is named by a notice when the plugin reads its data file, as are a dropped path rule, a dropped custom checker, the malformed schema patterns or arguments of a kept checker, and each discarded unit of the graph-presentation overrides. `readSettings` of the application layer returns the settings with these reports.

## [0.5.0] - 2026-12-09

### Added

- Forms show an **Open** action beside logical targets in fields and table rows. The action opens the record and focuses the named unit when present. Schemas can set the label through `x-target-link-label`.
- Schemas can declare text composition through `x-composition`. Authors fill named fields from a linked YAML template and can copy each field or the assembled body.

- An invalid record registry, whose defects the index of `@anagraphe/read` records, is reported by the notice of the index, which names the registry and each defect, and by the new check *Record registry* of the setup diagnostic. A link to an identifier that no record declares names the invalid registry, since the index then follows no retired identifier.
- The defects of the identifiers and the units of a record that the index records are reported by the notice of the index, which names the record, the value and its JSON Pointer, under the kinds of the findings of Anagraphe: `missing-identifier` for an identifier that the schema declares and the record leaves empty, `invalid-identifier` for an identifier outside the pattern `record-id`, a later key path holding another identifier or a unit identifier outside the pattern `unit-id`, and `unknown-unit-reference` for a value of a field declaring `x-units` that names no unit.
- The defects of a schema that the index records, other than an unreadable schema, are reported by the notice of the index, which names the schema, the JSON Pointer of the defect and the reason, then the records whose schema is that file or refers to it: a malformed keyword `x-identifier`, `x-target-contract` or `x-units`.
- A record whose document or frontmatter cannot be parsed, which the index records as unread, is reported by the notice of the index under the kind `unreadable-record`, which names the record and the parse error.
- An identifier that several records hold, which the index records, is reported by the notice of the index under the kind `duplicate-identifier`, which names, for each record, the identifier and the other records that hold it. A link to that identifier keeps its own notice.
- A failure of an update of the index, which the developer console alone reported, is also reported by a notice, once per kind of failure until an update completes. The notice points to the developer console, which holds the error.

### Changed

- The notice of the index groups several new problems by kind, with the count of each group and its first files, instead of counting the records read without their schema. The developer console lists every problem of the index again after each build.
- The tests, their fixtures, the configuration cases `specs/cases/configuration.yml`, the comments of the source and the placeholders of the settings no longer reproduce the data of a tool that depends on Ekphrasis or of a vault that uses it. The fixtures `research/question.yml`, `research/target-system.yml`, `project/glossary.yml` and `project/checks.yaml`, with their schemas, become `research/trial.yml`, `research/apparatus.yml`, `project/lexicon.yml` and `project/bindings.yaml`, with neutral field names and values. The case `registry-and-rules` names a neutral path rule, and the graph profile of the cases is `lab-workflow`. The placeholder of the setting of the graph presentation overrides names the profile `lab-workflow` and the node kind `task`, the placeholder of the primary view target reads `example-target`, and the help of the graph states that Enter or Space focuses the graph on the current node.

## [0.4.0] - 2026-12-07

### Added

- The format `ekphrasis:configuration@1` of the file `ekphrasis.yml`, published as a JSON Schema with cases, and its projection onto the settings of the plugin, published as the TypeScript package `@ekphrasis/configuration`. Ekphrasis owns the format that a tool installing the plugin writes.
- The schema of the presentation profile of a graph, published under an absolute `$id`, to which a producer of graphs refers.
- The configuration of Kleisis and the registry of Ekphrasis, which export the configuration and list the profile.
- The registry of Ekphrasis declares the `x-` keywords to which Ekphrasis gives a meaning, so that a schema of another tool uses them through that registry. `x-identifier` is declared by Anagraphe.
- The setting *Binding key*, and the key `binding_key` of `ekphrasis:configuration@1`, name the root property through which a record names its contract, `_schema` by default. The binding, the form, the creation of a record, the checks of a schema and the diagnostic follow that key.
- The field of role `node-link` of a graph admits a logical target `{repository, id, unit}` of Anagraphe. Ekphrasis resolves its identifier to the file of the record through the index of identifiers, and the label of the node links that file. A target naming no record of the vault leaves the label as plain text after a marker. A link written as a string keeps its behaviour.
- The setting *Anagraphe configuration* names the file `anagraphe.yml` of the vault. Its section `records` names the record registry, and its section `repository` the identity of the vault, which logical targets name.
- The key `anagraphe_configuration` of `ekphrasis:configuration@1` projects onto the setting *Anagraphe configuration*. Its path follows the rules of the other paths of the format: relative to the root of the repository, rewritten into the vault, and naming one file without a glob. The format changes in place, since no release has published it, and a configuration without the key stays valid.
- The plugin manifest declares, under the key `anagrapheRead`, the specification versions that the bundled read package of Anagraphe implements. Each build writes the declaration, which Anagraphe compares with its own read side.
- The tests run the conformance cases of Anagraphe for field paths and for the record registry on the readings of Ekphrasis: the field path of a link, the declaration `x-identifier`, and the destination of a logical target. The environment variable `ANAGRAPHE_CONFORMANCE` names the folder of the cases, which continuous integration checks out at the tag of the installed package.
- A record bound by its binding key whose schema declares another constant under that key stays unbound in the index, and a notice now reports the mismatch, naming the record, its contract and its schema. The developer console lists every such record. The index no longer reads the default identifier `id` of such a record without a message.
- A record whose schema cannot be read, which the index of `@anagraphe/read` records as the problem `unreadable-schema`, is reported the same way, by a notice naming the record and the schema with the reason. A record bound by its binding key to such a schema now follows it without a contract, so that the index records the problem; its identifier is still read from the default key `id`.
- A record whose binding does not resolve, such as a malformed identifier under the binding key, an unreadable schema registry or a version that the registry does not hold, is reported by the same notice, which names the record, its binding and the cause. The index still reads it as unbound, under the default key `id`.
- A configuration of Anagraphe that cannot be read whole is reported by a notice and by the new index check of the setup diagnostic, instead of the developer console only. A vault that ends without an identity, since neither its configuration nor the name of its folder gives one, is reported the same way.
- A section `records` of the configuration of Anagraphe that is no mapping, or whose key `path` is empty, is no string or leaves the vault, is reported as a configuration that cannot be read whole, as the command line of Anagraphe refuses it. Ekphrasis read such a section before as no record registry, or as the default file, without a message. A section `records` left empty now names the default file `record-registry.yml`, as in Anagraphe, instead of no record registry.
- The workflow `release.yml` makes a release from one dispatch. Python Semantic Release computes the version from the commit types, and the release commit writes it into every version field and into `versions.json`, under a bare tag such as `0.4.0`. The release carries `main.js`, `manifest.json` and `styles.css`, built from the release commit, and the tarball of `@ekphrasis/configuration` at the same version.
- The command `npm run check:version`, which continuous integration runs, fails when two version fields disagree or when `versions.json` holds no key for the version.

### Changed

- **Breaking**: Ekphrasis reads the schema registry through the TypeScript reader of Kleisis, `@kleisis/registry`, pinned as the tarball of a release by its address and its integrity hash, and holds no copy of the format of the registry. The reader of Ekphrasis is deleted. A registry that declares the key `keywords` now reads, and a current registry may write `_schema` after another key. A registry that the reader of Kleisis rejects stops reading, although Ekphrasis read it before: a key of `schemas` outside the grammar of a contract identifier, an empty or absolute path, a path holding a segment `..`, an `exports` that is no sequence of identifiers of `schemas`, a legacy registry holding a key that its version does not admit, a version written as a decimal number, and a YAML document with a merge key `<<`. The reason of a registry that cannot be read is the message of the reader of Kleisis, which names the registry path and the defect.
- **Breaking**: Ekphrasis reads a contract identifier through `isContractIdentifier` and `parseContractIdentifier` of `@kleisis/registry`, and holds no grammar of its own. The identifier under the binding key of a record, a key of the registry compared by its format, and the contract of the keyword `x-reference` follow the grammar of Kleisis. An identifier that Ekphrasis read before stops reading when it holds an uppercase letter, such as `Lab:term@1`; an underscore or another character outside lowercase letters, digits, `-` and `.`, such as `lab_x:term@1`; a word that starts with a digit or a hyphen, ends with a hyphen or holds two hyphens in a row, such as `1lab:term@1`, `lab-:term@1` or `a--b:term@1`; a dot in the namespace, such as `lab.x:term@1`; an empty word in the name, such as `lab:.term@1`; or the version `0` or a version with a leading zero, such as `lab:term@0` or `lab:term@01`. A record that names such an identifier receives an invalid binding instead of staying unbound, and such a contract of `x-reference` makes the keyword malformed.
- The reason of a malformed contract identifier, under the binding key or in the keyword `x-reference`, is the message of `parseContractIdentifier` of `@kleisis/registry`, which names the grammar, instead of the form `<owner>:<type>@<major>`. The documentation points to the grammar that Kleisis owns.
- **Breaking**: the setup diagnostic drops the check *Schema registry version*, since the reader of Kleisis decides the version of a registry. The check *Schema registry file* reports every defect of the content of the registry, with one action.
- The case `other-format` of `specs/cases/configuration.yml` writes a neutral format marker, so that the cases of the configuration name no consumer.
- **Breaking**: Ekphrasis reads the name and the locus of a finding through the TypeScript package `@elenchos/profile` of Elenchos, and holds no copy of the rules of the findings profile. The package is pinned as the tarball of a release by its address and its integrity hash. A keyed token `<property>=<value>` names the list entry that holds its key. A checker item takes the logical location name under the new key `location`. The module that located findings in Ekphrasis is deleted.
- **Breaking**: a discriminator is read as offending content only. The form displays the discriminator beside the location and never appends it to the location. A producer that continued the path in its discriminator therefore places its findings at the parent node.
- **Breaking**: a finding and a context display their properties generically, each as a line `name: value` under the name that the producer gives it. A checker item takes them under the key `properties`. The keys `result_class`, `repair_condition` and `documentation_target` stop, and Ekphrasis no longer reads the properties of one producer. The checker `source_state` no longer returns a result class or a repair condition.
- **Breaking**: `ekphrasis_findings.findings_log` no longer fills `controlled_by` from a property of the log. Only a Python checker groups a finding under its controlling field.
- **Breaking**: the optional corpus tests take every value from the consumer, and name no consumer, command or path of a consumer. The new variable `EKPHRASIS_CONFIGURATION` names the configuration of Ekphrasis of the consumer, which names its registry and the commands of its checkers, and the new variable `EKPHRASIS_TEMPLATES` names the folder of its templates. The fixtures of consumers move to `tests/fixtures/research/` and `tests/fixtures/project/`.
- **Breaking**: Ekphrasis reads the identifiers of records and the logical targets through the live index `RepositoryIndex` of `@anagraphe/read`, and supplies only the adapters of its ports: the binding of a record, the loading of a schema and the files of the vault. The index of identifiers of Ekphrasis, its reading of `x-identifier` and its reading of a target are deleted. Markdown notes and JSON documents enter the index, and a record whose schema declares no `x-identifier` takes the key `id` of its frontmatter, or of its top level then of its block `metadata`. A value outside the pattern of a record identifier declares no identifier. `x-identifier` admits a dotted path of property names only. A target into another repository is reported as unverified instead of resolving by its identifier, a target naming a unit opens the record at that unit, and a retired identifier of the record registry leads to its successor.
- The wildcards of a rule path expand through the expansion of patterns of `@anagraphe/read`, and Ekphrasis holds no expansion of its own. The literal segments after the last wildcard still designate an absent field, which a rule reports. The tests run the expansion cases of Anagraphe on the paths of a rule.
- **Breaking**: Ekphrasis parses and prints field paths through the read package `@anagraphe/read` of Anagraphe, pinned as the tarball of a release by its URL and its integrity hash. The parser of Ekphrasis is deleted. The grammar is strict: a key written without brackets holds no quote, whitespace or star, and a position holds no leading zero. A rule, a reference or a returned issue whose path breaks the grammar is reported as malformed, and a link holding such a path opens no field.
- The command `npm version` also writes the version into `CITATION.cff`, and into `packages/configuration/package.json` with its lock file. Its tag is bare, such as `0.4.0`, whatever the prefix of the npm configuration of the user, since the file `.npmrc` sets the prefix.

### Fixed

- The test of the timeout of a Python checker runs on a fake clock, so a slow runner no longer fails it.

## [0.3.0] - 2026-11-13

### Added

- The setting *Excluded paths* lists glob patterns, such as `templates/**`, whose files bind to no schema and open in the source view. Note skeletons can thus declare the `_schema` of their records without reporting the errors of their placeholders.
- The setting *Graph presentation overrides* changes safe visual recipes for one producer profile within the current vault. Generated graph files remain unchanged.

### Changed

- Graph fields switch between layered and force-directed layouts over the same schema-defined graph. Researchers can drag network cards and restore the computed layout. Graph focus does not move surviving nodes. Cards open compactly, expand to labelled metadata and follow a producer-declared node link.

### Fixed

- Paths and identifiers between backticks in the message *Schema not found* and in the notices of field links display as code, instead of showing the backticks.

## [0.2.1] - 2026-11-12

### Changed

- A file whose `_schema` names a format absent from the registry stays unbound, even when the registry holds other formats of the same owner. A missing major of a registered format and a malformed identifier remain errors, and the setup diagnostic names the unregistered format.

## [0.2.0] - 2026-11-11

### Changed

- Schema registries read the current marker `_schema: kleisis:schema-registry@2`. Existing registries may still use the explicit markers `schema_version: 1` and `schema_version: 2`.
- Hidden schemas are readable only when the registry names their exact paths or an admitted schema reaches them through a relative `$ref`.

### Removed

- The setting *Schema resource directory*. Stored values of `schemaResourceRoot` are ignored.

### Fixed

- Files whose `_schema` owner is absent from the configured registry remain unbound instead of reporting a false binding error. Missing identifiers of registered owners and malformed identifiers remain errors.
- Undo and redo in the controls holding text, through their own history of commits: the key `Cmd+Z` undid nothing after a paste joining several lines, and undid unpredictable characters in a value on several lines.

## [0.1.1] - 2026-10-30

### Added

- Icon of the kind of each field at the left of its label, drawn from the Lucide set of Obsidian, with the icons of the property types of Obsidian for the closest kinds.
- Outline opened in the right sidebar at the first load of the plugin, beside the outline and the backlinks of Obsidian; a closed outline stays closed at the next loads.

### Changed

- Fields displayed as concise rows, as the properties of a note, with their names in bold and the help button closing the label on its right.
- One font size and one appearance for every control holding text, in a row as in a cell: the font size of the inputs of Obsidian, and the fill, the gray border and the rounded corners of the form fields of the theme.
- Marks of the issues of a field drawn as a bar beside its control, so they no longer move the control.
- Help buttons of the headers of a table set apart from the names of their columns.
- Descriptions of the options of a choice listed with the instructions of the field, on demand, instead of below the dropdown.
- Long values of the kinds `text`, `markdown-line` and `latex` wrapped in their inputs, which grow to show the whole value; the key `Enter` commits the value, and a pasted line break becomes a space, so the file keeps the value on one line. A value already holding a line break keeps its line breaks.
- Lighter vertical guide along the fields of each nested group.
- Headings of the groups and the collections laid out as the rows of fields, without a line under them: the fold button stands in the margin, so the icons, the names and the help buttons align with those of the fields at the same depth.
- Options of a choice and their descriptions listed in two columns in the instructions of the field.
- Outline drawn in the style of the outline of Obsidian, without entries for the items of the lists of scalars.

### Removed

- Messages *No items.*, *No rows.* and *No entries.* of the empty collections that a button or an input extends.

### Fixed

- Fill of the theme drawn behind the buttons reduced to their icons: the fold buttons, the help buttons, the lock symbols, the links of fields and the results of the search of the outline.
- Schemas materialized under `.schema-resources/` read through a restricted low-level fallback when Obsidian omits them from its indexed file model.

## [0.1.0] - 2026-10-29

### Added

- Domain model of YAML documents, carrying source ranges.
- Source tree in four layers: `domain`, `application`, `infrastructure` and `adapters`.
- Development toolchain that builds, type-checks, lints, formats and tests the code (esbuild, tsc, ESLint, Prettier and Vitest, respectively), with components written in TSX for Preact, and component tests in the simulated DOM happy-dom with the Testing Library of Preact.
- Boundaries between layers, enforced by ESLint, which admit the libraries `obsidian`, `preact` and CodeMirror in the adapters layer only.
- View of ekphrasis for the files `.yaml` and `.yml`, holding a form view and a source view with YAML highlighting.
- Switch between the form view and the source view, by a header button and by the command *Toggle form and source view*.
- Notice reporting an extension already owned by another plugin, and the command *Open in ekphrasis*.
- Binding of each instance to its schema, by a modeline or by the path rules of the settings tab.
- Binding of a record by its top-level field `_schema`, whose logical identifier resolves through the registry named by the setting *Schema registry*, before the modeline and the path rules. The form omits `_schema`, and a schema whose `_schema` declares another identifier is refused.
- Loading of schemas written in JSON or in YAML, with references across files.
- Form model, with the kind of each field declared by `x-kind` or derived from the standard keywords, and one control per scalar kind.
- Labels of declared properties without a title, read with their underscores and hyphens as spaces.
- Saving of scalar fields from the form, when a control loses the focus, when typing pauses, and at each change of a dropdown, a toggle or a checkbox. Each commit changes only the text of its value, and is confirmed by parsing the new text.
- Insertion of the key of an absent field, removal of the key of a cleared optional field, and the unfilled value of the schema at a cleared required field.
- Setting *Commit delay*, the pause of typing after which a text field saves its value.
- Commits kept while the text of the file reloads or fails to parse, and applied once the text parses again.
- Selection of the text of the form, and the focus returned to the last field when the author comes back to the view.
- Parse error of an unclosed bracket or brace placed at that bracket.
- Validation of each instance when it opens and after each commit: unfilled values set apart first, then the standard keywords of JSON Schema checked by Ajv, the keyword `format` included through `ajv-formats`, then the rules of `x-rules` and the rules implied by the kinds `label` and `markdown-line`.
- Predefined checkers `word-count`, `sentence-count`, `inline-markdown`, `latex`, `unique-by`, `sorted-by`, `compare`, `required-when` and `forbidden-when`, with field paths written from the declaring field and wildcards bound to the same item.
- Unfilled values of any JSON form under `x-unfilled`, such as the empty sequence `[]`.
- Issues displayed at their fields, counted in the headings of groups and at the top of the form, with missing fields marked apart from invalid values.
- Command *Validate instance*, with a notice counting the issues of each kind.
- Schema defects for a required property absent from the properties of its group, and for a value of `x-unfilled` that a field enumerates.
- Every unfilled value, the null value or a value of `x-unfilled`, displayed as an empty control marked `—`.
- Conditional rules reflected in the controls: a field required by `required-when` is marked as required, and an unfilled field forbidden by `forbidden-when` is disabled, with a note stating the condition.
- Controls of the collection kinds: tables for `table` and `keyed-table`, checkboxes for `choices`, collapsible groups for `records` and `keyed-records`, and a selector for `alternatives`.
- Items, rows and entries added as drafts, written by their first value, and moved or removed by buttons, with identifiers of items kept across reorderings.
- Insertion and removal of the entries of flow collections with their separating commas, keeping the flow form, and of block collections with the indentation of their siblings.
- New collection under a key of a block mapping written in flow form when every sibling holding that key writes it in flow form, such as `signature: [t]` in a new row.
- Switch of alternative removing the keys of the previous alternative only, after a confirmation listing the fields whose filled values would be lost.
- Folding of each group and collection, following `x-collapsed` when the form opens, the commands *Collapse all* and *Expand all*, and a vertical guide along each group.
- New string written in the quoted style shared by its siblings, such as a double-quoted name in a new row whose neighbouring names are double-quoted.
- Source view chosen by the author kept in its pane when another YAML file opens there.
- Instructions and examples of a field displayed on demand, by a help button beside its label, in the heading of its section, in the header of its column, or beside the title of the form.
- Values of kind `markdown-line`, `markdown` and `latex` displayed through the renderers of Obsidian and edited after a click, the visible values rendered first, in batches that yield to input.
- Outline of the active form in a side panel, with the marks of issues, the restriction to the entries with issues, and a search that moves the form to a field and shows its instructions, opened by the commands *Show outline* and *Search the fields*.
- Cross clearing the search field of the outline.
- Buttons folding and unfolding every section, in the header of the form view, and every entry, at the top of the outline.
- Keyword `x-align`, `left` or `center`, aligning the formula of a field of kind `latex` in its control or its table cell, `center` by default.
- Following of field links by path, from a note or from a value of a form. A followed link opens the instance in the form view at the designated field, and a notice names a field path that is malformed or designates no field.
- Field links by identifier, written as URIs `obsidian://ekphrasis?id=…&field=…`, resolved through an index of the record identifiers of the vault. The index follows the changes of the vault and of the path rules, and a notice lists the files of an ambiguous identifier.
- Keyword `x-identifier` at the root of a schema, naming the field of the identifier of a record, with a schema defect when it designates no declared field.
- Command *Copy link to field*, copying a link by identifier when no other file declares the identifier of the record, and else a link by path in the link format of Obsidian. The text of a link to an item joins the label of its list and the position of the item, such as `Foils #2`.
- Suggestions of the field paths of a YAML instance after the hash sign of a Markdown link.
- Button of the header of the form view, and commands *Show all instructions* and *Hide all instructions*, showing or hiding the instructions of every field at once.
- Keyword `x-identifier: id` in the gnomon fixtures.

### Changed

- Message of a file bound to no schema, laid out as a heading followed by the two methods of binding it.
- Cleared item of a sequence kept at its position with the unfilled value, instead of a refused commit.
- Modeline in the message of an unbound file, placed after the words *at the top of the file*.
- Title of the box of issues, reduced to the counts of each kind and written in the colour of errors, such as `Validation: 3 missing fields, 1 warning`.
- Messages of the box of issues and of the box of schema defects, aligned after the longest path.
- Scenario records of the manual tests written with empty values as their unfilled values, without `x-unfilled: [open]` in their schemas.
- Box of issues at the top of the form, holding one line per kind of issue with the names of the fields concerned, each moving the form to its field, in place of a title listing the counts.
- Help button toggling its instructions when `Enter` or `Space` is pressed on it, without relying on the host to activate the button, so that one press toggles once.
- Help button of the title of the form set apart from its last letter.

### Fixed

- Value of a single-line kind written plain or single-quoted, instead of keeping the block style of the previous value.
