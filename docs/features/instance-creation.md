---
tags:
  - feature
index: "[Features](docs/features/_index.md)"
aliases:
  - Instance creation
---

# Instance creation

A new instance is created from its schema by a command, as the [requirement on guided creation](../requirements.md#^guided-creation) demands. A skeleton of the record is written into a new YAML file, which then opens in the [form view](form-view.md).

## Commands

A record is created by the command _Create instance_ through the following sequence:

1. The writable contracts of the configured [schema registry](instance-files.md#^binding-sources) are listed in the schema chooser. Each entry shows the schema title and its logical identifier. Schemas whose root declares `readOnly: true` are excluded.
2. A YAML file in the folder of the active file is proposed in the path prompt. The entered path must stay inside the vault, end in `.yaml` or `.yml`, and name no existing file.
3. The skeleton is written into the new file.
4. When a post-creation command is configured, it is invoked with the new path and schema identifier. Related project files can then be updated by the producer, whose rules stay outside Ekphrasis.
5. The new file opens in the form view, once the post-creation command has ended.

If the registry or a contract is invalid, no file is written, and a notice appears. In particular, each offered contract must declare its registered logical identifier as the constant value of the property of its binding key, `_schema` by default.

The post-creation command must be entered in the setting _Post-creation command_, as an array of strings. Those strings are sent to the configured Python interpreter without a shell. Values that depend on the new record are supplied through three placeholders:

- `{vault}`: the absolute vault root;
- `{path}`: the vault-relative path;
- `{schema}`: the logical schema identifier.

If the configured command fails, the created record remains in place and its form opens. The failure notice names the cause and directs the researcher to the command _Retry failed post-creation action_. In this retry, the configured command runs for the preserved record, which is not written again. If the retry fails, the retry command remains available. If the retry succeeds, the retry command disappears. This retry is limited to the session, so it is also cleared by a restart of the plugin.

## Skeleton

The skeleton holds three elements:

^skeleton

- the field of the binding key, holding the logical identifier chosen from the registry;
- every field with a default value, holding that value;
- every required field with a constant or a scalar placeholder and without a default.

An explicit default of null enters the skeleton as null. A required field without a default takes its scalar constant. When [null counts as unfilled](schemas.md#^unfilled-values), the placeholder is used for `const: null`.

A required field without a default or a usable constant takes a scalar placeholder. This placeholder is the first scalar in `x-unfilled`. If the list has no scalar, the placeholder is null by default. If null counts as an answer, the key stays absent without a scalar in `x-unfilled`.

Required fields are displayed in the form even when their keys are absent, and the key is written by the first edit. In the file and in the form, the fields follow the property order of the schema. In the example below, the logical identifier `project:question@1` is mapped by the registry to a schema that requires four fields and gives a default value to one of them:

```yaml
$schema: https://json-schema.org/draft/2020-12/schema
$id: question.schema.yaml
title: research question
type: object
required: [_schema, id, status, statement]
x-unfilled: [open]
properties:
  _schema:
    const: project:question@1
  id:
    type: string
    x-kind: label
  status:
    enum: [posed, refined, answered, abandoned]
    default: posed
  statement:
    type: string
    x-kind: markdown-line
  notes:
    type: string
    x-kind: markdown
```

For the new file `questions/intermittency.yaml`, the following skeleton is written. Its fields `id` and `statement` hold the unfilled value `open`. Therefore, both fields are reported as missing in the form:

```yaml
_schema: project:question@1
id: open
status: posed
statement: open
```
