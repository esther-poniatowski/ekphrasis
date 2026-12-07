---
tags:
  - feature
index: "[Features](docs/features/_index.md)"
aliases:
  - Field paths
---
# Field paths

A field path designates one node of an instance, starting from the root of the document, except in a rule, where it starts from the field that declares the rule. Four features share the same syntax:

- the [issues](validation.md), to locate the field that fails a check;
- the relational and conditional [rules](validation.md), to name the fields that they relate;
- the [custom checkers](custom-checkers.md), to locate the issues that they return;
- the [outline](outline.md), to move the form to a field.

Anagraphe owns the grammar of field paths, which its [ADR 0008](https://github.com/esther-poniatowski/anagraphe/blob/main/docs/adr/0008-field-paths.md) fixes. Ekphrasis parses and prints every field path through the read package `@anagraphe/read`, and holds no parser of its own.

## Segments

A field path joins segments that descend from the root. A key of a mapping follows a dot, except at the start of the path, and a position in a sequence stands between brackets, counted from zero:

| Segment | Designated node |
| --- | --- |
| `statement` | Value of the key `statement` |
| `[2]` | Item at position 2 of a sequence |
| `["a.b"]` | Value of the key `a.b`, whose name contains a dot |
| `[*]` | Every item of a sequence, in a rule only |
| `*` | Every key of a mapping, in a rule only |

In the instance below, the path `subject.foils[1].symbol` designates the symbol of the second foil:

```yaml
subject:
  foils:
    - name: laminar flow
      symbol: L
    - name: Gaussian statistics
      symbol: G
```

The parser is strict. A key written without brackets holds no dot, bracket, quote, star, whitespace or control character, and any other key stands between brackets as a JSON string, such as `["a b"]`. A position is `0` or a decimal without a leading zero, so `[01]` is no field path. A text that breaks the grammar is reported with the offset of its first defect.

A position counts the items before it, so the path of an item changes when an item before it is inserted, removed or moved. The form keys the control of each item by an identifier kept across such edits, whereas each issue and each commit designates its node by the current path.

## Wildcards

A rule may hold the wildcards `[*]` and `*`, so that one declaration applies to every item of a collection. An issue designates one node, so its path never holds a wildcard. For example, the rule path `subject.foils[*].symbol` yields the issue paths `subject.foils[0].symbol` and `subject.foils[1].symbol`.

The wildcards expand through the expansion of patterns of `@anagraphe/read`, over the items and the keys that the record holds. The literal segments after the last wildcard designate their field even when the record lacks it, so that a rule reports an absent field. For example, a second foil without a symbol still yields the issue path `subject.foils[1].symbol`. A rule path without a wildcard designates its field in the same way.
