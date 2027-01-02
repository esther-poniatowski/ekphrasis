---
tags:
  - feature
index: "[Features](docs/features/_index.md)"
aliases:
  - Setup diagnostic
---
# Setup diagnostic

Each dependency of the route from the schema registry to an issue displayed at its field is checked by the setup diagnostic. For each broken dependency, the action that repairs it is named. The route links nine dependencies:

1. the schema registry;
2. the schema resources;
3. the form of a record;
4. the authored record;
5. the Python interpreter;
6. the checker command;
7. the package imported by that command;
8. the machine-readable report of the command;
9. the issue displayed at its field.

Beside the route, the configuration of Anagraphe and the record registry that the index of records reads are also checked, as the [index checks](#index-checks) state. Files, settings and environments are only read by the diagnostic, which writes none of them.

## Command

The report of the diagnostic is opened by the command *Diagnose setup*, or by the button *Diagnose setup* at the top of the settings of Ekphrasis. The examined record is the record of the active view of Ekphrasis, or else the record last displayed by the outline. Without such a record, the checks of the record and of the measured run report `unavailable`. The diagnostic can be run again, and its report copied, by the buttons *Run again* and *Copy report*. The copied report is plain text, ready for a message or an issue.

## Results

Each check yields one of four statuses:

| Status | Meaning |
| --- | --- |
| `pass` | The dependency works. |
| `warning` | The dependency works, but with a risk or a limit that the check names. |
| `fail` | The dependency is broken. |
| `unavailable` | The check could not run: the platform lacks it, no record is open, or a dependency checked before it failed. |

A check that does not pass states four elements: ^check-elements

- the dependency checked;
- the observed value or failure;
- the capability affected;
- the next action of the researcher.

Paths, command lines and error output form the technical details of a check. These details stay folded below the check, and the copied report includes them.

The checks are grouped by the capability that their failure removes, in this order:

1. *Blocks schema-derived forms*: the registry, the schemas and the form of the opened record.
2. *Blocks saving authored records*: the origin of the opened file, its place among the indexed files, and its write permission.
3. *Blocks configured custom checks*: the registrations, the interpreter, the imports, the package data, and the measured run.
4. *Reduces functionality; editing stays available*: the defects of composition, the unreported changes of generated schemas, the instance checkers of the opened record, the configuration of Anagraphe, the record registry, and, when no custom checker is registered, the interpreter of the primary-view and post-creation commands.

Within a group, the checks that fail come first. The checks run in four families: the schemas, the opened record, the custom checkers and the index of records. When the checks of one family stop on an unexpected error, they are replaced by one failed check holding the error, in the last group. The other families still run.

## Schema checks

Every file is read by the schema checks through the file boundary of the forms. Therefore, a file that the diagnostic cannot read is also a file that the forms cannot read. The checks examine seven dependencies:

- the setting *Schema registry*: an empty setting yields a warning, unless the opened record names its contract under its binding key;
- the registry file: present, and read by the reader of Kleisis, as the [binding sources](instance-files.md#^binding-sources) state;
- the schema of each contract: present, loadable with the closure of its references, and declaring the contract as the constant of the property of the binding key;
- the file of each resource: present, and declaring as its root `$id` the URI mapped to it;
- each absolute `$ref` written in a file of the registry: resolved through the key `resources` or a loaded `$id`, as the [absolute references](schemas.md#^absolute-references) require;
- the [composition](schemas.md#^composition) of each loaded contract: free of conflicts, and compiled by the validator;
- the changes of the generated schemas: no unindexed schema file modified since the plugin was loaded.

Some generated schema files are omitted by Obsidian from its indexed files. Such a file is read by the forms only when the registry names it or an admitted schema reaches it through a relative `$ref`. A mapped file that the guarded reader refuses is reported by the diagnostic.

Changes of an unindexed file are not reported by Obsidian either. Therefore, the modification time of each unindexed mapped schema is compared with the load of the plugin. When a schema changed after the load, Obsidian must be restarted, or Ekphrasis disabled then enabled.

## Record checks

The save of a form is followed by the record checks up to the file that a save would write, without writing it. Four properties of the opened record are examined:

- its form state, as its view last built it: bound, unbound, an invalid binding, a YAML error, or a schema error;
- its origin: a schema, the registry, and a view whose schema marks it `readOnly` are generated, and are never written by Ekphrasis;
- for an authored record, its place among the files indexed by Obsidian, as a save requires;
- for an authored record, the permission of the operating system to write the file.

A file with a well-formed binding key remains in the source view without an error when no registry identifier names its format, the namespace and the name of the identifier. By contrast, the form check fails when the registry holds another major of that format, or when the identifier breaks the [grammar of a contract identifier](https://github.com/esther-poniatowski/kleisis/blob/main/specs/schemas/contract-identifier.schema.json), which Kleisis owns.

A saved file is written in place by the desktop app of Obsidian. Therefore, the success of a save depends on the write permission of the file, which the diagnostic reads from the operating system without creating a probe file. No permission is exposed to plugins by the mobile app. Therefore, on mobile, the status of the check is `unavailable`, which is distinct from a refused permission.

## Index checks

The configuration of Anagraphe is read by the first index check as by the index of records, from the file that the setting *Anagraphe configuration* names. The record registry and the identity of the vault, which the [links](links.md) read, are taken by the index from that file. The check fails in the following cases:

- the file is absent, holds no mapping, or declares an invalid section `repository` or `records`;
- the section `records` names no path while the vault holds only the former default registry, `record-registry.yml`;
- the vault ends without an identity: neither the file nor the name of its folder gives one.

For an absent file, or a file holding no mapping, the index then falls back to its defaults, with no record registry and the identity of the folder, if any. An invalid section alone takes its default, and the other section still applies.

When the first check passes and the configuration names a record registry, that registry is read by a second check through the read package of Anagraphe, as by the index. The check fails when the package records a defect of the registry, such as a violation of its contract `anagraphe:record-registry@1`. The index then follows no retired identifier, and the details list each defect. An absent registry passes, since it retires no identifier.

## Checker checks

On the desktop app, the checker checks follow the route of the configured [custom checkers](custom-checkers.md):

- the registrations: complete, uniquely named, and, for the built-in findings route, holding a list `command` of text arguments;
- the interpreter: an absolute path naming an executable file;
- the schema patterns: each pattern compiles, and each instance checker selects at least one contract identifier of the registry;
- the start of the interpreter: answered with the Python version;
- the imports: the module of each registered function, and the module that a command runs by `-m` or the script that it runs, located without running it;
- the data files of each imported package: each file opened and read for one byte;
- the measured run: one run of each instance checker that selects the opened record.

In the run of a findings route, the configured command is executed once, through the Python code of a validation. The standard output of the command must be a log of the Static Analysis Results Interchange Format (SARIF) 2.1.0. Each result of that log must carry a message text and the artifact location of its file, which Ekphrasis needs to display the result as an issue. The level of a result, when stated, must be a level of SARIF. The log is also checked against the [findings profile](https://github.com/esther-poniatowski/elenchos/blob/main/docs/profile.md) of Elenchos, through the package `@elenchos/profile`, and each violation is listed. A log that breaks the profile yields a warning when Ekphrasis can still convert it, since its issues still display. For a failed run, the copyable command line and the end of the error output are reported. In the run of a registered function, one call is made, whose result must be a list of issues.

The interpreter of the diagnostic runs with the option `-B`, so that Python writes no bytecode cache. The configured command runs once, as in one validation, so its side effects are those of the tool alone.

Primary-view and post-creation commands are run by the same configured interpreter. When either command is present, this runtime is checked even without a custom checker. The runtime checks cover:

- the desktop platform;
- the interpreter file;
- the start of the interpreter.

Neither project command is run by the diagnostic. If a runtime check fails, the unavailable primary-view and post-creation capabilities are named in the report. Record editing remains available.

## Duration

Each instance checker is run once by the diagnostic, and the run is never repeated to estimate a duration. Then, the measured duration is compared with the setting *Command timeout*. The process of the checkers answers one call at a time, and the timeout of a call runs from its request. Therefore, a validation started during another call waits for that call, and its call lasts about twice the measured duration. The comparison of the measured duration with the timeout yields three statuses: ^timeout-rule

- `fail` when one call reaches the timeout;
- `warning` when a call queued behind another exceeds the timeout;
- `pass` otherwise.

The recommended timeout is twice the measured duration, rounded up to a step of the setting, within the bounds of the setting. This value is only recommended, and the setting is left unchanged.

When a call exceeds the timeout, the checker process is stopped together with the command of a findings route and the descendants of that command, as the [stop of the process tree](custom-checkers.md#^process-tree-stop) states. Therefore, no check on the cancellation of a command is reported by the diagnostic.

## Platforms

On the desktop app, every check runs. On the mobile app, Python checkers cannot run, so the checker checks reduce to one check of status `unavailable`. The check of the platform states that forms and built-in checks remain available. The schema, record and index checks run on both apps.
