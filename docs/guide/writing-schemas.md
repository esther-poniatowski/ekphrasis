---
tags:
  - guide
index: "[User guide](docs/guide/_index.md)"
aliases:
  - Writing a schema
---
# Writing a schema

Ekphrasis must already be installed in the vault, following the [installation steps](installation.md). Until the [schema editor](../features/schema-editor.md) is available, a schema must be written as a file in JSON or in YAML. The schema built in this guide declares a notation entry, with one field of each common kind.

## Declaring the fields

To declare a record type, the author must write a schema that lists the fields of its records. A notation entry with four fields, two of them required, is declared in the file `schemas/notation.schema.yaml` below:

```yaml
$schema: https://json-schema.org/draft/2020-12/schema
$id: notation.schema.yaml
title: notation entry
type: object
required: [symbol, meaning]
properties:
  symbol:
    type: string
    x-kind: latex
  meaning:
    type: string
    x-kind: markdown-line
  kind:
    enum: [scalar, vector, matrix, operator]
    default: scalar
  remarks:
    type: string
    x-kind: markdown
```

The control of each field is selected by its kind, as listed under [field kinds](../features/field-kinds.md). The field `kind` needs no keyword `x-kind`, since its admitted values already make it a dropdown.

## Binding the records

To open records as forms, the author must bind each record by one of three routes:

- a top-level field of the binding key, `_schema` unless the setting *Binding key* names another, resolved through the schema registry configured in Ekphrasis;
- a path rule in the settings of the plugin, such as the pattern `notation/*.yaml` assigned to the schema `schemas/notation.schema.yaml`;
- a modeline at the top of each record, `# yaml-language-server: $schema=../schemas/notation.schema.yaml`, written by the command *Create instance* when no path rule binds the new file.

For the first route, the concrete schema must require the field `_schema` and fix its logical identifier:

```yaml
required: [_schema, symbol, meaning]
properties:
  _schema: {const: 'example:notation@1'}
```

That identifier must be mapped to `schemas/notation.schema.yaml` in the registry. The three routes are applied in the order declared under [binding sources](../features/instance-files.md#^binding-sources).

## Guiding the author

In the form, the field `meaning` is labelled by its key. To guide the author, add the keywords `description` and `examples`:

```yaml
  meaning:
    type: string
    x-kind: markdown-line
    description: the quantity denoted by the symbol; name it in one lowercase sentence without a final period
    examples:
      - learning rate of the gradient descent
```

The effect of each of these keywords in the form is listed under [schemas](../features/schemas.md#^field-keywords).

## Declaring rules

To catch errors at the field, validity rules must be declared in the schema, either with standard keywords or under the keyword `x-rules`. The meaning is limited to one sentence of at most twelve words by the declaration below:

```yaml
  meaning:
    type: string
    x-kind: markdown-line
    x-rules:
      - check: sentence-count
        max: 1
      - check: word-count
        max: 12
```

The predefined checkers, the rules relating several fields, and the conditional rules are listed under [validation](../features/validation.md). A rule beyond these checkers must be written in Python and registered in the settings, following the contract of [custom checkers](../features/custom-checkers.md).
