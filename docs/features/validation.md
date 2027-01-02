---
tags:
  - feature
index: "[Features](docs/features/_index.md)"
aliases:
  - Validation
---
# Validation

After each commit, an instance is checked against the rules of its schema, and every missing or invalid field is reported. The rules are declared in the schema at four scopes, as the [requirement on declared rules](../requirements.md#^declared-rules) demands:

| Scope | Declared at | Object checked |
| --- | --- | --- |
| Field | The schema of the field | The value of that field |
| Instance | The root of the schema | The whole instance |
| Relational | The schema of a group | Several fields of the group, compared with one another |
| Conditional | The schema of a group | A field of the group, checked only when a condition on other fields holds |

## Order of checks

Each field passes through three stages, in a fixed order:

1. The unfilled fields are set apart first. A required field holding an [unfilled value](schemas.md#^unfilled-values) is reported as missing, whereas an optional unfilled field raises no issue. No further rule runs on an unfilled field.
2. The filled fields are checked by the standard keywords of JSON Schema: types, admitted values, patterns, lengths, ranges, and the conditions expressed by `if`, `then`, `else` and `dependentRequired`. An unfilled value is read by these keywords as an absent key, so a condition on an unfilled field holds exactly when it holds for an absent key. By contrast, an unfilled item of a sequence stays in the sequence, so it is still checked by these keywords.
3. The rules run last: first the predefined checkers of the keyword `x-rules` and the rules implied by [field kinds](field-kinds.md), then the [custom checkers](custom-checkers.md).

^unfilled-first

Therefore, each missing field of an incomplete instance is reported once, without a type error on the same field. An empty instance is checked as an empty mapping, so each required field of its root is reported as missing.

A [null answer](schemas.md#^unfilled-values) reaches Ajv with its key present. If the schema rejects null, the field has an invalid value. An absent required key is missing. A null answer also activates the field checker and satisfies `filled: true`.

## Standard keywords

Each error of a standard keyword is located by the validator at a node of the instance. Through three conversions, the issue is then placed at the field concerned:

- a missing required key, a key outside the schema and a key rejected by `propertyNames` are reported at the *key*;
- the failures of the alternatives of one `oneOf` or `anyOf` merge into one issue, and its message lists the admitted values when each alternative fixes a value by `const` or `enum`;
- the failure of an `if` is reported through the keywords of its `then` or its `else` only. A field that a branch excludes by the schema `false` is reported as a field that must stay unfilled.

The keyword `format` is checked for the formats of JSON Schema, such as `date`, `date-time`, `email` and `uri`, and a date must also lie in its calendar range. A format unknown to the validator is ignored. The message of a failed `date` or `duration`, the formats of the kinds of the same names, states the expected form, such as `YYYY-MM-DD`. A duration follows ISO 8601 as the validator reads it: a week stands alone, as `P2W`, and seconds are whole. When the validator refuses a schema, for instance for a pattern that is no valid regular expression, the refusal is reported as a [schema defect](form-view.md), and the rules still run.

## Rule declarations

The rule declarations are held by the keyword `x-rules`, as a sequence. In each declaration, the checker must be named under the key `check`, and the arguments of that checker must be passed as further keys. Two optional keys are common to every declaration:

- the key `severity`, whose value is `error` or `warning`, and `error` by default;
- the key `message`, whose value replaces the message produced by the checker.

Three defects of a declaration are reported once as a [schema defect](form-view.md), and the rule of that declaration does not run:

- a malformed key `check`, `severity` or `message`, or a malformed argument;
- an argument unknown to the checker;
- a name under `check` that designates no checker.

In a rule, fields must be named by [field paths](field-paths.md) written from the field that declares the rule. Therefore, a rule declared in the schema of the items of a sequence runs on each item, from that item. In the schema below, a statement is limited to forty words, a tolerance is required for two of the aims, and two dates are ordered:

```yaml
type: object
x-rules:
  - check: required-when
    field: tolerance
    when: {field: aim, in: [prediction, control]}
  - check: compare
    left: start
    operator: "<="
    right: end
properties:
  statement:
    type: string
    x-kind: markdown-line
    x-rules:
      - check: word-count
        max: 40
  aim:
    enum: [prediction, control, explanation]
  tolerance:
    type: number
  start:
    type: string
    format: date
  end:
    type: string
    format: date
```

## Predefined checkers

Rules beyond the standard keywords of JSON Schema are covered by the predefined checkers:

| Checker | Scope | Arguments | Condition checked |
| --- | --- | --- | --- |
| `word-count` | Field | `min`, `max`, at least one | The text holds a number of words within the bounds, a word being a run of characters without whitespace |
| `sentence-count` | Field | `min`, `max`, at least one | The text holds a number of sentences within the bounds, a sentence ending at `.`, `!`, `?` or `…` followed by whitespace, or at the end of the text |
| `inline-markdown` | Field | none | The text holds no Markdown block construct |
| `latex` | Field | none | The formula renders through the MathJax of Obsidian without a parse error; an undefined command renders in colour and raises no issue |
| `unique-by` | Field | `key`, optional | The items of a sequence hold distinct values under the key, or are distinct themselves without a key |
| `sorted-by` | Field | `key`, optional; `order`, `ascending` by default, or `descending` | The items of a sequence follow the order of their values under the key, or of the items themselves without a key |
| `compare` | Relational | `left`, `operator`, `right` | The two fields satisfy the comparison, among `<`, `<=`, `=`, `!=`, `>=` and `>` |
| `required-when` | Conditional | `field`, `when` | The field is filled whenever the condition holds |
| `forbidden-when` | Conditional | `field`, `when` | The field is unfilled whenever the condition holds |
| `choices-from` | Field of kind `choices` | `reference`, `candidates`, `sources`; `linked` and `within`, optional | Each selected value belongs to the choices that the sources derive from the row named by the reference |
| `unresolved-value` | Field | `value` | The field equals an admitted value that the schema declares to record unresolved research work |

From the start of a line, or from a blank line between two lines of text, the checker `inline-markdown` recognizes these block constructs:

- a heading, a list item, a quote or a callout;
- a code block, a horizontal rule or a table row;
- a block of display mathematics, opened by `$$`;
- a blank line between paragraphs.

The key `key` of a checker of sequences must be a field path written from each item, such as `symbol`. In the checker `compare`, numbers are ordered by value and texts character by character, so dates written as `YYYY-MM-DD` compare in time order; its operators `=` and `!=` also compare other values. An unfilled value is skipped by every predefined checker. A value whose type differs from the type read by the checker is also skipped, since that value is reported by the keyword `type`.

In a condition `when`, a field must be named under the key `field`, and one test must be applied to its value: `equals: VALUE`, `in: [VALUES]`, `filled: true` or `unfilled: true`. A relational or conditional checker declared at the root of the schema acts on the whole instance, so its field paths start from the root. The checkers `required-when` and `forbidden-when` are also reflected in the controls of the form view, as specified for [conditional rules](form-view.md#^conditional-controls).

One instance only is read by the predefined checkers, except `choices-from` with the argument `linked`, which also reads the linked records. Other records are also read by one built-in check: a filled text whose field declares [`x-reference`](field-kinds.md#^reference-kind) is reported when it names no entry found in the records of the vault. The issue names the keyword `x-reference` as its checker, and none is reported until the records of the vault have been read. Every other rule that reads other files, such as the uniqueness of identifiers across files, is implemented as a [custom checker](custom-checkers.md), as the [decision on entry references](../adr/entry-references.md) weighs.

### Paths with wildcards

A relational or conditional rule relates a subject path, at which the issue is reported (`left`, `field`), to a reference path (`right`, the field of `when`). The two paths expand together: a wildcard in the prefix shared by both paths binds the same item in both. In the rule below, the symbol of each foil that has a name is required:

```yaml
x-rules:
  - check: required-when
    field: foils[*].symbol
    when: {field: foils[*].name, filled: true}
```

After the shared prefix, a wildcard is admitted in the subject path only, and each node that it reaches is checked.

## Issues

Each issue carries four elements:

- the [field path](field-paths.md) of the field concerned;
- the name of the checker that raised it: a keyword of JSON Schema, a checker named under `check`, a registered instance checker, a field kind whose implied rule failed, or the keyword `x-reference`;
- its severity, `error` or `warning`;
- its message.

An issue raised by a [custom checker](custom-checkers.md) may also carry what the tool behind it states about the issue: the identifier of its rule and its properties, each under the name that the tool gives it, together with its location, its discriminator and its file as the tool wrote them. The rule and the properties are displayed below the message unchanged. The location and the discriminator are added only for an issue that designates no field of the form, in the summary at the top of the form. The file is not displayed. The form holds no copy of the rules of the tool or of the names of its properties. A classification that a tool states as a property, such as a contract validation or a method-conformance finding, therefore stays visible beside the mark of the issue, and no judgment of the researcher is ever inferred from it by the form.

When the field whose authored value or presence activates an issue is named by a custom checker, that issue is grouped under the controlling field in the summary. The group crosses the marks for missing fields, invalid values and warnings, because one decision can produce dependants of several kinds. The ordinary mark counts and the issue at each field remain present, so the group changes the route through the report without suppressing an independent defect.

In the summary, the groups of controlling fields precede the ordinary mark counts. Inside each group, missing fields precede invalid values, and warnings come last. The remaining issues follow the same order: missing fields, invalid values, then warnings. Their original order is preserved within each mark, so a meaningful order can be supplied by a checker, and its project-specific rules need not be interpreted by Ekphrasis.

Context for the current run may also be supplied by a custom checker. Every context object without a `path` is displayed in the form below the schema binding and above the findings, including when the issue list is empty. The meaning of that context is owned by the checker: no clean result is inferred by Ekphrasis from the absence of issues. For example, Gnomon states that a complete run without an error or warning establishes structural and method conformance only, not truth, warrant or acceptance for the research claims.

An admitted value is marked by the checker `unresolved-value` without being rejected. These marks are presented in the form in a separate box titled *Research state*, after any validation findings. The field and the outline use the unresolved mark, and a summary link reveals the exact field. The value and its meaning must be supplied by the schema: no value such as `pending` is fixed by Ekphrasis, and no unresolved work is inferred from a project-specific vocabulary. Missing fields, invalid values and warnings remain in *Validation*.

An issue of severity `error` reports either a *missing* field, left unfilled although required, or an *invalid* value, found in a filled field. An error of a custom checker located at a field left unfilled is likewise missing. The form view and the outline display each issue at its field, as the [requirement on visible issues](../requirements.md#^visible-issues) demands, with the marks that the [form view](form-view.md) specifies. Every rule, custom checkers included, is run immediately by the command *Validate instance*, without waiting for a commit. The number of missing fields, invalid values, warnings and unresolved states is then reported in a notice, and the form scrolls to the first mark displayed.
