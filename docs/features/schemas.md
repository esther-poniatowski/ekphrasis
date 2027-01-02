---
tags:
  - feature
index: "[Features](docs/features/_index.md)"
aliases:
  - Schemas
---
# Schemas

A schema declares a record type: the fields of its instances, the kind of each field, its default value, its instructions and its validity rules. From this single declaration, the form, the skeleton of a new instance and the checks are generated. A schema must be written in JSON Schema, draft 2020-12, extended by keywords of ekphrasis, as the decision on the [schema dialect](../adr/json-schema-dialect.md) records.

## Files

A schema is a file written in JSON or in YAML, conventionally with the extension `.schema.json` or `.schema.yaml`. At its root, the draft is declared by the keyword `$schema`, and the identifier of the schema by the keyword `$id`. The definitions of another schema can be reused through the keyword `$ref`, whose relative path is resolved from the folder of the referencing schema.

In a `$ref`, a schema can also be named by its absolute `$id`, such as `https://example.org/tool/note@1/base.schema.yaml#/$defs/role`. The URI without its fragment designates the file that the key `resources` of the [schema registry](instance-files.md#^binding-sources) maps to it, compared as an exact string. The root `$id` of that file must equal the URI. A URI that the registry does not map designates the loaded file declaring it as its root `$id`, if any. No URI is ever fetched over the network. When neither route resolves a URI, the URI, the referring file, and the reason are reported in the form view, as the decision on [absolute references](../adr/absolute-references.md) records. ^absolute-references

## Fields

The form follows the schema structure. Each property of an object schema becomes a field, in the order declared by `properties`. The root property of the binding key, `_schema` by default, is used to resolve the record contract, and is omitted from the content form. The display and the input of each content field are controlled by the following standard keywords:

| Keyword | Effect in the form |
| --- | --- |
| `title` | Label of the field, displayed in place of its key |
| `description` | Instructions of the field, displayed on demand and rendered as Markdown |
| `examples` | Example values, displayed on demand below the instructions |
| `default` | Value written into a new instance |
| `required` | Fields of the object that must be filled |
| `type`, `enum`, `oneOf`, `items`, `properties` | [Kind of the field](field-kinds.md), when the keyword `x-kind` is absent |
| `format` | Kind `date` for `date`, and kind `duration` for `duration`, on a string; checked by [validation](validation.md) |

^field-keywords

## Text composition

To present named writing fields beside a linked YAML template, add the keyword `x-composition` to an object schema. The declaration must specify the source field, the stored value list, and how the template describes its text and slots.

| Keys | Meaning |
| --- | --- |
| `source`, `values` | sibling fields holding the link to the YAML template and the list of supplied values |
| `valueId`, `valueText` | keys holding a slot identifier and its supplied text in a value-list item |
| `text`, `opening`, `closing`, `slots` | JSON Pointers in the linked template to the output pattern, its delimiters, and the slot declarations |
| `slotId`, `slotRequired`, `slotDescription` | JSON Pointers in a slot declaration to its identifier, required flag, and instructions |
| `copyLabel` | label of the action that copies the assembled text |

The form orders the fields by their first appearance in the output, followed by any other declared slots. A blank optional slot leaves no text. A blank optional slot on its own line also drops that line and one following blank line. Before the assembled text is copied, the required slots used by the output are checked. The values are substituted literally. To open the standard list editor, use the action **Show raw values**. A malformed declaration is ignored, and each of its defects is named in the form as a schema issue of the field.

## Composition

Other schemas can be composed in a schema through `$ref` and through the subschemas of `allOf`, so that the schema of a tool can be narrowed in a project without being copied. The root schema below composes a base by its absolute `$id`, narrows the open field `role` of the base, and fixes its own contract:

```yaml
$id: note.schema.yaml
allOf:
  - $ref: 'https://example.org/tool/note@1/base.schema.yaml'
required: [_schema]
x-identifier: id
properties:
  _schema: {const: 'vault:note@1'}
  role: {enum: [lead, support]}
```

One field is displayed in the form for each property of the root and of every schema that the root composes. Each keyword of a field, or of the root, is read according to its class, as the decision on [schema composition](../adr/schema-composition.md) records:

| Class | Keywords | Reading |
| --- | --- | --- |
| Annotation | `title`, `description`, `examples`, `const`, `oneOf`, and the keywords of ekphrasis except `x-rules` | The nearest declaration |
| Constraint | `properties`, `required`, `dependentRequired`, `uniqueItems`, `x-rules` | Every declaration, united |
| Constraint | `type`, `enum`, and the values admitted by a field of kind `choice` | The values common to every declaration |
| Constraint | `items`, `patternProperties`, `additionalProperties` | The conjunction of the subschemas |

The nearest declaration is found breadth-first: the schema itself, then the schemas that it composes directly, then the schemas that these compose. Among the schemas composed by one schema, the target of its `$ref` precedes the subschemas of its `allOf`, in their written order. The fields of a base precede those of the schema composing it, and each key keeps the place of its first declaration, so the field `role` above keeps its place in the base. That field becomes a choice between `lead` and `support`, with the description written in the base. A scalar kind declared by `x-kind` in the base yields to the kind `choice` when a nearer schema enumerates the admitted values. ^composition

Three conflicts between composed schemas leave every control unable to express all constraints: disjoint types, disjoint admitted values, and alternatives declared by several `oneOf`. For such a field, the control follows the nearest declaration, and the conflict is reported in the form as a defect of the schema. Every composed schema is still checked by the validator.

## Required, optional and conditional fields

A field listed under the keyword `required` of its parent must be filled, and a field absent from that keyword is optional. The content written for each field into a new instance, with or without a default value, is specified under [instance creation](instance-creation.md).

A conditional field is required only under a condition on other fields. Such conditions are expressed by two standard keywords:

- the keyword `dependentRequired` requires a field whenever another field is present;
- the keywords `if`, `then` and `else` apply a subschema according to the values of other fields.

In the schema below, the field `tolerance` is required when the field `aim` holds the value `prediction`:

```yaml
type: object
required: [aim]
properties:
  aim:
    enum: [prediction, explanation]
  tolerance:
    type: number
if:
  required: [aim]
  properties:
    aim: {const: prediction}
then:
  required: [tolerance]
```

The keyword `required` inside the condition is needed, since a condition on an absent property holds vacuously in JSON Schema. A field required by a condition is reported by validation at that field, as is any required field. When the required field lies in a group absent from the instance, the keyword `required` designates the group instead. The rule `required-when` of [validation](validation.md) designates the field itself, even inside an absent group, at the cost of a rule checked by ekphrasis only.

## Unfilled values

An absent key counts as unfilled. Values that count as unfilled are listed by the root keyword `x-unfilled`. The list can include any JSON value, such as `open` or `[]`. Null also counts as unfilled by default. ^unfilled-values

Null is treated as an answer in the records of a contract listed under [Null as a value](configuration.md#^null-value-contracts). If `x-unfilled` includes null, null counts as unfilled even for a listed contract. Both `target:` and `target: null` hold null. The entry `target: "null"` holds a string.

Every unfilled value is displayed as an empty control, as the [form view](form-view.md#^unfilled-display) specifies. Therefore, a field must not enumerate a value of `x-unfilled` among its answers, since the author could never choose that value. Such a field is reported in the form as a defect of the schema.

## Keywords of ekphrasis

The following keywords, each prefixed by `x-`, are read by Ekphrasis. Each of them is declared in the [schema registry](../../specs/schema-registry.yml) of Ekphrasis, generated by Kleisis, except `x-identifier`, which is declared by Anagraphe. In a schema of another tool, these keywords are used through that registry. The keyword `x-graph-role` belongs to the [field kind](field-kinds.md) `graph`.

| Keyword | Position | Value | Effect |
| --- | --- | --- | --- |
| `x-kind` | Any field | Name of a [field kind](field-kinds.md) | Control through which the field is filled |
| `x-list-layout` | Field of kind `list` | `compact` or `expanded` | [Initial layout](field-kinds.md#^list-layouts) of the list, `compact` by default |
| `x-tree-role` | Scalar property of an item of kind `tree` | `depth`, `label`, `identifier` or `detail` | [Presentation role](field-kinds.md) of that node property |
| `x-rules` | Any field, or the root | Sequence of rule declarations | [Rules](validation.md) checked in addition to the standard keywords |
| `x-collapsed` | Group or collection | `true` or `false` | Whether the field is folded when the form opens |
| `x-align` | Field of kind `latex`, or column of a table | `left` or `center` | Alignment of the formula in its control or its cell, `center` by default |
| `x-image-width` | Field of kind `image` | Width in pixels or as a percentage, such as `320px` or `50%` | [Width](images.md) of each image of the field, unless its value sets its own; the width of the field by default |
| `x-unfilled` | Root | Sequence of JSON values | Values that always count as unfilled |
| `x-version` | Root | Version identifier | [Version](schema-editor.md#^schema-version) of the schema |
| `x-identifier` | Root, object property or array items | Dotted path of property names, such as `identity.id` | Identifier of a record or an addressable unit |
| `x-reference` | String field | Mapping of `schema`, `collection` and optionally `key` | [Entries of other records](field-kinds.md#^reference-kind) that the value names, suggested and checked |

The keyword `x-identifier` is read by Anagraphe through `$ref` and `allOf`. Branches of `oneOf` and `anyOf` are excluded from the search. The path must follow keys under `properties` from the declaring schema. For an invalid path, the schema file and the JSON Pointer of the keyword are named at the root of the form.

At the root, the keyword names the record identifier. If the root omits the keyword, the [default identifier](links.md#field-links-by-identifier) is used.

Within the record, an object is made an addressable unit by the keyword. On the schema of an object property, it identifies that object alone. Under `items`, it identifies each array item separately. For example, `x-identifier: id` under `sessions.items` identifies each session by its `id`. A logical target can name both the record and the session.

Unit identifiers must be unique across the record. The rule `unique-by` with `key: id` on `sessions` checks only the sessions in that array.

Every other keyword prefixed by `x-` is ignored by Ekphrasis. Therefore, extension keywords of a project can be kept in the same schema, for the checkers that read them.
